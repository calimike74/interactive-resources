// Squared Paper (2.5): the engine behind the exam page.
//
// The written paper hands a candidate a grid marked "Displacement" up the
// side and "Time (ms)" along the bottom, five divisions across, and asks for
// a wave on it. This file is that paper as arithmetic: the sixteen
// questions the page sets, the line the student drew stored as one
// displacement per
// column, the period read off it by autocorrelation, the shape named by
// cross-correlating one cycle against the four the spec lists, the height
// measured against the figure the question gave, and the check each
// question's mark scheme makes. No drawing and no audio in this file;
// components/resources/SquaredPaper.jsx draws the page.
//
// The numeracy is the page's, never the student's (the 2.5 law the
// Oscilloscope set on 30 Aug 2026): the student draws, the page measures.
// Every scheme line and every examiner line quoted below is the 9MT0/41 and
// 9MT0/04 mark scheme's or examiner report's own wording, from the papers in
// Professional/Assessment-and-Grades/A-level/Official-Papers.

export const DIVS = 5; // the paper's figure: five divisions across
export const COLS = 240; // one displacement per column: 48 columns a division
// The paper rules ten small squares to a division, with a heavier line every
// five (so the half-millisecond is a line too), and forty small squares down,
// twenty each side of the zero line. Checked against the printed grid on
// 15 Dec 2026: the page had ruled five a division until then, half the
// paper's ruling, so a student counting squares counted the wrong thing.
export const SQUARES = 10; // small squares a division, as the paper rules them
export const ROWS = 40; // small squares down the grid
export const MID_EVERY = 5; // the heavier line, every five small squares

// The grid is the paper's five divisions; the question says what a division
// is worth. 1 ms is the figure every paper prints; 2 ms is there because a
// 4 ms or 5 ms answer needs two cycles of room to be read (2025 Q3(c)(vii),
// 2026 Q1(d)).
export const TIME_BASES = { 1: { ms: 1, label: '1 ms', span: 5 }, 2: { ms: 2, label: '2 ms', span: 10 } };

// The numbers printed under the zero line, one a division: 1 2 3 4 5 on the
// paper's own grid, 2 4 6 8 10 when a division is worth 2 ms. A U6 student,
// 15 Sep 2026, on question 16: the page printed 1 to 5 over a 10 ms grid,
// so a wave drawn at one cycle in the printed 5 ms read as 10 ms and lost
// its mark, and the scheme's dashed answer showed two cycles in "5 ms". The
// numbers now come from the span, and the gate reads them off the canvas.
export const divisionsOf = (span) => Array.from({ length: DIVS }, (_, i) => Math.round(((i + 1) * span) / DIVS * 100) / 100);

// The four shapes the spec names and the paper draws. `at` is the ideal
// wave at a phase from 0 to 1, on the paper's own scale of -1 to +1.
export const SHAPE_IDS = ['sine', 'square', 'saw', 'triangle'];
export const SHAPES = {
    sine: { id: 'sine', label: 'Sine', said: 'a sine wave', at: (p) => Math.sin(2 * Math.PI * p) },
    square: { id: 'square', label: 'Square', said: 'a square wave', at: (p) => (p < 0.5 ? 1 : -1) },
    saw: { id: 'saw', label: 'Saw', said: 'a saw wave', at: (p) => 2 * p - 1 },
    triangle: { id: 'triangle', label: 'Triangle', said: 'a triangle wave', at: (p) => (p < 0.25 ? 4 * p : p < 0.75 ? 2 - 4 * p : 4 * p - 4) },
};
export const shapeAt = (id, p) => SHAPES[id].at(((p % 1) + 1) % 1);

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// ---- the ladder, in the paper's own units ----------------------------------
export const hzOf = (ms) => 1000 / ms;
export function fmtHz(hz) { return hz >= 1000 ? `${(hz / 1000).toFixed(hz >= 10000 ? 1 : 2).replace(/\.?0+$/, '')} kHz` : `${hz < 100 ? hz.toFixed(1) : Math.round(hz)} Hz`; }
export function fmtMs(ms) { return ms >= 100 ? `${Math.round(ms)} ms` : ms >= 10 ? `${ms.toFixed(1)} ms` : `${ms.toFixed(2)} ms`; }
export function fmtS(s) { return s >= 0.1 ? `${s.toFixed(2)} s` : `${s.toFixed(4).replace(/0+$/, '')} s`; }
export function fmtDb(db) { return `${db > 0.05 ? '+' : ''}${db.toFixed(1)} dB`; }
export const dbToGain = (db) => 10 ** (db / 20);
export const gainToDb = (g) => 20 * Math.log10(Math.max(1e-6, g));
export function heightWord(db) {
    if (db >= 5 && db <= 7.5) return 'twice the height';
    if (db > 7.5) return 'more than twice the height';
    if (db <= -5 && db >= -7.5) return 'half the height';
    if (db < -7.5) return 'less than half the height';
    if (Math.abs(db) < 1.5) return 'the same height';
    return db > 0 ? 'taller' : 'shorter';
}

// ---- the scheme's answer, and the marking ----------------------------------
export const PERIOD_TOL = 0.1; // a hand-drawn line: within a tenth, so one small square in ten
export const OFFSET_TOL = 0.08; // of the grid's half height
export const SAME_AMP_TOL = 3; // dB, for "same amplitude as figure 1"
export const LOUDER_DB = 3; // "a louder square wave": at least this much taller

// ---- the sixteen questions, and the blank paper -----------------------------
// In teaching order: the four waveforms first, drawn from a blank grid; then
// the octave, six questions of it, the last four of which change the shape as
// well as the period ("the ability to understand a waveform and interpret it
// into another waveform, one octave higher or lower", Mike, 12 Sep 2026);
// then louder and inverted; then the papers' own questions in the papers' own
// words. Never two octaves: an octave is one doubling or one halving.
//
// Each question carries what the paper prints (the stem, the figure, the
// marks in brackets), what the grid is worth (timeBase), what the scheme
// wants (want), the scheme's own mark lines (marks) and the examiner report's
// line for the mark most often lost (report). `source` and `part` are the
// teacher's record and are never printed: Mike, 12 Sep 2026, "I don't want to
// see the exam reference ... this is going to tip the students off to which
// exams have this type of question in them". So no year, no paper number and
// no part label reaches the sheet, and both a unit test and the page's gate
// hold the line.
const accept = 'A DC offset or a different height is fine here.';
// The common slip on each kind of question, in our own words (Mike, 6 Dec
// 2026: no report or scheme wording on the page). The key keeps the year
// for the teacher reading this file; nothing on the page shows it.
const REPORTS = {
    period2023: 'Easy to slip on: a period of 2 ms. Count a whole cycle, not half of one.',
    shape2023: 'Easy to slip on: drawing the square again when the question asks for a saw. Read the shape word again.',
    octave2023: 'An octave lower means the period doubles.',
    octaveUp: 'An octave higher means the period halves.',
    offset2023: 'Lower in pitch is not lower on the grid: sliding the wave down gives it a DC offset.',
    period2024: 'One period is one complete cycle across, not half of one.',
    polarity2024: 'Flip the wave upside down about the centre line, and keep it centred.',
    cycle2025: 'Draw more than one cycle, so the period can be read off the grid.',
    ms2026: 'Check the seconds to milliseconds step: 1 s is 1000 ms.',
};

const shapeMark = (id, worth = 1) => ({ id: 'shape', words: `${SHAPES[id].label} wave`, worth, checks: ['shape'] });
const periodMark = (ms, worth = 1) => ({ id: 'period', words: `Period of ${ms} ms`, worth, checks: ['period'] });

