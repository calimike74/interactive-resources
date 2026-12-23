'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import BenchFrame from '@/components/bench/BenchFrame';
import { Dial, Fader, Chips, Why, MoreButton } from '@/components/bench/controls';
import { PlayColumn, Presets, Legal, ExamCallout, useBenchMode, useBenchDepth, DEPTHS } from '@/components/bench/BenchBits';
import { useBenchAudio, glide } from '@/components/bench/useBenchAudio';
import styles from '@/components/bench/bench.module.css';
import { memberTopicHref, useStudioArrival } from '@/lib/studio-return';
import { DEPTH_LINES, DEPTH_TEACH, judge, open as openMachine, hearingLine, nextMove } from '@/lib/bench/balance-depth';
import {
    STEM_IDS,
    STEMS,
    SONGS,
    BAND_EDGES,
    EAR_DB,
    DEFAULT_STATE,
    PRESETS,
    FADER_MIN,
    FADER_MAX,
    FLOOR,
    TOL,
    applyPreset,
    setParam,
    setFader,
    setPan,
    setSend,
    referenceState,
    hierarchy,
    maskingExtra,
    maskingAdded,
    band,
    delta,
    bandLevels,
    stemLevel,
    bandWords,
    fmtDb,
    fmtPan,
    fmtSend,
    deltaWord,
} from '@/lib/bench/balance-model';
import { topicLabel } from '@/lib/naming';

// The Balance Desk (1.13), fifth bench to the Bench Standard. Five stems of
// one song arrive the way the exam supplies them: each file trimmed to a
// deliberately wrong level, every fader at unity. The trim is a hidden gain
// in the graph, so the faders say nothing and the ears have to. Hold the
// play column's button and every fader, pan and send swaps to the reference
// on the same beat. Three jobs (lib/bench/balance-depth.js): Core shows the
// mix as a plan, A-level judges it the way the paper does over the live
// spectrum, Extension opens the ladder of what the examiner did to each
// file. The dot in the stereo picture is the fader and the pan (law 20).

const CODE = topicLabel('balance-and-blend'); // the topic's one name, lib/naming.json
const TITLE = 'Balance Desk';
const SONG = SONGS.kites;
const FILES = SONG.files;
const LOOP_BPM = 240 / SONG.loopSec; // one scheduler bar is the whole loop
const FADER_SCALE = [12, 0, -10, -20, -40, -60];
// The field spans 22 dB, not 30 (14 Dec 2026): every part in every preset sits
// between about -21 and -5, so a wider field only made the drag steep.
const LV_FAR = -24; // ear-weighted dB at the back line (quieter parts)
const LV_NEAR = -2; // ear-weighted dB at the front line (louder parts, near the listener)
const ORIENTS = {
    core: 'Sideways is pan, nearer you is louder, a halo is reverb. Drag any dot to mix.',
    alevel: "Drag a dot: sideways is pan, nearer you is louder as you hear it. Below, each part's spectrum: shaded is masking.",
    extension: 'Stereo picture above; below, each file, its trim, your fader and what you hear.',
};
const MONO_OPTIONS = [{ id: 'stereo', label: 'Stereo' }, { id: 'mono', label: 'Mono' }];
// what the held reference plays: the released mix, still in Mono if Mono is on
const heldMix = (s) => ({ ...referenceState(s.song), mono: s.mono });
const dbToGain = (db) => (db <= FLOOR ? 0 : 10 ** (db / 20));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const snapFader = (db) => clamp(Math.round(db * 2) / 2, FADER_MIN, FADER_MAX);
const snapPan = (p) => clamp(Math.round(p * 20) / 20, -1, 1);

// ---- the graph ------------------------------------------------------------
// Five strips: source -> the examiner's trim -> fader -> pan -> the bus, with
// a post-fade send from every fader into one shared reverb. An analyser sits
// after each fader for the meters and the spectrum. Mono is a second path to
// the master whose input is forced to one channel.
function makeIR(ctx) {
    const sr = ctx.sampleRate;
    const n = Math.round(sr * 1.8);
    const buf = ctx.createBuffer(2, n, sr);
    let seed = 1234567; // the same room every time
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 4294967296) * 2 - 1; };
    for (let c = 0; c < 2; c += 1) {
        const d = buf.getChannelData(c);
        let lp = 0;
        for (let i = 0; i < n; i += 1) {
            const t = i / sr;
            const env = Math.exp((-t * 6.9) / 1.3); // about 1.3 s to -60 dB
            lp += 0.2 * (rnd() - lp); // the room's damping
            d[i] = lp * env * (i < 48 ? i / 48 : 1);
        }
    }
    return buf;
}

function buildDeskGraph(ctx, input, master, song) {
    const bus = ctx.createGain();
    const stereo = ctx.createGain();
    const mono = ctx.createGain();
    mono.channelCount = 1;
    mono.channelCountMode = 'explicit';
    mono.channelInterpretation = 'speakers';
    mono.gain.value = 0;
    const trim = ctx.createGain();
    trim.gain.value = 0.5; // five parts summed keep their headroom under the kit's limiter
    bus.connect(stereo);
    bus.connect(mono);
    stereo.connect(trim);
    mono.connect(trim);
    trim.connect(master);
    input.connect(master);
    const reverbIn = ctx.createGain();
    const conv = ctx.createConvolver();
    conv.buffer = makeIR(ctx);
    const reverbOut = ctx.createGain();
    reverbOut.gain.value = 0.7;
    reverbIn.connect(conv);
    conv.connect(reverbOut);
    reverbOut.connect(bus);
    const strips = {};
    for (const id of STEM_IDS) {
        const inp = ctx.createGain();
        const supplied = ctx.createGain();
        supplied.gain.value = dbToGain(song.supplied[id]);
        const fader = ctx.createGain();
        const pan = ctx.createStereoPanner();
        const send = ctx.createGain();
        send.gain.value = 0;
        const an = ctx.createAnalyser();
        an.fftSize = 2048;
        an.smoothingTimeConstant = 0.8;
        an.minDecibels = -90;
        an.maxDecibels = -10;
        inp.connect(supplied);
        supplied.connect(fader);
        fader.connect(pan);
        pan.connect(bus);
        fader.connect(an);
        fader.connect(send);
        send.connect(reverbIn);
        strips[id] = { inp, fader, pan, send, an, freq: new Uint8Array(an.frequencyBinCount) };
    }
    let loopStart = null;
    let loopDur = 0;
    function apply(state) {
        for (const id of STEM_IDS) {
            const s = strips[id];
            glide(s.fader.gain, dbToGain(state.fader[id]), ctx);
            glide(s.pan.pan, state.pan[id], ctx);
            glide(s.send.gain, state.send[id] * 0.9, ctx);
        }
        glide(stereo.gain, state.mono ? 0 : 1, ctx);
        glide(mono.gain, state.mono ? 1 : 0, ctx);
    }
    function schedule(at, dur) { loopStart = at; loopDur = dur; }
    function clear() { loopStart = null; }
    function position() {
        if (loopStart == null || !loopDur) return null;
        const pos = ctx.currentTime - loopStart;
        if (pos < 0) return 0;
        return (pos % loopDur) / loopDur;
    }
    return { strips, apply, schedule, clear, position };
}

// The ear's weight for an analyser bin, from the band table.
function earWeights(binCount, sr) {
    const w = new Float32Array(binCount);
    for (let i = 0; i < binCount; i += 1) {
        const f = (i * sr) / 2 / binCount;
        let k = 0;
        while (k < BAND_EDGES.length - 2 && f >= BAND_EDGES[k + 1]) k += 1;
        w[i] = f < 30 ? 0 : 10 ** (EAR_DB[k] / 10);
    }
    return w;
}

