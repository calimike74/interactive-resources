'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import styles from './squared-paper.module.css';
import { benchSans } from '@/components/bench/fonts';
import {
    DIVS, COLS, SQUARES, ROWS, SHAPES, divisionsOf,
    INITIAL, questionOf, figureOf, isBlank, totalMarks, tagOf, COUNT,
    drawAt, clearLine, setChecked, setLabel, stepQuestion, canStep, nextWord, spanOf,
    read, answerOf, marksFor, scoreOf, verdict, shapeAt,
    fmtHz, fmtMs, fmtS,
} from '@/lib/bench/paper-model';
import { topicLabel } from '@/lib/naming';

// Squared Paper (2.5): the exam page on a dark desk.
//
// The sheet shows one question at a time, Figure 1 where the question prints
// one, the marks in brackets at the right, the squared answer grid scaled to
// the card at every width, and a plain row of buttons inside the bottom of
// the card (Back, Clear, Check, Next). No audio and no exam references on
// the page. The measuring lives in lib/bench/paper-model.js; this file draws.

const CODE = topicLabel('numeracy');
const TITLE = 'Squared Paper';
const DEFAULT_ANSWER_W = 608;
const DEFAULT_FIGURE_W = 380;

// Compute the grid geometry for a given container width so the canvas fills
// 100% of its card and every grid square stays strictly square (25 across by
// 20 down, 5 small squares per division).
function gridBoxForWidth(availW, { bare = false } = {}) {
    const narrow = availW < 420;
    const pad = bare
        ? { left: 8, right: 8, top: 18, bottom: 8 }
        : {
            left: narrow ? 28 : 34,
            right: narrow ? 14 : 16,
            top: 10,
            bottom: narrow ? 24 : 28,
        };
    const innerW = Math.max(150, availW - pad.left - pad.right);
    const sq = innerW / (DIVS * SQUARES);
    const w = DIVS * SQUARES * sq;
    const h = ROWS * sq;
    return {
        sq,
        w,
        h,
        canvasW: w + pad.left + pad.right,
        canvasH: h + pad.top + pad.bottom,
        x0: pad.left,
        y0: pad.top,
        pad,
    };
}

const fmtPx = (n) => String(Math.round(n * 100) / 100);

