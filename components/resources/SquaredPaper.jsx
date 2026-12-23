'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import styles from './squared-paper.module.css';
import { benchSans } from '@/components/bench/fonts';
import {
    DIVS, COLS, SQUARES, ROWS, MID_EVERY, SHAPES, divisionsOf, QUESTIONS,
    INITIAL, stateAt, questionOf, figureOf, isBlank, totalMarks, tagOf, COUNT,
    drawAt, clearLine, setLine, slipFor, setChecked, setLabel, stepQuestion, canStep, nextWord, spanOf,
    read, answerOf, marksFor, scoreOf, verdict, shapeAt, coachOf,
    snapToCorner, ruleLine, squaresIn, saySquares, sayMs, squareMs,
    fmtHz, fmtS,
} from '@/lib/bench/paper-model';
import { topicLabel } from '@/lib/naming';
import { onPageHidden } from '@/lib/onPageHidden';

// Squared Paper (2.5): the exam page on a dark desk, with a pencil and a ruler
// beside it and the marking coming back on a slip of its own.
//
// Rebuilt 15 Dec 2026 after Mike's verdict on the first version ("a page with
// a paper on it, no thought put into the design") and after it refused his own
// hand-drawn square wave. The paper keeps the exam's look: the grid is ruled
// the way the printed paper rules it (ten small squares a division), because
// that is the grid the student meets in the exam. Around it:
//   - a pencil for freehand and a ruler that joins corner to corner, the two
//     ways a student draws on the real paper;
//   - after Check, the page counts the squares of one cycle of the student's
//     own line, square by square in highlighter, with the answer's count in
//     red beside it (counting squares is the skill the question tests);
//   - feedback about the student's own line in plain words: the period they
//     drew, the frequency, which cycle is wider, what to change;
//   - their wave played as sound against the right one, so a wrong period is
//     heard as a wrong note.
// The measuring lives in lib/bench/paper-model.js; this file draws and plays.

const CODE = topicLabel('numeracy');
const TITLE = 'Squared Paper';
const DEFAULT_ANSWER_W = 640;
const DEFAULT_FIGURE_W = 320;
const ACROSS = DIVS * SQUARES; // fifty small squares across
const HALF_ROWS = ROWS / 2; // twenty each side of the zero line

// Grid geometry for a width, with every square kept square. `maxH` stops the
// grid growing taller than the screen on a wide, short window.
function gridBoxForWidth(availW, { bare = false, maxH = Infinity } = {}) {
    const narrow = availW < 420;
    const pad = bare
        ? { left: 8, right: 8, top: 18, bottom: 8 }
        : { left: narrow ? 28 : 34, right: narrow ? 12 : 16, top: 10, bottom: narrow ? 24 : 28 };
    const innerW = Math.max(150, availW - pad.left - pad.right);
    let sq = innerW / ACROSS;
    if (Number.isFinite(maxH)) sq = Math.min(sq, Math.max(4, (maxH - pad.top - pad.bottom) / ROWS));
    const w = ACROSS * sq;
    const h = ROWS * sq;
    return { sq, w, h, canvasW: w + pad.left + pad.right, canvasH: h + pad.top + pad.bottom, x0: pad.left, y0: pad.top, pad };
}

const fmtPx = (n) => String(Math.round(n * 100) / 100);