export const QUESTIONS = [
    {
        id: 'sine2', n: 1, source: 'Practice, in the shape of 2023 Q2(e)(i)', part: '(a)',
        stem: 'Draw a sine wave on the grid with a 2 ms period.',
        figure: null, timeBase: 1,
        want: { shape: 'sine', periodMs: 2 },
        marks: [shapeMark('sine'), periodMark(2)],
        accept, report: REPORTS.period2024,
    },
    {
        id: 'square1', n: 2, source: '2023 Q2(e)(i)', part: '(e) (i)',
        stem: 'Draw a square wave on the grid with a 1 ms period.',
        figure: null, timeBase: 1,
        want: { shape: 'square', periodMs: 1 },
        marks: [shapeMark('square'), periodMark(1)],
        accept, report: REPORTS.period2023,
    },
    {
        id: 'saw2', n: 3, source: 'Practice, in the shape of 2023 Q2(e)(i)', part: '(a)',
        stem: 'Draw a saw wave on the grid with a 2 ms period.',
        figure: null, timeBase: 1,
        want: { shape: 'saw', periodMs: 2 },
        marks: [shapeMark('saw'), periodMark(2)],
        accept, report: REPORTS.shape2023,
    },
    {
        id: 'triangle1', n: 4, source: 'Practice, in the shape of 2023 Q2(e)(i)', part: '(a)',
        stem: 'Draw a triangle wave on the grid with a 1 ms period.',
        figure: null, timeBase: 1,
        want: { shape: 'triangle', periodMs: 1 },
        marks: [shapeMark('triangle'), periodMark(1)],
        accept, report: REPORTS.shape2023,
    },
    {
        id: 'higher', n: 5, source: 'Practice, in the shape of 2025 Q3(c)(vii)', part: '(b)',
        stem: 'Using Figure 1, draw the same waveform one octave higher on the grid.',
        figure: { shape: 'sine', periodMs: 2, amp: 0.6, caption: 'Figure 1' }, timeBase: 1,
        want: { shape: 'sine', periodMs: 1 },
        marks: [shapeMark('sine'), periodMark(1)],
        accept, report: REPORTS.octaveUp,
    },
    {
        id: 'lower', n: 6, source: 'Practice, in the shape of 2025 Q3(c)(vii)', part: '(b)',
        stem: 'Using Figure 1, draw the same waveform one octave lower on the grid.',
        figure: { shape: 'square', periodMs: 1, amp: 0.6, caption: 'Figure 1' }, timeBase: 1,
        want: { shape: 'square', periodMs: 2 },
        marks: [shapeMark('square'), periodMark(2)],
        accept, report: REPORTS.octave2023,
    },
    // The four that change the shape as well as the period. Mike, 12 Sep 2026:
    // "giving them an example of a sine wave and saying to them, can you write
    // this waveform now one octave higher ... what we could also do is now
    // switch this up between sine waves, square waves, and triangle waves."
    {
        id: 'triHigher', n: 7, source: 'Practice, in the shape of 2023 Q2(e)(ii)', part: '(e) (ii)',
        stem: 'Using Figure 1, draw the same waveform one octave higher on the grid.',
        figure: { shape: 'triangle', periodMs: 2, amp: 0.6, caption: 'Figure 1' }, timeBase: 1,
        want: { shape: 'triangle', periodMs: 1 },
        marks: [shapeMark('triangle'), periodMark(1)],
        accept, report: REPORTS.octaveUp,
    },
    {
        id: 'sineToTriLower', n: 8, source: 'Practice, in the shape of 2023 Q2(e)(ii)', part: '(e) (ii)',
        stem: 'Draw a triangle wave on the grid, one octave lower than Figure 1.',
        figure: { shape: 'sine', periodMs: 1, amp: 0.6, caption: 'Figure 1' }, timeBase: 1,
        want: { shape: 'triangle', periodMs: 2 },
        marks: [shapeMark('triangle'), periodMark(2)],
        accept, report: REPORTS.octave2023,
    },
    {
        id: 'squareToSineHigher', n: 9, source: 'Practice, in the shape of 2023 Q2(e)(ii)', part: '(e) (ii)',
        stem: 'Draw a sine wave on the grid, one octave higher than Figure 1.',
        figure: { shape: 'square', periodMs: 2, amp: 0.6, caption: 'Figure 1' }, timeBase: 1,
        want: { shape: 'sine', periodMs: 1 },
        marks: [shapeMark('sine'), periodMark(1)],
        accept, report: REPORTS.octaveUp,
    },
    {
        id: 'triToSquareLower', n: 10, source: 'Practice, in the shape of 2023 Q2(e)(ii)', part: '(e) (ii)',
        stem: 'Draw a square wave on the grid, one octave lower than Figure 1.',
        figure: { shape: 'triangle', periodMs: 1, amp: 0.6, caption: 'Figure 1' }, timeBase: 1,
        want: { shape: 'square', periodMs: 2 },
        marks: [shapeMark('square'), periodMark(2)],
        accept, report: REPORTS.octave2023,
    },
    {
        id: 'louder2025', n: 11, source: '2025 Q3(c)(vi)', part: '(c) (vi)',
        stem: 'Draw the waveform from Figure 1 on the grid at a louder level.',
        figure: { shape: 'square', periodMs: 2, amp: 0.45, caption: 'Figure 1' }, timeBase: 1,
        want: { shape: 'square', periodMs: 2, louderThanDb: LOUDER_DB, offset: 'none' },
        marks: [{ id: 'all', words: 'A taller square wave with a 2 ms period and no DC offset', worth: 1, checks: ['shape', 'period', 'louder', 'noOffset'] }],
        report: REPORTS.cycle2025,
    },
    {
        id: 'inverted2024', n: 12, source: '2024 Q4(b), with the figure printed for you', part: '(b)',
        stem: 'Draw the waveform from Figure 1 on the grid with inverted polarity.',
        figure: { shape: 'saw', periodMs: 2, amp: 0.5, caption: 'Figure 1' }, timeBase: 1,
        want: { shape: 'saw', periodMs: 2, inverted: true },
        marks: [{ id: 'polarity', words: 'Same waveform and period, flipped upside down (reversed polarity)', worth: 1, checks: ['shape', 'period', 'polarity'] }],
        report: REPORTS.polarity2024,
    },
    {
        id: 'lower2023', n: 13, source: '2023 Q2(e)(ii)', part: '(e) (ii)',
        stem: 'Draw a saw wave on the grid, one octave lower than Figure 1.',
        figure: { shape: 'square', periodMs: 1, amp: 0.6, caption: 'Figure 1' }, timeBase: 1,
        want: { shape: 'saw', periodMs: 2 },
        marks: [
            { id: 'shape', words: 'Saw wave (either way up)', worth: 1, checks: ['shape'] },
            periodMark(2),
        ],
        accept, report: REPORTS.octave2023,
    },
    {
        id: 'lower2025', n: 14, source: '2025 Q3(c)(vii)', part: '(c) (vii)',
        stem: 'Draw the waveform from Figure 1 on the grid, one octave lower.',
        figure: { shape: 'square', periodMs: 2, amp: 0.5, caption: 'Figure 1' }, timeBase: 2,
        want: { shape: 'square', periodMs: 4, sameAmp: true, offset: 'none' },
        marks: [{ id: 'all', words: 'Square wave matching Figure 1 in height, with a 4 ms period and no DC offset', worth: 1, checks: ['shape', 'sameAmp', 'period', 'noOffset'] }],
        report: REPORTS.octave2023,
    },
    {
        // The 2024 grid is printed with nothing on it at all: no axis names
        // and no division numbers, because labelling the axes is two of the
        // five marks. So this question prints the same bare grid and gives
        // the student two boxes to write the labels in (`blankAxes`).
        id: 'label2024', n: 15, source: '2024 Q4(a)', part: '(a)',
        stem: 'Using the blank grid:',
        bullets: [
            { text: 'Sketch a square wave.', worth: 1 },
            { text: 'Name both axes.', worth: 2 },
            { text: 'Mark the amplitude on the wave.', worth: 1 },
            { text: 'Mark one period on the wave.', worth: 1 },
        ],
        figure: null, timeBase: 1, blankAxes: true,
        want: { shape: 'square', periodMs: 'any', offset: 'any' },
        marks: [
            { id: 'shape', words: 'Square wave shape', worth: 1, checks: ['shape'] },
            { id: 'axisY', words: 'Vertical axis: voltage, V or displacement', worth: 1, checks: ['axisY'] },
            { id: 'axisX', words: 'Horizontal axis: time, s or ms', worth: 1, checks: ['axisX'] },
            // the page marks these two on the student's square for them, so
            // they count only once the square itself is right (cold walk,
            // 15 Dec: a sine was given two free marks)
            { id: 'amplitude', words: 'Amplitude marked (centre to peak, or peak to peak)', worth: 1, checks: ['shape', 'amplitude'], earned: 'labelled for you here; on paper you write these in' },
            { id: 'period', words: 'Period marked across one complete cycle', worth: 1, checks: ['shape', 'period'], earned: 'labelled for you here; on paper you write these in' },
        ],
        accept: 'A DC offset is fine here. Volume, level, amplitude or dB also work on the vertical axis.',
        report: REPORTS.period2024,
    },
    {
        id: 'kick2026', n: 16, source: '2026 Q1(d), drawn rather than calculated', part: '(d)',
        stem: 'A tone sits at 200 Hz. Work out its period and draw a wave at that period on the grid.',
        figure: null, timeBase: 2,
        want: { shape: 'any', periodMs: 5, offset: 'any' },
        marks: [{ id: 'period', words: 'Period of 5 ms', worth: 1, checks: ['period'] }],
        accept: 'Show the steps: 1 ÷ 200 = 0.005 s, which is 5 ms.',
        report: REPORTS.ms2026,
    },
    {
        id: 'blank', n: null, source: 'No question', part: '',
        stem: 'Blank paper. Draw any wave you like and the page reads it back to you.',
        figure: null, timeBase: 1,
        want: null, marks: [], accept: null, report: null,
    },
];