// One grid, drawn the paper's way. `line` is the student's drawing (one
// height per column), `wave` is the printed figure wave, and `answer` is the
// model answer in red dashes.
function paint(canvas, { box, span, line = null, wave = null, answer = null, bare = false, label = null, dpr = 1 }) {
    canvas.width = Math.round(box.canvasW * dpr);
    canvas.height = Math.round(box.canvasH * dpr);
    const g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, box.canvasW, box.canvasH);

    const css = getComputedStyle(canvas);
    const tok = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
    const col = {
        paper: tok('--paper', '#ffffff'),
        grid: tok('--grid', '#dcdcdc'),
        axis: tok('--axis', '#16161d'),
        ink: tok('--ink', '#16161d'),
        pencil: tok('--pencil', '#3f4450'),
        pen: tok('--pen', '#c0392b'),
        figure: tok('--ink-2', '#4b5060'),
    };
    const face = css.fontFamily || 'sans-serif';

    const { sq, x0, y0, w, h, pad } = box;
    const mid = y0 + h / 2;
    const half = h / 2;
    const xStart = Math.round(x0) + 0.5;
    const yStart = Math.round(y0) + 0.5;
    const xEnd = Math.round(x0 + w) + 0.5;
    const yEnd = Math.round(y0 + h) + 0.5;

    // Fine ruling: 25 squares across, 20 down
    g.strokeStyle = col.grid;
    g.lineWidth = 1;
    g.beginPath();
    for (let i = 0; i <= DIVS * SQUARES; i += 1) {
        const x = Math.round(x0 + i * sq) + 0.5;
        g.moveTo(x, yStart);
        g.lineTo(x, yEnd);
    }
    for (let i = 0; i <= ROWS; i += 1) {
        const y = Math.round(y0 + i * sq) + 0.5;
        g.moveTo(xStart, y);
        g.lineTo(xEnd, y);
    }
    g.stroke();

    // Heavy axes: left edge and centre zero line
    g.strokeStyle = col.axis;
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(xStart, yStart);
    g.lineTo(xStart, yEnd);
    g.moveTo(xStart, Math.round(mid) + 0.5);
    g.lineTo(bare ? xEnd : xEnd + 4, Math.round(mid) + 0.5);
    g.stroke();

    const plot = (w2, colour, dash) => {
        g.save();
        g.beginPath();
        g.rect(x0, y0, w, h);
        g.clip();
        g.strokeStyle = colour;
        g.lineWidth = dash ? 1.6 : 1.8;
        g.lineJoin = 'round';
        if (dash) g.setLineDash([6, 5]);
        g.beginPath();
        const steps = 600;
        for (let i = 0; i <= steps; i += 1) {
            const ms = (i / steps) * span;
            const v = shapeAt(w2.shape, ms / w2.periodMs) * w2.amp * (w2.inverted ? -1 : 1) + (w2.offset || 0);
            const x = x0 + (i / steps) * w;
            const y = mid - v * half;
            if (i === 0) g.moveTo(x, y);
            else g.lineTo(x, y);
        }
        g.stroke();
        g.setLineDash([]);
        g.restore();
    };

    if (wave) plot(wave, col.figure, false);
    if (answer) plot(answer, col.pen, true);

    if (line) {
        g.save();
        g.beginPath();
        g.rect(x0, y0 - 2, w, h + 4);
        g.clip();
        g.strokeStyle = col.pencil;
        g.lineWidth = 2.2;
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
            if (!open) { g.moveTo(x, y); open = true; }
            else g.lineTo(x, y);
        }
        g.stroke();
        g.restore();
    }

    // Period and amplitude markings drawn in red after Check on the blank-axes question
    if (label && label.periodMs && label.amplitude > 0.02) {
        const colW = w / COLS;
        const from = x0 + (label.run.from + 0.5) * colW;
        const cycleW = (label.periodMs / span) * w;
        const top = y0 + 14;
        const labelSize = sq < 14 ? 11 : 12;
        g.strokeStyle = col.pen;
        g.fillStyle = col.pen;
        g.lineWidth = 1.4;
        g.font = `600 ${labelSize}px ${face}`;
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
        const wx = ax + 7 + wordsW > x0 + w ? ax - 7 - wordsW : ax + 7;
        g.fillText(words, wx, (yTop + yMid) / 2 + 4);
    }

    // Axis labels, drawn last so a wave never hides a division number.
    // "Displacement" runs up the left edge, the ms numbers sit under the zero
    // line on a white halo, and "Time (ms)" sits centred underneath the grid.
    const type = Math.max(11, Math.min(13, Math.round(sq * 0.62)));
    if (!bare) {
        g.textAlign = 'center';
        g.textBaseline = 'alphabetic';
        g.lineJoin = 'round';
        g.lineWidth = 3.5;
        g.strokeStyle = col.paper;
        g.fillStyle = col.ink;
        g.font = `700 ${type}px ${face}`;
        const numbers = divisionsOf(span);
        for (let i = 1; i <= DIVS; i += 1) {
            const x = x0 + (i / DIVS) * w;
            const y = mid + type + 5;
            // a knock-out of paper behind the number, so a square wave's edge
            // falling on a division never strikes through it
            const tw = g.measureText(String(numbers[i - 1])).width;
            g.fillStyle = col.paper;
            g.fillRect(x - tw / 2 - 2, y - type + 1, tw + 4, type + 2);
            g.fillStyle = col.ink;
            g.fillText(String(numbers[i - 1]), x, y);
        }

        g.lineWidth = 1;
        g.font = `500 ${type}px ${face}`;
        g.textAlign = 'center';
        g.textBaseline = 'alphabetic';
        g.fillText('Time (ms)', x0 + w / 2, y0 + h + Math.round(pad.bottom * 0.72));

        g.save();
        g.translate(x0 - Math.round(pad.left * 0.45), mid);
        g.rotate(-Math.PI / 2);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('Displacement', 0, 0);
        g.restore();
    }
    return box;
}