// One grid, drawn the paper's way, with whatever lies on it: the printed
// figure, the student's pencil line, the red model answer, the highlighter
// count, the ruler's last point and the ruler's edge still being placed.
function paint(canvas, {
    box, span, line = null, wave = null, answer = null, bare = false, label = null, dpr = 1,
    count = null, emph = null, anchor = null, hover = null,
}) {
    canvas.width = Math.round(box.canvasW * dpr);
    canvas.height = Math.round(box.canvasH * dpr);
    const g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, box.canvasW, box.canvasH);

    const css = getComputedStyle(canvas);
    const tok = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
    const col = {
        paper: tok('--paper', '#ffffff'),
        fine: tok('--grid-fine', '#e2e2e2'),
        mid: tok('--grid-mid', '#b9b9b9'),
        axis: tok('--axis', '#16161d'),
        ink: tok('--ink', '#16161d'),
        pencil: tok('--pencil', '#3f4450'),
        pen: tok('--pen', '#c0392b'),
        figure: tok('--ink-2', '#4b5060'),
        hi: tok('--highlighter', 'rgba(245, 205, 48, 0.55)'),
        hiEdge: tok('--highlighter-edge', '#b8901a'),
        penSoft: tok('--pen-soft', 'rgba(192, 57, 43, 0.12)'),
    };
    const face = css.fontFamily || 'sans-serif';

    const { sq, x0, y0, w, h, pad } = box;
    const mid = y0 + h / 2;
    const half = h / 2;
    const xOf = (ms) => x0 + (ms / span) * w;
    const snap = (v) => Math.round(v) + 0.5;

    // The highlighter goes on first, so the ruling shows through it the way
    // it does on paper: the student sees squares being lit, not a bar.
    const band = sq < 9 ? 2 * sq : sq;
    if (count && count.fromMs != null) {
        const a = xOf(count.fromMs);
        if (count.answerMs && count.answerP > 0) {
            const bx = xOf(count.fromMs + count.answerMs * count.answerP) - a;
            g.fillStyle = col.penSoft;
            g.fillRect(a, mid - 2 * band, Math.min(bx, x0 + w - a), band);
        }
        if (count.p > 0) {
            g.fillStyle = col.hi;
            const bx = xOf(count.fromMs + count.widthMs * count.p) - a;
            g.fillRect(a, mid - band, Math.min(bx, x0 + w - a), band);
        }
    }

    // The ruling: fine lines every small square, a heavier line every five.
    g.lineWidth = 1;
    for (const [every, colour] of [[1, col.fine], [MID_EVERY, col.mid]]) {
        g.strokeStyle = colour;
        g.beginPath();
        for (let i = 0; i <= ACROSS; i += every) {
            if (every === 1 && i % MID_EVERY === 0) continue;
            const x = snap(x0 + i * sq);
            g.moveTo(x, snap(y0)); g.lineTo(x, snap(y0 + h));
        }
        for (let i = 0; i <= ROWS; i += every) {
            if (every === 1 && i % MID_EVERY === 0) continue;
            const y = snap(y0 + i * sq);
            g.moveTo(snap(x0), y); g.lineTo(snap(x0 + w), y);
        }
        g.stroke();
    }

    // Heavy axes: the left edge and the zero line
    g.strokeStyle = col.axis;
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(snap(x0), snap(y0));
    g.lineTo(snap(x0), snap(y0 + h));
    g.moveTo(snap(x0), snap(mid));
    g.lineTo(bare ? snap(x0 + w) : snap(x0 + w) + 4, snap(mid));
    g.stroke();

    // The edges of the counted cycle, dotted through the whole grid, so the
    // student sees where on their own line one cycle starts and ends.
    if (count && count.fromMs != null && count.p > 0) {
        g.save();
        g.strokeStyle = col.hiEdge;
        g.lineWidth = 1.4;
        g.setLineDash([3, 3]);
        g.beginPath();
        const a = xOf(count.fromMs);
        g.moveTo(a, y0); g.lineTo(a, y0 + h);
        if (count.p >= 1) { const b = xOf(count.fromMs + count.widthMs); g.moveTo(b, y0); g.lineTo(b, y0 + h); }
        g.stroke();
        g.restore();
    }

    const plot = (w2, colour, dash, thick) => {
        g.save();
        g.beginPath();
        g.rect(x0, y0, w, h);
        g.clip();
        g.strokeStyle = colour;
        g.lineWidth = thick ? 3 : dash ? 1.6 : 1.8;
        g.lineJoin = 'round';
        if (dash) g.setLineDash([6, 5]);
        g.beginPath();
        const steps = 800;
        for (let i = 0; i <= steps; i += 1) {
            const ms = (i / steps) * span;
            const v = shapeAt(w2.shape, ms / w2.periodMs) * w2.amp * (w2.inverted ? -1 : 1) + (w2.offset || 0);
            const x = x0 + (i / steps) * w;
            const y = mid - v * half;
            if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
        g.restore();
    };

    if (wave) plot(wave, col.figure, false, false);
    if (answer) plot(answer, col.pen, true, emph === 'answer');

    if (line) {
        g.save();
        g.beginPath();
        g.rect(x0, y0 - 2, w, h + 4);
        g.clip();
        g.strokeStyle = col.pencil;
        g.lineWidth = emph === 'yours' ? 3.4 : 2.2;
        g.lineJoin = 'round';
        g.lineCap = 'round';
        const colW = w / COLS;
        let open = false;
        g.beginPath();
        for (let i = 0; i < COLS; i += 1) {
            const v = line[i];
            if (v == null) { open = false; continue; }
            const x = x0 + (i + 0.5) * colW;
            const y = mid - v * half;
            if (!open) { g.moveTo(x, y); open = true; } else g.lineTo(x, y);
        }
        g.stroke();
        g.restore();
    }

    // the ruler: its last point, and the edge it would draw to the pointer
    if (anchor) {
        const colW = w / COLS;
        const ax = x0 + (anchor.col + 0.5) * colW;
        const ay = mid - anchor.y * half;
        if (hover) {
            g.save();
            g.strokeStyle = col.pencil;
            g.globalAlpha = 0.55;
            g.lineWidth = 1.6;
            g.setLineDash([4, 4]);
            g.beginPath();
            g.moveTo(ax, ay);
            g.lineTo(x0 + (hover.col + 0.5) * colW, mid - hover.y * half);
            g.stroke();
            g.restore();
        }
        g.fillStyle = col.pencil;
        g.beginPath();
        g.arc(ax, ay, 4, 0, Math.PI * 2);
        g.fill();
    }

    // the count's numbers: every fifth square from the start of the cycle,
    // and the total at the end, written just above the highlighter
    if (count && count.fromMs != null && count.p > 0) {
        const sqMs = span / ACROSS;
        const n = count.widthMs / sqMs;
        const shown = n * Math.min(1, count.p);
        const size = sq < 9 ? 10 : 11;
        g.font = `700 ${size}px ${face}`;
        g.textAlign = 'center';
        g.textBaseline = 'alphabetic';
        const yText = mid - band - 3 - (count.answerMs ? band : 0);
        for (let k = 5; k <= Math.floor(shown + 1e-6); k += 5) {
            const x = xOf(count.fromMs + k * sqMs);
            g.lineWidth = 3; g.strokeStyle = col.paper; g.strokeText(String(k), x, yText);
            g.fillStyle = col.hiEdge; g.fillText(String(k), x, yText);
        }
        if (count.answerMs && count.answerP >= 1) {
            const x = Math.min(x0 + w - 8, xOf(count.fromMs + count.answerMs));
            const nA = Math.round(squaresIn(count.answerMs, span) * 2) / 2;
            g.lineWidth = 3; g.strokeStyle = col.paper; g.strokeText(String(nA), x, mid - 2 * band - 3);
            g.fillStyle = col.pen; g.fillText(String(nA), x, mid - 2 * band - 3);
        }
    }

    // Period and amplitude marked in red after Check on the blank-axes question
    if (label && label.periodMs && label.amplitude > 0.02) {
        const colW = w / COLS;
        const from = x0 + (label.run.from + 0.5) * colW;
        const cycleW = (label.periodMs / span) * w;
        const top = y0 + 14;
        g.strokeStyle = col.pen;
        g.fillStyle = col.pen;
        g.lineWidth = 1.4;
        g.font = `600 12px ${face}`;
        g.textBaseline = 'alphabetic';
        const bx1 = Math.min(x0 + w - 2, from + cycleW);
        g.beginPath();
        g.moveTo(from, top + 6); g.lineTo(from, top - 4);
        g.moveTo(from, top); g.lineTo(bx1, top);
        g.moveTo(bx1, top - 4); g.lineTo(bx1, top + 6);
        g.stroke();
        g.textAlign = 'center';
        g.fillText('period', (from + bx1) / 2, top - 7);
        const ax = Math.min(x0 + w - 14, from + cycleW * 1.5);
        const yMid = mid - label.offset * half;
        const yTop = mid - (label.offset + label.amplitude) * half;
        g.beginPath();
        g.moveTo(ax, yMid); g.lineTo(ax, yTop);
        g.moveTo(ax - 4, yTop + 6); g.lineTo(ax, yTop); g.lineTo(ax + 4, yTop + 6);
        g.moveTo(ax - 5, yMid); g.lineTo(ax + 5, yMid);
        g.stroke();
        g.textAlign = 'left';
        const words = 'amplitude';
        const wordsW = g.measureText(words).width;
        g.fillText(words, ax + 7 + wordsW > x0 + w ? ax - 7 - wordsW : ax + 7, (yTop + yMid) / 2 + 4);
    }

    // Axis labels last, so a wave never hides a division number.
    const type = Math.max(11, Math.min(13, Math.round(sq * 1.25)));
    if (!bare) {
        g.textAlign = 'center';
        g.textBaseline = 'alphabetic';
        g.font = `700 ${type}px ${face}`;
        const numbers = divisionsOf(span);
        for (let i = 1; i <= DIVS; i += 1) {
            const x = x0 + (i / DIVS) * w;
            const y = mid + type + 5;
            // a knock-out of paper behind the number, so an edge falling on a
            // division never strikes through it
            const tw = g.measureText(String(numbers[i - 1])).width;
            g.fillStyle = col.paper;
            g.fillRect(x - tw / 2 - 2, y - type + 1, tw + 4, type + 2);
            g.fillStyle = col.ink;
            g.fillText(String(numbers[i - 1]), x, y);
        }
        g.font = `500 ${type}px ${face}`;
        g.fillText('Time (ms)', x0 + w / 2, y0 + h + Math.round(pad.bottom * 0.72));
        g.save();
        g.translate(x0 - Math.round(pad.left * 0.45), mid);
        g.rotate(-Math.PI / 2);
        g.textBaseline = 'middle';
        g.fillText('Displacement', 0, 0);
        g.restore();
    }
    return box;
}