// The words the 2024 scheme takes for each axis: "Voltage / V / displacement
// (1)" and "s / ms / time (1)", with the scheme's own allowances ("Allow
// volume / level / amplitude / dB") and pressure, which is the same quantity
// by another name. A label is read as words, so "time in ms" scores and
// "frequency" does not, which is the mistake the 2024 report names.
export const AXIS_WORDS = {
    y: ['voltage', 'volts', 'v', 'displacement', 'amplitude', 'volume', 'level', 'db', 'pressure'],
    x: ['s', 'sec', 'secs', 'second', 'seconds', 'ms', 'millisecond', 'milliseconds', 'time'],
};
export function axisSaid(text, axis) {
    const words = String(text || '').toLowerCase().match(/[a-z]+/g) || [];
    return words.some((w) => AXIS_WORDS[axis].includes(w));
}

export const COUNT = QUESTIONS.filter((q) => q.n).length;
export const questionAt = (i) => QUESTIONS[clamp(i, 0, QUESTIONS.length - 1)];
export const questionOf = (state) => questionAt(state.q);
export const figureOf = (state) => questionOf(state).figure || null;
export const isBlank = (state) => !questionOf(state).want;
export const totalMarks = (q) => q.marks.reduce((s, m) => s + (m.worth || 1), 0);
export const tagOf = (state) => {
    const q = questionOf(state);
    return q.n ? `${q.n}/${COUNT}` : 'blank';
};

// A clean wave written into the columns: the model answer laid over the
// grid, and the wave a test draws to prove the marking.
export function fillLine({ shape, periodMs: per, amp = 0.6, offset = 0, span, phase = 0, inverted = false }) {
    const out = new Array(COLS);
    const step = span / COLS;
    for (let i = 0; i < COLS; i += 1) {
        const ms = (i + 0.5) * step;
        const v = shapeAt(shape, ms / per + phase) * amp * (inverted ? -1 : 1) + offset;
        out[i] = clamp(v, -1, 1);
    }
    return out;
}

// ---- reading the drawing ---------------------------------------------------
// The longest run of columns the student actually drew.
function longestRun(line) {
    let best = null; let start = -1;
    for (let i = 0; i <= line.length; i += 1) {
        const on = i < line.length && line[i] != null;
        if (on && start < 0) start = i;
        if (!on && start >= 0) {
            const run = { from: start, to: i - 1, n: i - start };
            if (!best || run.n > best.n) best = run;
            start = -1;
        }
    }
    return best;
}

export const LAG_MIN = 0.1; // of the grid span
export const LAG_MAX = 0.6;
export const LAG_OVERLAP = 0.55; // of the drawn run: the longest lag looked at

// The period by autocorrelation of the drawn line: detrended, normalised,
// candidate lags between a tenth and six tenths of the grid. A clear peak
// is a maximum that beats the trough before it; without one there is not
// enough wave on the paper to read, and the bench says so.
export function detectPeriod(line) {
    const run = longestRun(line);
    if (!run || run.n < 24) return { cols: null, why: 'blank' };
    const x = new Array(run.n);
    let mean = 0;
    for (let i = 0; i < run.n; i += 1) { x[i] = line[run.from + i]; mean += x[i]; }
    mean /= run.n;
    let ss = 0;
    for (let i = 0; i < run.n; i += 1) { x[i] -= mean; ss += x[i] * x[i]; }
    if (ss / run.n < 1e-4) return { cols: null, why: 'flat', run };
    const rms = Math.sqrt(ss / run.n);
    for (let i = 0; i < run.n; i += 1) x[i] /= rms;

    const kMin = Math.max(6, Math.round(LAG_MIN * COLS));
    // A lag is only looked at while at least 45 per cent of the line still
    // overlaps itself. Mike's own square wave, 14 Dec 2026: with the old
    // limit (eight columns of overlap) two flat stretches lined up at a long
    // lag and scored 1.0, the real peak (0.79 on an uneven hand drawing) fell
    // under it, and the page refused a wave with more than two cycles on it.
    const kMax = Math.min(Math.round(LAG_OVERLAP * run.n), Math.round(LAG_MAX * COLS));
    if (kMax <= kMin) return { cols: null, why: 'short', run };
    // Normalised against the energy of both overlapping windows, so a long
    // lag is not flattered by having fewer samples under it: a lag that is
    // exactly one cycle scores 1, whatever the lag.
    const r = [];
    for (let k = kMin; k <= kMax; k += 1) {
        let s = 0; let ea = 0; let eb = 0;
        const n = run.n - k;
        for (let i = 0; i < n; i += 1) { s += x[i] * x[i + k]; ea += x[i] * x[i]; eb += x[i + k] * x[i + k]; }
        const d = Math.sqrt(ea * eb);
        r.push(d > 1e-9 ? s / d : 0);
    }
    // a clear peak: the highest local maximum, taken at the shortest lag
    // that comes within a whisker of it (so 2T never answers for T)
    let best = -Infinity;
    for (const v of r) if (v > best) best = v;
    if (best < 0.55) return { cols: null, why: 'unclear', run, best };
    let pick = -1;
    for (let i = 0; i < r.length; i += 1) {
        // the ends of the range count as peaks too, or a wave at the shortest
        // lag the bench looks at is answered for by twice its own period
        const before = i > 0 ? r[i - 1] : -Infinity;
        const after = i < r.length - 1 ? r[i + 1] : -Infinity;
        if (r[i] >= before && r[i] >= after && r[i] >= best * 0.92) { pick = i; break; }
    }
    if (pick < 0) return { cols: null, why: 'unclear', run, best };
    // parabolic refinement on the three points around the peak
    let adj = 0;
    if (pick > 0 && pick < r.length - 1) {
        const y0 = r[pick - 1]; const y1 = r[pick]; const y2 = r[pick + 1];
        const denom = y0 - 2 * y1 + y2;
        adj = Math.abs(denom) > 1e-9 ? clamp((0.5 * (y0 - y2)) / denom, -1, 1) : 0;
    }
    const cols = kMin + pick + adj;
    // A peak is only a period if the line comes back to it: there must be a
    // trough half way to it and a second peak at twice it, where the grid is
    // long enough to look. Without this, a wave too wide for the paper (one
    // and a bit cycles, the thing the 2025 report refuses) scores well at the
    // shortest lag the bench looks at, and the bench answers confidently with
    // a period five times too short.
    const rAt = (k) => { const i = Math.round(k) - kMin; return i >= 0 && i < r.length ? r[i] : null; };
    const peak = r[pick];
    const trough = rAt(cols * 1.5);
    const second = rAt(cols * 2);
    if (trough != null && trough > peak - 0.4) return { cols: null, why: 'unclear', run, best };
    if (second != null && second < peak - 0.35) return { cols: null, why: 'unclear', run, best };
    if (run.n < cols * 1.9) return { cols: null, why: 'short', run, best };
    return { cols, why: null, run, best: r[pick] };
}