// ---- the bench ------------------------------------------------------------
export default function BalanceDesk({ back }) {
    const [state, setState] = useState(DEFAULT_STATE);
    const [further, setFurther] = useState(false);
    const [mode, setMode] = useBenchMode();
    const [depth, setDepth] = useBenchDepth();
    const [hover, setHover] = useState(null);
    const [last, setLast] = useState('fader:vocal');
    const [announce, setAnnounce] = useState(null);
    const [held, setHeld] = useState(false);
    const stateRef = useRef(state);
    stateRef.current = state;
    const hoverRef = useRef(null);
    hoverRef.current = hover;
    const heldRef = useRef(false);
    const { studioOrigin } = useStudioArrival();
    const teach = mode === 'teacher';
    const ext = depth === 'extension';
    const maths = depth !== 'core';

    const graphRef = useRef(null);
    const offsetRef = useRef(0);
    const reference = useMemo(() => referenceState(state.song), [state.song]);
    // While the reference is held the console shows it too: faders, pans and sends
    // move to the released balance and come back when it is let go.
    const shown = held ? reference : state;

    const onSchedule = useCallback((tick) => {
        const g = graphRef.current;
        if (!g) return;
        const dur = tick.beatSec * tick.beatsPerBar;
        for (const id of STEM_IDS) {
            tick.playBuffer(id, tick.barStart, { destination: g.strips[id].inp, offset: offsetRef.current, duration: dur });
        }
        g.schedule(tick.barStart, dur);
    }, []);
    const buildGraph = useCallback((ctx, input, master) => {
        const g = buildDeskGraph(ctx, input, master, SONG);
        graphRef.current = g;
        g.apply(heldRef.current ? heldMix(stateRef.current) : stateRef.current);
        return g;
    }, []);
    const audio = useBenchAudio({ files: FILES, bpm: LOOP_BPM, onSchedule, buildGraph });
    const { ctxRef, nodesRef, began, playing, ready, getBuffer } = audio;
    const playingRef = useRef(false);
    playingRef.current = playing;

    // The mp3s carry an encoder delay some decoders keep: if the decoded
    // stem is longer than the loop, play from where the music starts.
    useEffect(() => {
        if (!ready) return;
        const b = getBuffer('vocal');
        if (!b) return;
        const extra = b.length - Math.round(SONG.loopSec * b.sampleRate);
        offsetRef.current = extra > 200 ? Math.min(extra, 1105 * (b.sampleRate / 48000)) / b.sampleRate : 0;
    }, [ready, getBuffer]);

    // Every state change lands on the graph; while the reference is held the
    // graph plays the reference and the state waits.
    useEffect(() => {
        const g = graphRef.current;
        if (g && !heldRef.current) g.apply(state);
    }, [state, began]);
    useEffect(() => {
        const ctx = ctxRef.current;
        const nodes = nodesRef.current;
        if (ctx && nodes) glide(nodes.level.gain, state.level, ctx);
    }, [state.level, began, ctxRef, nodesRef]);

    const touch = (what) => { setLast(what); setAnnounce(null); };
    const chooseDepth = (id) => { setDepth(id); setAnnounce(id); };
    const fader = (id, db) => { setState((s) => setFader(s, id, db)); touch(`fader:${id}`); };
    const panTo = (id, p) => { setState((s) => setPan(s, id, p)); touch(`pan:${id}`); };
    const sendTo = (id, v) => { setState((s) => setSend(s, id, v)); touch(`send:${id}`); };
    const chooseMono = (on) => { setState((s) => setParam(s, { mono: on })); touch('mono'); };
    const choosePreset = (id) => { setState((s) => applyPreset(s, id)); touch('preset'); };
    const holdReference = (on) => {
        heldRef.current = on;
        setHeld(on);
        graphRef.current?.apply(on ? heldMix(stateRef.current) : stateRef.current);
    };
    const { start, stop } = audio;
    const togglePlay = useCallback(() => (playingRef.current ? stop() : start()), [start, stop]);

    useEffect(() => {
        function onKey(e) {
            if (e.key !== ' ' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
            const el = e.target;
            const tag = el?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable) return;
            if (el?.closest?.('[data-hold]')) return;
            if (document.getElementById('bench-drawer')?.dataset.open === 'true') return;
            if (el !== document.body && !el?.closest?.('[data-bench-frame]')) return;
            e.preventDefault();
            togglePlay();
        }
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [togglePlay]);

    // Everything the stage draws and the console reads, from one state.
    const h = useMemo(() => hierarchy(state), [state]);
    const verdict = useMemo(() => band(state), [state]);
    const extra = useMemo(() => maskingExtra(state), [state]);
    const added = useMemo(() => maskingAdded(state), [state]);
    const fight = extra > TOL.maskExtra ? added.worst : null;
    const hRef = useRef(h); hRef.current = h;
    const verdictRef = useRef(verdict); verdictRef.current = verdict;
    const fightRef = useRef(fight); fightRef.current = fight;

    // ---- stage ----
    const canvasRef = useRef(null);
    const geomRef = useRef(null);
    const dragRef = useRef(null);
    const depthRef = useRef(depth);
    depthRef.current = depth;
    const noteRef = useRef(null);
    const noteBottomRef = useRef(0);
    const legendRef = useRef(null);
    const legendWRef = useRef(0);
    const frameRef = useRef(0);
    const meterRefs = useRef({});
    const liveRef = useRef(Object.fromEntries(STEM_IDS.map((id) => [id, 0])));
    const barRef = useRef(null);
    const stageOf = (d) => (d === 'core' ? 'plan' : d === 'alevel' ? 'spectrum' : 'ladder');
    const geom = (w, h2, d, noteBottom) => {
        const narrow = w < 560;
        const short = !narrow && h2 < 300;
        const padL = narrow ? 12 : 26;
        const padR = narrow ? 12 : 22;
        const top = narrow ? Math.max(58, Math.round(noteBottom) + 18) : short ? 50 : 54;
        const settingY = narrow ? top - 6 : top - 10;
        const bottom = h2 - (short ? 16 : 20);
        const base = { w, h: h2, top, bottom, settingY, narrow, short, padL, padR };
        if (d === 'core') return { ...base, plan: { x0: padL, x1: w - padR, top, bottom }, lower: null };
        const gap = narrow ? 20 : short ? 22 : 30;
        const avail = Math.max(120, bottom - top - gap);
        let planH;
        if (narrow) {
            const minLower = d === 'alevel' ? 88 : 96;
            planH = avail >= 200 + minLower
                ? Math.max(200, Math.round(avail * 0.62))
                : Math.max(Math.min(200, avail - 72), Math.round(avail * 0.64));
        } else {
            planH = Math.round(avail * (d === 'alevel' ? 0.54 : 0.5));
        }
        const lowerX0 = narrow ? 30 : padL + 30;
        return {
            ...base,
            plan: { x0: padL, x1: w - padR, top, bottom: top + planH },
            lower: { x0: lowerX0, x1: w - padR, top: top + planH + gap, bottom },
        };
    };

    useEffect(() => {
        const first = canvasRef.current;
        if (!first) return undefined;
        let raf = 0;
        const css = getComputedStyle(first.parentElement);
        const v = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
        const col = {
            vocal: v('--gen-5', '#dbb170'),
            drums: v('--gen-2', '#7fb0c4'),
            bass: v('--gen-1', '#7fb39b'),
            bvox: v('--gen-4', '#d08fa8'),
            synth: v('--gen-3', '#a395c9'),
            coral: v('--gen-6', '#d08a80'),
            goldBright: v('--gold-bright', '#f0d48a'),
            white: '#ffffff',
            stage: v('--stage', '#17172b'),
            inkSoft: 'rgba(255, 255, 255, 0.62)',
            inkFaint: 'rgba(255, 255, 255, 0.38)',
            grid: 'rgba(255, 255, 255, 0.08)',
            line: 'rgba(255, 255, 255, 0.22)',
            monitor: 'rgba(255, 255, 255, 0.36)',
        };
        const sansFace = v('--sans', 'sans-serif');
        const uiFont = `11.5px ${sansFace}`;
        const uiSmall = `10px ${sansFace}`;
        const dotFont = `500 11px ${sansFace}`;
        const dotFontSmall = `500 10px ${sansFace}`;
        const withAlpha = (c, a) => {
            if (c[0] === '#') {
                const hex = c.length === 4 ? c[1] + c[1] + c[2] + c[2] + c[3] + c[3] : c.slice(1);
                const n = parseInt(hex, 16);
                return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
            }
            if (c.startsWith('rgb(')) return c.replace('rgb(', 'rgba(').replace(')', `, ${a})`);
            return c.replace(/,\s*[\d.]+\)$/, `, ${a})`);
        };
        const roundRectPath = (ctx, x, y, rw, rh, rad) => {
            const rr = Math.min(rad, rw / 2, rh / 2);
            ctx.beginPath();
            ctx.moveTo(x + rr, y);
            ctx.arcTo(x + rw, y, x + rw, y + rh, rr);
            ctx.arcTo(x + rw, y + rh, x, y + rh, rr);
            ctx.arcTo(x, y + rh, x, y, rr);
            ctx.arcTo(x, y, x + rw, y, rr);
            ctx.closePath();
        };
        const drawSpeaker = (ctx, cx, cy, sw, sh, sideLabel, narrow) => {
            const x = cx - sw / 2;
            const y = cy - sh / 2;
            ctx.save();
            roundRectPath(ctx, x, y, sw, sh, 4);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
            ctx.fill();
            ctx.strokeStyle = col.monitor;
            ctx.lineWidth = 1.25;
            ctx.stroke();
            // tweeter dot in upper third
            ctx.beginPath();
            ctx.arc(cx, y + sh * 0.27, Math.max(1.8, sw * 0.1), 0, Math.PI * 2);
            ctx.fillStyle = col.monitor;
            ctx.fill();
            // woofer circle in lower two-thirds
            const wr = sw * 0.28;
            const wy = y + sh * 0.67;
            ctx.beginPath();
            ctx.arc(cx, wy, wr, 0, Math.PI * 2);
            ctx.strokeStyle = col.monitor;
            ctx.lineWidth = 1.1;
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(cx, wy, Math.max(1.2, wr * 0.24), 0, Math.PI * 2);
            ctx.fillStyle = col.inkFaint;
            ctx.fill();
            // subtle L / R beside the monitor
            ctx.fillStyle = col.inkFaint;
            ctx.font = uiSmall;
            ctx.textBaseline = 'middle';
            if (sideLabel === 'L') {
                ctx.textAlign = 'right';
                ctx.fillText('L', x - (narrow ? 4 : 6), cy);
            } else {
                ctx.textAlign = 'left';
                ctx.fillText('R', x + sw + (narrow ? 4 : 6), cy);
            }
            ctx.restore();
        };
        const drawListener = (ctx, cx, cy, rx, ry) => {
            ctx.save();
            // nose pointer facing up toward the monitors
            ctx.beginPath();
            ctx.moveTo(cx - 3.2, cy - ry + 0.5);
            ctx.lineTo(cx, cy - ry - 3.5);
            ctx.lineTo(cx + 3.2, cy - ry + 0.5);
            ctx.closePath();
            ctx.fillStyle = col.monitor;
            ctx.fill();
            // left and right ears
            ctx.strokeStyle = col.monitor;
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.ellipse(cx - rx - 0.8, cy, 2.2, 3.6, 0, Math.PI * 0.5, Math.PI * 1.5);
            ctx.stroke();
            ctx.beginPath();
            ctx.ellipse(cx + rx + 0.8, cy, 2.2, 3.6, 0, -Math.PI * 0.5, Math.PI * 0.5);
            ctx.stroke();
            // head seen from above
            ctx.beginPath();
            ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
            ctx.fillStyle = col.stage;
            ctx.fill();
            ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
            ctx.fill();
            ctx.strokeStyle = col.monitor;
            ctx.lineWidth = 1.25;
            ctx.stroke();
            ctx.restore();
        };
        // Lay out the five part dots in the stereo field, keeping every pair at least
        // 30 px apart so hit-testing and labels stay clean when parts share pan and level.
        const layoutDots = (st, P, stereo, dragId) => {
            const { midX, halfSpan, yFar, yNear, r } = stereo;
            const minX = P.x0 + r + 5;
            const maxX = P.x1 - r - 5;
            const depthPx = Math.max(20, yNear - yFar);
            const dots = STEM_IDS.map((id, idx) => {
                const muted = st.fader[id] <= FLOOR;
                const lv = stemLevel(st.song, id, st.fader[id]);
                const t = muted ? 0 : clamp((lv - LV_FAR) / (LV_NEAR - LV_FAR), 0, 1);
                const xRaw = clamp(midX + st.pan[id] * halfSpan, minX, maxX);
                const yRaw = yFar + t * depthPx;
                return { id, idx, muted, lv, send: st.send[id], xRaw, yRaw, x: xRaw, y: yRaw };
            });
            // Every dot sits at its true pan and level (cold walk, 13 Dec: nudging dots
            // sideways drew Drums left and Synth right at pan C, read as a pan fault).
            // Only dots on top of each other are spread, by at most MAX px, less than
            // one pan step, so all five stay visible and grabbable.
            const MAX = 8;
            const minSep = 2 * r + 2;
            for (let iter = 0; iter < 24; iter += 1) {
                let moved = false;
                for (let i = 0; i < dots.length; i += 1) {
                    for (let j = i + 1; j < dots.length; j += 1) {
                        const a = dots[i];
                        const b = dots[j];
                        let dx = b.x - a.x;
                        let dy = b.y - a.y;
                        let dist = Math.hypot(dx, dy);
                        if (dist >= minSep) continue;
                        if (dist < 0.001) { const ang = (j * 2.4) % (Math.PI * 2); dx = Math.cos(ang); dy = Math.sin(ang); dist = 1; }
                        const push = (minSep - dist) / 2;
                        const ux = dx / dist;
                        const uy = dy / dist;
                        const wa = a.id === dragId ? 0 : 1;
                        const wb = b.id === dragId ? 0 : 1;
                        const ax = clamp(a.x - ux * push * wa, a.xRaw - MAX, a.xRaw + MAX);
                        const ay = clamp(a.y - uy * push * wa, a.yRaw - MAX, a.yRaw + MAX);
                        const bx = clamp(b.x + ux * push * wb, b.xRaw - MAX, b.xRaw + MAX);
                        const by = clamp(b.y + uy * push * wb, b.yRaw - MAX, b.yRaw + MAX);
                        if (ax !== a.x || ay !== a.y || bx !== b.x || by !== b.y) moved = true;
                        a.x = ax; a.y = ay; b.x = bx; b.y = by;
                    }
                }
                if (!moved) break;
            }
            return dots;
        };
        // Pick a non-overlapping label spot beside each dot ("Vocal", "Bass", etc.)
        const placeLabels = (ctx, dots, P, r, obstacles) => {
            const placed = [];
            const lh = 13;
            const gap = r + 5;
            const overlapsRect = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
            const hitsDot = (rect, selfId) => dots.some((pt) => {
                if (pt.id === selfId) return false;
                const cx = clamp(pt.x, rect.x0, rect.x1);
                const cy = clamp(pt.y, rect.y0, rect.y1);
                return Math.hypot(pt.x - cx, pt.y - cy) < r + 3;
            });
            const sorted = [...dots].sort((a, b) => (b.y - a.y) || (a.idx - b.idx));
            for (const d2 of sorted) {
                const name = STEMS[d2.id].short;
                const tw = ctx.measureText(name).width;
                const preferLeft = d2.x < d2.xRaw - 2 || d2.x + gap + tw > P.x1 - 4;
                const candidates = [
                    { side: 'right', x: d2.x + gap, y: d2.y, align: 'left', rect: { x0: d2.x + gap - 1, x1: d2.x + gap + tw + 1, y0: d2.y - lh / 2, y1: d2.y + lh / 2 } },
                    { side: 'left', x: d2.x - gap, y: d2.y, align: 'right', rect: { x0: d2.x - gap - tw - 1, x1: d2.x - gap + 1, y0: d2.y - lh / 2, y1: d2.y + lh / 2 } },
                    { side: 'above', x: d2.x, y: d2.y - r - 8, align: 'center', rect: { x0: d2.x - tw / 2 - 1, x1: d2.x + tw / 2 + 1, y0: d2.y - r - 8 - lh / 2, y1: d2.y - r - 8 + lh / 2 } },
                    { side: 'below', x: d2.x, y: d2.y + r + 8, align: 'center', rect: { x0: d2.x - tw / 2 - 1, x1: d2.x + tw / 2 + 1, y0: d2.y + r + 8 - lh / 2, y1: d2.y + r + 8 + lh / 2 } },
                ];
                if (preferLeft) { const tmp = candidates[0]; candidates[0] = candidates[1]; candidates[1] = tmp; }
                let best = candidates[0];
                let bestScore = Infinity;
                for (let k = 0; k < candidates.length; k += 1) {
                    const c = candidates[k];
                    let score = k * 2;
                    if (c.rect.x0 < P.x0 + 2 || c.rect.x1 > P.x1 - 2) score += 100;
                    if (c.rect.y0 < P.top + 14 || c.rect.y1 > P.bottom - 2) score += 100;
                    for (const ob of obstacles) { if (overlapsRect(c.rect, ob)) score += 60; }
                    if (hitsDot(c.rect, d2.id)) score += 40;
                    for (const pr of placed) { if (overlapsRect(c.rect, pr)) score += 50; }
                    if (score < bestScore) { bestScore = score; best = c; }
                }
                d2.label = { text: name, x: best.x, y: best.y, align: best.align };
                placed.push({ x0: best.rect.x0 - 2, x1: best.rect.x1 + 2, y0: best.rect.y0 - 1, y1: best.rect.y1 + 1 });
            }
        };

        let weights = null;
        let weightsDb = null;
        let weightsSr = 0;
        const fmtHz = (f) => (f >= 1000 ? `${f / 1000}k` : `${f}`);

        function liveLevels() {
            const g = graphRef.current;
            const ctx = ctxRef.current;
            const out = liveRef.current;
            if (!g || !ctx || !playingRef.current) {
                for (const id of STEM_IDS) out[id] *= 0.9;
                return;
            }
            const first2 = g.strips.vocal.an;
            if (!weights || weightsSr !== ctx.sampleRate) { weights = earWeights(first2.frequencyBinCount, ctx.sampleRate); weightsDb = Float32Array.from(weights, (x) => (x > 0 ? 10 * Math.log10(x) : -60)); weightsSr = ctx.sampleRate; }
            for (const id of STEM_IDS) {
                const s = g.strips[id];
                s.an.getByteFrequencyData(s.freq);
                let acc = 0;
                for (let i = 1; i < s.freq.length; i += 1) {
                    if (!s.freq[i]) continue;
                    const db = -90 + (s.freq[i] / 255) * 80;
                    acc += weights[i] * 10 ** (db / 10);
                }
                const db = 10 * Math.log10(Math.max(acc, 1e-12));
                // -62 dB is silence on this meter, -14 the top of it
                const fill = Math.max(0, Math.min(1, (db + 62) / 48));
                out[id] = fill > out[id] ? fill : out[id] * 0.86 + fill * 0.14;
            }
        }

        function draw() {
            const canvas = canvasRef.current;
            if (!canvas) { raf = requestAnimationFrame(draw); return; }
            const g2 = canvas.getContext('2d');
            const s = stateRef.current;
            const d = depthRef.current;
            const hh = hRef.current;
            const vd = verdictRef.current;
            const fg = fightRef.current;
            const isHeld = heldRef.current;
            const ref = referenceState(s.song);
            const dpr = window.devicePixelRatio || 1;
            const w = canvas.clientWidth;
            const hgt = canvas.clientHeight;
            if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(hgt * dpr)) {
                canvas.width = Math.round(w * dpr);
                canvas.height = Math.round(hgt * dpr);
            }
            if (frameRef.current % 20 === 0) {
                if (legendRef.current) legendWRef.current = legendRef.current.getBoundingClientRect().width;
                if (noteRef.current) {
                    const cr = canvas.getBoundingClientRect();
                    const nr = noteRef.current.getBoundingClientRect();
                    noteBottomRef.current = Math.max(36, nr.bottom - cr.top);
                }
            }
            frameRef.current += 1;

            g2.setTransform(dpr, 0, 0, dpr, 0, 0);
            g2.clearRect(0, 0, w, hgt);
            const g = geom(w, hgt, d, noteBottomRef.current);
            liveLevels();
            const live = liveRef.current;
            for (const id of STEM_IDS) {
                const el = meterRefs.current[id];
                if (el) el.style.setProperty('--fill', live[id].toFixed(3));
            }
            g2.font = uiFont; g2.lineWidth = 1;

            // ---- the stereo picture seen from above ----
            // Two monitors at top-left and top-right, listener at bottom centre,
            // faint stereo triangle. Left/right = pan, near/far = ear-weighted
            // level, halo = reverb send, hollow ring = muted.
            const P = g.plan;
            const pw = P.x1 - P.x0;
            const ph = P.bottom - P.top;
            const compact = ph < 120;
            const r = compact ? 7 : 8;
            const spkW = compact ? 18 : 22;
            const spkH = compact ? 22 : 28;
            const spkTop = g.narrow ? P.top + 16 : P.top + 4;
            const spkY = spkTop + spkH / 2;
            const headRx = compact ? 8 : 10;
            const headRy = compact ? 6.5 : 8;
            const listenerY = P.bottom - headRy - (compact ? 3 : 5);
            const yFar = Math.min(spkTop + spkH + 2, P.top + Math.round(ph * 0.28));
            const yNear = Math.max(yFar + 24, listenerY - headRy - (compact ? 9 : 11));
            const midX = (P.x0 + P.x1) / 2;
            const edgePad = g.narrow ? 28 : 54;
            const maxHalf = Math.max(76, pw / 2 - edgePad);
            const halfSpan = g.narrow ? maxHalf : Math.min(maxHalf, Math.max(150, ph * 1.4)); // a listening triangle, not a sliver: speakers about as far apart as the field is deep (13 Dec)
            const leftX = midX - halfSpan;
            const rightX = midX + halfSpan;
            const depthPx = Math.max(20, yNear - yFar);
            const stereo = { midX, leftX, rightX, halfSpan, yFar, yNear, depthPx, r };

            // subtle recessed field panel
            g2.fillStyle = 'rgba(0, 0, 0, 0.14)';
            g2.fillRect(P.x0, P.top, pw, ph);
            g2.strokeStyle = 'rgba(255, 255, 255, 0.09)';
            g2.strokeRect(P.x0 + 0.5, P.top + 0.5, pw - 1, ph - 1);

            // faint stereo triangle lines + speaker baseline + dashed centre line
            g2.save();
            g2.strokeStyle = 'rgba(255, 255, 255, 0.13)';
            g2.lineWidth = 1;
            g2.beginPath();
            g2.moveTo(leftX, spkY);
            g2.lineTo(midX, listenerY);
            g2.lineTo(rightX, spkY);
            g2.stroke();
            g2.strokeStyle = 'rgba(255, 255, 255, 0.06)';
            g2.beginPath();
            g2.moveTo(leftX + spkW / 2, spkY);
            g2.lineTo(rightX - spkW / 2, spkY);
            g2.stroke();
            g2.strokeStyle = 'rgba(255, 255, 255, 0.08)';
            g2.setLineDash([3, 4]);
            g2.beginPath();
            g2.moveTo(Math.round(midX) + 0.5, spkY);
            g2.lineTo(Math.round(midX) + 0.5, listenerY - headRy - 4);
            g2.stroke();
            g2.setLineDash([]);
            g2.restore();

            // speakers top-left and top-right, listener bottom centre
            drawSpeaker(g2, leftX, spkY, spkW, spkH, 'L', g.narrow);
            drawSpeaker(g2, rightX, spkY, spkW, spkH, 'R', g.narrow);
            drawListener(g2, midX, listenerY, headRx, headRy);

            const dragId = dragRef.current ? dragRef.current.id : null;
            const hoverId = hoverRef.current ? hoverRef.current.id : null;
            const dots = layoutDots(s, P, stereo, dragId);

            // verdict line in the top-right corner
            const verdictText = isHeld ? 'the reference, dashed' : hh.vocalOnTop ? 'vocal on top' : `${STEMS[hh.top].short.toLowerCase()} on top, not the vocal`;
            g2.font = uiSmall;
            const verdictW = g2.measureText(verdictText).width;
            const verdictBox = { x0: P.x1 - 8 - verdictW - 4, x1: P.x1 - 4, y0: P.top + 2, y1: P.top + 18 };

            // A-level masking overlap: when two parts share a region on the spectrum,
            // bridge them in the same shared coral colour.
            if (d === 'alevel' && fg && fg.bands.length) {
                const da = dots.find((pt) => pt.id === fg.a);
                const db = dots.find((pt) => pt.id === fg.b);
                if (da && db) {
                    g2.save();
                    g2.strokeStyle = withAlpha(col.coral, 0.2);
                    g2.lineWidth = r * 2 + 12;
                    g2.lineCap = 'round';
                    g2.beginPath();
                    g2.moveTo(da.x, da.y);
                    g2.lineTo(db.x, db.y);
                    g2.stroke();
                    g2.strokeStyle = withAlpha(col.coral, 0.72);
                    g2.lineWidth = 1.4;
                    g2.setLineDash([3, 3]);
                    for (const pt of [da, db]) {
                        g2.beginPath();
                        g2.arc(pt.x, pt.y, r + 4.5, 0, Math.PI * 2);
                        g2.stroke();
                    }
                    g2.setLineDash([]);
                    g2.restore();
                }
            }

            // reverb send halos (dry = no halo)
            for (const pt of dots) {
                if (pt.muted || pt.send <= 0.005) continue;
                const haloR = r + 5 + pt.send * (compact ? 18 : 26);
                g2.save();
                const grad = g2.createRadialGradient(pt.x, pt.y, r * 0.8, pt.x, pt.y, haloR);
                grad.addColorStop(0, withAlpha(col[pt.id], 0.3));
                grad.addColorStop(0.55, withAlpha(col[pt.id], 0.1));
                grad.addColorStop(1, withAlpha(col[pt.id], 0));
                g2.fillStyle = grad;
                g2.beginPath();
                g2.arc(pt.x, pt.y, haloR, 0, Math.PI * 2);
                g2.fill();
                g2.strokeStyle = withAlpha(col[pt.id], 0.18);
                g2.lineWidth = 1;
                g2.beginPath();
                g2.arc(pt.x, pt.y, haloR, 0, Math.PI * 2);
                g2.stroke();
                g2.restore();
            }

            // reference positions as dashed rings while "hold: reference" is held
            if (isHeld) {
                const refDots = layoutDots(ref, P, stereo, null);
                g2.save();
                for (const rb of refDots) {
                    const cur = dots.find((pt) => pt.id === rb.id);
                    if (cur && Math.hypot(rb.x - cur.x, rb.y - cur.y) > 4) {
                        g2.strokeStyle = 'rgba(255, 255, 255, 0.28)';
                        g2.lineWidth = 1;
                        g2.setLineDash([2, 3]);
                        g2.beginPath();
                        g2.moveTo(cur.x, cur.y);
                        g2.lineTo(rb.x, rb.y);
                        g2.stroke();
                    }
                    g2.setLineDash([3, 2.5]);
                    g2.strokeStyle = col.white;
                    g2.lineWidth = 1.5;
                    g2.globalAlpha = 0.9;
                    g2.beginPath();
                    g2.arc(rb.x, rb.y, r + 2, 0, Math.PI * 2);
                    g2.stroke();
                    g2.setLineDash([]);
                    g2.fillStyle = col[rb.id];
                    g2.globalAlpha = 0.85;
                    g2.beginPath();
                    g2.arc(rb.x, rb.y, 2.5, 0, Math.PI * 2);
                    g2.fill();
                }
                g2.restore();
            }

            // faint guide crosshair while dragging a dot
            if (dragId) {
                const active = dots.find((pt) => pt.id === dragId);
                if (active) {
                    g2.save();
                    g2.strokeStyle = 'rgba(255, 255, 255, 0.16)';
                    g2.lineWidth = 1;
                    g2.setLineDash([2, 3]);
                    g2.beginPath();
                    g2.moveTo(active.x, spkY);
                    g2.lineTo(active.x, active.y);
                    g2.moveTo(midX, active.y);
                    g2.lineTo(active.x, active.y);
                    g2.stroke();
                    g2.setLineDash([]);
                    g2.restore();
                }
            }

            // draw dots back-to-front (dragged/hovered dot on top)
            const drawOrder = [...dots].sort((a, b) => {
                if (a.id === dragId) return 1;
                if (b.id === dragId) return -1;
                if (a.id === hoverId) return 1;
                if (b.id === hoverId) return -1;
                return a.y - b.y;
            });
            for (const pt of drawOrder) {
                const isHot = pt.id === dragId || pt.id === hoverId;
                g2.save();
                if (pt.muted) {
                    g2.beginPath();
                    g2.arc(pt.x, pt.y, r, 0, Math.PI * 2);
                    g2.fillStyle = col.stage;
                    g2.fill();
                    g2.strokeStyle = isHot ? col.white : col[pt.id];
                    g2.globalAlpha = isHot ? 0.95 : 0.72;
                    g2.lineWidth = 2;
                    g2.stroke();
                } else {
                    const lvLive = live[pt.id];
                    if (lvLive > 0.03) {
                        g2.beginPath();
                        g2.arc(pt.x, pt.y, r + 2 + lvLive * (compact ? 4 : 6), 0, Math.PI * 2);
                        g2.strokeStyle = withAlpha(col[pt.id], 0.18 + lvLive * 0.45);
                        g2.lineWidth = 1.5;
                        g2.stroke();
                    }
                    if (isHot) {
                        g2.beginPath();
                        g2.arc(pt.x, pt.y, r + 4, 0, Math.PI * 2);
                        g2.strokeStyle = 'rgba(255, 255, 255, 0.26)';
                        g2.lineWidth = 1.5;
                        g2.stroke();
                    }
                    g2.beginPath();
                    g2.arc(pt.x, pt.y, isHot ? r + 1 : r, 0, Math.PI * 2);
                    g2.fillStyle = col[pt.id];
                    g2.fill();
                    g2.strokeStyle = isHot ? col.white : 'rgba(255, 255, 255, 0.38)';
                    g2.lineWidth = isHot ? 2 : 1;
                    g2.stroke();
                    // subtle centre pin so each dot reads as a grabbable handle
                    g2.beginPath();
                    g2.arc(pt.x, pt.y, 2, 0, Math.PI * 2);
                    g2.fillStyle = 'rgba(23, 23, 43, 0.45)';
                    g2.fill();
                }
                g2.restore();
            }

            // part names in normal case beside each dot
            const labelObstacles = [
                verdictBox,
                { x0: leftX - spkW / 2 - 14, x1: leftX + spkW / 2 + 2, y0: spkY - spkH / 2 - 2, y1: spkY + spkH / 2 + 2 },
                { x0: rightX - spkW / 2 - 2, x1: rightX + spkW / 2 + 14, y0: spkY - spkH / 2 - 2, y1: spkY + spkH / 2 + 2 },
                { x0: midX - headRx - 5, x1: midX + headRx + 5, y0: listenerY - headRy - 5, y1: listenerY + headRy + 3 },
            ];
            g2.font = compact || g.narrow ? dotFontSmall : dotFont;
            placeLabels(g2, dots, P, r, labelObstacles);
            g2.textBaseline = 'middle';
            for (const pt of dots) {
                const isHot = pt.id === dragId || pt.id === hoverId;
                g2.fillStyle = pt.muted ? col.inkFaint : isHot ? col.white : col[pt.id];
                g2.textAlign = pt.label.align;
                g2.fillText(pt.label.text, pt.label.x, pt.label.y);
            }
            g2.textBaseline = 'alphabetic';

            // what is on top, in the stereo picture's top-right corner
            g2.font = uiSmall;
            g2.textAlign = 'right';
            g2.fillStyle = hh.vocalOnTop ? col.goldBright : col.coral;
            g2.fillText(verdictText, P.x1 - 8, P.top + 12);

            const vdDot = dots.find((pt) => pt.id === 'vocal');
            const hx = vdDot ? vdDot.x : midX;
            const hy = vdDot ? vdDot.y : (yFar + yNear) / 2;

            // ---- A-level: the spectrum ----
            if (d === 'alevel' && g.lower) {
                const S = g.lower;
                const sw = S.x1 - S.x0; const sh = S.bottom - S.top;
                const fMin = 40; const fMax = 16000;
                const xOfF = (f) => S.x0 + (Math.log(f / fMin) / Math.log(fMax / fMin)) * sw;
                g2.strokeStyle = col.line; g2.beginPath(); g2.moveTo(S.x0, S.bottom + 0.5); g2.lineTo(S.x1, S.bottom + 0.5); g2.stroke();
                g2.strokeStyle = col.grid; g2.fillStyle = col.inkFaint; g2.font = uiSmall; g2.textAlign = 'center';
                for (const f of [50, 100, 200, 500, 1000, 2000, 5000, 10000]) {
                    const x = Math.round(xOfF(f)) + 0.5;
                    g2.beginPath(); g2.moveTo(x, S.top); g2.lineTo(x, S.bottom); g2.stroke();
                    g2.fillText(`${fmtHz(f)}${f === 50 ? ' Hz' : ''}`, x, S.bottom + 13);
                }
                g2.save(); g2.translate(S.x0 - 14, S.top + sh / 2); g2.rotate(-Math.PI / 2); g2.textAlign = 'center'; g2.fillText('louder for the ear', 0, 0); g2.restore();
                // the shared region
                if (fg && fg.bands.length) {
                    const lo = BAND_EDGES[fg.bands[0]]; const hi = BAND_EDGES[fg.bands[fg.bands.length - 1] + 1];
                    g2.fillStyle = col.coral; g2.globalAlpha = 0.14;
                    g2.fillRect(xOfF(lo), S.top, xOfF(hi) - xOfF(lo), sh);
                    g2.globalAlpha = 1;
                    g2.fillStyle = col.coral; g2.textAlign = 'left'; g2.font = uiFont;
                    g2.fillText(`${STEMS[fg.a].short} and ${STEMS[fg.b].short} share ${bandWords(fg.bands)}`, Math.max(S.x0 + 4, Math.min(xOfF(lo) + 4, S.x1 - 240)), S.top + 12);
                } else {
                    g2.fillStyle = col.inkFaint; g2.textAlign = 'left'; g2.font = uiFont;
                    g2.fillText('no region shared beyond the release', S.x0 + 4, S.top + 12);
                }
                const gr = graphRef.current;
                const ctx = ctxRef.current;
                const yOfDb = (db) => S.bottom - Math.max(0, Math.min(1, (db + 90) / 80)) * (sh - 4);
                if (gr && ctx && playingRef.current) {
                    const bins = gr.strips.vocal.an.frequencyBinCount;
                    const binHz = ctx.sampleRate / 2 / bins;
                    for (const id of STEM_IDS) {
                        const st = gr.strips[id];
                        g2.strokeStyle = col[id]; g2.lineWidth = 1.5; g2.globalAlpha = id === 'drums' ? 0.55 : 0.95;
                        g2.beginPath();
                        let started = false;
                        for (let i = 1; i < bins; i += 1) {
                            const f = i * binHz;
                            if (f < fMin || f > fMax) continue;
                            const v3 = (st.freq[i - 1] + st.freq[i] + (st.freq[i + 1] || 0)) / 3;
                            const db = -90 + (v3 / 255) * 80 + (weightsDb ? weightsDb[i] : 0);
                            const x = xOfF(f); const y = yOfDb(db);
                            if (!started) { g2.moveTo(x, y); started = true; } else g2.lineTo(x, y);
                        }
                        g2.stroke();
                        g2.globalAlpha = 1; g2.lineWidth = 1;
                    }
                } else {
                    // before Play: the model's bands, so the picture is there first
                    const all = STEM_IDS.map((id) => ({ id, b: bandLevels(s.song, id, s.fader[id]) }));
                    const top = Math.max(...all.flatMap((a) => a.b));
                    for (const { id, b } of all) {
                        if (s.fader[id] <= FLOOR) continue;
                        g2.strokeStyle = col[id]; g2.lineWidth = 1.5; g2.globalAlpha = id === 'drums' ? 0.55 : 0.95;
                        g2.beginPath();
                        b.forEach((db, k) => {
                            const y = yOfDb(db - top - 14);
                            const x0 = xOfF(BAND_EDGES[k]); const x1 = xOfF(BAND_EDGES[k + 1]);
                            if (k === 0) g2.moveTo(x0, y); else g2.lineTo(x0, y);
                            g2.lineTo(x1, y);
                        });
                        g2.stroke();
                        g2.globalAlpha = 1; g2.lineWidth = 1;
                    }
                    g2.fillStyle = col.inkFaint; g2.textAlign = 'right'; g2.font = uiSmall;
                    g2.fillText('press Play for the live spectrum', S.x1 - 4, S.top + 12);
                }
            }

            // ---- Extension: the ladder ----
            if (d === 'extension' && g.lower) {
                const S = g.lower;
                const sw = S.x1 - S.x0 - 300; const sh = S.bottom - S.top;
                const dbMin = -50; const dbMax = 6;
                const xOfDb = (db) => S.x0 + (Math.max(dbMin, Math.min(dbMax, db)) - dbMin) / (dbMax - dbMin) * sw;
                g2.strokeStyle = col.grid; g2.fillStyle = col.inkFaint; g2.font = uiSmall; g2.textAlign = 'center';
                for (const db of [-50, -40, -30, -20, -10, 0]) {
                    const x = Math.round(xOfDb(db)) + 0.5;
                    g2.beginPath(); g2.moveTo(x, S.top + 8); g2.lineTo(x, S.bottom - 12); g2.stroke();
                    g2.fillText(`${db}`, x, S.bottom - 1);
                }
                g2.textAlign = 'left'; g2.fillText('dB, for the ear', S.x0, S.top + 4);
                g2.fillText('file · trim (coral up, blue down) · fader (white) · what you hear', xOfDb(-38), S.top + 4);
                const rowH = (sh - 22) / 5;
                STEM_IDS.forEach((id, i) => {
                    const y = S.top + 14 + i * rowH + rowH / 2;
                    const heard = stemLevel(s.song, id, s.fader[id]);
                    const trim = SONG.supplied[id];
                    const file = heard - trim - s.fader[id];
                    const afterTrim = file + trim;
                    g2.strokeStyle = col.grid; g2.beginPath(); g2.moveTo(S.x0, y + 0.5); g2.lineTo(S.x0 + sw, y + 0.5); g2.stroke();
                    const bar = (a, b, colour, thick) => { g2.strokeStyle = colour; g2.lineWidth = thick; g2.beginPath(); g2.moveTo(xOfDb(a), y); g2.lineTo(xOfDb(b), y); g2.stroke(); g2.lineWidth = 1; };
                    bar(file, afterTrim, trim >= 0 ? col.coral : col.drums, 5);
                    bar(afterTrim, heard, col.white, 3);
                    g2.beginPath(); g2.arc(xOfDb(file), y, 4, 0, Math.PI * 2); g2.fillStyle = '#17172b'; g2.fill(); g2.strokeStyle = col[id]; g2.lineWidth = 1.5; g2.stroke(); g2.lineWidth = 1;
                    g2.beginPath(); g2.arc(xOfDb(heard), y, 4.5, 0, Math.PI * 2); g2.fillStyle = col[id]; g2.fill();
                    g2.fillStyle = col[id]; g2.font = uiSmall; g2.textAlign = 'right'; g2.fillText(STEMS[id].short.toUpperCase(), S.x0 - 6, y + 4);
                    g2.fillStyle = col.inkSoft; g2.textAlign = 'left';
                    g2.fillText(`${fmtDb(file).replace(' dB', '')} · ${fmtDb(trim).replace(' dB', '')} · ${fmtDb(s.fader[id]).replace(' dB', '')} · heard ${fmtDb(heard)}`, S.x0 + sw + 12, y + 4);
                });
            }

            // the setting line, for the depth, stopping short of the legend
            const segs = [`${SONG.bars} bars · five stems`];
            segs.push(isHeld ? 'hearing the reference' : s.presetId ? PRESETS.find((p) => p.id === s.presetId)?.name.toLowerCase() : 'your balance');
            if (s.mono) segs.push('mono');
            if (d !== 'core') segs.push(vd.band === 3 ? 'balanced and blended' : vd.band === 2 ? 'some levels off' : vd.band === 1 ? 'one part buried or too loud' : 'a part missing');
            if (d === 'extension') segs.push(`trims hidden at unity: ${STEM_IDS.map((id) => `${STEMS[id].short} ${fmtDb(SONG.supplied[id])}`).join(', ')}`);
            g2.fillStyle = col.goldBright; g2.font = g.narrow ? uiSmall : uiFont; g2.textAlign = 'left';
            const room = w - g.padR - (legendWRef.current > 0 ? legendWRef.current + 16 : 0) - P.x0;
            let label = segs.join(' · ');
            while (segs.length > 2 && g2.measureText(label).width > room) { segs.pop(); label = segs.join(' · '); }
            g2.fillText(label, P.x0, g.settingY);

            // the bar counter in the eyebrow
            const gr2 = graphRef.current;
            const frac = playingRef.current && gr2 ? gr2.position() : null;
            if (barRef.current) {
                const txt = ` · bar ${frac == null ? 1 : Math.min(SONG.bars, Math.floor(frac * SONG.bars) + 1)} of ${SONG.bars}`;
                if (barRef.current.textContent !== txt) barRef.current.textContent = txt;
            }

            geomRef.current = { g, dots, hx, hy, stereo };
            // what this frame drew, told to the DOM for check-bench (laws 18 and 20)
            const faderTag = String(s.fader.vocal);
            if (canvas.dataset.fader !== faderTag) canvas.dataset.fader = faderTag;
            const handle = `${Math.round(hx)}:${Math.round(hy)}`;
            if (canvas.dataset.handle !== handle) canvas.dataset.handle = handle;
            const dotsTag = STEM_IDS.map((id) => {
                const pt = dots.find((x) => x.id === id);
                return `${id}:${Math.round(pt.x)}:${Math.round(pt.y)}`;
            }).join(',');
            if (canvas.dataset.dots !== dotsTag) canvas.dataset.dots = dotsTag;
            const stageTag = stageOf(d);
            if (canvas.dataset.stage !== stageTag) canvas.dataset.stage = stageTag;
            const bandTag = String(vd.band);
            if (canvas.dataset.band !== bandTag) canvas.dataset.band = bandTag;
            const topTag = hh.top;
            if (canvas.dataset.top !== topTag) canvas.dataset.top = topTag;

            raf = requestAnimationFrame(draw);
        }
        raf = requestAnimationFrame(draw);
        return () => cancelAnimationFrame(raf);
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    // Drag a dot: left and right changes its pan, up and down changes its fader.
    const hitDot = (px, py) => {
        const gm = geomRef.current;
        if (!gm || !gm.dots) return null;
        let best = null;
        let bestDist = 18;
        for (const pt of gm.dots) {
            const dist = Math.hypot(px - pt.x, py - pt.y);
            if (dist <= bestDist) { bestDist = dist; best = pt; }
        }
        return best;
    };
    const onStageDown = (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const px = e.clientX - rect.left; const py = e.clientY - rect.top;
        const pt = hitDot(px, py);
        e.currentTarget.dataset.drag = pt ? pt.id : '';
        if (!pt) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        e.currentTarget.style.cursor = 'grabbing';
        setHover(null);
        const st = stateRef.current;
        const fader0 = st.fader[pt.id];
        const baseLv = pt.lv - fader0;
        const effectiveLv0 = pt.muted ? LV_FAR : clamp(pt.lv, LV_FAR, LV_NEAR);
        dragRef.current = { id: pt.id, x0: px, y0: py, fader0, pan0: st.pan[pt.id], baseLv, effectiveLv0, moved: null };
    };
    const onStageMove = (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const px = e.clientX - rect.left; const py = e.clientY - rect.top;
        const gm = geomRef.current;
        const dg = dragRef.current;
        if (dg && gm) {
            e.currentTarget.style.cursor = 'grabbing';
            const dx = px - dg.x0;
            const dy = py - dg.y0;
            const rawPan = dg.pan0 + dx / gm.stereo.halfSpan;
            const nextPan = snapPan(rawPan);
            // down (positive dy) moves nearer the listener = louder; up = quieter
            const nextLv = dg.effectiveLv0 + (dy / gm.stereo.depthPx) * (LV_NEAR - LV_FAR);
            const rawFader = nextLv >= LV_FAR
                ? nextLv - dg.baseLv
                : (LV_FAR - dg.baseLv) - (LV_FAR - nextLv) * 3.5;
            const nextFader = snapFader(rawFader);
            const prev = stateRef.current;
            const fChanged = nextFader !== prev.fader[dg.id];
            const pChanged = nextPan !== prev.pan[dg.id];
            if (fChanged || pChanged) {
                setState((s) => {
                    let next = s;
                    if (fChanged) next = setFader(next, dg.id, nextFader);
                    if (pChanged) next = setPan(next, dg.id, nextPan);
                    return next;
                });
                const kind = Math.abs(dx) > Math.abs(dy) * 1.5 ? 'pan' : 'fader';
                if (dg.moved !== kind) { dg.moved = kind; touch(`${kind}:${dg.id}`); }
            }
            return;
        }
        const pt = hitDot(px, py);
        e.currentTarget.style.cursor = pt ? 'grab' : 'default';
        if (!pt) { if (hover) setHover(null); return; }
        if (hover && hover.id === pt.id && Math.hypot(hover.x - pt.x, hover.y - pt.y) < 2) return;
        setHover({ id: pt.id, x: pt.x, y: pt.y, stageW: rect.width, stageH: rect.height });
    };
    const onStageUp = (e) => {
        if (!dragRef.current) return;
        dragRef.current = null;
        try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* gone */ }
        const rect = e.currentTarget.getBoundingClientRect();
        const pt = hitDot(e.clientX - rect.left, e.clientY - rect.top);
        e.currentTarget.style.cursor = pt ? 'grab' : 'default';
    };

    // ---- drawer content ----
    const topicHref = (slug) => memberTopicHref(null, slug, studioOrigin);
    const drawerTabs = useMemo(() => [
        {
            id: 'reference',
            label: 'Reference',
            render: () => (
                <>
                    <h2>Balance and blend, in the spec&apos;s words</h2>
                    <p>Balance is the level of every part against every other; blend is whether they sit together as one sound. Raw multitrack stems often arrive at mismatched levels, so we judge the mix by ear rather than by fader position. Everything on this bench builds that judgement: what sits on top, what clashes, and where each part lives.</p>
                    <h3>Terms</h3>
                    <dl>
                        <dt>Balance</dt><dd>The relative level of every part in the track. In a strong pop mix, every part blends smoothly and the lead vocal sits clearly on top.</dd>
                        <dt>Blend</dt><dd>Parts sitting together as one sound rather than as five recordings. Level, pan, frequency and depth all do it.</dd>
                        <dt>Hierarchy</dt><dd>Foreground to background: the lead vocal first, the drums driving right behind it, the bass supporting the low end, and pads or backing vocals tucked around them.</dd>
                        <dt>Masking</dt><dd>One part hiding another because they share a frequency region at a similar level. The shaded region on the A-level stage.</dd>
                        <dt>Making space</dt><dd>Resolving masking without turning everything up: a cut on one part where the other lives, or a pan.</dd>
                        <dt>Pan</dt><dd>Where a part sits left to right. Lead, bass and kick in the centre; the parts that fight for a region apart.</dd>
                        <dt>Depth</dt><dd>Front to back, made with reverb and delay: the more reverberant a part, the further away it sounds, without getting quieter.</dd>
                        <dt>Send</dt><dd>A copy of a part after its fader into a shared effect. Post-fade on this desk, so the reverb follows the fader.</dd>
                        <dt>Mono-compatible</dt><dd>A mix that still works when left and right are summed: the space a pan bought is spent, and what returns is the masking.</dd>
                        <dt>Stems</dt><dd>The separate parts of a song exported as audio files. They rarely arrive at matching volumes, so setting every fader to 0 dB will not give you a balanced mix.</dd>
                        <dt>Reference</dt><dd>A finished mix to compare yours against by ear. On this desk, hold the reference button to switch to it on the same beat.</dd>
                    </dl>
                    <h3>In your DAW</h3>
                    <table>
                        <thead><tr><th>On this bench</th><th>Ableton Live</th><th>Logic Pro</th></tr></thead>
                        <tbody>
                            <tr><td>Fader</td><td>The track&apos;s volume slider in the mixer section</td><td>The channel strip&apos;s fader in the Mixer</td></tr>
                            <tr><td>Pan</td><td>The pan dial above the fader</td><td>The pan knob on the channel strip</td></tr>
                            <tr><td>Send to a shared reverb</td><td>A Return track with a reverb; each track&apos;s Send A dial</td><td>A bus with a reverb on an aux; each channel&apos;s send knob</td></tr>
                            <tr><td>Hold the reference</td><td>Solo a track carrying the reference on the same transport</td><td>Same: a muted reference track you solo to compare</td></tr>
                            <tr><td>Mono</td><td>Utility on the master, Width at 0%</td><td>Gain plug-in on the output, Mono</td></tr>
                        </tbody>
                    </table>
                    <p className={styles.source}>As the controls appear in Live 12 and Logic Pro 11. Check against your own version if they move.</p>
                    <h3>Going further<span className={styles.ext}>EXT</span></h3>
                    <dl>
                        <dt>Why RMS lies</dt><dd>A meter adds every frequency equally; the ear does not. The low end counts for less, the upper mids for more. A released pop mix has the drums 8 dB over the vocal on a meter and the vocal still on top.</dd>
                        <dt>A fader is not a level</dt><dd>What you hear is the file, plus whatever was done to it before you got it, plus the fader. At unity a fader only says &quot;unchanged&quot;.</dd>
                        <dt>The pan law</dt><dd>A pan is two gains that follow an equal-power curve, so a part holds its level for the ear as it moves across.</dd>
                        <dt>Why panning apart works</dt><dd>The ear separates two sounds in the same region when they come from different places. Nothing gets quieter; the fight stops.</dd>
                    </dl>
                    <p className={styles.source}>Based on the Balance and Blend chapter and practical mixing skills.</p>
                </>
            ),
        },
        {
            id: 'teacher',
            label: 'Teacher',
            render: () => (
                <>
                    <h2>What to listen for</h2>
                    <p>Press Play and you hear the five raw stems as they arrived, every fader at unity. Nothing on the desk tells you the bass arrived loud and the vocal quiet; only listening does. Hold the reference and hear where the parts belong; let go and hear how far yours are from it. When you can spot a part that sits slightly too loud before the stage names it, your ears are doing the real mixing work.</p>
                    <h3>Common mix mistakes</h3>
                    <p>Raw stems often arrive at completely mismatched volumes, so students need to listen closely rather than aiming for tidy fader lines.</p>
                    <p>Leaving the drums too quiet is the most common fault, followed by letting a synth pad or backing vocal crowd the lead. In pop and rock tracks, the lead vocal sits on top and the drums provide the drive underneath it.</p>
                    <p>A part that arrives loud should not stay loud: leaving bass or backing vocals untouched can swamp the mix, while pulling the bass too far down strips away the weight. Aim for a mix where every part is present, the lead vocal is clear, nothing dominates or disappears, and shared frequencies are separated by level, pan or EQ.</p>
                    <p>Those are the moves on this bench: press <b>As supplied</b> and say which part is on top and which is missing; press <b>Drums too quiet</b> and say what the mix has lost; press <b>Bass and BVs loud</b> and hold the reference; press <b>Synth over the vocal</b>, switch to A-level, and read the shaded region.</p>
                    <h3>Do these now</h3>
                    <ul>
                        <li>Press <b>As supplied</b>, play, and balance the five parts by ear before you hold the reference. Then hold it. Say which part you were furthest out on, and whether the fader position would have told you.</li>
                        <li>Press <b>Drums too quiet</b> and say in your own words why the drums, after the vocal, matter most in music like this.</li>
                        <li>Press <b>Synth over the vocal</b>, switch to A-level, and name the region the two share from the stage. Then fix it three ways: the synth&apos;s fader, its pan, its send. Say which one counts as &quot;making space&quot;.</li>
                        <li>Press <b>The reference</b>, open More, and fold the mix to Mono. Then pan the backing vocals and the synth apart, and fold again. Say what mono-compatible means from what you heard.</li>
                        <li>Press <b>Vocal buried</b> and explain why losing the lead vocal undermines the whole mix even when the other four parts sit well.</li>
                        <li>Switch to Extension and read the ladder for the bass. Say what the fader at unity was actually doing when the file arrived.</li>
                    </ul>
                    <h3>Exam practice</h3>
                    <ExamCallout
                        prompt="Describe what separates a strong, well-balanced mix from a weak one."
                        answer="In a strong mix, every part is present and blended, the lead vocal sits clearly on top with steady levels, and masking is kept under control. A middling mix gets most parts right but has a few level slips or a pad crowding the lead. A weak mix leaves one part buried or dominating, or has uneven jumps in level."
                    />
                    <ExamCallout
                        prompt="What makes a balanced mix? Name five things."
                        answer="The lead vocal sits on top, every part can be heard clearly, the bass supports the low end, masking between overlapping parts is kept low, and levels stay steady across the track. Each one comes down to a fader, pan or EQ choice you can hear."
                    />
                </>
            ),
        },
        {
            id: 'connections',
            label: 'Connections',
            render: () => (
                <>
                    <h2>Where this leads</h2>
                    <a className={styles.conn} href={topicHref('eq-filters')}>
                        <i>1.11 EQ</i>
                        <b>Cut where the vocal lives</b>
                        <span>The shaded region on the A-level stage is an EQ decision waiting to be made: a cut on the part that matters less, in the region the lead needs.</span>
                    </a>
                    <a className={styles.conn} href={topicHref('stereo')}>
                        <i>1.10 Stereo</i>
                        <b>Space sideways, and the mono check</b>
                        <span>Panning two parts apart relieves masking without a fader moving; folding to mono takes it back. The pan law and mono compatibility are that topic.</span>
                    </a>
                    <a className={styles.conn} href={topicHref('reverb')}>
                        <i>1.12 Reverb</i>
                        <b>Depth is a send</b>
                        <span>The send on every strip feeds one room. More send is further away, not quieter: the fourth of the mixer&apos;s tools after level, pan and frequency.</span>
                    </a>
                    <a className={styles.conn} href={topicHref('automation')}>
                        <i>1.8 Automation</i>
                        <b>The fader that moves</b>
                        <span>A balance that is right in the verse is wrong in the chorus. Automation is the fader on this desk given a timeline.</span>
                    </a>
                    <a className={styles.conn} href={topicHref('dynamic-processing')}>
                        <i>1.9 Dynamics</i>
                        <b>Level is not loudness</b>
                        <span>A part that peaks high and sits low for the ear is the compressor&apos;s job; the ladder on the Extension stage is where the two numbers part.</span>
                    </a>
                </>
            ),
        },
    ], [studioOrigin]);

    // ---- the bench's one line to the student ----
    let say;
    if (announce) {
        say = <><b>{DEPTHS.find((d) => d.id === announce)?.label}:</b> {DEPTH_LINES[announce]}</>;
    } else if (depth === 'alevel') {
        const segs = judge({ state, last });
        const colon = segs[0].text.indexOf(':');
        const lead = colon > 0 && colon < 48 ? segs[0].text.slice(0, colon + 1) : null;
        say = (
            <>
                {segs.map((sg, i) => (
                    <span key={i}>
                        {i === 0 && lead ? <b>{lead}</b> : null}
                        {i === 0 && lead ? sg.text.slice(colon + 1) : sg.text}
                        <i className={styles.ao} data-ao={sg.ao}>AO{sg.ao}</i>
                    </span>
                ))}
                {teach ? DEPTH_TEACH.alevel : null}
            </>
        );
    } else if (depth === 'extension') {
        say = <>{openMachine({ state, last })}{teach ? <> {DEPTH_TEACH.extension}</> : null}</>;
    } else {
        const next = nextMove(state);
        say = teach
            ? <>{hearingLine(state)} <b>Try:</b> {next}.</>
            : <><b>Try:</b> {next.charAt(0).toUpperCase() + next.slice(1)}.</>;
    }

    // ---- console ----
    const stripWhy = {
        vocal: 'The lead. The vocal needs to sit clearly on top of the mix, because losing the lyrics hurts the track most. Keep it centred and dry enough to stay at the front.',
        drums: 'The drive. Leaving the drums too quiet is the most common mix fault; they should sit right alongside or just louder than the vocal. Because they span the whole spectrum, they are not counted as tonal masking here.',
        bass: 'The foundation. Sometimes supplied loud, sometimes left too quiet: the bass is the part most often misjudged both ways. Centre, for a mono-compatible low end.',
        bvox: 'The support. Often left loud as it came, and living in the same region as the lead: the first choice for a pan apart or a send back.',
        synth: 'The pad. Leaving a loud synth sitting over the vocal is a common mix fault: a sustained part sharing the lead\'s frequency region. Ease it down, pan it, or set it back.',
    };
    // the panel reads whatever is playing: the reference while it is held
    const hP = held ? hierarchy(reference) : h;
    const verdictP = held ? band(reference) : verdict;
    const fightP = held ? (maskingExtra(reference) > TOL.maskExtra ? maskingAdded(reference).worst : null) : fight;
    const pairText = fightP ? `${STEMS[fightP.a].short} · ${STEMS[fightP.b].short}` : 'none';
    // band 1 names its part: "one part off" read as mild beside a vocal twelve dB under
    const worst = verdictP.band === 1 ? verdictP.faults.find((f) => f.kind === 'dominant' || f.kind === 'buried' || f.kind === 'under') : null;
    const lineWord = verdictP.band === 3 ? 'balanced' : verdictP.band === 2 ? 'some levels off' : worst ? `${STEMS[worst.stem].short.toLowerCase()} ${worst.kind === 'dominant' ? 'too loud' : 'buried'}` : verdictP.band === 1 ? 'one part off' : 'a part missing';

    const consoleSlot = (
        <>
            <PlayColumn
                playing={playing}
                onTogglePlay={togglePlay}
                onHoldDry={holdReference}
                level={state.level}
                onLevel={(v) => setState((s) => ({ ...s, level: v }))}
                teach={teach}
                holdLabel="hold: reference"
                holdTitle="Hold to hear the track as released, on the same beat"
                holdWhy="swaps every fader, pan and send to the reference while you hold it, so you hear how far your balance is from it without losing your place"
                playWhy="runs the four bars round"
            />

            {STEM_IDS.map((id) => (
                <div key={id} className={`${styles.sec} ${styles.secStrip}`} data-teach={teach || undefined} data-stem={id} style={{ '--stem': STEMS[id].colour, padding: '8px 12px', gap: 4 }}>
                    <div className={styles.secHead}>
                        <span className={styles.stripName}><i aria-hidden="true" />{STEMS[id].short}</span>
                        <span className={styles.value} data-tone={id === 'vocal' && h.vocalOnTop && !held ? 'green' : undefined}>{fmtDb(shown.fader[id])}</span>
                    </div>
                    <div className={styles.stripBody} style={{ flex: '1 1 auto', height: 'auto', minHeight: 168 }}>
                        <Fader
                            label={`${STEMS[id].label} fader`}
                            value={shown.fader[id]}
                            min={FADER_MIN}
                            max={FADER_MAX}
                            step={0.5}
                            format={fmtDb}
                            colour={STEMS[id].colour}
                            scale={FADER_SCALE}
                            onChange={(v) => fader(id, v)}
                            title={`${STEMS[id].label}: drag up for louder. The dot on the stage moves the same fader`}
                        />
                        <div className={styles.meter} ref={(el) => { meterRefs.current[id] = el; }} aria-hidden="true"><i /></div>
                        <div className={styles.stripDials} style={{ justifyContent: 'space-evenly', gap: 6 }}>
                            <div className={styles.stripDial} style={{ gap: 0 }}>
                                <small style={{ lineHeight: 1.1, marginBottom: 11 }}>Pan</small>
                                <Dial
                                    label={`${STEMS[id].label} pan`}
                                    value={Math.round(shown.pan[id] * 100)}
                                    min={-100}
                                    max={100}
                                    step={5}
                                    size="small"
                                    format={(v2) => fmtPan(v2 / 100)}
                                    pointer={STEMS[id].colour}
                                    pixels={150}
                                    onChange={(v2) => panTo(id, v2 / 100)}
                                    title="Left to right. Drag the dot on the stage sideways for the same thing"
                                />
                                <span className={styles.readout} style={{ lineHeight: 1.1, marginTop: 8 }}>{fmtPan(shown.pan[id])}</span>
                            </div>
                            <div className={styles.stripDial} style={{ gap: 0 }}>
                                <small style={{ lineHeight: 1.1, marginBottom: 11 }}>Send</small>
                                <Dial
                                    label={`${STEMS[id].label} send`}
                                    value={Math.round(shown.send[id] * 100)}
                                    min={0}
                                    max={100}
                                    step={5}
                                    size="small"
                                    format={(v2) => fmtSend(v2 / 100)}
                                    pointer="var(--teal)"
                                    pixels={150}
                                    onChange={(v2) => sendTo(id, v2 / 100)}
                                    title="How much of this part goes to the shared reverb: further back, not quieter"
                                />
                                <span className={styles.readout} style={{ lineHeight: 1.1, marginTop: 8 }}>{fmtSend(shown.send[id])}</span>
                            </div>
                        </div>
                    </div>
                    <Why>{stripWhy[id]}</Why>
                </div>
            ))}

            <div className={`${styles.sec} ${styles.secHear}`} data-teach={teach || undefined} data-desk="true">
                <div className={styles.secHead}><span className={styles.eyebrow}>What you should hear</span></div>
                <div className={styles.stats} aria-live="polite">
                    <div><b>{STEMS[hP.top].short}</b><span>loudest, for the ear</span></div>
                    <div><b>{hP.vocalOnTop ? 'yes' : 'no'}</b><span>vocal on top, drums aside</span></div>
                    <div><b>{pairText}</b><span>{fightP ? `share ${bandWords(fightP.bands)}` : 'share a region'}</span></div>
                    {maths
                        ? <div><b>{lineWord}</b><span>balance check{ext ? <span className={styles.ext}>EXT</span> : null}</span></div>
                        : <div><b>{held ? 'reference' : 'yours'}</b><span>what is playing</span></div>}
                </div>
                {teach ? <div className={styles.meaning}>all from the files and the faders, weighted for the ear</div> : null}
                <Legal />
                <Why>Every word here comes from the song&apos;s measured levels and the five strips: which part is loudest for the ear, whether the vocal sits on top, which two parts share a frequency region beyond the release, and an overall check on your balance.</Why>
            </div>
        </>
    );

    const bar = (
        <>
            <Presets presets={PRESETS} presetId={state.presetId} onPreset={choosePreset} wrap />
            <div className={styles.say} data-mode={mode} data-depth={depth}>{say}</div>
            <MoreButton open={further} onOpen={() => setFurther(true)} />
        </>
    );

    const more = further ? (
        <div className={styles.moreItem}>
            <span className={styles.eyebrow}>Sum</span>
            <Chips label="Sum" options={MONO_OPTIONS} value={state.mono ? 'mono' : 'stereo'} onChange={(id) => chooseMono(id === 'mono')} />
            <span className={styles.chipNote}>{state.mono ? 'left and right summed: every pan is back in the centre' : 'fold to mono to check the pans have not done the balancing'}</span>
        </div>
    ) : null;

    const stage = (
        <>
            <canvas
                ref={canvasRef}
                aria-label={
                    maths
                        ? (ext
                            ? 'The stereo picture seen from above with draggable part dots, and below it the ladder showing each file, its trim, your fader and what you hear'
                            : 'The stereo picture seen from above with draggable part dots, and below it the live spectrum of every part with any shared masking region marked')
                        : 'The stereo picture seen from above, with two speakers at the top and a listener at the bottom. Drag any part dot sideways to pan or up and down to change its level'
                }
                role="img"
                style={{ touchAction: 'none' }}
                onPointerDown={onStageDown}
                onPointerMove={onStageMove}
                onPointerUp={onStageUp}
                onPointerCancel={onStageUp}
                onPointerLeave={(e) => {
                    if (!dragRef.current) {
                        setHover(null);
                        e.currentTarget.style.cursor = 'default';
                    }
                }}
            />
            <div ref={noteRef} className={styles.stageNote}>
                <b>{SONG.title} · {SONG.bpm} bpm<span ref={barRef} style={{ '--read': '13ch' }} /></b>
                <span>{ORIENTS[depth] || ORIENTS.core}</span>
            </div>
            <div ref={legendRef} className={`${styles.stageLegend} ${styles.legendTop}`} aria-hidden="true">
                {STEM_IDS.map((id) => <span key={id}><i style={{ background: STEMS[id].colour, borderRadius: '50%' }} />{STEMS[id].short}</span>)}
                <span><i style={{ background: 'transparent', border: '1.5px dashed #fff', borderRadius: '50%' }} />reference</span>
                {depth === 'alevel' ? <span><i style={{ background: 'var(--gen-6)', opacity: 0.5 }} />shared</span> : null}
            </div>
            {hover ? (
                <div
                    className={styles.tip}
                    style={{
                        width: teach ? Math.min(270, Math.max(190, hover.stageW - 24)) : 'auto',
                        maxWidth: Math.min(270, Math.max(190, hover.stageW - 24)),
                        left: Math.max(12, Math.min(hover.stageW - (teach ? Math.min(270, hover.stageW - 24) : 196) - 12, hover.x - 98)),
                        top: hover.y + 100 > hover.stageH ? Math.max(44, hover.y - 84) : Math.max(44, hover.y + 18),
                    }}
                >
                    <i>{STEMS[hover.id].label} · {fmtDb(state.fader[hover.id])}</i>
                    <p>
                        Pan {fmtPan(state.pan[hover.id])} · Send {fmtSend(state.send[hover.id])}
                        {teach ? `. ${cap(deltaWord(delta(state, hover.id)))} for the ear. Drag sideways for pan, nearer or further for level.` : ''}
                    </p>
                </div>
            ) : null}
            {!began ? (
                <div className={styles.begin}>
                    <button type="button" className={styles.beginBtn} onClick={() => audio.start()}>
                        <svg width="14" height="14" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 1.2v9.6L11 6z" fill="currentColor" /></svg>
                        <span>
                            Play the bench
                            <small>Five raw stems of one song, arriving at mismatched levels. Headphones help.</small>
                        </span>
                    </button>
                </div>
            ) : null}
        </>
    );

    return (
        <BenchFrame
            code={CODE}
            title={TITLE}
            orientation={ORIENTS[depth] || ORIENTS.core}
            back={back}
            mode={mode}
            onMode={setMode}
            depth={depth}
            onDepth={chooseDepth}
            stage={stage}
            bar={bar}
            more={more}
            console={consoleSlot}
            drawerTabs={drawerTabs}
        />
    );
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