// ---- sound: the student's own cycle, played at the period they drew ----
// One cycle of the drawing (every cycle stretched to the same width and
// averaged) is looped at the frequency the page read, so a wave drawn too
// wide is heard as too low. The right one is the scheme's shape at the
// scheme's period. Both are set to the same loudness, so only pitch and tone
// differ.
function cycleTable(shape, N = 128) {
    const out = new Float64Array(N);
    for (let i = 0; i < N; i += 1) out[i] = shapeAt(shape, i / N);
    return out;
}
function toneBuffer(ctx, table, hz, secs) {
    const sr = ctx.sampleRate;
    const n = Math.round(sr * secs);
    const buf = ctx.createBuffer(1, n, sr);
    const d = buf.getChannelData(0);
    const N = table.length;
    let mean = 0; for (let i = 0; i < N; i += 1) mean += table[i]; mean /= N;
    let rms = 0; for (let i = 0; i < N; i += 1) rms += (table[i] - mean) ** 2; rms = Math.sqrt(rms / N) || 1;
    const atk = 0.012 * sr; const rel = 0.09 * sr;
    for (let i = 0; i < n; i += 1) {
        const pos = ((i * hz) / sr) % 1 * N;
        const a = Math.floor(pos); const t = pos - a;
        const v = (table[a % N] * (1 - t) + table[(a + 1) % N] * t - mean) / rms;
        const env = Math.min(1, i / atk, (n - i) / rel);
        d[i] = v * 0.09 * env;
    }
    return buf;
}