// One cycle of the drawing, resampled to N points, with its mean taken off:
// the shape without the offset, so a wave drawn low is still named.
export function cycleOf(line, cols, run, N = 64) {
    if (!cols || !run) return null;
    const out = new Float64Array(N);
    const start = run.from;
    let mean = 0;
    for (let i = 0; i < N; i += 1) {
        const pos = start + (i / N) * cols;
        const a = Math.floor(pos);
        const t = pos - a;
        const v0 = line[clamp(a, run.from, run.to)];
        const v1 = line[clamp(a + 1, run.from, run.to)];
        out[i] = v0 + (v1 - v0) * t;
        mean += out[i];
    }
    mean /= N;
    for (let i = 0; i < N; i += 1) out[i] -= mean;
    return out;
}

export const SHAPE_MIN = 0.8; // the score that earns a name

// The shape by cross-correlation of one cycle against the four templates at
// every phase, and at both polarities (the 2023 scheme allows an inverted
// saw; the 2024 paper asks for an inversion on purpose).
export function nameShape(cycle) {
    if (!cycle) return { shape: null, score: 0, inverted: false, phase: 0 };
    const N = cycle.length;
    let norm = 0;
    for (let i = 0; i < N; i += 1) norm += cycle[i] * cycle[i];
    norm = Math.sqrt(norm);
    if (norm < 1e-6) return { shape: null, score: 0, inverted: false, phase: 0 };
    let best = { shape: null, score: -Infinity, inverted: false, phase: 0 };
    for (const id of SHAPE_IDS) {
        const tpl = new Float64Array(N);
        let tn = 0; let tm = 0;
        for (let i = 0; i < N; i += 1) { tpl[i] = shapeAt(id, (i + 0.5) / N); tm += tpl[i]; }
        tm /= N;
        for (let i = 0; i < N; i += 1) { tpl[i] -= tm; tn += tpl[i] * tpl[i]; }
        tn = Math.sqrt(tn);
        for (let ph = 0; ph < N; ph += 1) {
            let dot = 0;
            for (let i = 0; i < N; i += 1) dot += cycle[i] * tpl[(i + ph) % N];
            const score = dot / (norm * tn);
            if (score > best.score) best = { shape: id, score, inverted: false, phase: ph / N };
            if (-score > best.score) best = { shape: id, score: -score, inverted: true, phase: ph / N };
        }
    }
    return best.score >= SHAPE_MIN ? best : { ...best, shape: null };
}

// ---- the cycles one by one ---------------------------------------------------
// Where each cycle of the drawing starts and how wide it is. A hand-drawn wave
// is never even (Mike's own square wave, 14 Dec 2026: 0.99 ms, then 1.27 ms),
// so the page measures every cycle, not only the average the period mark uses.
// A cycle starts where the line crosses its middle going up (or going down,
// whichever starts the first whole cycle sooner), with a little hysteresis so
// a wobble on the middle line is not a crossing. The start of the line counts
// as a start when the student plainly began a cycle there: on the middle line,
// or at the top of a square wave whose first top is nearly a whole top long.
function levelsOf(xs) {
    const sorted = xs.slice().sort((a, b) => a - b);
    const q = (p) => sorted[clamp(Math.round(p * (sorted.length - 1)), 0, sorted.length - 1)];
    const lo = q(0.03); const hi = q(0.97);
    return { lo, hi, mid: (hi + lo) / 2, half: (hi - lo) / 2 };
}

export function cyclesOf(line, run) {
    if (!run || run.n < 8) return null;
    const xs = line.slice(run.from, run.to + 1);
    const { mid, half } = levelsOf(xs);
    if (half < 0.03) return null;
    const hy = 0.2 * half;
    const cross = (i) => {
        // walk back to where the line was last on the other side of the middle
        const side = Math.sign(xs[i] - mid);
        let j = i;
        while (j > 0 && Math.sign(xs[j - 1] - mid) === side) j -= 1;
        if (j === 0) return 0;
        const a = xs[j - 1] - mid; const b = xs[j] - mid;
        return j - 1 + (a === b ? 0 : a / (a - b));
    };
    const up = []; const down = [];
    let state = 0; let first = 0; let firstAt = 0;
    for (let i = 0; i < xs.length; i += 1) {
        const v = xs[i] - mid;
        if (state <= 0 && v > hy) {
            if (state === -1) up.push(cross(i)); else { first = 1; firstAt = i; }
            state = 1;
        } else if (state >= 0 && v < -hy) {
            if (state === 1) down.push(cross(i)); else { first = -1; firstAt = i; }
            state = -1;
        }
    }
    // the start of the line, when it is the start of a cycle
    const median = (a) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
    // how long the line usually stays on one side: from each crossing onto it
    // to the next crossing off it
    const stretch = (ons, offs) => median(ons.map((s) => { const e = offs.find((o) => o > s); return e == null ? null : e - s; }).filter((d) => d != null));
    const startsHere = (ons, offs) => {
        if (Math.abs(xs[0] - mid) <= hy) return Math.max(0, cross(firstAt));
        // began at a level: only a start if that first stretch is nearly a whole one
        const typical = stretch(ons, offs);
        return offs.length && typical && offs[0] >= 0.7 * typical ? 0 : null;
    };
    if (first === 1) { const s = startsHere(up, down); if (s != null && (!up.length || s < up[0] - 2)) up.unshift(s); }
    if (first === -1) { const s = startsHere(down, up); if (s != null && (!down.length || s < down[0] - 2)) down.unshift(s); }
    const pick = (up.length >= 2 && (down.length < 2 || up[0] <= down[0])) ? up : down.length >= 2 ? down : null;
    if (!pick) return { starts: (up.length ? up : down).map((s) => run.from + s), widths: [], dir: up.length ? 'up' : 'down' };
    const widths = pick.slice(1).map((s, k) => s - pick[k]);
    // the same cycles measured from the other edge: a square whose tops and
    // bottoms change width can look even from one edge and not the other
    const other = pick === up ? down : up;
    const otherWidths = other.length >= 2 ? other.slice(1).map((s, k) => s - other[k]) : [];
    return { starts: pick.map((s) => run.from + s), widths, otherWidths, dir: pick === up ? 'up' : 'down' };
}

