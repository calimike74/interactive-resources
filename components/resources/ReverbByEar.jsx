'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import bench from '@/components/bench/bench.module.css';
import styles from './reverb-by-ear.module.css';
import { benchSans, benchSerif } from '@/components/bench/fonts';
import { Legal } from '@/components/bench/BenchBits';
import { useBenchAudio, glide } from '@/components/bench/useBenchAudio';
import { buildReverbGraph, SOURCE_TRIM } from '@/components/resources/ReverbBench';
import {
    impulse, SOURCES, BPM, BEATS_PER_BAR, MODEL_RATE, DB_FLOOR, DB_RT60,
    tailShape, fmtSec, sig3, dbOfAmp,
} from '@/lib/bench/reverb-model';
import {
    drawSet, normaliseCode, randomCode, soundState, graphState, markRound, leanOf, leanSentences,
    TYPE_LADDER, TIME_LADDER, WET_LADDER, DRY_RUNG, ROUND_TYPES, ROUNDS_PER_SET, TYPE_LABEL, EMPTY_ANSWER,
    ANSWER_TIME, ANSWER_WET, TIME_TOL, WET_TOL, RULE_OF_THUMB,
} from '@/lib/bench/reverb-by-ear';
import { topicLabel } from '@/lib/naming';

// Reverb by ear (1.12): five blind rounds on the Reverb bench's own vocal,
// heard through a reverb device drawn in Live's style (Live's own Reverb has no type switch, so this is not a copy of it) and marked the way the exam's
// reverb table is marked, with calibration ladders underneath and the
// student's lean at the end.
//
// Its own page rather than a stage of the bench: the bench prints its
// settings in six places (the dials, the stage note, the stats, the canvas's
// data attributes), and a blind round must print none of them; and a class
// shares one set by one URL (?set=CODE). The sound is the bench's: the same
// graph (buildReverbGraph), the same impulse() and the same vocal file, so
// the loudness trims are the bench's measured ones.
//
// The hidden settings live in JS state only. Nothing about a round reaches
// the DOM, the canvas, its aria-label, its data attributes or the URL until
// Reveal is pressed.

const FILES = { vocal: '/bench-audio/reverb/vocal.mp3' };
const LEVEL = 0.8;
const STAGE_TIME_MAX = 4;

const blankAnswers = () => Array.from({ length: ROUNDS_PER_SET }, () => ({ ...EMPTY_ANSWER }));
const blankFlags = () => Array.from({ length: ROUNDS_PER_SET }, () => false);
const pct = (n) => `${Math.round(n)}%`;
const secs = (t) => fmtSec(sig3(t));

// Wrap the Reverb bench's audio graph with stereo L/R analysers on the dry
// input bus only, so the Live device's input meter moves with the vocal while
// never touching ReverbBench.jsx or reading anything from the hidden reverb.
function buildEarGraph(ctx, input, master) {
    const graph = buildReverbGraph(ctx, input, master);
    const splitter = ctx.createChannelSplitter(2);
    const analyserL = ctx.createAnalyser();
    const analyserR = ctx.createAnalyser();
    analyserL.fftSize = 512;
    analyserR.fftSize = 512;
    analyserL.smoothingTimeConstant = 0.4;
    analyserR.smoothingTimeConstant = 0.4;
    input.connect(splitter);
    splitter.connect(analyserL, 0);
    splitter.connect(analyserR, 1);

    const bufL = new Float32Array(analyserL.fftSize);
    const bufR = new Float32Array(analyserR.fftSize);
    function rms(analyser, buf) {
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i += 1) sum += buf[i] * buf[i];
        return Math.sqrt(sum / buf.length);
    }
    function inputLevels() {
        return [rms(analyserL, bufL), rms(analyserR, bufR)];
    }
    return { ...graph, inputLevels };
}