// The pencil and the ruler, drawn as they lie on a desk.
function PencilArt() {
    return (
        <svg viewBox="0 0 132 20" aria-hidden="true" className={styles.toolArt}>
            <rect x="1" y="4" width="14" height="12" rx="2.5" fill="#d98c8c" />
            <rect x="14" y="3.5" width="9" height="13" fill="#c9ccd2" />
            <line x1="17" y1="3.5" x2="17" y2="16.5" stroke="#9fa3ab" strokeWidth="0.8" />
            <line x1="20" y1="3.5" x2="20" y2="16.5" stroke="#9fa3ab" strokeWidth="0.8" />
            <rect x="23" y="4" width="84" height="12" fill="#e9b93a" />
            <rect x="23" y="4" width="84" height="4" fill="#f2cd5e" />
            <rect x="23" y="12" width="84" height="4" fill="#d7a52c" />
            <path d="M107 4 L124 10 L107 16 Z" fill="#ecd1a8" />
            <path d="M119 8.2 L131 10 L119 11.8 Z" fill="#3f4450" />
        </svg>
    );
}
function RulerArt() {
    const ticks = [];
    for (let i = 0; i <= 50; i += 1) {
        const x = 6 + i * 2.4;
        const len = i % 10 === 0 ? 8 : i % 5 === 0 ? 6 : 3.5;
        ticks.push(<line key={i} x1={x} y1="2" x2={x} y2={2 + len} stroke="#5c5440" strokeWidth={i % 10 === 0 ? 0.9 : 0.6} />);
    }
    return (
        <svg viewBox="0 0 132 22" aria-hidden="true" className={styles.toolArt}>
            <rect x="0.5" y="1" width="131" height="20" rx="1.5" fill="#efe6cf" stroke="#c7b88f" />
            {ticks}
            {[0, 1, 2, 3, 4, 5].map((n) => (
                <text key={n} x={6 + n * 24} y="18" fontSize="6" textAnchor="middle" fill="#5c5440" fontWeight="600">{n}</text>
            ))}
        </svg>
    );
}

// The scale of the grid on this question, drawn as it is counted: ten small
// squares bracketed as one division.
function ScaleKey({ span }) {
    const per = span / DIVS;
    const cells = [];
    for (let i = 0; i < SQUARES; i += 1) cells.push(<rect key={i} x={4 + i * 16} y="18" width="16" height="16" fill={i % 2 ? '#fff4c4' : '#ffe98a'} stroke="#b5b5b5" strokeWidth="1" />);
    return (
        <figure className={styles.key} aria-label={`On this grid, ten small squares are ${sayMs(per)}`}>
            <svg viewBox="0 0 168 40" aria-hidden="true" className={styles.keyArt}>
                <path d="M4 14 V9 H164 V14" fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth="1.4" />
                {cells}
                <line x1="84" y1="18" x2="84" y2="34" stroke="#7d7d7d" strokeWidth="1.4" />
            </svg>
            <figcaption>Ten small squares = {sayMs(per)} on this grid. One small square = {sayMs(squareMs(span))}.</figcaption>
        </figure>
    );
}