// ---- the shape, read the way a teacher reads a hand drawing -----------------
// A template match alone called Mike's square wave a sine at 0.84 (14 Dec
// 2026): a hand drawing has sloped edges and wobbly tops, and a sine is the
// template nearest to anything rounded. So the page looks for what a teacher
// looks for: flat tops and steep edges (square), a straight climb and a drop
// (saw), straight slopes meeting in points (triangle), round tops (sine).
// Every feature is measured against the drawing's own height and period, so
// size, offset and speed do not matter.
export const STEEP = 6; // a swing faster than a sixth of a cycle is an edge
export function shapeFeatures(line, run, cols) {
    if (!run || !cols) return null;
    const xs = line.slice(run.from, run.to + 1);
    const n = xs.length;
    const { mid, half } = levelsOf(xs);
    if (half < 0.03) return null;
    const p2p = 2 * half;
    const w = Math.max(1, Math.round(cols / 24));
    let dwell = 0; let up = 0; let down = 0; let rise = 0; let fall = 0; let seen = 0;
    let inner = 0; let innerN = 0; let outer = 0; let outerN = 0;
    for (let i = 0; i < n; i += 1) {
        const a = xs[Math.max(0, i - w)]; const b = xs[Math.min(n - 1, i + w)];
        const span = Math.min(n - 1, i + w) - Math.max(0, i - w);
        const s = span > 0 ? ((b - a) / span) * (cols / p2p) : 0;
        seen += 1;
        const off = Math.abs(xs[i] - mid) / half;
        if (off > 0.75) dwell += 1;
        // how steep the slopes are near the middle and near the top: a
        // straight line keeps its steepness, a sine slows down as it rounds
        if (Math.abs(s) > 0.5 && Math.abs(s) <= STEEP) {
            if (off < 0.35) { inner += Math.abs(s); innerN += 1; } else if (off > 0.55 && off < 0.85) { outer += Math.abs(s); outerN += 1; }
        }
        const dx = i < n - 1 ? xs[i + 1] - xs[i] : 0;
        if (s > STEEP && dx > 0) up += dx;
        else if (s < -STEEP && dx < 0) down -= dx;
        else if (s > 0.5) rise += 1;
        else if (s < -0.5) fall += 1;
    }
    const cycles = Math.max(1, n / cols);
    // how often the line changes direction by more than a fifth of its height:
    // twice a cycle for any of the four shapes, wobbles on a top not counted
    let turns = 0; let dir = 0; let ext = xs[0]; let hiSeen = xs[0]; let loSeen = xs[0];
    const thr = 0.2 * p2p;
    for (let i = 1; i < n; i += 1) {
        const v = xs[i];
        if (dir === 0) {
            hiSeen = Math.max(hiSeen, v); loSeen = Math.min(loSeen, v);
            if (hiSeen - v > thr) { dir = -1; ext = v; } else if (v - loSeen > thr) { dir = 1; ext = v; }
        } else if (dir === 1) {
            if (v > ext) ext = v; else if (ext - v > thr) { turns += 1; dir = -1; ext = v; }
        } else if (v < ext) ext = v;
        else if (v - ext > thr) { turns += 1; dir = 1; ext = v; }
    }
    return {
        turnsPerCycle: turns / (n / cols),
        dwell: dwell / seen, // time spent near the top or the bottom
        steepUp: up / p2p / cycles, // how much of the height each cycle climbs in an edge
        steepDown: down / p2p / cycles,
        riseShare: rise + fall > 0 ? rise / (rise + fall) : 0.5, // of the sloping time, how much climbs
        sloping: (rise + fall) / seen,
        // steepness near the top over steepness at the middle: 1 for a straight slope, about 0.7 for a sine
        straight: innerN >= 3 && outerN >= 3 ? (outer / outerN) / (inner / innerN) : null,
    };
}

// The template score of one named shape, at its best phase and either way up.
function templateScore(cycle, id) {
    const N = cycle.length;
    let norm = 0;
    for (let i = 0; i < N; i += 1) norm += cycle[i] * cycle[i];
    norm = Math.sqrt(norm);
    if (norm < 1e-6) return { score: 0, inverted: false, phase: 0 };
    const tpl = new Float64Array(N);
    let tn = 0; let tm = 0;
    for (let i = 0; i < N; i += 1) { tpl[i] = shapeAt(id, (i + 0.5) / N); tm += tpl[i]; }
    tm /= N;
    for (let i = 0; i < N; i += 1) { tpl[i] -= tm; tn += tpl[i] * tpl[i]; }
    tn = Math.sqrt(tn);
    let best = { score: -Infinity, inverted: false, phase: 0 };
    for (let ph = 0; ph < N; ph += 1) {
        let dot = 0;
        for (let i = 0; i < N; i += 1) dot += cycle[i] * tpl[(i + ph) % N];
        const score = dot / (norm * tn);
        if (score > best.score) best = { score, inverted: false, phase: ph / N };
        if (-score > best.score) best = { score: -score, inverted: true, phase: ph / N };
    }
    return best;
}

// The cycles the student drew, each stretched to the same width and averaged:
// one cycle that stands for them all, however uneven they are.
export function averageCycle(line, run, cuts, cols, N = 64) {
    if (!cuts || cuts.widths.length === 0) return cycleOf(line, cols, run, N);
    const out = new Float64Array(N);
    for (let k = 0; k < cuts.widths.length; k += 1) {
        const from = cuts.starts[k]; const wdt = cuts.widths[k];
        for (let i = 0; i < N; i += 1) {
            const pos = from + (i / N) * wdt;
            const a = Math.floor(pos); const t = pos - a;
            const v0 = line[clamp(a, run.from, run.to)]; const v1 = line[clamp(a + 1, run.from, run.to)];
            out[i] += (v0 + (v1 - v0) * t) / cuts.widths.length;
        }
    }
    let mean = 0;
    for (let i = 0; i < N; i += 1) mean += out[i];
    mean /= N;
    for (let i = 0; i < N; i += 1) out[i] -= mean;
    return out;
}

export const SHAPE_FLOOR = 0.6; // the template score a shape named by its features still needs

export function readShape(line, run, cols, cuts = null) {
    const none = { shape: null, score: 0, inverted: false, phase: 0, features: null };
    if (!run || !cols) return none;
    const f = shapeFeatures(line, run, cols);
    const cycle = averageCycle(line, run, cuts, cols);
    if (!f || !cycle) return none;
    // a line that doubles back more than twice a cycle is not one of the four
    if (f.turnsPerCycle > 2.6) return { ...none, features: f };
    let id = null; let inverted = null;
    const edgesBoth = f.steepUp >= 0.45 && f.steepDown >= 0.45;
    // a square needs a steep edge both ways: one steep drop and a slow climb
    // is a ramp, however long it sits at the bottom
    const edgesEach = Math.min(f.steepUp, f.steepDown) >= 0.25;
    if (f.dwell >= 0.5 && (edgesBoth || (edgesEach && f.steepUp + f.steepDown >= 0.8))) id = 'square';
    else if (f.steepDown >= 0.5 && f.steepUp < 0.25 && f.riseShare >= 0.6) { id = 'saw'; inverted = false; }
    else if (f.steepUp >= 0.5 && f.steepDown < 0.25 && f.riseShare <= 0.4) { id = 'saw'; inverted = true; }
    else if (f.dwell < 0.5 && f.riseShare >= 0.78 && f.steepUp < 0.25) { id = 'saw'; inverted = false; }
    else if (f.dwell < 0.5 && f.riseShare <= 0.22 && f.steepDown < 0.25) { id = 'saw'; inverted = true; }
    else if (f.steepUp < 0.4 && f.steepDown < 0.4) {
        // round or pointed: are the slopes straight, then how long it lingers
        // at the top and bottom, then the templates on a close call
        if (f.straight != null && f.straight >= 0.9) id = 'triangle';
        else if (f.straight != null && f.straight <= 0.78) id = 'sine';
        else if (f.dwell >= 0.42) id = 'sine';
        else if (f.dwell <= 0.3) id = 'triangle';
        else id = templateScore(cycle, 'sine').score >= templateScore(cycle, 'triangle').score ? 'sine' : 'triangle';
    }
    if (!id) return { ...none, features: f };
    const t = templateScore(cycle, id);
    const floor = id === 'sine' || id === 'triangle' ? SHAPE_MIN - 0.1 : SHAPE_FLOOR;
    if (t.score < floor) return { ...none, score: t.score, features: f };
    return { shape: id, score: t.score, inverted: inverted ?? t.inverted, phase: t.phase, features: f };
}

// A period is read off squared paper, so it is read to the paper's own
// ruling: a tenth of a division. Without this the column grid's own
// rounding writes 499 Hz where the scheme says 500.
export function snapMs(ms, span) {
    const step = span / DIVS / 10;
    return Math.round((Math.round(ms / step) * step) * 10000) / 10000;
}