export default function ReverbByEar({ back }) {
    // ---- the set ----
    const [code, setCode] = useState(null);
    const [setNo, setSetNo] = useState(1);
    const [idx, setIdx] = useState(0);
    const [answers, setAnswers] = useState(blankAnswers);
    const [revealed, setRevealed] = useState(blankFlags);
    const [finished, setFinished] = useState(false);
    const rounds = useMemo(() => (code ? drawSet(code, setNo) : null), [code, setNo]);

    // The code comes off the URL, or a fresh one is made and written there so
    // a refresh keeps the same rounds. Read after mount: the page is a static
    // export and the server never sees the query.
    useEffect(() => {
        const q = new URLSearchParams(window.location.search);
        const given = normaliseCode(q.get('set'));
        const n = Math.max(1, Math.min(99, parseInt(q.get('n') || '1', 10) || 1));
        // One read of the URL on mount; a hydrated page cannot know it sooner.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setCode(given || randomCode());
        setSetNo(n);
    }, []);
    useEffect(() => {
        if (!code) return;
        const q = new URLSearchParams(window.location.search);
        q.set('set', code);
        if (setNo > 1) q.set('n', String(setNo)); else q.delete('n');
        const next = `${window.location.pathname}?${q.toString()}`;
        if (next !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(null, '', next);
    }, [code, setNo]);

    // ---- sound: the bench's own graph, plus dry L/R input analysers ----
    const onSchedule = useCallback(({ bar, barStart, playBuffer }) => {
        if (bar % SOURCES.vocal.bars !== 0) return;
        playBuffer('vocal', barStart, { gain: SOURCE_TRIM.vocal });
    }, []);
    const audio = useBenchAudio({ files: FILES, bpm: BPM, beatsPerBar: BEATS_PER_BAR, onSchedule, buildGraph: buildEarGraph });
    const { nodesRef, playing, begin, start, stop, restart } = audio;
    const [nowId, setNowId] = useState(null);
    const [dryOn, setDryOn] = useState(false);
    const impCache = useRef(new Map());

    const sound = useCallback(async (id, s, { dry = false } = {}) => {
        const ctx = await begin();
        const nodes = nodesRef.current;
        const graph = nodes?.graph;
        if (!ctx || !graph) return;
        glide(nodes.level.gain, LEVEL, ctx);
        const key = `${s.type}|${s.time}|${s.damping}|${ctx.sampleRate}`;
        let imp = impCache.current.get(key);
        if (!imp) {
            imp = impulse({ type: s.type, time: s.time, damping: s.damping, stereo: s.stereo }, ctx.sampleRate);
            impCache.current.set(key, imp);
        }
        const buf = ctx.createBuffer(2, imp.left.length, imp.sampleRate);
        buf.copyToChannel(imp.left, 0);
        buf.copyToChannel(imp.right, 1);
        graph.setBuffer(buf);
        graph.set(s);
        graph.holdDry(dry);
        setDryOn(dry);
        if (playing) restart(); else await start();
        setNowId(id);
    }, [begin, nodesRef, playing, restart, start]);

    const silence = useCallback(() => {
        stop();
        setNowId(null);
        setDryOn(false);
    }, [stop]);

    const toggleRung = (rung) => {
        if (playing && nowId === rung.id) { silence(); return; }
        sound(rung.id, soundState(rung));
    };

    const round = rounds ? rounds[idx] : null;
    const roundId = `round-${setNo}-${idx}`;
    const roundPlaying = playing && nowId === roundId;
    const toggleRound = () => {
        if (!round) return;
        if (roundPlaying) { silence(); return; }
        sound(roundId, soundState(round));
    };
    const toggleDry = () => {
        if (!round) return;
        if (!roundPlaying) { sound(roundId, soundState(round), { dry: true }); return; }
        const next = !dryOn;
        nodesRef.current?.graph?.holdDry(next);
        setDryOn(next);
    };

    // ---- answering ----
    const answer = answers[idx];
    const isRevealed = revealed[idx];
    const setAnswer = (patch) => {
        if (isRevealed) return;
        setAnswers((all) => all.map((a, i) => (i === idx ? { ...a, ...patch } : a)));
    };
    const reveal = () => setRevealed((all) => all.map((r, i) => (i === idx ? true : r)));
    const nextRound = () => {
        if (roundPlaying) silence();
        if (idx < ROUNDS_PER_SET - 1) setIdx(idx + 1);
        else setFinished(true);
    };
    const nextSet = () => {
        if (playing) silence();
        setSetNo((n) => n + 1);
        setIdx(0);
        setAnswers(blankAnswers());
        setRevealed(blankFlags());
        setFinished(false);
    };

    const marks = round && isRevealed ? markRound(answer, round) : null;
    const scoreSoFar = rounds
        ? rounds.reduce((s, r, i) => (revealed[i] ? s + markRound(answers[i], r).total : s), 0)
        : 0;
    const revealedCount = revealed.filter(Boolean).length;
    const lean = finished && rounds ? leanOf(rounds, answers) : null;

    // An untouched slider sits mid-way and reads "not set". A tap on it with
    // no move still sets it (pointer up or a key), so 50% can be an answer.
    const timeValue = answer.time ?? Math.round(((ANSWER_TIME.min + ANSWER_TIME.max) / 2) * 10) / 10;
    const wetValue = answer.wet ?? 50;
    const fill = (v, r) => `${((v - r.min) / (r.max - r.min)) * 100}%`;
    const shareHref = code ? `/reverb-by-ear?set=${code}${setNo > 1 ? `&n=${setNo}` : ''}` : '/reverb-by-ear';

    return (
        <div className={`${bench.scope} ${benchSans.variable} ${benchSerif.variable} ${styles.scope}`}>
            <div className={styles.page}>
                <header className={styles.head}>
                    {back ? <a className={bench.back} href={back.href}>{back.label}</a> : null}
                    <span className={bench.code}>{topicLabel('reverb')}</span>
                    <h1 className={bench.title}>Reverb by ear</h1>
                    <Link className={styles.benchLink} href="/reverb-bench">Open the bench</Link>
                </header>

                <div className={styles.intro}>
                    <p className={styles.lede}>
                        A listening question: a pop vocal, with its reverb set out in a table: Type, Reverb time (s), Wet level %. Do five blind rounds, and I will show you which way you lean. Tune your ear on the ladders below whenever you want a reference.
                    </p>
                    <p className={styles.setLine} data-set-code={code || undefined}>
                        Class code <b>{code || '....'}</b>{setNo > 1 ? ` (set ${setNo})` : ''}: everyone who opens{' '}
                        <a href={shareHref}>this link</a> hears the same five rounds.
                    </p>
                </div>

                {/* ---- the blind round: reverb device stage + answer rows ---- */}
                {rounds && !finished ? (
                    <section className={styles.roundSection} aria-labelledby="round-h">
                        <div className={styles.roundHead}>
                            <h2 id="round-h" className={styles.h2}>Blind round {idx + 1} of {ROUNDS_PER_SET}</h2>
                            <ol className={styles.dots} aria-label="Rounds">
                                {rounds.map((r, i) => (
                                    <li key={r.n} data-state={i === idx ? 'now' : revealed[i] ? 'done' : 'todo'} aria-current={i === idx ? 'step' : undefined}>
                                        <span className={styles.srOnly}>Round {i + 1}{revealed[i] ? ', revealed' : ''}</span>
                                    </li>
                                ))}
                            </ol>
                        </div>

                        <div className={styles.stage}>
                            <ReverbDeviceStage
                                truth={isRevealed ? round : null}
                                answer={isRevealed ? answer : EMPTY_ANSWER}
                                marks={isRevealed ? marks : null}
                                roundPlaying={roundPlaying}
                                dryOn={dryOn}
                                nodesRef={nodesRef}
                            />
                            <div className={styles.stageTransport}>
                                <button
                                    type="button"
                                    className={`${bench.play} ${styles.stagePlay}`}
                                    aria-pressed={roundPlaying}
                                    aria-label={roundPlaying ? 'Stop the round' : 'Play the round'}
                                    onClick={toggleRound}
                                >
                                    {roundPlaying ? (
                                        <svg width="14" height="14" viewBox="0 0 12 12" aria-hidden="true"><rect width="12" height="12" rx="1.5" fill="currentColor" /></svg>
                                    ) : (
                                        <svg width="16" height="16" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 1.2v9.6L11 6z" fill="currentColor" /></svg>
                                    )}
                                </button>
                                <button
                                    type="button"
                                    className={`${bench.hold} ${styles.stageHold}`}
                                    data-held={roundPlaying && dryOn}
                                    aria-pressed={roundPlaying && dryOn}
                                    onClick={toggleDry}
                                >
                                    {roundPlaying && dryOn ? 'Dry: on' : 'Dry: off'}
                                </button>
                            </div>
                        </div>

                        <p className={styles.note}>Play it as often as you like. Dry takes the reverb off, so you can hear what it adds.</p>

                        <div className={styles.table} role="table" aria-label="Your answer">
                            <div className={styles.tr} role="row" data-head>
                                <span role="columnheader" />
                                <span role="columnheader" className={bench.eyebrow}>Your answer</span>
                                {isRevealed ? <span role="columnheader" className={bench.eyebrow}>The answer</span> : null}
                                {isRevealed ? <span role="columnheader" className={bench.eyebrow}>Score</span> : null}
                            </div>

                            <div className={styles.tr} role="row" data-revealed={isRevealed || undefined}>
                                <span role="rowheader" className={styles.th}>Type</span>
                                <span role="cell" className={styles.td}>
                                    <span className={styles.typeBtns} role="group" aria-label="Type">
                                        {ROUND_TYPES.map((t) => (
                                            <button key={t} type="button" className={`${bench.chip} ${styles.typeBtn}`} aria-pressed={answer.type === t} disabled={isRevealed} onClick={() => setAnswer({ type: t })}>
                                                {TYPE_LABEL[t]}
                                            </button>
                                        ))}
                                    </span>
                                </span>
                                {isRevealed ? <Truth text={TYPE_LABEL[round.type]} /> : null}
                                {isRevealed ? <Mark ok={marks.type} why={answer.type == null ? 'not set' : marks.type ? 'matches' : 'a different type'} /> : null}
                            </div>

                            <div className={styles.tr} role="row" data-revealed={isRevealed || undefined}>
                                <span role="rowheader" className={styles.th}>Reverb time (s)</span>
                                <span role="cell" className={styles.td}>
                                    <span className={styles.slider}>
                                        <input
                                            type="range"
                                            className={bench.range}
                                            min={ANSWER_TIME.min}
                                            max={ANSWER_TIME.max}
                                            step={ANSWER_TIME.step}
                                            value={timeValue}
                                            data-unset={answer.time == null || undefined}
                                            disabled={isRevealed}
                                            style={{ '--fill': answer.time == null ? '0%' : fill(timeValue, ANSWER_TIME) }}
                                            onChange={(e) => setAnswer({ time: Math.round(Number(e.target.value) * 10) / 10 })}
                                            onPointerUp={(e) => { if (answer.time == null) setAnswer({ time: Math.round(Number(e.currentTarget.value) * 10) / 10 }); }}
                                            onKeyUp={(e) => { if (answer.time == null) setAnswer({ time: Math.round(Number(e.currentTarget.value) * 10) / 10 }); }}
                                            aria-label="Reverb time in seconds"
                                            aria-valuetext={answer.time == null ? 'not set' : `${answer.time.toFixed(1)} seconds`}
                                        />
                                        <span className={bench.value} data-unset={answer.time == null || undefined}>{answer.time == null ? 'not set' : <>{answer.time.toFixed(1)}<small>s</small></>}</span>
                                    </span>
                                </span>
                                {isRevealed ? <Truth text={`${round.time.toFixed(1)} s`} /> : null}
                                {isRevealed ? <Mark ok={marks.time} why={answer.time == null ? 'not set' : marks.time ? `within ${TIME_TOL} s` : `out by ${Math.abs(answer.time - round.time).toFixed(1)} s`} /> : null}
                            </div>

                            <div className={styles.tr} role="row" data-revealed={isRevealed || undefined}>
                                <span role="rowheader" className={styles.th}>Wet level %</span>
                                <span role="cell" className={styles.td}>
                                    <span className={styles.slider}>
                                        <input
                                            type="range"
                                            className={bench.range}
                                            min={ANSWER_WET.min}
                                            max={ANSWER_WET.max}
                                            step={ANSWER_WET.step}
                                            value={wetValue}
                                            data-unset={answer.wet == null || undefined}
                                            disabled={isRevealed}
                                            style={{ '--fill': answer.wet == null ? '0%' : fill(wetValue, ANSWER_WET) }}
                                            onChange={(e) => setAnswer({ wet: Math.round(Number(e.target.value)) })}
                                            onPointerUp={(e) => { if (answer.wet == null) setAnswer({ wet: Math.round(Number(e.currentTarget.value)) }); }}
                                            onKeyUp={(e) => { if (answer.wet == null) setAnswer({ wet: Math.round(Number(e.currentTarget.value)) }); }}
                                            aria-label="Wet level in per cent"
                                            aria-valuetext={answer.wet == null ? 'not set' : `${answer.wet} per cent`}
                                        />
                                        <span className={bench.value} data-unset={answer.wet == null || undefined}>{answer.wet == null ? 'not set' : <>{answer.wet}<small>%</small></>}</span>
                                    </span>
                                </span>
                                {isRevealed ? <Truth text={pct(round.wet)} /> : null}
                                {isRevealed ? <Mark ok={marks.wet} why={answer.wet == null ? 'not set' : marks.wet ? `within ${WET_TOL} points` : `out by ${Math.abs(answer.wet - round.wet)} points`} /> : null}
                            </div>
                        </div>

                        <div className={styles.actions}>
                            {!isRevealed ? (
                                <button type="button" className={styles.primary} onClick={reveal}>Reveal</button>
                            ) : (
                                <>
                                    <span className={styles.roundScore}><b>{marks.total}</b> of 3 this round</span>
                                    <button type="button" className={styles.primary} onClick={nextRound}>
                                        {idx < ROUNDS_PER_SET - 1 ? 'Next round' : 'See my lean'}
                                    </button>
                                </>
                            )}
                            <span className={styles.running}>{revealedCount ? `${scoreSoFar} of ${revealedCount * 3} so far` : 'Type must match. Time counts within 0.5 s. Wet counts within 10 points.'}</span>
                        </div>
                    </section>
                ) : null}

                {/* ---- the lean, after five rounds ---- */}
                {finished && lean ? (
                    <section className={styles.leanSection} aria-labelledby="lean-h" data-lean>
                        <h2 id="lean-h" className={styles.h2}>Which way you lean</h2>
                        <p className={styles.score}><b>{lean.score}</b> out of {lean.outOf}</p>
                        <div className={styles.leanLines}>
                            {leanSentences(lean).map((l) => <p key={l}>{l}</p>)}
                        </div>
                        <p className={styles.thumb}><span className={bench.eyebrow}>Rule of thumb</span>{RULE_OF_THUMB}</p>
                        <table className={styles.recap}>
                            <thead>
                                <tr><th>Round</th><th>The answer</th><th>Yours</th><th>Score</th></tr>
                            </thead>
                            <tbody>
                                {rounds.map((r, i) => {
                                    const a = answers[i];
                                    return (
                                        <tr key={r.n}>
                                            <td>{r.n}</td>
                                            <td>{TYPE_LABEL[r.type]}, {r.time.toFixed(1)} s, {pct(r.wet)}</td>
                                            <td>{a.type ? TYPE_LABEL[a.type] : 'type not set'}, {a.time == null ? 'time not set' : `${a.time.toFixed(1)} s`}, {a.wet == null ? 'wet not set' : pct(a.wet)}</td>
                                            <td>{markRound(a, r).total} of 3</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                        <div className={styles.actions}>
                            <button type="button" className={styles.primary} onClick={nextSet}>Next set</button>
                            <span className={styles.running}>The next set is the same for everyone on code {code}.</span>
                        </div>
                    </section>
                ) : null}

                {/* ---- tune your ear: plain section below the round ---- */}
                <section className={styles.laddersSection} aria-labelledby="ladders-h">
                    <h2 id="ladders-h" className={styles.h2}>Tune your ear</h2>
                    <p className={styles.note}>The same vocal every time. Listen for the size of the space, then for how long the tail hangs after each phrase, then for how loud it sits behind the voice.</p>
                    <div className={styles.ladderGrid}>
                        <Ladder
                            label="Reverb type"
                            sub="each at its usual length, 20% wet"
                            rungs={TYPE_LADDER}
                            text={(r) => `${TYPE_LABEL[r.type]}, ${secs(r.time)}`}
                            nowId={playing ? nowId : null}
                            onPress={toggleRung}
                        />
                        <Ladder
                            label="Reverb time"
                            sub="hall, 20% wet"
                            rungs={TIME_LADDER}
                            text={(r) => secs(r.time)}
                            nowId={playing ? nowId : null}
                            onPress={toggleRung}
                        />
                        <Ladder
                            label="Wet level"
                            sub="hall, 2 s"
                            rungs={WET_LADDER}
                            text={(r) => pct(r.wet)}
                            nowId={playing ? nowId : null}
                            onPress={toggleRung}
                        />
                        <Ladder
                            label="Dry"
                            sub="no reverb at all"
                            rungs={[DRY_RUNG]}
                            text={() => 'Dry vocal'}
                            nowId={playing ? nowId : null}
                            onPress={toggleRung}
                        />
                    </div>
                    <p className={styles.note}>Press a lit button again to stop it.</p>
                </section>

                <footer className={styles.foot}><Legal /></footer>
            </div>
        </div>
    );
}

function Ladder({ label, sub, rungs, text, nowId, onPress }) {
    return (
        <div className={styles.ladder}>
            <div className={styles.ladderHead}>
                <span className={bench.eyebrow}>{label}</span>
                <span className={styles.ladderSub}>{sub}</span>
            </div>
            <div className={styles.rungs} role="group" aria-label={label}>
                {rungs.map((r) => (
                    <button key={r.id} type="button" className={styles.rung} aria-pressed={nowId === r.id} onClick={() => onPress(r)}>
                        <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden="true">
                            {nowId === r.id ? <rect width="12" height="12" rx="1.5" fill="currentColor" /> : <path d="M2 1.2v9.6L11 6z" fill="currentColor" />}
                        </svg>
                        {text(r)}
                    </button>
                ))}
            </div>
        </div>
    );
}

const Truth = ({ text }) => <span role="cell" className={styles.truth}>{text}</span>;
const Mark = ({ ok, why }) => (
    <span role="cell" className={styles.mark} data-ok={ok}>
        <b>{ok ? 1 : 0}</b>
        <span>{why}</span>
    </span>
);

function fitText(g, text, maxW) {
    if (g.measureText(text).width <= maxW) return text;
    let out = text;
    while (out.length > 1 && g.measureText(`${out}...`).width > maxW) out = out.slice(0, -1);
    return `${out}...`;
}

function drawVBar(g, x, y, bw, bh, fill, colour, peakColour) {
    g.fillStyle = 'rgba(0, 0, 0, 0.38)';
    g.beginPath();
    g.roundRect(x, y, bw, bh, 2);
    g.fill();
    const fh = Math.round(bh * fill);
    if (fh > 0) {
        g.fillStyle = colour;
        g.fillRect(x, y + bh - fh, bw, fh);
        if (fill > 0.82) {
            const topH = Math.round(bh * (fill - 0.82));
            g.fillStyle = peakColour;
            g.fillRect(x, y + bh - fh, bw, topH);
        }
    }
    // Live-style meter segments
    g.strokeStyle = 'rgba(23, 23, 43, 0.6)';
    g.lineWidth = 1;
    for (let sy = y + 6; sy < y + bh; sy += 6) {
        g.beginPath();
        g.moveTo(x, sy + 0.5);
        g.lineTo(x + bw, sy + 0.5);
        g.stroke();
    }
}

function drawMarkIcon(g, cx, cy, ok, col) {
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.lineWidth = 1.8;
    if (ok) {
        g.strokeStyle = col.tail;
        g.beginPath();
        g.moveTo(cx - 4.2, cy + 0.4);
        g.lineTo(cx - 1.2, cy + 3.4);
        g.lineTo(cx + 4.8, cy - 3.2);
        g.stroke();
    } else {
        g.strokeStyle = col.gold;
        g.beginPath();
        g.moveTo(cx - 3.4, cy - 3.4);
        g.lineTo(cx + 3.4, cy + 3.4);
        g.moveTo(cx + 3.4, cy - 3.4);
        g.lineTo(cx - 3.4, cy + 3.4);
        g.stroke();
    }
    g.restore();
}

// ---- the stage: a reverb device in Live's style ----
// Blind rule: `truth` and `marks` are null until Reveal is pressed, so nothing
// about the round's settings enters this component, its canvas or its aria-label
// before Reveal.
function ReverbDeviceStage({ truth, answer, marks, roundPlaying, dryOn, nodesRef }) {
    const canvasRef = useRef(null);
    const playingRef = useRef(roundPlaying);
    const dryOnRef = useRef(dryOn);
    useEffect(() => { playingRef.current = roundPlaying; dryOnRef.current = dryOn; }, [roundPlaying, dryOn]);
    const smoothRef = useRef({ l: 0, r: 0 });

    const truthState = useMemo(() => (truth ? soundState(truth) : null), [truth]);
    const imp = useMemo(
        () => (truthState ? impulse({ type: truthState.type, time: truthState.time, damping: truthState.damping, stereo: 'stereo' }, MODEL_RATE) : null),
        [truthState],
    );
    const mine = truth && answer.type && answer.time != null && answer.wet != null
        ? soundState({ type: answer.type, time: Math.max(0.2, answer.time), wet: answer.wet })
        : null;
    const mineKey = mine ? `${mine.type}|${mine.time}|${mine.wet}` : '';
    const marksKey = marks ? `${marks.type}|${marks.time}|${marks.wet}` : '';

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return undefined;
        const css = getComputedStyle(canvas.parentElement);
        const v = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
        const col = {
            dry: v('--hit', '#f6f3ec'),
            tail: v('--gen-1', '#7fb39b'),
            gold: v('--gold-bright', '#f0d48a'),
            ink: 'rgba(255, 255, 255, 0.72)',
            faint: 'rgba(255, 255, 255, 0.42)',
            grid: 'rgba(255, 255, 255, 0.08)',
            gridStrong: 'rgba(255, 255, 255, 0.22)',
            border: 'rgba(255, 255, 255, 0.14)',
            white: '#ffffff',
        };
        const face = v('--sans', 'sans-serif');
        const meterOf = (amp) => (amp < 1e-4 ? 0 : Math.max(0, Math.min(1, (dbOfAmp(amp) + 54) / 54)));

        let raf = 0;
        let alive = true;

        function drawDecayScreen(g, scr, compact, narrow) {
            g.fillStyle = 'rgba(10, 11, 22, 0.78)';
            g.beginPath();
            g.roundRect(scr.x, scr.y, scr.w, scr.h, 6);
            g.fill();
            g.strokeStyle = col.border;
            g.lineWidth = 1;
            g.stroke();

            const padL = narrow ? 36 : 44;
            const padR = narrow ? 12 : 16;
            const padT = compact ? 14 : 20;
            const padB = compact ? 20 : 24;
            const box = { x0: scr.x + padL, y0: scr.y + padT, x1: scr.x + scr.w - padR, y1: scr.y + scr.h - padB };
            if (box.x1 - box.x0 < 40 || box.y1 - box.y0 < 36) return;

            const xOf = (ts) => box.x0 + (Math.max(0, Math.min(STAGE_TIME_MAX, ts)) / STAGE_TIME_MAX) * (box.x1 - box.x0);
            const yOf = (db) => box.y1 - ((Math.max(DB_FLOOR, Math.min(0, db)) - DB_FLOOR) / (0 - DB_FLOOR)) * (box.y1 - box.y0);
            const smallFont = `${narrow ? 9.5 : 10}px ${face}`;

            // Faint vertical time grid + labels to 4 s
            g.font = smallFont;
            g.textAlign = 'center';
            for (let ts = 0; ts <= STAGE_TIME_MAX; ts += 1) {
                const x = Math.round(xOf(ts)) + 0.5;
                if (ts > 0 && ts < STAGE_TIME_MAX) {
                    g.strokeStyle = 'rgba(255, 255, 255, 0.05)';
                    g.lineWidth = 1;
                    g.beginPath();
                    g.moveTo(x, box.y0);
                    g.lineTo(x, box.y1);
                    g.stroke();
                }
                g.fillStyle = col.faint;
                g.fillText(ts === 0 ? '0' : `${ts} s`, x, box.y1 + (compact ? 13 : 15));
            }

            // Faint dB grid: 0, -24, -60 dB
            g.textAlign = 'right';
            for (const db of [0, -24, DB_RT60]) {
                const y = Math.round(yOf(db)) + 0.5;
                const named = db === DB_RT60;
                g.strokeStyle = named ? col.gridStrong : col.grid;
                g.lineWidth = 1;
                g.setLineDash(named ? [4, 4] : []);
                g.beginPath();
                g.moveTo(box.x0, y);
                g.lineTo(box.x1, y);
                g.stroke();
                g.setLineDash([]);
                g.fillStyle = named ? col.ink : col.faint;
                g.fillText(named ? (narrow ? '-60' : '-60 dB') : `${db}`, box.x0 - 6, y + 3.5);
            }

            // Blind: grid and a quiet centred '?' only
            if (!truth || !truthState || !imp) {
                g.fillStyle = 'rgba(255, 255, 255, 0.28)';
                g.font = `600 ${compact ? 20 : 24}px ${face}`;
                g.textAlign = 'center';
                g.fillText('?', (box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2 + 7);
                return;
            }

            // Revealed: true tail solid in reverb colour + student's guess dashed in ink colour
            const t = tailShape(graphState(truthState), box, imp, STAGE_TIME_MAX);
            g.save();
            g.beginPath();
            g.rect(box.x0 - 4, box.y0 - 4, box.x1 - box.x0 + 6, box.y1 - box.y0 + 5);
            g.clip();

            // Reflection bars
            g.strokeStyle = col.tail;
            g.lineWidth = 1;
            g.globalAlpha = 0.55;
            g.beginPath();
            for (const [bx, by] of t.bars) {
                if (bx >= box.x1 - 0.5) continue;
                const x = Math.round(bx) + 0.5;
                g.moveTo(x, t.baseY);
                g.lineTo(x, by);
            }
            g.stroke();
            g.globalAlpha = 1;

            // Real tail envelope, solid
            g.strokeStyle = col.tail;
            g.lineWidth = 2;
            g.beginPath();
            let started = false;
            for (let i = 0; i < t.points.length; i += 1) {
                const [px, py] = t.points[i];
                if (px > box.x1) break;
                if (!started) { g.moveTo(px, py); started = true; } else g.lineTo(px, py);
                if (px >= box.x1 - 0.01) break;
            }
            g.stroke();

            // First reflections
            g.strokeStyle = col.gold;
            g.lineWidth = 1.4;
            for (const tap of t.taps) {
                if (tap.x >= box.x1 - 0.5) continue;
                const tx = Math.round(tap.x) + 0.5;
                g.beginPath();
                g.moveTo(tx, t.baseY);
                g.lineTo(tx, tap.y);
                g.stroke();
            }

            // Dry impulse at 0 s
            g.fillStyle = col.dry;
            g.fillRect(t.dryX - 2, t.dryY, 4, t.baseY - t.dryY);

            // Student's guess, dashed in the ink colour
            if (mine) {
                const m = tailShape(graphState(mine), box, null, STAGE_TIME_MAX);
                g.strokeStyle = col.dry;
                g.lineWidth = 1.8;
                g.globalAlpha = 0.92;
                g.setLineDash([6, 4]);
                g.beginPath();
                let mStarted = false;
                for (let i = 0; i < m.points.length; i += 1) {
                    const [px, py] = m.points[i];
                    if (px > box.x1) break;
                    if (!mStarted) { g.moveTo(px, py); mStarted = true; } else g.lineTo(px, py);
                    if (px >= box.x1 - 0.01) break;
                }
                g.stroke();
                g.setLineDash([]);
                g.globalAlpha = 1;
            }
            g.restore();

            // Quiet legend top-right inside screen (revealed only)
            const legY = box.y0 + 8;
            let lx = box.x1 - 4;
            g.font = smallFont;
            g.textAlign = 'right';
            if (mine) {
                g.fillStyle = col.ink;
                g.fillText('yours', lx, legY + 3);
                const yw = g.measureText('yours').width;
                lx -= yw + 5;
                g.strokeStyle = col.dry;
                g.lineWidth = 1.6;
                g.setLineDash([4, 3]);
                g.beginPath();
                g.moveTo(lx - 14, legY);
                g.lineTo(lx, legY);
                g.stroke();
                g.setLineDash([]);
                lx -= 24;
            }
            g.fillStyle = col.ink;
            g.fillText('answer', lx, legY + 3);
            const aw = g.measureText('answer').width;
            lx -= aw + 5;
            g.strokeStyle = col.tail;
            g.lineWidth = 2;
            g.beginPath();
            g.moveTo(lx - 14, legY);
            g.lineTo(lx, legY);
            g.stroke();
            g.fillStyle = col.faint;
            g.fillText(mine ? 'both tails drawn from 0 dB' : 'tail drawn from 0 dB', box.x1 - 4, legY + 18);
        }

        function drawReadoutCell(g, rect, item, compact, narrow) {
            g.fillStyle = 'rgba(10, 11, 22, 0.56)';
            g.beginPath();
            g.roundRect(rect.x, rect.y, rect.w, rect.h, 5);
            g.fill();
            g.strokeStyle = col.border;
            g.lineWidth = 1;
            g.stroke();

            const px = narrow ? 8 : 11;
            g.font = `500 ${narrow ? 10 : 10.5}px ${face}`;
            g.fillStyle = col.faint;
            g.textAlign = 'left';
            g.fillText(item.label, rect.x + px, rect.y + (compact ? 14 : 16));

            if (!truth || !marks) {
                g.fillStyle = 'rgba(255, 255, 255, 0.42)';
                g.font = `600 ${compact ? 16 : narrow ? 17 : 20}px ${face}`;
                g.textAlign = 'left';
                g.fillText('?', rect.x + px, rect.y + (compact ? 37 : 43));
                return;
            }

            drawMarkIcon(g, rect.x + rect.w - px - 5, rect.y + (compact ? 12 : 14), item.ok, col);

            if (compact && !narrow) {
                // Short desktop stage (~49 px cell): value left, student guess right on row 2
                g.fillStyle = col.white;
                g.font = `600 16px ${face}`;
                g.textAlign = 'left';
                g.fillText(item.value, rect.x + px, rect.y + 37);
                const valW = g.measureText(item.value).width;
                const maxYouW = Math.max(24, rect.w - px * 2 - valW - 10);
                g.fillStyle = item.ok ? col.tail : col.ink;
                g.font = `500 11px ${face}`;
                g.textAlign = 'right';
                g.fillText(fitText(g, item.you, maxYouW), rect.x + rect.w - px, rect.y + 36);
                return;
            }

            g.fillStyle = col.white;
            g.font = `600 ${narrow ? 16 : 19}px ${face}`;
            g.textAlign = 'left';
            g.fillText(item.value, rect.x + px, rect.y + (narrow ? 39 : 41));

            g.fillStyle = item.ok ? col.tail : col.ink;
            g.font = `500 ${narrow ? 10.5 : 11.5}px ${face}`;
            g.textAlign = 'left';
            g.fillText(fitText(g, item.you, rect.w - px * 2), rect.x + px, rect.y + (narrow ? 58 : 60));
        }

        function drawFrame() {
            const g = canvas.getContext('2d');
            const dpr = window.devicePixelRatio || 1;
            const w = canvas.clientWidth;
            const h = canvas.clientHeight;
            if (!w || !h) return;
            if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
                canvas.width = Math.round(w * dpr);
                canvas.height = Math.round(h * dpr);
            }
            g.setTransform(dpr, 0, 0, dpr, 0, 0);
            g.clearRect(0, 0, w, h);

            // Read live dry L/R levels from the input analysers while the blind round plays
            const graph = nodesRef.current?.graph;
            const [rawL, rawR] = playingRef.current && graph?.inputLevels ? graph.inputLevels() : [0, 0];
            const sm = smoothRef.current;
            if (playingRef.current) {
                sm.l = rawL > sm.l ? sm.l + (rawL - sm.l) * 0.65 : sm.l * 0.86;
                sm.r = rawR > sm.r ? sm.r + (rawR - sm.r) * 0.65 : sm.r * 0.86;
            } else {
                sm.l *= 0.8;
                sm.r *= 0.8;
                if (sm.l < 1e-4) sm.l = 0;
                if (sm.r < 1e-4) sm.r = 0;
            }
            const smoothL = sm.l;
            const smoothR = sm.r;

            const narrow = h >= 320 || w < 580;
            const compact = !narrow && h < 245;
            const pad = narrow || compact ? 8 : 10;
            const dx = narrow || compact ? 8 : 12;
            const dy = pad;
            const dw = w - dx * 2;
            const dh = h - dy * 2;
            const th = narrow || compact ? 28 : 32;

            // Live device housing
            g.fillStyle = 'rgba(255, 255, 255, 0.032)';
            g.beginPath();
            g.roundRect(dx, dy, dw, dh, 8);
            g.fill();
            g.strokeStyle = col.border;
            g.lineWidth = 1;
            g.stroke();

            // Live device title bar
            g.fillStyle = 'rgba(255, 255, 255, 0.055)';
            g.beginPath();
            g.roundRect(dx, dy, dw, th, [8, 8, 0, 0]);
            g.fill();
            g.strokeStyle = 'rgba(255, 255, 255, 0.1)';
            g.beginPath();
            g.moveTo(dx, dy + th + 0.5);
            g.lineTo(dx + dw, dy + th + 0.5);
            g.stroke();

            // Live's small round on/off activator light
            const ledX = dx + 17;
            const ledY = dy + th / 2;
            const bypassed = playingRef.current && dryOnRef.current;
            g.fillStyle = 'rgba(0, 0, 0, 0.45)';
            g.beginPath();
            g.arc(ledX, ledY, 7, 0, Math.PI * 2);
            g.fill();
            g.fillStyle = bypassed ? 'rgba(255, 255, 255, 0.2)' : col.gold;
            g.globalAlpha = bypassed ? 1 : playingRef.current ? 1 : 0.85;
            g.beginPath();
            g.arc(ledX, ledY, 4.6, 0, Math.PI * 2);
            g.fill();
            g.globalAlpha = 1;

            // Device title: Reverb
            g.fillStyle = col.white;
            g.font = `600 ${compact || narrow ? 12 : 13}px ${face}`;
            g.textAlign = 'left';
            g.fillText('Reverb', dx + 30, dy + th / 2 + 4.5);

            // Quiet status right side of title bar
            const statusText = bypassed ? 'Dry: reverb off' : playingRef.current ? 'Playing' : truth ? 'Revealed' : 'Blind';
            g.fillStyle = bypassed ? col.gold : playingRef.current ? col.tail : truth ? col.ink : col.faint;
            g.font = `500 11px ${face}`;
            g.textAlign = 'right';
            g.fillText(statusText, dx + dw - 12, dy + th / 2 + 4);

            const readoutItems = [
                {
                    label: 'Type',
                    value: truth ? TYPE_LABEL[truth.type] : '?',
                    you: answer.type ? `you: ${TYPE_LABEL[answer.type]}` : 'you: not set',
                    ok: Boolean(marks?.type),
                },
                {
                    label: 'Reverb time',
                    value: truth ? `${truth.time.toFixed(1)} s` : '?',
                    you: answer.time == null ? 'you: not set' : `you: ${answer.time.toFixed(1)} s`,
                    ok: Boolean(marks?.time),
                },
                {
                    label: 'Dry/Wet',
                    value: truth ? pct(truth.wet) : '?',
                    you: answer.wet == null ? 'you: not set' : `you: ${pct(answer.wet)}`,
                    ok: Boolean(marks?.wet),
                },
            ];

            const innerPad = narrow || compact ? 8 : 10;
            const bx = dx + innerPad;
            const by = dy + th + innerPad;
            const bw = dw - innerPad * 2;
            const bh = dy + dh - innerPad - by;

            if (!narrow) {
                // Desktop / short-screen layout: [Transport slot] [In L/R] [Decay display] [3 Readouts]
                const gap = compact ? 8 : 10;
                const transW = compact ? 92 : 96;
                const meterW = 48;
                const rightW = Math.min(260, Math.max(168, Math.round(bw * 0.24)));
                const screenX = bx + transW + gap + meterW + gap;
                const rightX = bx + bw - rightW;
                const screenW = rightX - gap - screenX;

                // Recessed slot under the DOM Play + Dry buttons
                g.fillStyle = 'rgba(0, 0, 0, 0.18)';
                g.beginPath();
                g.roundRect(bx, by, transW, bh, 6);
                g.fill();
                g.strokeStyle = col.grid;
                g.stroke();

                // Input meter strip (two thin vertical bars, L and R)
                const mx = bx + transW + gap;
                g.fillStyle = 'rgba(0, 0, 0, 0.18)';
                g.beginPath();
                g.roundRect(mx, by, meterW, bh, 6);
                g.fill();
                g.strokeStyle = col.grid;
                g.stroke();

                g.fillStyle = col.faint;
                g.font = `500 10px ${face}`;
                g.textAlign = 'center';
                g.fillText('In', mx + meterW / 2, by + (compact ? 13 : 15));

                const barW = 9;
                const barGap = 4;
                const barX = mx + Math.round((meterW - barW * 2 - barGap) / 2);
                const barY = by + (compact ? 19 : 22);
                const barH = Math.max(28, bh - (compact ? 35 : 40));
                drawVBar(g, barX, barY, barW, barH, meterOf(smoothL), col.dry, col.gold);
                drawVBar(g, barX + barW + barGap, barY, barW, barH, meterOf(smoothR), col.dry, col.gold);
                g.fillStyle = col.faint;
                g.font = `500 9.5px ${face}`;
                g.fillText('L', barX + barW / 2, barY + barH + 12);
                g.fillText('R', barX + barW + barGap + barW / 2, barY + barH + 12);

                // Centre decay display
                drawDecayScreen(g, { x: screenX, y: by, w: screenW, h: bh }, compact, false);

                // Right: three Live-style readouts stacked
                const cGap = compact ? 6 : 8;
                const cellH = (bh - cGap * 2) / 3;
                readoutItems.forEach((item, i) => {
                    drawReadoutCell(g, { x: rightX, y: by + i * (cellH + cGap), w: rightW, h: cellH }, item, compact, false);
                });
            } else {
                // Phone (390 px) stacked layout:
                // Row 1: Transport slot (DOM Play + Dry)
                // Row 2: Vertical L/R input meter (left) + Decay display (right)
                // Row 3: Three readouts side by side
                const rGap = 8;
                const row1H = 58;
                const row3H = 72;
                const row2H = Math.max(100, bh - row1H - row3H - rGap * 2);
                const r1Y = by;
                const r2Y = r1Y + row1H + rGap;
                const r3Y = r2Y + row2H + rGap;

                // Row 1 recessed slot behind Play + Dry buttons
                g.fillStyle = 'rgba(0, 0, 0, 0.18)';
                g.beginPath();
                g.roundRect(bx, r1Y, bw, row1H, 6);
                g.fill();
                g.strokeStyle = col.grid;
                g.stroke();

                // Row 2 left: vertical L/R input meter
                const meterW = 38;
                g.fillStyle = 'rgba(0, 0, 0, 0.18)';
                g.beginPath();
                g.roundRect(bx, r2Y, meterW, row2H, 6);
                g.fill();
                g.strokeStyle = col.grid;
                g.stroke();

                g.fillStyle = col.faint;
                g.font = `500 9.5px ${face}`;
                g.textAlign = 'center';
                g.fillText('In', bx + meterW / 2, r2Y + 13);

                const barW = 7;
                const barGap = 4;
                const barX = bx + Math.round((meterW - barW * 2 - barGap) / 2);
                const barY = r2Y + 19;
                const barH = Math.max(24, row2H - 35);
                drawVBar(g, barX, barY, barW, barH, meterOf(smoothL), col.dry, col.gold);
                drawVBar(g, barX + barW + barGap, barY, barW, barH, meterOf(smoothR), col.dry, col.gold);
                g.fillStyle = col.faint;
                g.font = `500 9px ${face}`;
                g.fillText('L', barX + barW / 2, barY + barH + 11);
                g.fillText('R', barX + barW + barGap + barW / 2, barY + barH + 11);

                // Row 2 right: Decay display
                const scrX = bx + meterW + 8;
                drawDecayScreen(g, { x: scrX, y: r2Y, w: bw - meterW - 8, h: row2H }, true, true);

                // Row 3: three readouts side by side
                const cGap = 6;
                const cellW = (bw - cGap * 2) / 3;
                readoutItems.forEach((item, i) => {
                    drawReadoutCell(g, { x: bx + i * (cellW + cGap), y: r3Y, w: cellW, h: row3H }, item, false, true);
                });
            }
        }

        function tick() {
            if (!alive) return;
            drawFrame();
            if (playingRef.current || smoothRef.current.l > 0 || smoothRef.current.r > 0) {
                raf = requestAnimationFrame(tick);
            } else {
                raf = 0;
            }
        }

        function kick() {
            if (!alive) return;
            if (!raf) raf = requestAnimationFrame(tick);
        }

        kick();
        const ro = new ResizeObserver(kick);
        ro.observe(canvas);
        return () => {
            alive = false;
            if (raf) cancelAnimationFrame(raf);
            ro.disconnect();
        };
    }, [imp, truthState, truth, mineKey, marksKey, roundPlaying, dryOn, nodesRef]); // eslint-disable-line react-hooks/exhaustive-deps

    const ariaLabel = truth
        ? `Reverb device revealed: ${TYPE_LABEL[truth.type]}, ${secs(truth.time)}, ${pct(truth.wet)} wet${mine ? ', with your answer dashed over it' : ''}`
        : 'A reverb device: the settings stay hidden until you press Reveal';

    return <canvas ref={canvasRef} role="img" aria-label={ariaLabel} />;
}
