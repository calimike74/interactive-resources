'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import BenchFrame from '@/components/bench/BenchFrame';
import { Dial, Chips, Why, MoreButton } from '@/components/bench/controls';
import { PlayColumn, Presets, Legal, ExamCallout, useBenchMode, useBenchDepth, DEPTHS } from '@/components/bench/BenchBits';
import { useBenchAudio, glide } from '@/components/bench/useBenchAudio';
import styles from '@/components/bench/bench.module.css';
import { memberTopicHref, useStudioArrival } from '@/lib/studio-return';
import { isTextHeld } from '@/lib/bench/held-papers';
import { FILES, PATTERNS, SOURCE_IDS, scheduleBar } from '@/lib/bench/sources';
import { DEPTH_LINES, DEPTH_TEACH, judge, open as openMachine, hearingLine, nextMove } from '@/lib/bench/comp-depth';
import {
    MODE_IDS,
    MODES,
    DEFAULT_STATE,
    PRESETS,
    applyPreset,
    setParam,
    loopOf,
    runLoop,
    gainCurve,
    transferCurve,
    outputDb,
    makeupDb,
    levelTrimDb,
    staticGainDb,
    ratioLabel,
    hasRatio,
    hasKnee,
    isDownward,
    attackWord,
    releaseWord,
    fromPos,
    toPos,
    fmtDb,
    fmtMs,
    THRESH_MIN,
    THRESH_MAX,
    RATIO_MIN,
    RATIO_MAX,
    KNEE_MAX,
    ATTACK_MIN,
    ATTACK_MAX,
    RELEASE_MIN,
    RELEASE_MAX,
    MAKEUP_MAX,
} from '@/lib/bench/comp-model';
import { topicLabel } from '@/lib/naming';

// The Dynamics bench (1.9), third bench to the Bench Standard. One set of
// numbers makes the sound and the picture: lib/bench/comp-model.js runs the
// gain computer over the loop's envelope once, the GainNode below plays that
// gain series as an automation curve, and the stage draws the same series
// against the beat. Three jobs (lib/bench/comp-depth.js): Core shows,
// A-level judges the way the paper does, Extension opens the machine.

const CODE = topicLabel('dynamics'); // the topic's one name, lib/naming.json
const TITLE = 'Dynamics bench';
// What the stage is, for the depth: three levels, three pictures (28 Aug 2026).
const ORIENTS = {
    core: 'Drag the gold threshold line: the coral band is what is being taken off.',
    alevel: 'Drag the gold threshold: the coral is what the compressor takes off.',
    extension: 'Dotted coral is what the gain computer asks for; the band is what attack and release allow.',
};
const BPM = 110;
const LANE_MIN = -48; // the lane's floor in dB; 0 dB at the top
const GRID_DB = [0, -12, -24, -36, -48];
const GR_MAX = 24; // GR meter scale: 0 dB to -24 dB
const GR_TICKS_V = [0, -3, -6, -12, -24];
const GR_TICKS_H = [0, -6, -12, -24];
const CURVE_N = 97;
const dbToLin = (db) => Math.pow(10, db / 20);

// ---- the graph ------------------------------------------------------------
// input → comp (the gain series, by automation) → makeup → wet → master, with
// a dry path for hold-dry. The loop's curve is booked when the scheduler
// starts bar one of the pattern; a change mid-loop is re-booked from where
// the loop is now, so a dial move is heard at once.
function buildDynGraph(ctx, input, master) {
    const dry = ctx.createGain();
    dry.gain.value = 0;
    input.connect(dry);
    dry.connect(master);

    const comp = ctx.createGain();
    const makeup = ctx.createGain();
    const trim = ctx.createGain();
    const wet = ctx.createGain();
    input.connect(comp);
    comp.connect(makeup);
    makeup.connect(trim);
    trim.connect(wet);
    wet.connect(master);

    let curve = null; // Float32Array of linear gain over the loop
    let loopStart = null;
    let loopDur = 0;
    let dryHeld = false;

    function book(at, dur) {
        if (!curve || dur <= 0.02) return;
        try {
            comp.gain.setValueCurveAtTime(curve, at, dur - 0.002);
        } catch { /* an overlap: the next loop start books it cleanly */ }
    }
    // Called by the scheduler at bar one of the pattern.
    function schedule(barStart, dur) {
        loopStart = barStart;
        loopDur = dur;
        book(barStart, dur);
    }
    // Re-book the rest of the loop from where it is now.
    function rebook() {
        if (!curve || loopStart == null || !loopDur) return;
        const now = ctx.currentTime;
        try {
            if (comp.gain.cancelAndHoldAtTime) comp.gain.cancelAndHoldAtTime(now);
            else { comp.gain.cancelScheduledValues(now); comp.gain.setValueAtTime(comp.gain.value, now); }
        } catch { /* nothing scheduled */ }
        const pos = now - loopStart;
        if (pos < 0) { book(loopStart, loopDur); return; }
        const inLoop = pos % loopDur;
        const idx = Math.min(curve.length - 1, Math.floor((inLoop / loopDur) * curve.length));
        const rest = curve.subarray(idx);
        const at = now + 0.005;
        const dur = loopDur - inLoop - 0.005;
        if (dur <= 0.02 || rest.length < 2) return;
        try {
            comp.gain.setValueCurveAtTime(rest, at, dur - 0.002);
        } catch { /* the loop start books the next one */ }
    }
    function setCurve(next) {
        curve = next;
        rebook();
    }
    function set(state, trimDb) {
        glide(makeup.gain, dbToLin(makeupDb(state)), ctx);
        glide(trim.gain, dbToLin(trimDb), ctx);
        glide(wet.gain, dryHeld ? 0 : 1, ctx);
        glide(dry.gain, dryHeld ? 1 : 0, ctx);
    }
    function holdDry(held) {
        dryHeld = held;
        glide(wet.gain, held ? 0 : 1, ctx);
        glide(dry.gain, held ? 1 : 0, ctx);
    }
    function clear() {
        try { comp.gain.cancelScheduledValues(ctx.currentTime); comp.gain.setValueAtTime(1, ctx.currentTime); } catch { /* fine */ }
        loopStart = null;
    }
    function position() {
        if (loopStart == null || !loopDur) return null;
        const pos = ctx.currentTime - loopStart;
        if (pos < 0) return 0;
        return (pos % loopDur) / loopDur;
    }
    // For scripts/check-bench.mjs: the gain the node is at right now.
    if (typeof window !== 'undefined') window.__benchGainProbe = () => comp.gain.value;
    return { set, setCurve, schedule, holdDry, clear, position };
}