// ---- the state the page holds ----------------------------------------------
// The question the student is on, the line they have drawn on the answer
// grid, and whether they have pressed Check. Nothing else: Back and Next
// carry only the index, so every question opens on clean paper.
export const emptyLine = () => new Array(COLS).fill(null);
export function stateAt(i) {
    return { q: clamp(Math.round(i), 0, QUESTIONS.length - 1), line: emptyLine(), checked: false, labels: { y: '', x: '' } };
}
// What the student wrote in an axis box, on the one question that asks for it.
export function setLabel(state, axis, text) {
    if (!(axis === 'y' || axis === 'x')) return state;
    return { ...state, labels: { ...state.labels, [axis]: String(text).slice(0, 40) }, checked: false };
}
export const INITIAL = stateAt(0);
export const spanOf = (state) => TIME_BASES[questionOf(state).timeBase].span;
export const msPerCol = (state) => spanOf(state) / COLS;

// One column written by the pointer, with the columns between the last one
// and this one filled in so a fast drag leaves no holes. A new stroke takes
// the marking off: a marked script cannot be half redrawn.
export function drawAt(state, col, y, fromCol = null, fromY = null) {
    const c = Math.round(col);
    if (!(c >= 0 && c < COLS)) return state;
    const line = state.line.slice();
    const v = clamp(y, -1, 1);
    if (fromCol != null && fromY != null && Math.abs(c - fromCol) > 1) {
        const a = Math.round(fromCol);
        const stepN = c > a ? 1 : -1;
        for (let i = a; i !== c; i += stepN) {
            if (i < 0 || i >= COLS) continue;
            const t = (i - a) / (c - a);
            line[i] = clamp(fromY + (v - fromY) * t, -1, 1);
        }
    }
    line[c] = v;
    return { ...state, line, checked: false };
}
export function clearLine(state) { return { ...state, line: emptyLine(), checked: false }; }
// Undo puts back a line the page kept: the marking goes with it.
export function setLine(state, line) { return Array.isArray(line) && line.length === COLS ? { ...state, line: line.slice(), checked: false } : state; }

// The ruler. A student with a ruler joins two points on the paper, and puts
// the points on the corners of the squares. A tap near a corner (within a
// third of a square, on each axis on its own) goes to the corner; anywhere
// else stays where it was put, so a point half way along a square still
// works. `x` and `y` are in small squares from the left edge and from the
// zero line.
export const SNAP = 0.34;
// On a phone a small square is about 6 px, smaller than a fingertip, so the
// page also passes `coarse` (in small squares): a tap that close to one of
// the heavier lines (every five squares) goes to that line first.
export function snapToCorner(x, y, coarse = 0) {
    const one = (v) => {
        if (coarse > 0) { const c = Math.round(v / MID_EVERY) * MID_EVERY; if (Math.abs(v - c) <= coarse) return c; }
        return Math.abs(v - Math.round(v)) <= SNAP ? Math.round(v) : v;
    };
    return { x: one(x), y: one(y) };
}
// A straight edge from one point to the next, written into the columns. Two
// points in the same column make an upright edge: the column takes the new
// height, so the line steps straight up or down there.
export function ruleLine(state, from, to) {
    if (!from) return drawAt(state, to.col, to.y);
    return drawAt(state, to.col, to.y, from.col, from.y);
}
export function setChecked(state, on) { return Boolean(on) === state.checked ? state : { ...state, checked: Boolean(on) }; }

// Back and Next walk the sixteen and the blank paper. Neither wraps: the
// first and the last say so by disabling their button.
export const canStep = (state, by) => (by < 0 ? state.q > 0 : state.q < QUESTIONS.length - 1);
export function stepQuestion(state, by) { return canStep(state, by) ? stateAt(state.q + by) : state; }
export const nextWord = (state) => {
    const at = questionAt(state.q + 1);
    if (state.q >= QUESTIONS.length - 1) return 'Next';
    return at.n ? 'Next' : 'Blank paper';
};

// ---- everything the page shows, from the line alone -------------------------
// A drag makes a new line array sixty times a second and several callers read
// it each render, so the answer is cached against the array itself: one
// autocorrelation an edit, not one a caller.
const READ_CACHE = new WeakMap();
export function read(state) {
    let byKey = READ_CACHE.get(state.line);
    if (!byKey) { byKey = new Map(); READ_CACHE.set(state.line, byKey); }
    const key = String(state.q);
    if (byKey.has(key)) return byKey.get(key);
    const value = computeRead(state);
    byKey.set(key, value);
    return value;
}

function computeRead(state) {
    const line = state.line;
    const span = spanOf(state);
    const det = detectPeriod(line);
    const run = det.run || longestRun(line);
    const drawn = run ? run.n / COLS : 0;
    let hi = -Infinity; let lo = Infinity;
    if (run) for (let i = run.from; i <= run.to; i += 1) { const v = line[i]; if (v > hi) hi = v; if (v < lo) lo = v; }
    const amplitude = run ? (hi - lo) / 2 : 0;
    const offset = run ? (hi + lo) / 2 : 0;
    const cuts = run ? cyclesOf(line, run) : null;
    const colMs = span / COLS;
    // to half a small square: the finest a student counts on the paper, so
    // a ruled 2 ms reads 2 ms and not 2.01
    const half = span / DIVS / SQUARES / 2;
    const toHalf = (m) => Math.round(Math.round(m / half) * half * 10000) / 10000;
    const widths = cuts ? cuts.widths.map((c) => toHalf(c * colMs)) : [];
    const otherWidths = cuts && cuts.otherWidths ? cuts.otherWidths.map((c) => toHalf(c * colMs)) : [];
    let ms = det.cols ? snapMs(det.cols * colMs, span) : null;
    // the headline is the student's own cycles, measured edge to edge, when
    // they agree with the repeat the page found: the slip, the strip and the
    // count then all say the same width
    if (ms && widths.length) {
        const mean = widths.reduce((a, b) => a + b, 0) / widths.length;
        if (Math.abs(mean - ms) / ms <= 0.15) ms = toHalf(mean);
    }
    const cycle = det.cols ? averageCycle(line, run, cuts, det.cols) : null;
    const named = det.cols ? readShape(line, run, det.cols, cuts) : { shape: null, score: 0, inverted: false };
    const f = figureOf(state);
    return {
        span,
        drawn,
        run,
        periodMs: ms,
        hz: ms ? hzOf(ms) : null,
        s: ms ? ms / 1000 : null,
        cycles: ms && run ? (run.n * (span / COLS)) / ms : 0,
        // a line that goes up and down but holds fewer than two whole cycles
        // is short, not unclear: the student needs telling to keep going
        why: det.why === 'unclear' && cuts && cuts.starts.length >= 1 && cuts.widths.length < 2 ? 'short' : det.why,
        shape: named.shape,
        shapeScore: named.score,
        inverted: named.inverted,
        amplitude,
        offset,
        peak: Math.max(Math.abs(hi === -Infinity ? 0 : hi), Math.abs(lo === Infinity ? 0 : lo)),
        db: f && amplitude > 0 ? gainToDb(amplitude / f.amp) : null,
        heightWord: f && amplitude > 0 ? heightWord(gainToDb(amplitude / f.amp)) : null,
        cycle,
        // every whole cycle the student drew, where it starts and how wide it is
        cycleStartsMs: cuts ? cuts.starts.map((c) => (c + 0.5) * colMs) : [],
        cycleWidthsMs: widths,
        otherWidthsMs: otherWidths,
        features: named.features || null,
    };
}