export default function SquaredPaper({ back }) {
    const [state, setState] = useState(INITIAL);
    const [drawing, setDrawing] = useState(false);
    const [answerWidth, setAnswerWidth] = useState(0);
    const [figureWidth, setFigureWidth] = useState(0);
    const answerRef = useRef(null);
    const answerWrapRef = useRef(null);
    const answerBoxRef = useRef(null);
    const figureRef = useRef(null);
    const figureWrapRef = useRef(null);
    const dragRef = useRef(null);

    const q = questionOf(state);
    const figure = figureOf(state);
    const span = spanOf(state);
    const total = totalMarks(q);
    const rd = read(state);
    const marks = state.checked ? marksFor(state) : [];
    const score = scoreOf(state);
    const answer = answerOf(state);
    const lost = state.checked && score.got < score.total;

    // Watch the answer grid wrapper width so the canvas scales cleanly on
    // every viewport and when switching to or from the blank-axes layout.
    useEffect(() => {
        const el = answerWrapRef.current;
        if (!el) return undefined;
        const update = () => {
            const w = el.getBoundingClientRect().width;
            if (w > 0) setAnswerWidth(w);
        };
        update();
        if (typeof ResizeObserver !== 'undefined') {
            const ro = new ResizeObserver(update);
            ro.observe(el);
            return () => ro.disconnect();
        }
        window.addEventListener('resize', update);
        return () => window.removeEventListener('resize', update);
    }, [q.blankAxes]);

    // Watch the printed Figure 1 wrapper width when a figure is present.
    useEffect(() => {
        const el = figureWrapRef.current;
        if (!el || !figure) return undefined;
        const update = () => {
            const w = el.getBoundingClientRect().width;
            if (w > 0) setFigureWidth(w);
        };
        update();
        if (typeof ResizeObserver !== 'undefined') {
            const ro = new ResizeObserver(update);
            ro.observe(el);
            return () => ro.disconnect();
        }
        window.addEventListener('resize', update);
        return () => window.removeEventListener('resize', update);
    }, [figure]);

    // The figure the paper prints, redrawn when the question or width changes.
    useEffect(() => {
        const canvas = figureRef.current;
        if (!canvas || !figure) return;
        const measured = figureWrapRef.current?.getBoundingClientRect().width || 0;
        const availW = measured > 0 ? measured : (figureWidth || DEFAULT_FIGURE_W);
        const box = gridBoxForWidth(availW);
        paint(canvas, { box, span, wave: figure, dpr: window.devicePixelRatio || 1 });
    }, [figure, span, figureWidth]);

    // The answer grid, redrawn as the student draws or the card resizes.
    useEffect(() => {
        const canvas = answerRef.current;
        if (!canvas) return;
        const measured = answerWrapRef.current?.getBoundingClientRect().width || 0;
        const availW = measured > 0 ? measured : (answerWidth || DEFAULT_ANSWER_W);
        const bare = Boolean(q.blankAxes);
        const box = gridBoxForWidth(availW, { bare });
        answerBoxRef.current = box;
        paint(canvas, {
            box,
            span,
            line: state.line,
            answer: state.checked && answer && !answer.anyPeriod ? answer : null,
            bare,
            label: state.checked && bare ? rd : null,
            dpr: window.devicePixelRatio || 1,
        });
        canvas.dataset.question = tagOf(state);
        canvas.dataset.checked = state.checked ? 'true' : 'false';
        canvas.dataset.shape = rd.shape || '';
        canvas.dataset.periodMs = rd.periodMs ? rd.periodMs.toFixed(2) : '';
        canvas.dataset.verdict = verdict(state);
        canvas.dataset.score = state.checked ? `${score.got}/${score.total}` : '';
        // Grid box in rendered CSS pixels, so test hooks can draw with the pointer at any width
        canvas.dataset.grid = `${fmtPx(box.x0)}:${fmtPx(box.y0)}:${fmtPx(box.w)}:${fmtPx(box.h)}`;
        canvas.dataset.span = String(span);
        canvas.dataset.divisions = bare ? '' : divisionsOf(span).join(',');
        canvas.dataset.answer = answer ? `${answer.shape}:${answer.periodMs}:${answer.amp.toFixed(2)}:${answer.inverted ? 1 : 0}` : '';
    }, [state, span, answer, q.blankAxes, rd, score.got, score.total, answerWidth]);

    // ---- drawing on the answer grid ----
    const at = (e, clampOutside = false) => {
        const canvas = answerRef.current;
        const box = answerBoxRef.current;
        if (!canvas || !box) return null;
        const r = canvas.getBoundingClientRect();
        if (!r.width || !r.height) return null;
        const sx = box.canvasW / r.width;
        const sy = box.canvasH / r.height;
        const px = (e.clientX - r.left) * sx;
        const py = (e.clientY - r.top) * sy;
        if (!clampOutside) {
            if (px < box.x0 - 6 || px > box.x0 + box.w + 6) return null;
            if (py < box.y0 - 10 || py > box.y0 + box.h + 10) return null;
        }
        const colW = box.w / COLS;
        const c = Math.round((px - box.x0) / colW - 0.5);
        const y = (box.y0 + box.h / 2 - py) / (box.h / 2);
        return { col: Math.max(0, Math.min(COLS - 1, c)), y: Math.max(-1, Math.min(1, y)) };
    };
    const onDown = (e) => {
        const p = at(e, false);
        if (!p) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = p;
        setDrawing(true);
        setState((s) => drawAt(s, p.col, p.y));
    };
    const onMove = (e) => {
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

    const step = useCallback((by) => setState((s) => stepQuestion(s, by)), []);
    const onCheck = () => setState((s) => setChecked(s, true));
    const onClear = () => setState((s) => clearLine(s));

    const where = q.n ? `Question ${q.n} of ${COUNT}` : 'Blank paper';
    const ladder = rd.periodMs
        ? `T = ${fmtMs(rd.periodMs)} = ${fmtS(rd.periodMs / 1000)}   f = 1 ÷ T = ${fmtHz(1000 / rd.periodMs)}`
        : null;

    return (
        <div className={`${styles.desk} ${benchSans.variable}`} data-paper-page>
            <header className={styles.head}>
                {back ? <a className={styles.back} href={back.href}>{back.label}</a> : null}
                <span className={styles.code}>{CODE}</span>
                <span className={styles.name}>{TITLE}</span>
            </header>

            <main className={styles.sheet} aria-label="The practice sheet">
                <div className={styles.sheetHead}>
                    <span><b>{where}</b></span>
                </div>

                {figure ? (
                    <figure className={styles.figure}>
                        <div className={styles.figureWrap} ref={figureWrapRef}>
                            <canvas
                                ref={figureRef}
                                className={styles.figureCanvas}
                                role="img"
                                aria-label={`Figure 1: ${SHAPES[figure.shape].said} with a period of ${fmtMs(figure.periodMs)}`}
                            />
                        </div>
                        <figcaption className={styles.figCaption}>{figure.caption}</figcaption>
                    </figure>
                ) : null}

                <div className={styles.question}>
                    <div className={styles.stemCol}>
                        <p className={styles.stem}>{q.stem}</p>
                        {q.bullets ? (
                            <ul className={styles.bullets}>
                                {q.bullets.map((b) => (
                                    <li key={b.text}><span>{b.text}</span><i>({b.worth})</i></li>
                                ))}
                            </ul>
                        ) : null}
                    </div>
                    {total ? (
                        <span className={styles.marks}>
                            {q.bullets ? null : <span>({total})</span>}
                            {/* the score's line is kept before Check, so the grid does not jump when it arrives */}
                            <span className={styles.score}>{state.checked ? `${score.got}/${score.total}` : ''}</span>
                        </span>
                    ) : null}
                </div>

                <div className={styles.grid} data-labelled={q.blankAxes || undefined}>
                    {q.blankAxes ? (
                        <input
                            className={`${styles.axisBox} ${styles.axisY}`}
                            data-axis="y"
                            type="text"
                            placeholder="label"
                            value={state.labels.y}
                            aria-label="Label the vertical axis"
                            onChange={(e) => setState((s2) => setLabel(s2, 'y', e.target.value))}
                        />
                    ) : null}
                    <div className={styles.canvasWrap} ref={answerWrapRef}>
                        <canvas
                            ref={answerRef}
                            className={styles.answerCanvas}
                            role="img"
                            aria-label="The answer grid: draw the wave on it with the pointer"
                            onPointerDown={onDown}
                            onPointerMove={onMove}
                            onPointerUp={onUp}
                            onPointerCancel={onUp}
                        />
                    </div>
                    {q.blankAxes ? (
                        <input
                            className={`${styles.axisBox} ${styles.axisX}`}
                            data-axis="x"
                            type="text"
                            placeholder="label"
                            value={state.labels.x}
                            aria-label="Label the horizontal axis"
                            onChange={(e) => setState((s2) => setLabel(s2, 'x', e.target.value))}
                        />
                    ) : null}
                </div>
                {/* the hint keeps its line once the drawing starts (hidden, not removed): taking it out
                    shortened the page, and scrolled at the bottom the grid slid under the pen */}
                {state.checked ? null : <p className={styles.hint} style={rd.drawn === 0 ? undefined : { visibility: 'hidden' }}>Draw the wave on the grid with the pointer.</p>}

                {state.checked ? (
                    <div className={styles.marking} aria-live="polite">
                        {isBlank(state) ? (
                            <p className={styles.reading}>
                                {rd.periodMs
                                    ? `You drew ${rd.shape ? SHAPES[rd.shape].said : 'a wave the page cannot name as one of the four'}, one cycle every ${fmtMs(rd.periodMs)}, which is ${fmtHz(1000 / rd.periodMs)}.`
                                    : 'Draw two whole cycles side by side and the page will read the shape and the period back to you.'}
                            </p>
                        ) : (
                            <>
                                {marks.map((m) => (
                                    <div key={m.id} className={styles.markLine}>
                                        <span className={styles.tick}>{m.ok ? '✓' : '✗'}</span>
                                        <span className={styles.words}>{m.words}</span>
                                        <span className={styles.measured}>{m.note}</span>
                                    </div>
                                ))}
                                {ladder ? <p className={styles.ladder}>{ladder}</p> : null}
                                {q.accept ? <p className={styles.accept}>{q.accept}</p> : null}
                                {lost && q.report ? <p className={styles.report}>{q.report}</p> : null}
                            </>
                        )}
                    </div>
                ) : null}

                <div className={styles.actions} role="group" aria-label="The questions" data-drawing={drawing || undefined}>
                    <button
                        type="button"
                        className={`${styles.btn} ${styles.btnBack}`}
                        onClick={() => step(-1)}
                        disabled={!canStep(state, -1)}
                    >
                        &larr;&nbsp;Back
                    </button>
                    <button
                        type="button"
                        className={styles.btn}
                        onClick={onClear}
                        disabled={rd.drawn === 0}
                    >
                        Clear
                    </button>
                    <button
                        type="button"
                        className={`${styles.btn} ${styles.btnCheck}`}
                        onClick={onCheck}
                        disabled={state.checked || rd.drawn === 0}
                    >
                        Check
                    </button>
                    <button
                        type="button"
                        className={`${styles.btn} ${styles.btnNext}`}
                        onClick={() => step(1)}
                        disabled={!canStep(state, 1)}
                    >
                        {nextWord(state)}&nbsp;&rarr;
                    </button>
                </div>
            </main>
        </div>
    );
}