export default function SquaredPaper({ back }) {
    const [state, setState] = useState(INITIAL);
    const [drawing, setDrawing] = useState(false);
    const [tool, setTool] = useState('pencil'); // 'pencil' | 'ruler'
    const [anchor, setAnchor] = useState(null); // the ruler's last point
    const [hover, setHover] = useState(null);
    const [answerWidth, setAnswerWidth] = useState(0);
    const [figureWidth, setFigureWidth] = useState(0);
    const [viewH, setViewH] = useState(0);
    const [countPick, setCountPick] = useState(null); // which cycle is being counted (null: the page picks)
    const [countP, setCountP] = useState({ p: 0, answerP: 0 });
    const [playing, setPlaying] = useState(null); // 'yours' | 'answer'
    const [countRun, setCountRun] = useState(0); // bumped by Count again
    const answerRef = useRef(null);
    const answerWrapRef = useRef(null);
    const answerBoxRef = useRef(null);
    const figureRef = useRef(null);
    const figureWrapRef = useRef(null);
    const dragRef = useRef(null);
    const historyRef = useRef([]);
    const audioRef = useRef(null);
    const playTimers = useRef([]);
    const stateRef = useRef(INITIAL);

    const q = questionOf(state);
    const figure = figureOf(state);
    const span = spanOf(state);
    const total = totalMarks(q);
    const rd = read(state);
    const marks = state.checked ? marksFor(state) : [];
    const score = scoreOf(state);
    const answer = answerOf(state);
    const lost = state.checked && score.got < score.total;
    const slip = lost ? slipFor(state) : null;
    const coach = state.checked ? coachOf(state) : null;
    stateRef.current = state;
    const wantMs = q.want && typeof q.want.periodMs === 'number' ? q.want.periodMs : null;

    // the cycle being counted, in ms on the grid
    const cycles = rd.cycleWidthsMs.map((wMs, i) => ({ fromMs: rd.cycleStartsMs[i], widthMs: wMs }));
    // the page counts the cycle furthest from the answer first, so the count
    // shows the mistake; with no answer to compare, the first cycle
    let worst = 0;
    if (wantMs) cycles.forEach((c, i) => { if (Math.abs(c.widthMs - wantMs) > Math.abs(cycles[worst].widthMs - wantMs)) worst = i; });
    const countAt = countPick == null ? worst : Math.min(countPick, Math.max(0, cycles.length - 1));
    const counted = state.checked && cycles.length ? cycles[countAt] : null;
    const countable = Boolean(counted) && !q.blankAxes;

    // ---- sizes: the grid follows its card, and never outgrows a short screen ----
    useEffect(() => {
        const onResize = () => setViewH(window.innerHeight);
        onResize();
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);
    useEffect(() => {
        const el = answerWrapRef.current;
        if (!el) return undefined;
        const update = () => { const w = el.getBoundingClientRect().width; if (w > 0) setAnswerWidth(w); };
        update();
        if (typeof ResizeObserver === 'undefined') return undefined;
        const ro = new ResizeObserver(update);
        ro.observe(el);
        return () => ro.disconnect();
    }, [q.blankAxes]);
    useEffect(() => {
        const el = figureWrapRef.current;
        if (!el || !figure) return undefined;
        const update = () => { const w = el.getBoundingClientRect().width; if (w > 0) setFigureWidth(w); };
        update();
        if (typeof ResizeObserver === 'undefined') return undefined;
        const ro = new ResizeObserver(update);
        ro.observe(el);
        return () => ro.disconnect();
    }, [figure]);

    // ---- the count: square by square, then the answer's count beside it ----
    useEffect(() => {
        if (!countable) { setCountP({ p: 0, answerP: 0 }); return undefined; }
        const n = squaresIn(counted.widthMs, span);
        const dur = Math.max(900, Math.min(2600, n * 85));
        const durA = 700;
        const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        if (reduce) { setCountP({ p: 1, answerP: 1 }); return undefined; }
        let raf = 0;
        const t0 = performance.now();
        const tick = (now) => {
            const t = now - t0;
            const p = Math.min(1, t / dur);
            const answerP = wantMs ? Math.max(0, Math.min(1, (t - dur - 250) / durA)) : 0;
            setCountP({ p, answerP });
            if (p < 1 || (wantMs && answerP < 1)) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
        // the count starts again when the student asks for it or the cycle changes
    }, [countable, counted?.fromMs, counted?.widthMs, span, wantMs, state.checked, countRun]);

    // The figure the paper prints.
    useEffect(() => {
        const canvas = figureRef.current;
        if (!canvas || !figure) return;
        const measured = figureWrapRef.current?.getBoundingClientRect().width || 0;
        const box = gridBoxForWidth(measured > 0 ? measured : (figureWidth || DEFAULT_FIGURE_W));
        paint(canvas, { box, span, wave: figure, dpr: window.devicePixelRatio || 1 });
    }, [figure, span, figureWidth]);

    // The answer grid.
    useEffect(() => {
        const canvas = answerRef.current;
        if (!canvas) return;
        const measured = answerWrapRef.current?.getBoundingClientRect().width || 0;
        const availW = measured > 0 ? measured : (answerWidth || DEFAULT_ANSWER_W);
        const bare = Boolean(q.blankAxes);
        // on a wide screen the grid stops at the screen's height, less the
        // question above it, so the whole grid can be drawn on without scrolling
        // measured from where the grid starts on the page, so the whole grid
        // is in view at the top of the page
        const wide = typeof window !== 'undefined' && window.innerWidth >= 980;
        const top = (answerWrapRef.current?.getBoundingClientRect().top || 0) + window.scrollY;
        const maxH = wide && viewH ? Math.max(380, viewH - top - 20) : Infinity;
        const box = gridBoxForWidth(availW, { bare, maxH });
        answerBoxRef.current = box;
        const showAnswer = state.checked && answer && !answer.anyPeriod;
        paint(canvas, {
            box,
            span,
            line: state.line,
            answer: showAnswer ? answer : null,
            bare,
            label: state.checked && bare ? rd : null,
            dpr: window.devicePixelRatio || 1,
            count: countable ? { fromMs: counted.fromMs, widthMs: counted.widthMs, p: countP.p, answerMs: wantMs, answerP: countP.answerP } : null,
            emph: playing,
            anchor: tool === 'ruler' ? anchor : null,
            hover: tool === 'ruler' ? hover : null,
        });
        canvas.style.width = `${box.canvasW}px`;
        canvas.dataset.question = tagOf(state);
        canvas.dataset.checked = state.checked ? 'true' : 'false';
        canvas.dataset.shape = rd.shape || '';
        canvas.dataset.periodMs = rd.periodMs ? rd.periodMs.toFixed(2) : '';
        canvas.dataset.verdict = verdict(state);
        canvas.dataset.score = state.checked ? `${score.got}/${score.total}` : '';
        canvas.dataset.grid = `${fmtPx(box.x0)}:${fmtPx(box.y0)}:${fmtPx(box.w)}:${fmtPx(box.h)}`;
        canvas.dataset.span = String(span);
        canvas.dataset.divisions = bare ? '' : divisionsOf(span).join(',');
        canvas.dataset.answer = answer ? `${answer.shape}:${answer.periodMs}:${answer.amp.toFixed(2)}:${answer.inverted ? 1 : 0}` : '';
        canvas.dataset.cycles = rd.cycleWidthsMs.map((c) => c.toFixed(2)).join(',');
        canvas.dataset.counted = countable && countP.p >= 1 ? (Math.round(squaresIn(counted.widthMs, span) * 10) / 10).toString() : '';
        canvas.dataset.tool = tool;
    }, [state, span, answer, q.blankAxes, rd, score.got, score.total, answerWidth, viewH, figure, countable, counted, countP, wantMs, playing, tool, anchor, hover]);

    // ---- drawing on the answer grid ----
    const at = (e, clampOutside = false) => {
        const canvas = answerRef.current;
        const box = answerBoxRef.current;
        if (!canvas || !box) return null;
        const r = canvas.getBoundingClientRect();
        if (!r.width || !r.height) return null;
        const px = (e.clientX - r.left) * (box.canvasW / r.width);
        const py = (e.clientY - r.top) * (box.canvasH / r.height);
        if (!clampOutside) {
            // a stroke begun in the margin, left of the axis, starts on it:
            // students often put the pencil down just outside the grid
            if (px < box.x0 - Math.max(24, box.sq * 4) || px > box.x0 + box.w + 12) return null;
            if (py < box.y0 - 10 || py > box.y0 + box.h + 10) return null;
        }
        const colW = box.w / COLS;
        const c = Math.round((px - box.x0) / colW - 0.5);
        const y = (box.y0 + box.h / 2 - py) / (box.h / 2);
        return { col: Math.max(0, Math.min(COLS - 1, c)), y: Math.max(-1, Math.min(1, y)), px, py };
    };
    // the ruler puts its point on the nearest corner of a square
    const toCorner = (p) => {
        const box = answerBoxRef.current;
        const xs = (p.px - box.x0) / box.sq;
        const ys = p.y * HALF_ROWS;
        // a fingertip on a phone's small squares: the heavier lines catch it first
        const s = snapToCorner(xs, ys, box.sq < 9 ? Math.min(2, 10 / box.sq) : 0);
        const col = Math.max(0, Math.min(COLS - 1, Math.round((s.x / ACROSS) * COLS - 0.5)));
        return { col, y: Math.max(-1, Math.min(1, s.y / HALF_ROWS)) };
    };
    const keep = (line) => { historyRef.current.push(line); if (historyRef.current.length > 60) historyRef.current.shift(); };

    const onDown = (e) => {
        const p = at(e, false);
        if (!p) return;
        e.preventDefault();
        if (tool === 'ruler') {
            const c = toCorner(p);
            // a tap on the ruler's last point lifts it, ready for a new line
            if (anchor && anchor.col === c.col && Math.abs(anchor.y - c.y) < 1e-6) { setAnchor(null); setHover(null); return; }
            keep(state.line);
            setState((s) => ruleLine(s, anchor, c));
            setAnchor(c);
            return;
        }
        e.currentTarget.setPointerCapture(e.pointerId);
        keep(state.line);
        dragRef.current = p;
        setDrawing(true);
        setState((s) => drawAt(s, p.col, p.y));
    };
    const onMove = (e) => {
        if (tool === 'ruler') {
            if (!anchor) return;
            const p = at(e, false);
            setHover(p ? toCorner(p) : null);
            return;
        }
        if (!dragRef.current) return;
        const p = at(e, true);
        if (!p) return;
        const from = dragRef.current;
        dragRef.current = p;
        setState((s) => drawAt(s, p.col, p.y, from.col, from.y));
    };
    const onUp = (e) => {
        setDrawing(false);
        if (!dragRef.current) return;
        dragRef.current = null;
        try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* gone */ }
    };
    const onLeave = () => { if (tool === 'ruler') setHover(null); };

    const stopSound = useCallback(() => {
        playTimers.current.forEach((t) => clearTimeout(t));
        playTimers.current = [];
        const a = audioRef.current;
        if (a?.src) { try { a.src.stop(); } catch { /* done */ } a.src = null; }
        setPlaying(null);
    }, []);
    useEffect(() => onPageHidden(stopSound), [stopSound]);
    const fresh = useCallback(() => {
        historyRef.current = [];
        setAnchor(null); setHover(null); setCountPick(null); stopSound();
    }, [stopSound]);
    const step = (by) => { fresh(); setState((s) => stepQuestion(s, by)); };
    const goTo = (i) => { fresh(); setState(stateAt(i)); };
    const onCheck = () => { setCountPick(null); setAnchor(null); setHover(null); setState((s) => setChecked(s, true)); };
    const onClear = () => { keep(state.line); setAnchor(null); setHover(null); stopSound(); setState((s) => clearLine(s)); };
    const onUndo = () => {
        const prev = historyRef.current.pop();
        if (!prev) return;
        setAnchor(null); setHover(null); stopSound();
        setState((s) => setLine(s, prev));
    };
    const pick = (t) => { setTool(t); setAnchor(null); setHover(null); };

    // ---- hearing it ----
    const play = useCallback(async (which, then = null) => {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        if (!audioRef.current) {
            audioRef.current = { ctx: new Ctx({ latencyHint: 'interactive' }), src: null };
            // counted so scripts/check-paper.mjs can hold "no sound before a press"
            window.__paperAudio = (window.__paperAudio || 0) + 1;
        }
        const a = audioRef.current;
        if (a.ctx.state === 'suspended') await a.ctx.resume();
        if (a.src) { try { a.src.stop(); } catch { /* done */ } }
        const s = stateRef.current;
        const r = read(s);
        const ans = answerOf(s);
        let table; let hz;
        if (which === 'yours') { if (!r.periodMs || !r.cycle) return; table = r.cycle; hz = 1000 / r.periodMs; } else {
            if (!ans || ans.anyPeriod) return;
            table = cycleTable(ans.anyShape ? (r.shape || 'sine') : ans.shape);
            hz = 1000 / ans.periodMs;
        }
        const secs = 1.1;
        const src = a.ctx.createBufferSource();
        src.buffer = toneBuffer(a.ctx, table, hz, secs);
        src.connect(a.ctx.destination);
        src.start();
        a.src = src;
        setPlaying(which);
        playTimers.current.push(setTimeout(() => {
            if (then) play(then); else setPlaying(null);
        }, secs * 1000 + (then ? 250 : 0)));
    }, []);
    useEffect(() => () => {
        playTimers.current.forEach((t) => clearTimeout(t));
        audioRef.current?.ctx?.close?.();
    }, []);

    const where = q.n ? `Question ${q.n} of ${COUNT}` : 'Blank paper';
    const yoursHz = rd.periodMs ? fmtHz(1000 / rd.periodMs) : null;
    const canHearAnswer = Boolean(answer && !answer.anyPeriod && q.want);
    const hint = tool === 'ruler'
        ? (anchor ? 'Tap the next corner and the ruler joins them. Tap the last point again to lift the ruler.' : 'Tap a corner of a square to start the edge.')
        : 'Draw the wave on the grid, from left to right.';

    return (
        <div className={`${styles.desk} ${benchSans.variable}`} data-paper-page>
            <header className={styles.head}>
                {back ? <a className={styles.back} href={back.href}>{back.label}</a> : null}
                <span className={styles.code}>{CODE}</span>
                <span className={styles.name}>{TITLE}</span>
                <nav className={styles.tabs} aria-label="Pick a question">
                    {QUESTIONS.map((qq, i) => (
                        <button
                            key={qq.id}
                            type="button"
                            className={styles.tab}
                            aria-current={i === state.q ? 'true' : undefined}
                            aria-label={qq.n ? `Question ${qq.n}` : 'Blank paper'}
                            onClick={() => goTo(i)}
                        >
                            {qq.n || 'Blank'}
                        </button>
                    ))}
                </nav>
            </header>

            <div className={styles.layout}>
                <main className={styles.sheet} aria-label="The question paper">
                    <div className={styles.sheetHead}>
                        <span><b>{where}</b></span>
                        <span className={styles.turn}>
                            <button type="button" className={styles.turnBtn} onClick={() => step(-1)} disabled={!canStep(state, -1)}>&larr;&nbsp;Back</button>
                            <button type="button" className={styles.turnBtn} onClick={() => step(1)} disabled={!canStep(state, 1)}>{nextWord(state)}&nbsp;&rarr;</button>
                        </span>
                    </div>

                    <div className={styles.question} data-figure={figure ? 'true' : undefined}>
                        <div className={styles.stemCol}>
                            <p className={styles.stem}>{q.stem}</p>
                            {q.bullets ? (
                                <ul className={styles.bullets}>
                                    {q.bullets.map((b) => (<li key={b.text}><span>{b.text}</span><i>({b.worth})</i></li>))}
                                </ul>
                            ) : null}
                        </div>
                        {figure ? (
                            <figure className={styles.figure}>
                                <div className={styles.figureWrap} ref={figureWrapRef}>
                                    <canvas ref={figureRef} className={styles.figureCanvas} role="img" aria-label={`Figure 1: ${SHAPES[figure.shape].said} with a period of ${sayMs(figure.periodMs)}`} />
                                </div>
                                <figcaption className={styles.figCaption}>{figure.caption}</figcaption>
                            </figure>
                        ) : null}
                        {total ? (
                            <span className={styles.marks}>
                                {q.bullets ? null : <span>({total})</span>}
                                <span className={styles.score}>{state.checked ? `${score.got}/${score.total}` : ''}</span>
                            </span>
                        ) : null}
                    </div>

                    <div className={styles.grid} data-labelled={q.blankAxes || undefined}>
                        {q.blankAxes ? (
                            <input className={`${styles.axisBox} ${styles.axisY}`} data-axis="y" type="text" placeholder="label" value={state.labels.y} aria-label="Label the vertical axis" onChange={(e) => setState((s2) => setLabel(s2, 'y', e.target.value))} />
                        ) : null}
                        <div className={styles.canvasWrap} ref={answerWrapRef}>
                            <canvas
                                ref={answerRef}
                                className={styles.answerCanvas}
                                data-tool={tool}
                                role="img"
                                aria-label="The answer grid: draw the wave on it with the pointer"
                                onPointerDown={onDown}
                                onPointerMove={onMove}
                                onPointerUp={onUp}
                                onPointerCancel={onUp}
                                onPointerLeave={onLeave}
                            />
                        </div>
                        {q.blankAxes ? (
                            <input className={`${styles.axisBox} ${styles.axisX}`} data-axis="x" type="text" placeholder="label" value={state.labels.x} aria-label="Label the horizontal axis" onChange={(e) => setState((s2) => setLabel(s2, 'x', e.target.value))} />
                        ) : null}
                    </div>
                </main>

                <aside className={styles.side} aria-label="Your pencil, your ruler and the marking">
                    <div className={styles.tools} role="group" aria-label="Draw with">
                        <button type="button" className={styles.tool} aria-pressed={tool === 'pencil'} onClick={() => pick('pencil')}>
                            <PencilArt />
                            <span>Pencil</span>
                        </button>
                        <button type="button" className={styles.tool} aria-pressed={tool === 'ruler'} onClick={() => pick('ruler')}>
                            <RulerArt />
                            <span>Ruler</span>
                        </button>
                    </div>
                    {state.checked || q.blankAxes ? null : <ScaleKey span={span} />}
                    <p className={styles.hint} aria-live="polite">{state.checked ? 'Draw again and the marking goes, ready to check again.' : hint}</p>

                    <div className={styles.actions} role="group" aria-label="The questions" data-drawing={drawing || undefined}>
                        <button type="button" className={styles.btn} onClick={onUndo} disabled={rd.drawn === 0 && !historyRef.current.length}>Undo</button>
                        <button type="button" className={styles.btn} onClick={onClear} disabled={rd.drawn === 0}>Clear</button>
                        <button type="button" className={`${styles.btn} ${styles.btnCheck}`} onClick={onCheck} disabled={state.checked || rd.drawn === 0}>Check</button>
                    </div>

                    {state.checked ? (
                        <section className={styles.slip} aria-live="polite">
                            <div className={styles.marking}>
                                {isBlank(state) ? null : (
                                    <div className={styles.slipHead}>
                                        <span className={styles.slipScore}>{score.got}/{score.total}</span>
                                        <span className={styles.slipQ}>{where}</span>
                                    </div>
                                )}

                                {rd.periodMs ? (
                                    <div className={styles.readouts}>
                                        <div className={styles.readout}>
                                            <span className={styles.readName}>Yours</span>
                                            <b>{sayMs(rd.periodMs)}</b>
                                            <span>{yoursHz}</span>
                                        </div>
                                        {wantMs ? (
                                            <div className={`${styles.readout} ${styles.readoutAnswer}`}>
                                                <span className={styles.readName}>The question wants</span>
                                                <b>{sayMs(wantMs)}</b>
                                                <span>{fmtHz(1000 / wantMs)}</span>
                                            </div>
                                        ) : null}
                                    </div>
                                ) : null}

                                {rd.cycleWidthsMs.length >= 2 ? (
                                    <div className={styles.cycleStrip} aria-label="Your cycles, one by one">
                                        {rd.cycleWidthsMs.map((c, i) => (
                                            <button
                                                key={i}
                                                type="button"
                                                className={styles.cycleCell}
                                                style={{ flexGrow: c }}
                                                aria-current={countable && i === countAt ? 'true' : undefined}
                                                onClick={() => setCountPick(i)}
                                                title={`Count cycle ${i + 1}`}
                                            >
                                                {sayMs(c)}
                                            </button>
                                        ))}
                                    </div>
                                ) : null}

                                <div className={styles.coach}>
                                    {coach.lines.map((l) => <p key={l}>{l}</p>)}
                                </div>

                                {countable ? (
                                    <div className={styles.count}>
                                        <p className={styles.countLine}>
                                            <span className={styles.countYours}>Cycle {countAt + 1}: {countP.p < 1 ? `counting… ${Math.floor(squaresIn(counted.widthMs, span) * countP.p)}` : `${saySquares(squaresIn(counted.widthMs, span))}, ${sayMs(counted.widthMs)}`}</span>
                                            {wantMs ? <span className={styles.countAnswer}>The answer: {saySquares(squaresIn(wantMs, span))}, {sayMs(wantMs)}</span> : null}
                                        </p>
                                        <p className={styles.countNote}>On this grid one small square is {sayMs(squareMs(span))}.</p>
                                        <div className={styles.countBtns}>
                                            <button type="button" className={styles.btnSmall} onClick={() => setCountRun((n) => n + 1)}>Count again</button>
                                            {cycles.length > 1 ? (
                                                <button type="button" className={styles.btnSmall} onClick={() => setCountPick((countAt + 1) % cycles.length)}>Count the next cycle</button>
                                            ) : null}
                                        </div>
                                    </div>
                                ) : null}

                                {rd.periodMs ? (
                                    <div className={styles.hear} role="group" aria-label="Hear it">
                                        <button type="button" className={styles.hearBtn} aria-pressed={playing === 'yours'} onClick={() => (playing ? stopSound() : play('yours'))}>
                                            <span className={styles.hearDot} data-who="yours" />Hear yours <i>{yoursHz}</i>
                                        </button>
                                        {canHearAnswer ? (
                                            <>
                                                <button type="button" className={styles.hearBtn} aria-pressed={playing === 'answer'} onClick={() => (playing ? stopSound() : play('answer'))}>
                                                    <span className={styles.hearDot} data-who="answer" />Hear the answer <i>{fmtHz(1000 / answer.periodMs)}</i>
                                                </button>
                                                <button type="button" className={styles.hearBtn} onClick={() => (playing ? stopSound() : play('yours', 'answer'))}>One after the other</button>
                                            </>
                                        ) : null}
                                    </div>
                                ) : null}

                                {isBlank(state) ? null : (
                                    <div className={styles.scheme}>
                                        {marks.map((m) => (
                                            <div key={m.id} className={styles.markLine}>
                                                <span className={styles.tick}>{m.ok ? '✓' : '✗'}</span>
                                                <span className={styles.words}>{m.words}</span>
                                                <span className={styles.measured}>{m.note}</span>
                                            </div>
                                        ))}
                                        {rd.periodMs ? <p className={styles.ladder}>T = {sayMs(rd.periodMs)} = {fmtS(rd.periodMs / 1000)}, f = 1 ÷ T = {fmtHz(1000 / rd.periodMs)}</p> : null}
                                        {q.accept ? <p className={styles.accept}>{q.accept}</p> : null}
                                        {lost && slip ? <p className={styles.report}>{slip}</p> : null}
                                    </div>
                                )}
                            </div>
                        </section>
                    ) : null}
                </aside>
            </div>
        </div>
    );
}