// The wave the scheme draws, laid over the grid in dashes when the page is
// checked.
export function answerOf(state) {
    const q = questionOf(state);
    if (!q.want) return null;
    const f = q.figure;
    const w = q.want;
    const shape = w.shape === 'any' ? 'sine' : w.shape;
    const per = w.periodMs === 'any' ? (f ? f.periodMs : 2) : w.periodMs;
    let amp = f ? f.amp : 0.55;
    if (w.louderThanDb) amp = Math.min(0.92, amp * dbToGain(6));
    // A question that accepts any period (2024 Q4(a), 2026 Q1(d) drawn any
    // shape) has no single wave to lay over the grid, and the page says so by
    // not drawing one.
    return { shape, periodMs: per, amp, offset: 0, inverted: Boolean(w.inverted), anyPeriod: w.periodMs === 'any', anyShape: w.shape === 'any' };
}

// ---- the marking ------------------------------------------------------------
// One scheme line is one mark entry, and a mark entry is earned when every
// criterion it names is met, which is how a one-mark line that asks for four
// things at once (for example: taller, still square, still 2 ms, still centred on zero)
// is marked the way the scheme marks it.
// Within a tenth: one small square in every ten. The period mark wants the
// wave as a whole AND every whole cycle the student drew inside it, so two
// uneven cycles cannot average their way to the mark.
const nearMs = (a, b) => Math.abs(a - b) / b <= PERIOD_TOL + 1e-9;
export function periodOk(r, want) {
    return r.periodMs != null && nearMs(r.periodMs, want)
        && r.cycleWidthsMs.every((c) => nearMs(c, want)) && (r.otherWidthsMs || []).every((c) => nearMs(c, want));
}
// Height against Figure 1 in small squares, the way the student measures it
// on the paper, with the dB after it for the teacher.
function tallerNote(r, state) {
    const f = figureOf(state);
    if (r.db == null || !f) return 'nothing drawn to measure';
    const d = Math.round((r.amplitude - f.amp) * (ROWS / 2) * 2) / 2;
    const n = Math.abs(d);
    const sq = `${n} small square${n === 1 ? '' : 's'}`;
    const said = n < 0.5 ? 'the same height as Figure 1' : `${sq} ${d > 0 ? 'taller' : 'shorter'} than Figure 1 from the centre line to the top`;
    return `${said} (${fmtDb(r.db)})`;
}
const CHECKS = {
    shape: {
        ok: (r, w) => (w.shape === 'any' ? r.shape != null : r.shape === w.shape),
        note: (r, w) => (r.shape
            ? `you drew ${SHAPES[r.shape].said}`
            : r.periodMs ? 'the page cannot tell which of the four shapes this is'
                : r.drawn > 0 ? 'no shape to read yet: draw at least two cycles' : 'nothing drawn yet'),
    },
    period: {
        ok: (r, w) => r.periodMs != null && (w.periodMs === 'any' || periodOk(r, w.periodMs)),
        note: (r, w) => (r.periodMs == null
            ? 'no period to read yet: draw at least two cycles'
            : w.periodMs === 'any' || periodOk(r, w.periodMs)
                ? `you drew one cycle every ${fmtMs(r.periodMs)}`
                : nearMs(r.periodMs, w.periodMs)
                    ? `your cycles are not all ${fmtMs(w.periodMs)} wide`
                    : `you drew ${fmtMs(r.periodMs)}, and we want ${fmtMs(w.periodMs)}`),
    },
    polarity: {
        ok: (r) => r.shape != null && r.inverted === true,
        note: (r) => (r.shape == null ? 'no shape to turn over yet' : r.inverted ? 'your wave runs the other way up' : 'your wave runs the same way up as the figure'),
    },
    louder: {
        ok: (r) => r.db != null && r.db >= LOUDER_DB,
        note: (r, w, state) => tallerNote(r, state),
    },
    sameAmp: {
        ok: (r) => r.db != null && Math.abs(r.db) <= SAME_AMP_TOL,
        note: (r, w, state) => tallerNote(r, state),
    },
    amplitude: {
        ok: (r) => r.amplitude > 0.08,
        note: (r) => (r.amplitude > 0.08 ? `centre line to peak: ${Math.round(r.amplitude * 100)} per cent of the grid` : 'nothing drawn to measure'),
    },
    noOffset: {
        ok: (r) => Math.abs(r.offset) <= OFFSET_TOL,
        note: (r) => (Math.abs(r.offset) <= OFFSET_TOL ? 'your wave sits on the centre line' : `your wave sits ${r.offset > 0 ? 'above' : 'below'} the centre line: a DC offset`),
    },
    axisY: {
        ok: (r, w, state) => axisSaid(state.labels?.y, 'y'),
        note: (r, w, state) => (state.labels?.y
            ? `you wrote "${state.labels.y.trim()}"`
            : 'the vertical axis is not labelled'),
    },
    axisX: {
        ok: (r, w, state) => axisSaid(state.labels?.x, 'x'),
        note: (r, w, state) => (state.labels?.x
            ? `you wrote "${state.labels.x.trim()}"`
            : 'the horizontal axis is not labelled'),
    },
};

export function marksFor(state) {
    const q = questionOf(state);
    if (!q.want) return [];
    const r = read(state);
    return q.marks.map((m) => {
        const failed = m.checks.find((c) => !CHECKS[c].ok(r, q.want, state));
        const said = failed || m.checks[0];
        return {
            id: m.id,
            words: m.words,
            worth: m.worth || 1,
            ok: !failed,
            // a mark the page earns for the student says so in its own words
            note: !failed && m.earned ? m.earned
                : m.earned && failed === 'shape' && m.id !== 'shape' ? 'the page labels this on your wave once the square is right'
                    : CHECKS[said].note(r, q.want, state),
        };
    });
}

// The common slip shows only when it is the slip the student made: a line
// about a 2 ms period under a drawing that is not 2 ms only muddles them.
export function slipFor(state) {
    const q = questionOf(state);
    if (!q.report || !state.checked) return null;
    const marks = marksFor(state);
    const lostIds = new Set(marks.filter((m) => !m.ok).map((m) => m.id));
    if (!lostIds.size) return null;
    const r = read(state);
    const want = q.want && typeof q.want.periodMs === 'number' ? q.want.periodMs : null;
    const read2x = r.periodMs != null && want != null && (nearMs(r.periodMs, want * 2) || nearMs(r.periodMs, want / 2));
    const when = new Map([
        [REPORTS.period2023, () => lostIds.has('period') && r.periodMs != null && want != null && nearMs(r.periodMs, want * 2)],
        [REPORTS.period2024, () => lostIds.has('period') && read2x],
        [REPORTS.shape2023, () => lostIds.has('shape') && r.shape === 'square'],
        [REPORTS.octave2023, () => lostIds.has('period') && r.periodMs != null],
        [REPORTS.octaveUp, () => lostIds.has('period') && r.periodMs != null],
        [REPORTS.offset2023, () => lostIds.has('offset')],
        [REPORTS.polarity2024, () => lostIds.has('polarity') || lostIds.has('offset')],
    ]).get(q.report);
    return !when || when() ? q.report : null;
}

export function scoreOf(state) {
    const q = questionOf(state);
    const marks = marksFor(state);
    return { got: marks.filter((m) => m.ok).reduce((s, m) => s + m.worth, 0), total: totalMarks(q) };
}

// ---- counting squares --------------------------------------------------------
// The skill the question tests: ten small squares are one division, so on the
// paper's own grid ten squares are 1 ms. The page counts them on the
// student's own line after Check, one cycle at a time.
export const squareMs = (span) => span / DIVS / SQUARES; // one small square, in ms
export const squaresIn = (ms, span) => ms / squareMs(span);
export function saySquares(n) {
    const whole = Math.round(n);
    if (Math.abs(n - whole) < 0.2) return `${whole} small square${whole === 1 ? '' : 's'}`;
    const fl = Math.floor(n);
    if (Math.abs(n - fl - 0.5) < 0.2) return `${fl} and a half small squares`;
    return n > whole ? `just over ${whole} small squares` : `just under ${whole} small squares`;
}
export const sayMs = (ms) => `${Math.round(ms * 100) / 100} ms`;
const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];