// ---- the bench ------------------------------------------------------------
export default function DynamicsBench({ back }) {
    const [state, setState] = useState(DEFAULT_STATE);
    const [further, setFurther] = useState(false);
    const [match, setMatch] = useState(false);
    const [mode, setMode] = useBenchMode();
    const [depth, setDepth] = useBenchDepth();
    const [hover, setHover] = useState(null);
    const [last, setLast] = useState('threshold');
    const [announce, setAnnounce] = useState(null);
    const [loopTick, setLoopTick] = useState(0);
    const stateRef = useRef(state);
    stateRef.current = state;
    const hoverRef = useRef(null);
    hoverRef.current = hover;
    const { studioOrigin } = useStudioArrival();
    const teach = mode === 'teacher';
    const ext = depth === 'extension';
    const maths = depth !== 'core';

    const pattern = PATTERNS[state.source];
    const def = MODES[state.mode];
    const down = isDownward(state.mode);

    // The loop's envelope, once per source, from the decoded buffers.
    const loopsRef = useRef({});
    const graphRef = useRef(null);
    const onSchedule = useCallback((tick) => {
        const pat = PATTERNS[stateRef.current.source];
        const first = scheduleBar(pat, tick);
        if (first) graphRef.current?.schedule(tick.barStart, pat.bars * tick.beatsPerBar * tick.beatSec);
    }, []);
    const buildGraph = useCallback((ctx, input, master) => {
        const g = buildDynGraph(ctx, input, master);
        graphRef.current = g;
        return g;
    }, []);
    const audio = useBenchAudio({ files: FILES, bpm: BPM, onSchedule, buildGraph });
    const { ctxRef, nodesRef, began, playing, ready, getBuffer } = audio;
    const playingRef = useRef(false);
    playingRef.current = playing;

    useEffect(() => {
        if (!ready) return;
        let changed = false;
        for (const id of SOURCE_IDS) {
            if (loopsRef.current[id]) continue;
            const buffers = {};
            for (const step of PATTERNS[id].steps) buffers[step.name] = getBuffer(step.name);
            const loop = loopOf(PATTERNS[id], buffers, BPM);
            if (loop) { loopsRef.current[id] = loop; changed = true; }
        }
        if (changed) setLoopTick((t) => t + 1);
    }, [ready, getBuffer]);

    const loop = loopsRef.current[state.source] || null;
    // Everything the stage draws and the console reads, from one run.
    const run = useMemo(() => (loop ? runLoop(state, loop.envDb, loop.dtMs) : null), [state, loop, loopTick]); // eslint-disable-line react-hooks/exhaustive-deps
    const stats = run ? run.stats : null;
    const runRef = useRef(run);
    runRef.current = run;
    const loopRef = useRef(loop);
    loopRef.current = loop;
    // Level match: set the output so the loudest moment is as loud as before.
    const trimDb = match && stats ? levelTrimDb(state, stats) : 0;

    useEffect(() => { if (run) graphRef.current?.setCurve(gainCurve(run.gainDb)); }, [run, began]);
    useEffect(() => { graphRef.current?.set(state, trimDb); }, [state, trimDb, began]);
    useEffect(() => {
        const ctx = ctxRef.current;
        const nodes = nodesRef.current;
        if (ctx && nodes) glide(nodes.level.gain, state.level, ctx);
    }, [state.level, began, ctxRef, nodesRef]);

    const touch = (what) => { setLast(what); setAnnounce(null); };
    const chooseDepth = (id) => { setDepth(id); setAnnounce(id); };
    const patch = (p, what) => { setState((s) => setParam(s, p)); touch(what); };
    const chooseMode = (id) => { setState((s) => ({ ...setParam(s, {}), mode: id })); touch('mode'); };
    const choosePreset = (id) => {
        const preset = PRESETS.find((p) => p.id === id);
        if (!preset) return;
        const next = applyPreset(stateRef.current, id);
        const fresh = next.source !== stateRef.current.source;
        stateRef.current = next;
        setState(next);
        touch('preset');
        if (fresh && playingRef.current) audio.restart();
    };
    const chooseSource = (id) => {
        stateRef.current = { ...stateRef.current, source: id };
        setState((s) => ({ ...s, source: id }));
        touch('source');
        if (playingRef.current) audio.restart();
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

    // ---- stage ----
    const canvasRef = useRef(null);
    const handleRef = useRef(null);
    const dragRef = useRef(null);
    const hoverHandleRef = useRef(null); // 'knee' | 'lane' | null, works in Student and Teacher
    const depthRef = useRef(depth);
    depthRef.current = depth;
    const probeRef = useRef(null); // an input level the student is reading off the drawing
    const trailRef = useRef({ run: null, w: 0, h: 0, pts: [] }); // Extension: where the live dot has been
    const legendRef = useRef(null); // the legend's width, so the setting label stops short of it
    const legendWRef = useRef(0);
    const noteRef = useRef(null); // the stage caption's bottom, so stacked phone plots never collide with it
    const noteBottomRef = useRef({ w: 0, d: '', bottom: 0 });
    const frameRef = useRef(0);
    // Three levels, three pictures (Mike, 28 Aug 2026). Core: the lane alone,
    // the loop against the beat. A-level: the paper's drawing at the left,
    // input across and output up, sharing the lane's dB axis, with a probe
    // the student drags to read a level off. Extension: the same, plus what
    // the gain computer asks for against what attack and release let it
    // apply, and the dot's trail leaving the curve by that lag.
    const stageOf = (d) => (d === 'core' ? 'lane' : d === 'alevel' ? 'graph' : 'machine');
    const geom = (w, h, d, noteBottom) => {
        const stack = w < 640;
        if (stack) {
            const padL = 44;
            const padR = 18;
            const x0 = padL;
            const x1 = w - padR;
            const plotW = Math.max(80, x1 - x0);
            const labelX = padL - 5;
            const bottom = h - 22;
            if (d === 'core') {
                const meterY = Math.max(70, Math.ceil(noteBottom) + 18);
                const laneTop = meterY + 36;
                const laneH = Math.max(60, bottom - laneTop);
                return {
                    stack: true,
                    short: false,
                    graph: null,
                    meter: { horiz: true, x: x0, y: meterY, w: plotW, h: 10, showTicks: true },
                    lane: { x0, x1, w: plotW, top: laneTop, bottom, plotH: laneH, labelX },
                };
            }
            const top = Math.max(70, Math.ceil(noteBottom) + 20);
            const availH = Math.max(120, bottom - top);
            const midGap = availH < 190 ? 54 : 62;
            const plotsH = Math.max(80, availH - midGap);
            const graphH = Math.round(plotsH * 0.52);
            const graphBottom = top + graphH;
            const meterY = graphBottom + (availH < 190 ? 26 : 30);
            const laneTop = graphBottom + midGap;
            const laneH = Math.max(40, bottom - laneTop);
            return {
                stack: true,
                short: false,
                graph: { x0, x1, w: plotW, top, bottom: graphBottom, plotH: graphH, labelX },
                meter: { horiz: true, x: x0, y: meterY, w: plotW, h: 10, showTicks: true },
                lane: { x0, x1, w: plotW, top: laneTop, bottom, plotH: laneH, labelX },
            };
        }
        const short = h < 270;
        const padR = 22;
        const top = short ? 58 : 66;
        const bottom = h - (short ? 26 : 38);
        const plotH = Math.max(60, bottom - top);
        const showTicks = plotH >= 145;
        const meterW = 18;
        if (d === 'core') {
            const meterX = 20;
            const labelX = meterX + meterW + (showTicks ? 80 : 56); // clear of the meter's own scale, so the two read apart
            const laneX0 = labelX + 8;
            const laneX1 = w - padR;
            return {
                stack: false,
                short,
                graph: null,
                meter: { horiz: false, x: meterX, y: top, w: meterW, h: plotH, showTicks },
                lane: { x0: laneX0, x1: laneX1, w: Math.max(80, laneX1 - laneX0), top, bottom, plotH, labelX },
            };
        }
        const x0 = w < 760 ? 50 : 60;
        const afterCurve = 46;
        const afterMeter = showTicks ? 42 : 38;
        const midGap = afterCurve + meterW + afterMeter;
        const maxGw = Math.min(310, Math.floor((w - x0 - padR - midGap) * 0.42));
        const gw = Math.round(Math.max(150, Math.min(plotH * 1.3, maxGw)));
        const gx1 = x0 + gw;
        const meterX = gx1 + afterCurve;
        const laneX0 = meterX + meterW + afterMeter;
        const laneX1 = w - padR;
        return {
            stack: false,
            short,
            graph: { x0, x1: gx1, w: gw, top, bottom, plotH, labelX: x0 - 8 },
            meter: { horiz: false, x: meterX, y: top, w: meterW, h: plotH, showTicks },
            lane: { x0: laneX0, x1: laneX1, w: Math.max(80, laneX1 - laneX0), top, bottom, plotH, labelX: x0 - 8 },
        };
    };
    const yOfPlot = (db, box) => box.top + ((0 - Math.max(LANE_MIN, Math.min(0, db))) / (0 - LANE_MIN)) * box.plotH;
    const dbOfPlotY = (y, box) => 0 - ((y - box.top) / box.plotH) * (0 - LANE_MIN);
    const xOfIn = (db, g) => g.graph.x0 + ((Math.max(LANE_MIN, Math.min(0, db)) - LANE_MIN) / (0 - LANE_MIN)) * g.graph.w;
    const inOfX = (x, g) => LANE_MIN + ((x - g.graph.x0) / g.graph.w) * (0 - LANE_MIN);
    const num = (v) => (Math.abs(v) < 0.05 ? '0' : `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(1).replace(/\.0$/, '')}`);

    useEffect(() => {
        const first = canvasRef.current;
        if (!first) return undefined;
        let raf = 0;
        const css = getComputedStyle(first.parentElement);
        const v = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
        const col = {
            gold: v('--gold-bright', '#f0d48a'),
            green: v('--gen-1', '#7fb39b'),
            coral: v('--gen-6', '#d08a80'),
            blue: v('--gen-2', '#7fb0c4'),
            purple: '#a395c9',
            plate: css.backgroundColor && css.backgroundColor !== 'rgba(0, 0, 0, 0)' ? css.backgroundColor : '#17172b',
            inkSoft: 'rgba(255, 255, 255, 0.62)',
            inkFaint: 'rgba(255, 255, 255, 0.38)',
            grid: 'rgba(255, 255, 255, 0.08)',
            beat: 'rgba(255, 255, 255, 0.08)',
            downbeat: 'rgba(255, 255, 255, 0.22)',
            ghost: 'rgba(255, 255, 255, 0.34)',
            zero: 'rgba(255, 255, 255, 0.26)',
        };
        const monoFace = v('--sans', 'sans-serif');
        const mono = `11.5px ${monoFace}`;
        const monoSmall = `10px ${monoFace}`;
        const peakState = { run: null, val: 0, start: 0, holdUntil: 0, lastMs: 0 };

        function draw() {
            const canvas = canvasRef.current;
            if (!canvas) { raf = requestAnimationFrame(draw); return; }
            const g2 = canvas.getContext('2d');
            const s = stateRef.current;
            const r = runRef.current;
            const lp = loopRef.current;
            const d = depthRef.current;
            const dpr = window.devicePixelRatio || 1;
            const w = canvas.clientWidth;
            const h = canvas.clientHeight;
            if (w < 10 || h < 10) { raf = requestAnimationFrame(draw); return; }
            if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
                canvas.width = Math.round(w * dpr);
                canvas.height = Math.round(h * dpr);
            }
            g2.setTransform(dpr, 0, 0, dpr, 0, 0);
            g2.clearRect(0, 0, w, h);

            if (noteRef.current && (noteBottomRef.current.w !== w || noteBottomRef.current.d !== d || frameRef.current % 20 === 0)) {
                noteBottomRef.current = { w, d, bottom: noteRef.current.offsetTop + noteRef.current.offsetHeight };
            }
            const noteBottom = noteBottomRef.current.bottom || (w < 640 ? 58 : 32);
            const g = geom(w, h, d, noteBottom);
            const gp = g.graph;
            const ln = g.lane;
            const mt = g.meter;
            const pat = PATTERNS[s.source];
            const bars = pat.bars;
            const xOfFrac = (f) => ln.x0 + f * ln.w;
            const yOfL = (db) => yOfPlot(db, ln);
            const yOfG = (db) => yOfPlot(db, gp);
            const laneRowY = ln.bottom + (g.stack || g.short ? 14 : 15);
            const sDef = MODES[s.mode];
            const sDown = isDownward(s.mode);
            const axisFont = g.stack ? `10px ${monoFace}` : mono;

            // the beat, as faint lines down the lane
            g2.lineWidth = 1;
            g2.font = axisFont;
            const beats = bars * 4;
            for (let b = 0; b < beats; b += 1) {
                const x = Math.round(xOfFrac(b / beats)) + 0.5;
                const downbeat = b % 4 === 0;
                g2.strokeStyle = downbeat ? col.downbeat : col.beat;
                g2.beginPath(); g2.moveTo(x, ln.top - 4); g2.lineTo(x, ln.bottom + 4); g2.stroke();
                if (downbeat) { g2.fillStyle = col.inkFaint; g2.textAlign = 'left'; g2.fillText(`bar ${b / 4 + 1}`, x + 6, laneRowY); }
            }

            // the dB grid across the lane (and across the curve on desktop, sharing one scale)
            const laneSparse = ln.plotH < 85;
            for (const db of GRID_DB) {
                const y = Math.round(yOfL(db)) + 0.5;
                g2.strokeStyle = db === 0 ? col.zero : col.grid;
                g2.beginPath();
                if (gp && !g.stack) { g2.moveTo(gp.x0, y); g2.lineTo(gp.x1, y); }
                g2.moveTo(ln.x0, y); g2.lineTo(ln.x1, y);
                g2.stroke();
                if (!laneSparse || db === 0 || db === -24 || db === -48) {
                    g2.fillStyle = col.inkFaint; g2.textAlign = 'right';
                    g2.fillText(String(db), ln.labelX, y + 3.5);
                }
            }

            // the loop: input as a ghost line, output filled, from the same series
            if (r && lp) {
                const n = lp.envDb.length;
                const cols = Math.max(1, Math.floor(ln.w));
                const colMax = (arr, i, sign, floor) => {
                    const i0 = Math.floor((i / cols) * n);
                    const i1 = Math.max(i0 + 1, Math.floor(((i + 1) / cols) * n));
                    let m = floor;
                    for (let k = i0; k < i1 && k < n; k += 1) if (sign * arr[k] > m) m = sign * arr[k];
                    return m;
                };
                const level = (arr, i) => colMax(arr, i, 1, LANE_MIN - 10);
                const grAt = (i) => colMax(r.gainDb, i, -1, 0);
                g2.beginPath();
                g2.moveTo(ln.x0, ln.bottom);
                for (let i = 0; i <= cols; i += 1) g2.lineTo(ln.x0 + i, yOfL(level(r.outDb, i)));
                g2.lineTo(ln.x0 + cols, ln.bottom);
                g2.closePath();
                // Craft pass 29 Aug 2026: the body of the sound is a lit
                // volume, not a flat wash. Densest at the floor where the
                // level sits, thinning as it rises, with its own top edge
                // picked out so the shape of the loop reads at a glance.
                const bodyFill = g2.createLinearGradient(0, ln.top, 0, ln.bottom);
                bodyFill.addColorStop(0, 'rgba(127, 179, 155, 0.16)');
                bodyFill.addColorStop(0.55, 'rgba(127, 179, 155, 0.30)');
                bodyFill.addColorStop(1, 'rgba(127, 179, 155, 0.46)');
                g2.fillStyle = bodyFill; g2.fill();
                g2.beginPath();
                for (let i = 0; i <= cols; i += 1) { const y = yOfL(level(r.outDb, i)); if (i === 0) g2.moveTo(ln.x0 + i, y); else g2.lineTo(ln.x0 + i, y); }
                g2.strokeStyle = 'rgba(178, 221, 203, 0.75)'; g2.lineWidth = 1; g2.stroke();
                g2.beginPath();
                for (let i = 0; i <= cols; i += 1) { const y = yOfL(level(lp.envDb, i)); if (i === 0) g2.moveTo(ln.x0 + i, y); else g2.lineTo(ln.x0 + i, y); }
                g2.strokeStyle = col.ghost; g2.lineWidth = 1; g2.stroke();
                // gain reduction, hanging from the top: the same scale, coral
                g2.beginPath();
                g2.moveTo(ln.x0, ln.top);
                for (let i = 0; i <= cols; i += 1) g2.lineTo(ln.x0 + i, yOfL(-grAt(i)));
                g2.lineTo(ln.x0 + cols, ln.top);
                g2.closePath();
                const grFill = g2.createLinearGradient(0, ln.top, 0, ln.bottom);
                grFill.addColorStop(0, 'rgba(208, 138, 128, 0.40)');
                grFill.addColorStop(1, 'rgba(208, 138, 128, 0.10)');
                g2.fillStyle = grFill; g2.fill();
                g2.beginPath();
                for (let i = 0; i <= cols; i += 1) { const y = yOfL(-grAt(i)); if (i === 0) g2.moveTo(ln.x0 + i, y); else g2.lineTo(ln.x0 + i, y); }
                g2.strokeStyle = col.coral; g2.lineWidth = 1.25; g2.stroke(); g2.lineWidth = 1;
                // Extension: what the gain computer asked for, before attack and release
                if (d === 'extension' && r.wantDb) {
                    const wantAt = (i) => colMax(r.wantDb, i, -1, 0);
                    g2.setLineDash([2, 3]); g2.strokeStyle = col.coral; g2.globalAlpha = 0.9;
                    g2.beginPath();
                    for (let i = 0; i <= cols; i += 1) { const y = yOfL(-wantAt(i)); if (i === 0) g2.moveTo(ln.x0 + i, y); else g2.lineTo(ln.x0 + i, y); }
                    g2.stroke(); g2.setLineDash([]); g2.globalAlpha = 1;
                }
            }

            // the threshold: the gold line, with its handle at the right
            const ty = Math.round(yOfL(s.threshold)) + 0.5;
            g2.strokeStyle = col.gold; g2.lineWidth = 1.5;
            g2.setLineDash(s.on ? [] : [4, 4]);
            if (s.on) { g2.shadowColor = 'rgba(240, 212, 138, 0.55)'; g2.shadowBlur = 8; }
            g2.beginPath(); g2.moveTo(ln.x0, ty); g2.lineTo(ln.x1, ty); g2.stroke();
            g2.shadowBlur = 0;
            g2.setLineDash([]); g2.lineWidth = 1;
            const hx = ln.x1 - 12; const hy = ty;
            const laneHovered = hoverHandleRef.current === 'lane' || dragRef.current?.where === 'lane' || dragRef.current?.where === 'knee';
            g2.beginPath(); g2.arc(hx, hy, 7, 0, Math.PI * 2); g2.fillStyle = col.gold; g2.fill();
            g2.beginPath(); g2.arc(hx, hy, laneHovered ? 12 : 11, 0, Math.PI * 2); g2.strokeStyle = '#ffffff'; g2.lineWidth = laneHovered ? 1.5 : 1; g2.stroke(); g2.lineWidth = 1;
            g2.fillStyle = col.gold; g2.font = axisFont; g2.textAlign = 'left';
            const tLabel = `threshold ${fmtDb(s.threshold)}`;
            g2.fillText(tLabel, ln.x0 + 6, ty > ln.top + 18 ? ty - 5 : ty + 14);

            // the playhead, and where the loop is
            const ag = graphRef.current;
            const frac = playingRef.current && ag ? ag.position() : null;
            let idx = null;
            if (frac != null && r) {
                const x = Math.round(xOfFrac(frac)) + 0.5;
                g2.strokeStyle = 'rgba(255,255,255,0.7)'; g2.beginPath(); g2.moveTo(x, ln.top - 4); g2.lineTo(x, ln.bottom + 4); g2.stroke();
                idx = Math.min(r.outDb.length - 1, Math.floor(frac * r.outDb.length));
            }

            // live gain reduction from the same series as the white dot and the shading
            const liveGr = idx != null && r ? r.gainDb[idx] : 0;
            const liveGrClean = Math.abs(liveGr) < 0.05 ? 0 : liveGr;
            const grMag = Math.max(0, -liveGr);
            const clampedMag = Math.min(GR_MAX, grMag);
            const nowMs = performance.now();
            const dtSec = peakState.lastMs ? Math.min(0.1, (nowMs - peakState.lastMs) / 1000) : 0;
            peakState.lastMs = nowMs;
            if (peakState.run !== r) {
                peakState.run = r;
                peakState.val = clampedMag;
                peakState.start = clampedMag;
                peakState.holdUntil = nowMs + 180;
            } else if (clampedMag >= peakState.val) {
                peakState.val = clampedMag;
                peakState.start = clampedMag;
                peakState.holdUntil = nowMs + 180;
            } else if (nowMs > peakState.holdUntil) {
                const rate = Math.max(1.5, peakState.start / 0.85);
                peakState.val = Math.max(clampedMag, peakState.val - rate * dtSec);
            }
            // past the meter's floor (a shut gate takes 80 dB off) the number means little: say it is shut
            const grReadout = grMag > 48 ? 'shut' : `${liveGrClean.toFixed(1)} dB`;

            // the gain-reduction meter: vertical bar on desktop, horizontal bar on phone
            const mx = Math.round(mt.x);
            const my = Math.round(mt.y);
            const mw = Math.round(mt.w);
            const mh = Math.round(mt.h);
            g2.fillStyle = 'rgba(0, 0, 0, 0.28)';
            g2.fillRect(mx, my, mw, mh);
            if (!mt.horiz) {
                g2.strokeStyle = col.grid; g2.lineWidth = 1;
                for (const db of [-3, -6, -12]) {
                    const yTick = Math.round(my + (-db / GR_MAX) * mh) + 0.5;
                    g2.beginPath(); g2.moveTo(mx + 1, yTick); g2.lineTo(mx + mw - 1, yTick); g2.stroke();
                }
                const innerH = Math.max(0, mh - 2);
                const fillH = (clampedMag / GR_MAX) * innerH;
                if (fillH > 0.4) {
                    g2.fillStyle = col.coral;
                    g2.fillRect(mx + 1, my + 1, mw - 2, fillH);
                }
                if (peakState.val > 0.05) {
                    const py = Math.round(my + 1 + (peakState.val / GR_MAX) * Math.max(0, innerH - 2));
                    g2.fillStyle = '#f5cdc6';
                    g2.fillRect(mx + 1, py, mw - 2, 2);
                }
                g2.strokeStyle = 'rgba(255, 255, 255, 0.18)'; g2.lineWidth = 1;
                g2.strokeRect(mx + 0.5, my + 0.5, mw - 1, mh - 1);
                g2.font = monoSmall; g2.textAlign = 'left';
                for (const db of GR_TICKS_V) {
                    const yTick = Math.round(my + (-db / GR_MAX) * mh) + 0.5;
                    g2.strokeStyle = db === 0 ? col.zero : col.inkFaint;
                    g2.beginPath(); g2.moveTo(mx + mw, yTick); g2.lineTo(mx + mw + 3, yTick); g2.stroke();
                    if (mt.showTicks) {
                        g2.fillStyle = col.inkFaint;
                        g2.fillText(String(db), mx + mw + 5, yTick + 3.5);
                    }
                }
                // "GR" and its live value share the row above the meter, clear of the curve's "in" label below
                g2.font = `11px ${monoFace}`;
                const grW = g2.measureText('GR ').width;
                const grX = Math.max(8, mx + mw / 2 - (grW + g2.measureText(grReadout).width) / 2);
                g2.textAlign = 'left';
                g2.fillStyle = col.inkSoft; g2.fillText('GR ', grX, my - 10);
                g2.fillStyle = grMag > 0.05 ? col.coral : col.inkSoft;
                g2.fillText(grReadout, grX + grW, my - 10);
            } else {
                g2.strokeStyle = col.grid; g2.lineWidth = 1;
                for (const db of [-6, -12]) {
                    const xTick = Math.round(mx + mw - (-db / GR_MAX) * mw) + 0.5;
                    g2.beginPath(); g2.moveTo(xTick, my + 1); g2.lineTo(xTick, my + mh - 1); g2.stroke();
                }
                const innerW = Math.max(0, mw - 2);
                const fillW = (clampedMag / GR_MAX) * innerW;
                if (fillW > 0.4) {
                    g2.fillStyle = col.coral;
                    g2.fillRect(mx + mw - 1 - fillW, my + 1, fillW, mh - 2);
                }
                if (peakState.val > 0.05) {
                    const px = Math.round(mx + mw - 1 - (peakState.val / GR_MAX) * Math.max(0, innerW - 2)) - 2;
                    g2.fillStyle = '#f5cdc6';
                    g2.fillRect(Math.max(mx + 1, px), my + 1, 2, mh - 2);
                }
                g2.strokeStyle = 'rgba(255, 255, 255, 0.18)'; g2.lineWidth = 1;
                g2.strokeRect(mx + 0.5, my + 0.5, mw - 1, mh - 1);
                g2.font = `10.5px ${monoFace}`;
                g2.fillStyle = col.inkSoft; g2.textAlign = 'left';
                g2.fillText('GR', mx, my - 4);
                g2.fillStyle = grMag > 0.05 ? col.coral : col.inkSoft; g2.textAlign = 'right';
                g2.fillText(grReadout, mx + mw, my - 4);
                g2.font = `9.5px ${monoFace}`;
                for (const db of GR_TICKS_H) {
                    const xTick = Math.round(mx + mw - (-db / GR_MAX) * mw) + 0.5;
                    g2.strokeStyle = db === 0 ? col.zero : col.inkFaint;
                    g2.beginPath(); g2.moveTo(xTick, my + mh); g2.lineTo(xTick, my + mh + 3); g2.stroke();
                    g2.fillStyle = col.inkFaint;
                    g2.textAlign = db === 0 ? 'right' : db === -24 ? 'left' : 'center';
                    g2.fillText(String(db), xTick, my + mh + 12);
                }
            }

            // the chosen setting, for the depth (desktop only; stacked phone stays uncluttered)
            if (!g.stack) {
                const segs = [`${sDef.label}, ${fmtDb(s.threshold)}`];
                if (hasRatio(s.mode) || s.mode === 'limiter') segs.push(ratioLabel(s));
                segs.push(`${fmtMs(s.attack)} in, ${fmtMs(s.release)} out`);
                if (r && !sDown) segs.push(`up to ${fmtDb(-r.stats.maxGr).replace('−', '')} off`);
                if (r && sDown) segs.push(`${s.mode === 'gate' ? 'open' : 'untouched'} ${Math.round(100 - r.stats.overPct)}% of the loop`);
                if (d === 'extension') segs.push(`knee ${hasKnee(s.mode) ? `${s.knee} dB` : 'hard'}`, `make-up ${fmtDb(makeupDb(s))}`);
                g2.fillStyle = col.gold; g2.font = mono; g2.textAlign = 'left';
                if (frameRef.current % 20 === 0 && legendRef.current) legendWRef.current = legendRef.current.getBoundingClientRect().width;
                const room = w - 18 - legendWRef.current - 16 - (ln.x0 + 6);
                let label = segs.join(', ');
                while (segs.length > 3 && g2.measureText(label).width > room) { segs.pop(); label = segs.join(', '); }
                g2.fillText(label, ln.x0 + 6, ln.top - 10);
            }
            frameRef.current += 1;

            // the paper's drawing: input across, output up
            let kx = null;
            let ky = null;
            if (gp) {
                const xIn = (db) => xOfIn(db, g);
                const graphRowY = gp.bottom + (g.stack ? 12 : g.short ? 14 : 15);
                if (g.stack) {
                    const graphSparse = gp.plotH < 85;
                    g2.font = axisFont;
                    for (const db of GRID_DB) {
                        const y = Math.round(yOfG(db)) + 0.5;
                        g2.strokeStyle = db === 0 ? col.zero : col.grid;
                        g2.beginPath(); g2.moveTo(gp.x0, y); g2.lineTo(gp.x1, y); g2.stroke();
                        if (!graphSparse || db === 0 || db === -24 || db === -48) {
                            g2.fillStyle = col.inkFaint; g2.textAlign = 'right';
                            g2.fillText(String(db), gp.labelX, y + 3.5);
                        }
                    }
                }
                g2.strokeStyle = col.grid;
                for (const db of GRID_DB) { const x = Math.round(xIn(db)) + 0.5; g2.beginPath(); g2.moveTo(x, gp.top); g2.lineTo(x, gp.bottom); g2.stroke(); }
                g2.strokeStyle = col.zero;
                g2.beginPath(); g2.moveTo(gp.x0 + 0.5, gp.top); g2.lineTo(gp.x0 + 0.5, gp.bottom + 0.5); g2.lineTo(gp.x1, gp.bottom + 0.5); g2.stroke();
                // unity, out = in, the line the paper wants drawn first
                g2.setLineDash([4, 4]); g2.strokeStyle = col.ghost;
                g2.beginPath(); g2.moveTo(xIn(LANE_MIN), yOfG(LANE_MIN)); g2.lineTo(xIn(0), yOfG(0)); g2.stroke();
                g2.setLineDash([]);
                g2.save();
                // the label keeps clear of the gold threshold ring on the curve
                const thrFrac = (Math.max(LANE_MIN, Math.min(0, s.threshold)) - LANE_MIN) / (0 - LANE_MIN);
                const unityAt = [0.74, 0.88, 0.5].find((c) => Math.abs(c - thrFrac) >= 0.11) ?? 0.74;
                g2.translate(gp.x0 + gp.w * unityAt, gp.bottom - gp.plotH * unityAt);
                g2.rotate(-Math.atan2(gp.plotH, gp.w));
                g2.fillStyle = col.inkFaint; g2.font = monoSmall; g2.textAlign = 'center';
                g2.fillText('unity, out = in', 0, -6);
                g2.restore();
                // the axes, named and ticked
                g2.fillStyle = col.inkFaint; g2.font = axisFont; g2.textAlign = 'center';
                for (const db of GRID_DB) { if (g.stack && db === LANE_MIN) continue; g2.fillText(String(db), xIn(db), graphRowY); } // on a phone the corner -48 is the out axis's
                if (g.stack) {
                    g2.textAlign = 'center';
                    g2.fillText('in →', xIn(-6), graphRowY);
                } else {
                    g2.textAlign = 'left';
                    g2.fillText('in →', gp.x1 + 10, graphRowY);
                }
                g2.save(); g2.translate(g.stack ? 11 : 14, (gp.top + gp.bottom) / 2); g2.rotate(-Math.PI / 2); g2.textAlign = 'center'; g2.fillText('out (dB) ↑', 0, 4); g2.restore();
                // the threshold, on the input axis
                const tx = Math.round(xIn(s.threshold)) + 0.5;
                const tRight = tx > gp.x0 + gp.w / 2;
                g2.setLineDash([4, 4]); g2.strokeStyle = col.gold; g2.globalAlpha = 0.6;
                g2.beginPath(); g2.moveTo(tx, gp.top); g2.lineTo(tx, gp.bottom); g2.stroke();
                g2.setLineDash([]); g2.globalAlpha = 1;
                g2.fillStyle = col.gold; g2.font = monoSmall; g2.textAlign = tRight ? 'right' : 'left';
                g2.fillText(`thr ${fmtDb(s.threshold)}`, tRight ? tx - 8 : tx + 8, gp.top + 13);
                // Extension: the knee, bracketed
                if (d === 'extension' && hasKnee(s.mode) && s.knee > 0) {
                    const kx0 = Math.round(xIn(s.threshold - s.knee / 2)) + 0.5; const kx1 = Math.round(xIn(s.threshold + s.knee / 2)) + 0.5;
                    g2.strokeStyle = col.purple; g2.setLineDash([2, 3]);
                    g2.beginPath(); g2.moveTo(kx0, gp.top); g2.lineTo(kx0, gp.bottom); g2.moveTo(kx1, gp.top); g2.lineTo(kx1, gp.bottom); g2.stroke();
                    g2.setLineDash([]);
                    g2.fillStyle = col.purple; g2.font = `600 9.5px ${monoFace}`;
                    g2.fillText(`knee ${s.knee} dB EXT`, tRight ? tx - 8 : tx + 8, gp.top + 25);
                }
                // the processor, the way the paper names it
                g2.fillStyle = '#ffffff'; g2.font = `600 10.5px ${monoFace}`; g2.textAlign = 'right';
                g2.fillText(sDef.label, gp.x1 - 7, gp.bottom - 7);
                // the curve: the paper's own drawing, so it is the brightest
                // object on the graph. Craft pass 29 Aug 2026: a wash under
                // the trace to give the plot a floor, then the trace itself
                // struck twice, once wide and dim for the glow and once tight
                // and bright, the way a scope line reads.
                const curve = transferCurve(s, CURVE_N, LANE_MIN);
                const tracePath = () => {
                    g2.beginPath();
                    curve.forEach((p, i) => { const x = xIn(p.inDb); const y = yOfG(p.outDb); if (i === 0) g2.moveTo(x, y); else g2.lineTo(x, y); });
                };
                g2.beginPath();
                curve.forEach((p, i) => { const x = xIn(p.inDb); const y = yOfG(p.outDb); if (i === 0) g2.moveTo(x, y); else g2.lineTo(x, y); });
                g2.lineTo(xIn(curve[curve.length - 1].inDb), gp.bottom);
                g2.lineTo(xIn(curve[0].inDb), gp.bottom);
                g2.closePath();
                const under = g2.createLinearGradient(0, gp.top, 0, gp.bottom);
                under.addColorStop(0, 'rgba(240, 212, 138, 0.13)');
                under.addColorStop(1, 'rgba(240, 212, 138, 0.02)');
                g2.fillStyle = under; g2.fill();
                g2.lineJoin = 'round'; g2.lineCap = 'round';
                // The bloom comes from a shadow on the trace itself, not from
                // a second wider stroke: a translucent warm stroke over navy
                // reads as a grey halo, a shadow reads as light.
                tracePath();
                g2.shadowColor = 'rgba(240, 212, 138, 0.75)'; g2.shadowBlur = 11;
                g2.strokeStyle = col.gold; g2.lineWidth = 2.5; g2.stroke();
                g2.shadowBlur = 0;
                tracePath();
                g2.stroke();
                g2.lineWidth = 1; g2.lineCap = 'butt';
                // draggable threshold handle on the knee: a 10 px gold ring
                kx = xIn(s.threshold);
                ky = yOfG(outputDb(s.threshold, s));
                const kneeHovered = hoverHandleRef.current === 'knee' || dragRef.current?.where === 'knee' || dragRef.current?.where === 'lane';
                g2.beginPath(); g2.arc(kx, ky, kneeHovered ? 9.5 : 8.5, 0, Math.PI * 2);
                g2.strokeStyle = kneeHovered ? '#ffffff' : 'rgba(255, 255, 255, 0.55)';
                g2.lineWidth = kneeHovered ? 1.5 : 1; g2.stroke();
                g2.beginPath(); g2.arc(kx, ky, 5, 0, Math.PI * 2);
                g2.fillStyle = col.plate; g2.fill();
                g2.strokeStyle = col.gold; g2.lineWidth = 2.5; g2.stroke();
                g2.lineWidth = 1;
                // a point on the drawing: the dot, dotted lines to both axes, the output on its axis
                const mark = (inDb, outDb, colour, alpha, ring) => {
                    const px = xIn(inDb); const py = yOfG(outDb);
                    g2.save(); g2.globalAlpha = alpha; g2.strokeStyle = colour; g2.fillStyle = colour; g2.setLineDash([2, 3]);
                    g2.beginPath(); g2.moveTo(gp.x0, py); g2.lineTo(px, py); g2.lineTo(px, gp.bottom); g2.stroke();
                    g2.setLineDash([]);
                    g2.beginPath(); g2.arc(gp.x0, py, 3, 0, Math.PI * 2); g2.fill();
                    g2.restore();
                    g2.beginPath(); g2.arc(px, py, ring ? 6 : 4.5, 0, Math.PI * 2);
                    if (ring) { g2.fillStyle = col.plate; g2.fill(); g2.strokeStyle = colour; g2.lineWidth = 2; g2.stroke(); g2.lineWidth = 1; }
                    else { g2.fillStyle = colour; g2.fill(); }
                    return { px, py };
                };
                // Extension: where the dot has been, which is the lag drawn
                const tr = trailRef.current;
                if (d === 'extension') {
                    if (tr.run !== r || tr.w !== w || tr.h !== h) { tr.run = r; tr.w = w; tr.h = h; tr.pts = []; }
                    tr.pts.forEach((p, i) => { g2.globalAlpha = 0.08 + (0.5 * i) / tr.pts.length; g2.fillStyle = col.blue; g2.beginPath(); g2.arc(p.x, p.y, 2, 0, Math.PI * 2); g2.fill(); });
                    g2.globalAlpha = 1;
                }
                if (idx != null && r && lp) {
                    const p = mark(lp.envDb[idx], r.outDb[idx], '#ffffff', 0.35, false);
                    if (d === 'extension') {
                        const lastP = tr.pts[tr.pts.length - 1];
                        if (!lastP || Math.hypot(lastP.x - p.px, lastP.y - p.py) > 1.5) { tr.pts.push({ x: p.px, y: p.py }); if (tr.pts.length > 120) tr.pts.shift(); }
                    }
                }
                // the probe: a level the student is reading off
                const probe = probeRef.current;
                g2.font = g.stack ? `10.5px ${monoFace}` : mono; g2.textAlign = 'left';
                if (probe != null) {
                    const outAt = outputDb(probe, s);
                    const off = -staticGainDb(probe, s);
                    mark(probe, outAt, col.gold, 0.85, true);
                    g2.fillStyle = col.gold;
                    g2.fillText(`in ${num(probe)}, out ${num(outAt)}${off > 0.05 ? `, ${num(off)} dB off` : ''}`, gp.x0, gp.top - (g.stack ? 8 : 10));
                } else {
                    g2.fillStyle = col.inkSoft;
                    g2.fillText('drag inside to read a level off', gp.x0, gp.top - (g.stack ? 8 : 10));
                }
            }

            handleRef.current = { x: hx, y: hy, ty, kx, ky, g };

            // what this frame drew, told to the DOM for check-bench (laws 17 and 18)
            const tag = String(s.threshold);
            if (canvas.dataset.threshold !== tag) canvas.dataset.threshold = tag;
            const handle = `${Math.round(hx)}:${Math.round(hy)}`;
            if (canvas.dataset.handle !== handle) canvas.dataset.handle = handle;
            const kneeTag = kx != null && ky != null ? `${Math.round(kx)}:${Math.round(ky)}` : '';
            if (canvas.dataset.knee !== kneeTag) canvas.dataset.knee = kneeTag;
            const grTag = r ? liveGrClean.toFixed(1) : '';
            if (canvas.dataset.gr !== grTag) canvas.dataset.gr = grTag;
            const stageTag = stageOf(d);
            if (canvas.dataset.stage !== stageTag) canvas.dataset.stage = stageTag;
            const probeTag = probeRef.current == null ? '' : String(probeRef.current);
            if (canvas.dataset.probe !== probeTag) canvas.dataset.probe = probeTag;

            raf = requestAnimationFrame(draw);
        }
        raf = requestAnimationFrame(draw);
        return () => cancelAnimationFrame(raf);
    }, [ctxRef, nodesRef]); // eslint-disable-line react-hooks/exhaustive-deps

    // Drag the threshold (the gold line on the lane, its handle, or the knee ring on the curve), or a probe inside the drawing.
    const hitKnee = (px, py) => {
        const hd = handleRef.current;
        if (!hd || hd.kx == null || hd.ky == null) return false;
        return Math.hypot(px - hd.kx, py - hd.ky) < 16;
    };
    const hitThreshold = (px, py) => {
        const hd = handleRef.current;
        if (!hd) return false;
        const ln = hd.g.lane;
        if (Math.hypot(px - hd.x, py - hd.y) < 16) return true;
        return px >= ln.x0 && px <= ln.x1 && Math.abs(py - hd.ty) < 9;
    };
    const hitGraph = (px, py) => {
        const gp = handleRef.current?.g?.graph;
        return Boolean(gp) && px >= gp.x0 - 4 && px <= gp.x1 + 4 && py >= gp.top - 4 && py <= gp.bottom + 4;
    };
    const probeAt = (px) => {
        const g = handleRef.current?.g;
        if (!g?.graph) return;
        probeRef.current = Math.round(Math.max(LANE_MIN, Math.min(0, inOfX(px, g))) * 2) / 2;
    };
    const onStageDown = (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const px = e.clientX - rect.left; const py = e.clientY - rect.top;
        let where = null;
        if (hitKnee(px, py)) where = 'knee';
        else if (hitThreshold(px, py)) where = 'lane';
        else if (hitGraph(px, py)) { where = 'probe'; probeAt(px); }
        if (!where) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = { where };
    };
    const onStageMove = (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const px = e.clientX - rect.left; const py = e.clientY - rect.top;
        const hd = handleRef.current;
        if (dragRef.current && hd) {
            if (dragRef.current.where === 'probe') { probeAt(px); return; }
            const db = dragRef.current.where === 'knee' ? inOfX(px, hd.g) : dbOfPlotY(py, hd.g.lane);
            patch({ threshold: Math.max(THRESH_MIN, Math.min(THRESH_MAX, Math.round(db * 2) / 2)) }, 'threshold');
            return;
        }
        const onKnee = hitKnee(px, py);
        const onLane = !onKnee && hitThreshold(px, py);
        hoverHandleRef.current = onKnee ? 'knee' : onLane ? 'lane' : null;
        e.currentTarget.style.cursor = onKnee ? 'ew-resize' : onLane ? 'ns-resize' : hitGraph(px, py) ? 'crosshair' : 'default';
        if (!teach) { if (hover) setHover(null); return; }
        if (!onKnee && !onLane) { if (hover) setHover(null); return; }
        const id = onKnee ? 'knee' : 'threshold';
        if (hover && hover.id === id) return;
        setHover({ id, x: onKnee ? hd.kx : hd.x, y: onKnee ? hd.ky : hd.y, stageW: rect.width, stageH: rect.height });
    };
    const onStageUp = (e) => {
        if (!dragRef.current) return;
        dragRef.current = null;
        try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* gone */ }
    };
    // A double click inside the drawing clears the probe.
    const onStageDouble = (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        if (hitGraph(e.clientX - rect.left, e.clientY - rect.top)) probeRef.current = null;
    };

    // ---- drawer content ----
    const topicHref = (slug) => memberTopicHref(null, slug, studioOrigin);
    const drawerTabs = useMemo(() => [
        {
            id: 'reference',
            label: 'Reference',
            render: () => (
                <>
                    <h2>Dynamics, in the spec&apos;s words</h2>
                    <p>Every dynamic processor does one thing: it changes the level of a signal according to how loud that signal is right now. The four on this bench are the four the spec names, and they share their controls.</p>
                    <h3>Terms</h3>
                    <dl>
                        <dt>Threshold</dt><dd>The level, in dB, at which the processor starts to work: above it for a compressor or limiter, below it for a gate or expander.</dd>
                        <dt>Ratio</dt><dd>How much a compressor turns the signal down once it is over the threshold: 4:1 means 4 dB in for every 1 dB out. Infinity to one is a limiter.</dd>
                        <dt>Attack</dt><dd>How long the processor takes to act once the signal crosses the threshold, in milliseconds. Slow, and the front of a sound gets through.</dd>
                        <dt>Release</dt><dd>How long it takes to stop acting once the signal falls back. Too short and the level pumps; too long and the whole part sits lower.</dd>
                        <dt>Knee</dt><dd>Whether the ratio arrives all at once at the threshold (hard) or gradually across a few dB around it (soft).</dd>
                        <dt>Make-up gain</dt><dd>Level added after the compressor to replace what it took away. It lifts the output; it does not change the gain reduction.</dd>
                        <dt>Gain reduction</dt><dd>How much the processor is turning the signal down at this moment, in dB: the coral band on the stage, and the meter on every compressor.</dd>
                        <dt>Limiter</dt><dd>A compressor whose ratio is infinity: nothing passes the threshold. Used to stop peaks, not to shape a part.</dd>
                        <dt>Gate</dt><dd>Shuts the signal off below the threshold: noise between notes, spill, the tail of a sound. Its range (or floor) is how far down it shuts; real gates add a hold time.</dd>
                        <dt>Expander</dt><dd>The gate&apos;s gentle cousin: below the threshold it turns the signal further down by a ratio, rather than off.</dd>
                        <dt>Side-chain</dt><dd>Feeding the processor a different signal to listen to from the one it acts on: a gate on a synth keyed from the kick, a compressor on a bass ducking to the kick. Not on this bench, though it is a standard mixing move.</dd>
                    </dl>
                    <h3>In your DAW</h3>
                    <table>
                        <thead><tr><th>On this bench</th><th>Ableton Live</th><th>Logic Pro</th></tr></thead>
                        <tbody>
                            <tr><td>Compressor, limiter</td><td>Compressor: Thresh, Ratio, Attack, Release, Knee, Out gain</td><td>Compressor: Threshold, Ratio, Attack, Release, Knee, Make Up</td></tr>
                            <tr><td>Ratio ∞:1</td><td>Compressor with the ratio at ∞, or Limiter</td><td>Compressor with the ratio at its top, or Limiter / Adaptive Limiter</td></tr>
                            <tr><td>Gate</td><td>Gate: Threshold, Return, Attack, Hold, Release, Floor</td><td>Noise Gate: Threshold, Reduction, Attack, Hold, Release, Hysteresis</td></tr>
                            <tr><td>Expander</td><td>Gate with the Floor raised, or Multiband Dynamics below its threshold</td><td>Expander</td></tr>
                            <tr><td>Level match</td><td>Compressor: Out gain</td><td>Compressor: Make Up / Auto Gain</td></tr>
                        </tbody>
                    </table>
                    <p className={styles.source}>Control names as they appear in Live 12 and Logic Pro 11 device panels. Check against your own version if they move.</p>
                    <h3>Going further<span className={styles.ext}>extension</span></h3>
                    <dl>
                        <dt>Look-ahead</dt><dd>A limiter with no look-ahead lets the first fraction of a millisecond of every peak through. A mastering limiter delays the signal by a few milliseconds so the gain is already down when the peak arrives.</dd>
                        <dt>Peak against RMS</dt><dd>This bench reads the level as a peak every half millisecond. An RMS detector averages over tens of milliseconds and follows loudness instead of transients, which is why two compressors set the same can sound different.</dd>
                        <dt>Parallel compression</dt><dd>A heavily compressed copy mixed under the dry signal: the quiet parts come up without the peaks being flattened. The ear notices peaks reduced more than quiet sounds raised.</dd>
                        <dt>Hysteresis and hold</dt><dd>A gate that opens and closes at the same level chatters on a signal hovering there. Real gates close at a lower level than they open (Return, Hysteresis) and hold open for a set time after the signal falls.</dd>
                    </dl>
                    <p className={styles.source}>Cipriani and Giri, Electronic Music and Sound Design vol. 2, ch. 7 (dynamic processors); Owsinski, The Mixing Engineer&apos;s Handbook, ch. 7, on ratios and parallel compression: the reading behind the A* tier at Sherborne.</p>
                </>
            ),
        },
        {
            id: 'teacher',
            label: 'Teacher',
            render: () => (
                <>
                    <h2>What to listen for</h2>
                    <p>The stage shows the loop before and after the processor, and the coral band is what is being taken off. Hold the dry button and the filled shape becomes the ghost line; let go and watch what the threshold catches. Once you can hear a hit being held rather than &quot;quieter&quot;, you are describing dynamics like an engineer.</p>
                    <h3>Common mistakes</h3>
                    <p>A steep ratio on a vocal squashes it hard; how fast it clamps down is the attack. Make-up gain is the control people mix up most: it lifts the output after compression, it does not add more compression. Always explain what each control does (threshold, ratio, attack, release), not just the number on the dial.</p>
                    <p>When we draw a transfer curve, check every part: label both axes in dB, draw the 1:1 line up to the threshold, show the hard corner, draw the flatter ratio slope above it, and lift the whole curve by the make-up gain. People often forget that last lift.</p>
                    <p>Between 1:1 and ∞:1, the flat horizontal line above the threshold is limiting. It is easy to mix up under pressure, so check which line stops rising.</p>
                    <p>A noise gate is not limiting, compressing or filtering. Do not say it cuts frequencies below the threshold: a gate cuts level, not frequencies. Set the threshold carefully so the background noise drops out while the part stays whole.</p>
                    <p>On a vocal, an attack that is too slow lets the front of each word jump through too loud before the compressor catches it.</p>
                    <p>Those are the moves on this bench: define every control before you judge it; press <b>Task: curve</b> and read every part of the transfer curve off the stage; press <b>Limiter</b> and spot the flat line; press <b>Gate the hats</b> and find the threshold that keeps the kit; slow the attack on the vocal and hear the transients get through.</p>
                    <h3>Do these now</h3>
                    <ul>
                        <li>Press <b>Task: vocal</b>, switch the bench to A-level, and judge the ratio and the make-up from what you hear before you read the notes above. Then fix it: bring the ratio to 4:1, match the level, and say what came back.</li>
                        <li>Press <b>Task: curve</b> and draw the transfer curve on paper from the stage: dB on both axes, 1:1 up to −30 dB, a flatter line above it, a hard corner, and the whole thing lifted by the make-up.</li>
                        <li>Press <b>Limiter</b>, then switch the processor back to Compressor at 20:1 and say what changed on the drawing. Then say which line is limiting.</li>
                        <li>Press <b>Gate the hats</b>, then drag the threshold above the snare and below the hats. Say what goes wrong in each case.</li>
                        <li>Choose the vocal at <b>Vocal level</b>, turn the attack up to 60 ms and hold dry against it: hear the front of each word get through. That is the attack-too-long fault.</li>
                        <li>Press <b>Drum punch</b>, then turn the attack down to 1 ms. Say what happened to the kick, and why a drum compressor is set slower than a vocal one.</li>
                        <li>Press <b>Sustain</b> and hold dry against it. Say which processor gives a piano more sustain here, and why reverb is the wrong answer.</li>
                    </ul>
                    <h3>Exam practice</h3>
                    <ExamCallout
                        prompt="Compression narrows the dynamic range of a track. Give one reason a producer might compress a lead vocal, and state one unwanted side effect of doing so."
                        answer="Listen for a clear reason: taming sudden loud peaks, keeping the level steady across the phrase, raising the average loudness, or helping the voice sit cleanly in the mix. For a side effect, say louder breaths, raised background noise, harsher sibilance, or more room sound coming up between words. Do not just repeat 'controls dynamics', because dynamic range is already in the question."
                    />
                    {!isTextHeld('comp', 'gateThresholdPrompt') && (
                        <ExamCallout
                            prompt="Describe what the threshold control does to an audio signal on a noise gate."
                            answer="Say two clear things: any audio quieter than the threshold is turned down or silenced, and raising the threshold cuts more of the signal. Just saying 'it sets where the gate turns on' is too vague because it does not say below or what happens to the sound."
                        />
                    )}
                    <ExamCallout
                        prompt="On a transfer curve with a marked threshold, draw and label lines for a 1:1 ratio and an ∞:1 ratio, and identify which one shows limiting."
                        answer="Draw 1:1 as a straight diagonal where output equals input all the way up. For ∞:1, follow the 1:1 diagonal up to the threshold, then turn flat and horizontal so the output never rises past it. Label the flat line as limiting."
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
                        <b>Before or after the compressor</b>
                        <span>A cut before the compressor changes what it reacts to; a boost after it changes only the tone. Always notice which comes first in the chain.</span>
                    </a>
                    <a className={styles.conn} href={topicHref('synthesis')}>
                        <i>1.3 Synthesis</i>
                        <b>Two attacks</b>
                        <span>A synth&apos;s envelope attack is how fast the sound starts; a compressor&apos;s attack is how fast the gain comes down. The two are easy to mix up.</span>
                    </a>
                    <a className={styles.conn} href={topicHref('balance-blend')}>
                        <i>1.13 Balance and blend</i>
                        <b>Sitting in the mix</b>
                        <span>The reasons for compressing a vocal end with &quot;help it sit in the mix&quot;: dynamics are a balance decision as much as a level one.</span>
                    </a>
                    <a className={styles.conn} href={topicHref('reverb')}>
                        <i>1.12 Reverb</i>
                        <b>A gate on a reverb</b>
                        <span>Gate the reverb return and the tail is cut off before it decays: the gated drum sound of the 1980s, a gate used as an effect rather than a cleaner.</span>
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
        const segs = judge({ state, last, part: pattern.said, stats });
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
        say = <>{openMachine({ state, last, part: pattern.said, stats })}{teach ? <> {DEPTH_TEACH.extension}</> : null}</>;
    } else {
        const next = nextMove(state, stats);
        say = teach
            ? <>{hearingLine(state, pattern.said, stats)} <b>Try:</b> {next}.</>
            : <><b>Try:</b> {next.charAt(0).toUpperCase() + next.slice(1)}.</>;
    }

    // ---- console ----
    const modeOptions = MODE_IDS.map((id) => ({ id, label: MODES[id].label, title: MODES[id].does }));
    const ratioPos = Math.round(toPos(Math.max(RATIO_MIN, Math.min(RATIO_MAX, state.ratio)), RATIO_MIN, RATIO_MAX) * 1000);
    const attackPos = Math.round(toPos(state.attack, ATTACK_MIN, ATTACK_MAX) * 1000);
    const releasePos = Math.round(toPos(state.release, RELEASE_MIN, RELEASE_MAX) * 1000);
    const ladderX = (db) => ((Math.max(LANE_MIN, Math.min(0, db)) - LANE_MIN) / (0 - LANE_MIN)) * 100;
    const ladderTicks = [-36, -24, -12].map(ladderX);
    // the Ratio micro-diagram: the transfer curve, small
    const shapePts = useMemo(() => transferCurve(state, 33).map((p) => `${((p.inDb - LANE_MIN) / (0 - LANE_MIN)) * 100},${100 - ((Math.max(LANE_MIN, Math.min(0, p.outDb)) - LANE_MIN) / (0 - LANE_MIN)) * 100}`).join(' '), [state]);
    const slopeLine = state.mode === 'limiter' ? 'over the threshold, nothing gets out' : state.mode === 'gate' ? 'under the threshold, shut' : down ? `under the threshold, 1 dB in is ${state.ratio} dB out` : `over the threshold, ${state.ratio} dB in is 1 dB out`;
    const over = stats ? Math.round(stats.overPct) : 0;

    const consoleSlot = (
        <>
            <PlayColumn
                playing={playing}
                onTogglePlay={togglePlay}
                onHoldDry={(held) => graphRef.current?.holdDry(held)}
                level={state.level}
                onLevel={(v) => setState((s) => ({ ...s, level: v }))}
                teach={teach}
                holdTitle="Hold to hear the source with no processing"
                holdWhy="bypasses the processor while you hold it, so you can hear what it is changing"
            />

            <div className={`${styles.sec} ${styles.secSource}`} data-teach={teach || undefined}>
                <div className={styles.secHead}><span className={styles.eyebrow}>Source</span></div>
                <div className={styles.grid2} role="group" aria-label="Source">
                    {SOURCE_IDS.map((id) => (
                        <button key={id} type="button" className={styles.srcBtn} aria-pressed={state.source === id} onClick={() => chooseSource(id)}>
                            {PATTERNS[id].label}
                        </button>
                    ))}
                </div>
                <Why>Four sounds with four different dynamics. The kit is all hits; the 808 has long tails; the vocal rises and falls by the word; the stabs have a front and a tail. The same setting means something different on each.</Why>
            </div>

            <div className={`${styles.sec} ${styles.secProc}`} data-teach={teach || undefined}>
                <div className={styles.secHead}>
                    <span className={styles.eyebrow}>Processor</span>
                    <span className={styles.value} data-tone={state.on ? 'green' : undefined}>{state.on ? 'in' : 'out'}</span>
                </div>
                <Chips label="Processor" options={modeOptions} value={state.mode} onChange={chooseMode} />
                <Chips
                    label="In or out"
                    options={[{ id: 'in', label: 'In' }, { id: 'out', label: 'Out' }]}
                    value={state.on ? 'in' : 'out'}
                    onChange={(id) => patch({ on: id === 'in' }, 'in')}
                />
                <Why>Four processors, one machine. A compressor turns the loud parts down; a limiter is a compressor that lets nothing past; a gate shuts the quiet parts off; an expander turns them further down. In and Out is the bypass.</Why>
            </div>

            <div className={`${styles.sec} ${styles.secLevel}`} data-teach={teach || undefined}>
                <div className={styles.secHead}>
                    <span className={styles.eyebrow} data-hot="true">Threshold</span>
                    <span className={styles.value}>{fmtDb(state.threshold)}</span>
                </div>
                <div className={styles.instrument}>
                    <Dial
                        label="Threshold"
                        value={state.threshold}
                        min={THRESH_MIN}
                        max={THRESH_MAX}
                        step={0.5}
                        format={(v) => fmtDb(v)}
                        pointer="var(--gold)"
                        hot
                        pixels={300}
                        onChange={(v) => patch({ threshold: v }, 'threshold')}
                        title={`The level ${down ? 'below' : 'above'} which the ${def.name} works`}
                    />
                    <Dial
                        label="Make-up"
                        value={state.makeup}
                        min={0}
                        max={MAKEUP_MAX}
                        step={0.5}
                        size="small"
                        format={(v) => `+${v} dB`}
                        pointer="var(--green)"
                        disabled={down}
                        onChange={(v) => patch({ makeup: v }, 'makeup')}
                        title={down ? 'A gate or expander adds no make-up' : 'Make-up gain, after the compression'}
                    />
                    <div className={styles.diagram} aria-hidden="true">
                        <small>level</small>
                        {ladderTicks.map((x) => <span key={x} className={styles.tickBeat} style={{ left: `${x}%` }} />)}
                        {stats ? <span className={styles.tick} style={{ left: `calc(${ladderX(stats.softIn)}% - 1px)`, background: 'rgba(24,20,16,0.35)', top: 20 }} /> : null}
                        {stats ? <span className={styles.tick} style={{ left: `calc(${ladderX(stats.peakIn)}% - 1px)`, background: 'var(--ink)', top: 20 }} /> : null}
                        <span className={styles.tick} style={{ left: `calc(${ladderX(state.threshold)}% - 1px)`, background: 'var(--gold)', top: 14 }} />
                    </div>
                </div>
                <div className={styles.meaning}>
                    {stats ? `${over}% of the loop ${down ? 'under' : 'over'} it${maths && !down ? `, up to ${fmtDb(-stats.maxGr).replace('−', '')} taken off` : ''}` : 'where the processor starts to work'}
                </div>
                <Why>The level at which the {def.name} starts to work: {down ? 'below it' : 'above it'}. The ruler shows the loop&apos;s loudest hit (dark) and its quiet level (grey) against the threshold (gold). Drag the dial, or drag the gold line on the stage.{down ? '' : ' Make-up is added after the compression, to put the level back.'}</Why>
            </div>

            <div className={`${styles.sec} ${styles.secRatio}`} data-teach={teach || undefined}>
                <div className={styles.secHead}>
                    <span className={styles.eyebrow}>Ratio</span>
                    <span className={styles.value}>
                        {ratioLabel(state)}
                        {hasKnee(state.mode) ? <small>knee {state.knee} dB</small> : null}
                    </span>
                </div>
                <div className={styles.instrument}>
                    <Dial
                        label="Ratio"
                        value={ratioPos}
                        min={0}
                        max={1000}
                        step={1}
                        format={() => ratioLabel(state)}
                        pointer="var(--green)"
                        disabled={!hasRatio(state.mode)}
                        pixels={300}
                        onChange={(v) => patch({ ratio: fromPos(v / 1000, RATIO_MIN, RATIO_MAX) }, 'ratio')}
                        title={hasRatio(state.mode) ? 'How hard it works past the threshold' : `A ${def.name} has its ratio at infinity`}
                    />
                    <Dial
                        label="Knee"
                        value={hasKnee(state.mode) ? state.knee : 0}
                        min={0}
                        max={KNEE_MAX}
                        step={0.5}
                        size="small"
                        format={(v) => (hasKnee(state.mode) ? `${v} dB` : 'hard')}
                        disabled={!hasKnee(state.mode)}
                        onChange={(v) => patch({ knee: v }, 'knee')}
                        title={hasKnee(state.mode) ? 'Knee: 0 is hard, more is softer' : `A ${def.name} is hard by nature`}
                    />
                    <div className={styles.diagram} aria-hidden="true">
                        <small>curve</small>
                        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className={styles.shapeSvg}>
                            <line x1="0" y1="100" x2="100" y2="0" className={styles.oneToOne} />
                            <polyline points={shapePts} style={{ stroke: 'var(--gold)' }} />
                        </svg>
                    </div>
                </div>
                <div className={styles.meaning}>{slopeLine}</div>
                <Why>{down
                    ? 'Below the threshold an expander turns the signal down by its ratio; a gate shuts it off. The drawing is the transfer curve: input across, output up.'
                    : 'For every this-many dB the input goes over the threshold, the output goes over it by one. Infinity is a limiter. The knee is how sharply the ratio arrives; the drawing is the transfer curve.'}</Why>
            </div>

            <div className={`${styles.sec} ${styles.secKnob}`} data-teach={teach || undefined}>
                <div className={styles.secHead}><span className={styles.eyebrow}>Attack</span></div>
                <div className={styles.knob}>
                    <Dial
                        label="Attack"
                        value={attackPos}
                        min={0}
                        max={1000}
                        step={1}
                        format={() => fmtMs(state.attack)}
                        pointer="var(--gen-2)"
                        pixels={300}
                        onChange={(v) => patch({ attack: fromPos(v / 1000, ATTACK_MIN, ATTACK_MAX) }, 'attack')}
                        title={`Attack: how fast it ${down ? 'opens' : 'acts'}`}
                    />
                    <span className={styles.value}>{fmtMs(state.attack)}</span>
                </div>
                <div className={styles.meaning}>{attackWord(state.attack)}</div>
                <Why>Attack is how long the {def.name} takes to {down ? 'open' : 'act'} once the signal crosses the threshold. Slow it and the front of each hit gets through before the level comes down; that sharp front is the transient.</Why>
            </div>

            <div className={`${styles.sec} ${styles.secKnob}`} data-teach={teach || undefined}>
                <div className={styles.secHead}><span className={styles.eyebrow}>Release</span></div>
                <div className={styles.knob}>
                    <Dial
                        label="Release"
                        value={releasePos}
                        min={0}
                        max={1000}
                        step={1}
                        format={() => fmtMs(state.release)}
                        pointer="var(--gen-3)"
                        pixels={300}
                        onChange={(v) => patch({ release: fromPos(v / 1000, RELEASE_MIN, RELEASE_MAX) }, 'release')}
                        title={`Release: how fast it ${down ? 'closes' : 'lets go'}`}
                    />
                    <span className={styles.value}>{fmtMs(state.release)}</span>
                </div>
                <div className={styles.meaning}>{releaseWord(state.release)}</div>
                <Why>Release is how long the {def.name} takes to {down ? 'close again' : 'let the level back up'} once the signal falls back under the threshold. Shorten it and the level swings with the beat, which is what pumping is.</Why>
            </div>

            <div className={`${styles.sec} ${styles.secHear}`} data-teach={teach || undefined}>
                <div className={styles.secHead}><span className={styles.eyebrow}>What you should hear</span></div>
                <div className={styles.stats} aria-live="polite">
                    <div><b>{stats ? fmtDb(-stats.maxGr).replace('−', '') : '…'}</b><span>most gain reduction</span></div>
                    <div><b>{stats ? fmtDb(stats.peakOut) : '…'}</b><span>loudest moment after</span></div>
                    <div><b>{stats ? `${over}%` : '…'}</b><span>of the loop {down ? 'under' : 'over'} the threshold</span></div>
                    {ext
                        ? <div><b>{stats ? fmtDb(-stats.meanGr).replace('−', '') : '…'}</b><span>average reduction<span className={styles.ext}>extension</span></span></div>
                        : <div><b>{stats ? fmtDb(stats.peakOut - stats.peakIn) : '…'}</b><span>loudest moment, before to after</span></div>}
                </div>
                {teach ? <div className={styles.meaning}>all from the dials and the loop</div> : null}
                <Legal />
                <Why>Every number here comes from the dials and the loop: how much the loudest hits are turned down, how loud the result is, how much of the loop the processor is working on, and whether the loudest moment ends up louder or quieter than it started, which is what make-up gain decides.</Why>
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
            <span className={styles.eyebrow}>Level match</span>
            <Chips
                label="Level match"
                options={[{ id: 'off', label: 'Off' }, { id: 'on', label: 'On' }]}
                value={match ? 'on' : 'off'}
                onChange={(id) => { setMatch(id === 'on'); touch('makeup'); }}
            />
            <span className={styles.chipNote}>{match && trimDb ? `${fmtDb(trimDb)} trim` : down ? 'loudest moment no louder than before' : 'loudest moment as loud as before'}</span>
        </div>
    ) : null;

    const stage = (
        <>
            <canvas
                ref={canvasRef}
                aria-label={maths ? 'The loop before and after the processor, with the threshold, the gain-reduction meter, and the transfer curve of input against output' : 'The loop before and after the processor, with the threshold and the gain-reduction meter'}
                role="img"
                style={{ touchAction: 'none' }}
                onPointerDown={onStageDown}
                onPointerMove={onStageMove}
                onPointerUp={onStageUp}
                onPointerCancel={onStageUp}
                onDoubleClick={onStageDouble}
                onPointerLeave={(e) => {
                    hoverHandleRef.current = null;
                    e.currentTarget.style.cursor = '';
                    if (!dragRef.current) setHover(null);
                }}
            />
            <div ref={noteRef} className={styles.stageNote}>
                <b>{pattern.bars} bars, 0 to −48 dB, {pattern.label}</b>
                <span>{ORIENTS[depth] || ORIENTS.core}</span>
            </div>
            <div ref={legendRef} className={`${styles.stageLegend} ${styles.legendTop}`} aria-hidden="true">
                <span><i style={{ background: 'rgba(255,255,255,0.35)' }} />before</span>
                <span><i style={{ background: 'var(--gen-1)', opacity: 0.5 }} />after</span>
                <span><i style={{ background: 'var(--gen-6)', opacity: 0.7 }} />taken off</span>
                {ext ? <span><i style={{ background: 'transparent', borderTop: '2px dotted var(--gen-6)', height: 0, borderRadius: 0 }} />wanted</span> : null}
                <span><i style={{ background: 'var(--gold-bright)', borderRadius: '50%' }} />threshold</span>
                {maths ? <span><i style={{ background: 'transparent', border: '2px solid var(--gold-bright)', borderRadius: '50%' }} />probe</span> : null}
                {ext ? <span><i style={{ background: 'var(--gen-2)', borderRadius: '50%', width: 6, height: 6 }} />trail</span> : null}
            </div>
            {hover && teach ? (
                <div
                    className={styles.tip}
                    style={{
                        left: Math.max(12, Math.min(hover.stageW - 282, hover.x > hover.stageW / 2 ? hover.x - 286 : hover.x + 18)),
                        top: Math.max(44, Math.min(hover.stageH - 120, hover.y - 30)),
                        maxWidth: 'calc(100% - 24px)',
                    }}
                >
                    <i>threshold, {fmtDb(state.threshold)}</i>
                    <p>
                        {over}% of the loop is {down ? 'under' : 'over'} it{stats && !down ? `, and up to ${fmtDb(-stats.maxGr).replace('−', '')} is taken off there` : ''}. {hover.id === 'knee' ? 'Drag the gold ring left or right' : 'Drag the line up or down'}; the {def.name} works {down ? 'below' : 'above'} it.
                    </p>
                </div>
            ) : null}
            {!began ? (
                <div className={styles.begin}>
                    <button type="button" className={styles.beginBtn} onClick={() => audio.start()}>
                        <svg width="14" height="14" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 1.2v9.6L11 6z" fill="currentColor" /></svg>
                        <span>
                            Play the bench
                            <small>Real drums through a real compressor. Headphones help.</small>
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