// What each shape looks like, said the way it is drawn.
export const LOOKS = {
    square: 'A square wave sits flat at the top, drops straight down, sits flat at the bottom, then goes straight back up.',
    saw: 'A saw wave climbs in a straight line, drops straight down, then climbs again.',
    triangle: 'A triangle wave goes up and down in straight lines, with sharp points at the top and the bottom.',
    sine: 'A sine wave is a smooth curve: round at the top and the bottom, and steepest where it crosses the middle line.',
};

// ---- feedback on the student's own line ---------------------------------------
// The marks say right or wrong in the scheme's words. This says what the
// student actually drew and what to change, in plain words: the period they
// drew, the frequency it makes, which cycle is wider or narrower, and the
// one change that fixes it.
export function coachOf(state) {
    const q = questionOf(state);
    const r = read(state);
    const w = q.want;
    const fig = q.figure;
    const lines = [];
    if (r.drawn === 0) return { lines: ['Nothing drawn yet. Draw the wave on the grid, from left to right.'], full: false };
    if (r.periodMs == null) {
        if (r.why === 'flat') lines.push('That line is flat. A wave goes up and down.');
        else if (r.why === 'short') lines.push('You have drawn about one cycle. Keep going until there are at least two, so the page can measure one against the next.');
        else lines.push('The page cannot find a shape that repeats. Draw the same shape again and again, from left to right, at least twice.');
        if (w && w.shape !== 'any' && SHAPES[w.shape]) lines.push(LOOKS[w.shape]);
        return { lines, full: false };
    }
    const { got, total } = w ? scoreOf(state) : { got: 0, total: 0 };
    const full = Boolean(w) && got === total;
    if (full) lines.push('Nice one.');
    const ws = r.cycleWidthsMs;
    const uneven = ws.length >= 2 && Math.max(...ws) / Math.min(...ws) > 1.12;
    lines.push(`Your wave repeats ${uneven ? 'about ' : ''}every ${sayMs(r.periodMs)}, so it plays at ${fmtHz(r.hz)}.`);
    if (!w && r.shape) lines.push(`It reads as ${SHAPES[r.shape].said}.`);

    // the cycles one by one
    if (ws.length >= 2) {
        const mx = Math.max(...ws); const mn = Math.min(...ws);
        if (mx / mn > 1.12) {
            if (ws.length === 2) {
                lines.push(`Your first cycle is ${sayMs(ws[0])} wide and your second is ${sayMs(ws[1])}, so the ${ws[1] > ws[0] ? 'second' : 'first'} is wider. Every cycle should be the same width.`);
            } else {
                const iMax = ws.indexOf(mx); const iMin = ws.indexOf(mn);
                lines.push(`Your cycles are not all the same width: the ${ORD[iMax] || `number ${iMax + 1}`} is the widest (${sayMs(mx)}) and the ${ORD[iMin] || `number ${iMin + 1}`} the narrowest (${sayMs(mn)}). Every cycle should be the same width.`);
            }
        }
    }
    const ows = r.otherWidthsMs || [];
    if (!uneven && ows.length >= 2 && Math.max(...ows) / Math.min(...ows) > 1.12) {
        lines.push(`Measured from the other edge, your cycles run from ${sayMs(Math.min(...ows))} to ${sayMs(Math.max(...ows))} wide: the tops and the bottoms change width from one cycle to the next. Keep every top and every bottom the same width.`);
    }

    // the width the question wants
    if (w && typeof w.periodMs === 'number') {
        const want = w.periodMs;
        const sq = saySquares(squaresIn(want, r.span));
        const near = nearMs;
        const mine = squaresIn(r.periodMs, r.span);
        const exact = Math.abs(mine - squaresIn(want, r.span)) < 0.5;
        if (periodOk(r, want)) {
            lines.push(exact
                ? `That is the ${sayMs(want)} the question asks for: ${sq} for one cycle.`
                : `That is close enough to the ${sayMs(want)} the question asks for. It wants ${sq} for one cycle; yours come to ${saySquares(mine)}.`);
        } else if (near(r.periodMs, want)) {
            lines.push(`On average that is close to ${sayMs(want)}, but each cycle has to be ${sayMs(want)} on its own: ${sq}. Count each one.`);
        } else if (fig && fig.periodMs !== want && near(r.periodMs, fig.periodMs)) {
            lines.push(`That is the same width as Figure 1, so it is the same note. ${want > fig.periodMs ? 'One octave lower doubles the period' : 'One octave higher halves the period'}, so each cycle should be ${sayMs(want)}: ${sq}.`);
        } else if (fig && fig.periodMs !== want && near(r.periodMs, (fig.periodMs * fig.periodMs) / want)) {
            const lower = want > fig.periodMs;
            lines.push(`That is an octave ${lower ? 'higher' : 'lower'} than Figure 1, and the question asks for ${lower ? 'lower' : 'higher'}. Each cycle should be ${lower ? 'twice as wide as' : 'half as wide as'} Figure 1's: ${sayMs(want)}, which is ${sq}.`);
        } else if (near(r.periodMs, want * 2)) {
            lines.push(`Each cycle is twice as wide as it should be: ${sayMs(r.periodMs)} instead of ${sayMs(want)}. One cycle is the whole shape, the top and the bottom together: ${sq}.`);
        } else if (near(r.periodMs, want / 2)) {
            lines.push(`Each cycle is half as wide as it should be: ${sayMs(r.periodMs)} instead of ${sayMs(want)}. One whole cycle, the top and the bottom together, takes ${sq}.`);
        } else if (r.periodMs > want) {
            lines.push(`Your cycles are too wide: ${sayMs(r.periodMs)} instead of ${sayMs(want)}. Squeeze them so each one ends after ${sq}.`);
        } else {
            lines.push(`Your cycles are too narrow: ${sayMs(r.periodMs)} instead of ${sayMs(want)}. Stretch them so each one ends after ${sq}.`);
        }
    } else {
        lines.push(`On this grid that is ${saySquares(squaresIn(r.periodMs, r.span))} for one cycle.`);
    }

    // the shape
    if (w && w.shape !== 'any' && SHAPES[w.shape] && r.shape !== w.shape) {
        lines.push(r.shape ? `This reads as ${SHAPES[r.shape].said}, not ${SHAPES[w.shape].said}.` : `The page cannot tell which of the four shapes this is.`);
        lines.push(LOOKS[w.shape] + (w.shape === 'sine' ? '' : ' The ruler helps with the straight lines.'));
    } else if (!w && !r.shape) {
        lines.push('The page cannot tell which of the four shapes this is.');
    }
    if (w?.inverted && r.shape === 'saw' && !r.inverted) {
        lines.push('Your saw climbs the same way as Figure 1. Inverted polarity flips it upside down: it should fall in a straight line, then jump back up.');
    }
    // height and where it sits
    if (w && (w.offset === 'none') && Math.abs(r.offset) > OFFSET_TOL) {
        lines.push(`Your wave sits ${r.offset > 0 ? 'above' : 'below'} the middle line. Keep it centred on the 0 line, as far up as it goes down.`);
    }
    if (w?.louderThanDb && fig && !(r.db != null && r.db >= LOUDER_DB)) {
        lines.push(`Louder means taller, at the same width. Figure 1 goes ${Math.round(fig.amp * ROWS / 2)} small squares up from the middle line, so go higher than that.`);
    }
    if (w?.sameAmp && fig && !(r.db != null && Math.abs(r.db) <= SAME_AMP_TOL)) {
        lines.push(`Keep it the same height as Figure 1: ${Math.round(fig.amp * ROWS / 2)} small squares up from the middle line and the same down.`);
    }
    return { lines, full };
}

// One word for the page and for its gate.
export function verdict(state) {
    const q = questionOf(state);
    const r = read(state);
    if (r.drawn === 0) return 'blank';
    if (r.periodMs == null) return r.why === 'flat' ? 'flat' : r.why === 'short' ? 'short' : 'unclear';
    if (!q.want) return 'read';
    const { got, total } = scoreOf(state);
    return got === total ? 'full' : got > 0 ? 'partial' : 'none';
}
