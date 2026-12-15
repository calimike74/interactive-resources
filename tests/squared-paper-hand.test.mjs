import test from 'node:test';
import assert from 'node:assert/strict';
import {
    COLS, SQUARES, ROWS, QUESTIONS, stateAt, read, marksFor, scoreOf, verdict, coachOf,
    squaresIn, saySquares, squareMs, detectPeriod, snapToCorner, ruleLine, slipFor,
} from '../lib/bench/paper-model.js';

// Hand drawings, the way a student's pointer leaves them: straight strokes
// between points with a hand's wobble on top, or a curve with a wobble, ending
// where the student stopped. The first is Mike's own drawing of 14 Dec 2026,
// rebuilt from his screenshot: the page refused it ("no shape to read yet:
// draw at least two cycles") and, once the period was read, called it a sine.

function hand(knots, span, wob = 0.015, seed = 1) {
    const line = new Array(COLS).fill(null);
    for (let i = 0; i < COLS; i += 1) {
        const t = ((i + 0.5) * span) / COLS;
        for (let k = 0; k < knots.length - 1; k += 1) {
            const [a, va] = knots[k]; const [b, vb] = knots[k + 1];
            if (t >= a && t <= b) {
                line[i] = va + ((vb - va) * (t - a)) / (b - a) + wob * Math.sin(i * 1.7 + seed) + wob * 0.6 * Math.sin(i * 0.37 * seed);
                break;
            }
        }
    }
    return line;
}
function curve(f, t0, t1, span, wob = 0.015) {
    const line = new Array(COLS).fill(null);
    for (let i = 0; i < COLS; i += 1) {
        const t = ((i + 0.5) * span) / COLS;
        if (t >= t0 && t <= t1) line[i] = f(t) + wob * Math.sin(i * 1.3);
    }
    return line;
}
const q = (n) => stateAt(n - 1);
const blank = () => stateAt(QUESTIONS.length - 1);
const on = (state, line) => ({ ...state, line });

const MIKE = hand([[0, 0.6], [0.55, 0.6], [0.62, -0.55], [0.97, -0.55], [1.0, 0.62], [1.65, 0.58], [1.72, -0.6], [2.24, -0.58], [2.27, 0.6], [2.8, 0.6]], 5);

test('the grid is ruled the paper\'s way: ten small squares a millisecond, forty down', () => {
    assert.equal(SQUARES, 10);
    assert.equal(ROWS, 40);
    assert.equal(squareMs(5), 0.1);
    assert.equal(squareMs(10), 0.2);
    assert.equal(squaresIn(1, 5), 10);
    assert.equal(saySquares(10), '10 small squares');
    assert.equal(saySquares(12.4), '12 and a half small squares');
    assert.equal(saySquares(6.27), 'just over 6 small squares');
});

test('Mike\'s own square wave (14 Dec) is read: a square, its cycles measured one by one', () => {
    const det = detectPeriod(MIKE);
    assert.ok(det.cols, `refused as ${det.why}`);
    const s = on(q(2), MIKE); // "Draw a square wave on the grid with a 1 ms period."
    const r = read(s);
    assert.equal(r.shape, 'square', `read as ${r.shape}`);
    assert.ok(r.periodMs >= 1.1 && r.periodMs <= 1.3, `period ${r.periodMs}`);
    assert.equal(r.cycleWidthsMs.length, 2);
    assert.ok(Math.abs(r.cycleWidthsMs[0] - 0.98) < 0.06, `first cycle ${r.cycleWidthsMs[0]}`);
    assert.ok(Math.abs(r.cycleWidthsMs[1] - 1.27) < 0.06, `second cycle ${r.cycleWidthsMs[1]}`);
    // the shape mark is his; the period mark is not, because his cycles are too wide
    const marks = marksFor(s);
    assert.equal(marks.find((m) => m.id === 'shape').ok, true);
    assert.equal(marks.find((m) => m.id === 'period').ok, false);
    const said = coachOf(s).lines.join(' ');
    assert.match(said, /second is 1\.25 ms, so the second is wider/);
    assert.match(said, /each cycle has to be 1 ms on its own/);
    assert.match(said, /10 small squares/);
});

const CASES = [
    // name, grid span, line, shape, period, inverted
    ['a square with sloped edges', 5, hand([[0, 0.5], [0.42, 0.52], [0.5, -0.5], [0.93, -0.48], [1.0, 0.5], [1.45, 0.47], [1.55, -0.5], [1.95, -0.52], [2.05, 0.5], [2.5, 0.5], [2.58, -0.48], [3.0, -0.5], [3.06, 0.5], [3.5, 0.55], [3.55, -0.5], [4.0, -0.5]], 5, 0.03), 'square', 1],
    ['a square with wobbly tops', 5, curve((t) => (t % 1 < 0.5 ? 0.5 : -0.5) + 0.06 * Math.sin(t * 19), 0, 4.95, 5, 0.02), 'square', 1],
    ['a square drawn high, off the middle line', 5, hand([[0, 0.8], [0.5, 0.8], [0.55, 0.1], [1, 0.1], [1.05, 0.8], [1.5, 0.8], [1.55, 0.1], [2, 0.1], [2.05, 0.8], [2.5, 0.8], [2.55, 0.1], [3, 0.1]], 5), 'square', 1],
    ['the 2 ms slip on a square', 5, hand([[0, 0.5], [0.95, 0.5], [1.05, -0.5], [1.95, -0.5], [2.05, 0.5], [2.95, 0.5], [3.05, -0.5], [4.0, -0.5], [4.05, 0.5], [4.9, 0.5]], 5), 'square', 2],
    ['a square on the 2 ms grid', 10, hand([[0, 0.4], [2, 0.4], [2.1, -0.42], [4, -0.4], [4.1, 0.4], [6.1, 0.43], [6.2, -0.4], [8, -0.4], [8.1, 0.4], [9.8, 0.4]], 10), 'square', 4],
    ['a saw with a sloped drop', 5, hand([[0, -0.5], [1.75, 0.5], [2.0, -0.5], [3.8, 0.5], [4.0, -0.5], [4.9, 0]], 5), 'saw', 2, false],
    ['a saw drawn falling (inverted)', 5, hand([[0, 0.5], [1.8, -0.5], [1.9, 0.5], [3.8, -0.5], [3.9, 0.5], [4.9, -0.1]], 5), 'saw', 2, true],
    ['a saw at 1 ms', 5, hand([[0, -0.5], [0.95, 0.5], [1.0, -0.5], [1.95, 0.48], [2.0, -0.5], [2.95, 0.5], [3.0, -0.5], [3.9, 0.4]], 5), 'saw', 1, false],
    ['a triangle with rounded tips', 5, curve((t) => { const p = t % 1; const tri = p < 0.25 ? 4 * p : p < 0.75 ? 2 - 4 * p : 4 * p - 4; const a = Math.abs(tri); return 0.5 * Math.sign(tri) * (a < 0.85 ? a : 0.85 + 0.135 * Math.sin(((a - 0.85) / 0.15) * (Math.PI / 2))); }, 0, 4.9, 5), 'triangle', 1],
    ['a triangle, two cycles and a bit, uneven', 5, hand([[0, 0], [0.3, 0.5], [0.75, -0.5], [1.1, 0.05], [1.35, 0.5], [1.85, -0.48], [2.2, 0]], 5), 'triangle', 1.1],
    ['a triangle at 2 ms', 5, hand([[0, 0], [0.5, 0.5], [1.5, -0.5], [2.5, 0.5], [3.5, -0.5], [4.5, 0.5], [4.9, 0.3]], 5, 0.02), 'triangle', 2],
    ['a sine with a wobble', 5, curve((t) => 0.5 * Math.sin((2 * Math.PI * t) / 1.25) + 0.04 * Math.sin(t * 23), 0, 4.8, 5, 0.03), 'sine', 1.25],
    ['a sine at 2 ms', 5, curve((t) => 0.45 * Math.sin(Math.PI * t), 0, 5, 5, 0.03), 'sine', 2],
];

test('messy hand drawings are named and measured the way a teacher would', () => {
    for (const [name, span, line, shape, per, inv] of CASES) {
        const s = on(span === 10 ? q(14) : blank(), line);
        const r = read(s);
        assert.equal(r.shape, shape, `${name}: read as ${r.shape}`);
        assert.ok(r.periodMs != null && Math.abs(r.periodMs - per) / per <= 0.1, `${name}: period ${r.periodMs}, not ${per}`);
        if (inv != null) assert.equal(r.inverted, inv, `${name}: the wrong way up`);
    }
});

test('an uneven sine says which cycle is widest and which narrowest', () => {
    const s = on(blank(), curve((t) => 0.5 * Math.sin(2 * Math.PI * (t < 1.1 ? t / 1.1 : 1 + (t - 1.1) / 0.9)), 0, 3.6, 5, 0.03));
    const r = read(s);
    assert.equal(r.shape, 'sine');
    assert.ok(r.cycleWidthsMs.length >= 3);
    assert.match(coachOf(s).lines.join(' '), /the first is the widest \(1\.\d+ ms\) and the (second|third) the narrowest/);
});

test('one and a bit cycles are refused as short, and the student is told to keep going', () => {
    const s = on(q(2), hand([[0, 0.5], [1, 0.5], [1.05, -0.5], [2, -0.5], [2.05, 0.5], [2.6, 0.5]], 5));
    assert.equal(verdict(s), 'short');
    assert.match(coachOf(s).lines[0], /about one cycle/);
});

test('feedback names the 2 ms slip, the octave the wrong way and a wrong shape, in plain words', () => {
    const slip = on(q(2), CASES[3][2]);
    assert.equal(scoreOf(slip).got, 1, 'shape right, period wrong');
    assert.match(coachOf(slip).lines.join(' '), /twice as wide as it should be: 2 ms instead of 1 ms\. One cycle is the whole shape/);

    // question 6: Figure 1 is a 1 ms square, "one octave lower" wants 2 ms; a student draws 0.5 ms
    const wrongWay = on(q(6), hand([[0, 0.5], [0.25, 0.5], [0.27, -0.5], [0.5, -0.5], [0.52, 0.5], [0.75, 0.5], [0.77, -0.5], [1.0, -0.5], [1.02, 0.5], [1.25, 0.5], [1.27, -0.5], [1.5, -0.5], [1.52, 0.5], [1.75, 0.5], [1.77, -0.5], [2.0, -0.5]], 5, 0.01));
    assert.match(coachOf(wrongWay).lines.join(' '), /an octave higher than Figure 1, and the question asks for lower/);
    // the same width as the figure
    const same = on(q(6), CASES[0][2]);
    assert.match(coachOf(same).lines.join(' '), /same width as Figure 1, so it is the same note/);

    // a sine on the square question
    const sine = on(q(2), curve((t) => 0.5 * Math.sin(2 * Math.PI * t), 0, 4.9, 5));
    const said = coachOf(sine).lines.join(' ');
    assert.match(said, /This reads as a sine wave, not a square wave\./);
    assert.match(said, /flat at the top/);
});

test('full marks are praised in one short line, and every line is in the house style', () => {
    const good = on(q(2), CASES[0][2]);
    const c = coachOf(good);
    assert.equal(c.full, true);
    assert.equal(c.lines[0], 'Nice one.');
    for (const s of [good, on(q(2), MIKE), on(q(6), CASES[0][2]), on(blank(), MIKE)]) {
        for (const line of coachOf(s).lines) {
            assert.ok(!/—/.test(line), `em-dash: ${line}`);
            assert.ok(!/\bpupil/i.test(line), `"pupil": ${line}`);
            assert.ok(!/\b20\d\d\b/.test(line), `a year: ${line}`);
        }
    }
});

test('the ruler: a tap near a corner goes to it, and corner to corner builds a square that scores', () => {
    assert.deepEqual(snapToCorner(4.8, 10.2), { x: 5, y: 10 });
    assert.deepEqual(snapToCorner(4.5, 9.5), { x: 4.5, y: 9.5 }, 'half way along a square stays where it was put');
    assert.deepEqual(snapToCorner(6.4, 8.6, 1.7), { x: 5, y: 10 }, 'on a phone the heavier lines catch a fingertip');
    // ruled: up to 0.5, along to 0.5 ms, straight down, along to 1 ms, straight up ... for five cycles
    const colOf = (xs) => Math.round((xs / 50) * COLS - 0.5);
    let s = q(2); let from = null;
    const pts = [[0, 10]];
    for (let c = 0; c < 5; c += 1) { const a = c * 10; pts.push([a + 5, 10], [a + 5, -10], [a + 10, -10], [a + 10, 10]); }
    for (const [xs, ys] of pts) { const to = { col: Math.min(COLS - 1, colOf(xs)), y: ys / 20 }; s = ruleLine(s, from, to); from = to; }
    const r = read(s);
    assert.equal(r.shape, 'square');
    assert.equal(r.periodMs, 1);
    assert.equal(scoreOf(s).got, 2);
});

// From the cold walk, 15 Dec: three ways the marking gave credit it should not.
test('a ramp (steep drop, flat bottom, slow climb) is not credited as a square', () => {
    const ramp = hand([[0, 0.6], [0.05, -0.6], [0.45, -0.6], [1.0, 0.6], [1.05, -0.6], [1.45, -0.6], [2.0, 0.6], [2.05, -0.6], [2.45, -0.6], [3.0, 0.6]], 5);
    const s = on(q(2), ramp);
    const r = read(s);
    assert.notEqual(r.shape, 'square', 'a ramp read as a square');
    assert.equal(marksFor(s).find((m) => m.id === 'shape')?.ok ?? false, false);
});

test('two uneven cycles cannot average their way to the period mark', () => {
    // 0.9 ms, then 1.3 ms, then 0.9 ms on a question that wants 1 ms
    const uneven = hand([[0, 0.6], [0.45, 0.6], [0.47, -0.6], [0.9, -0.6], [0.92, 0.6], [1.55, 0.6], [1.57, -0.6], [2.2, -0.6], [2.22, 0.6], [2.65, 0.6], [2.67, -0.6], [3.1, -0.6], [3.12, 0.6], [3.4, 0.6]], 5);
    const s = on(q(2), uneven);
    const r = read(s);
    assert.ok(r.cycleWidthsMs.length >= 2, `cycles ${r.cycleWidthsMs}`);
    const { got, total } = scoreOf(s);
    assert.ok(got < total, `scored ${got}/${total} on uneven cycles`);
    assert.ok(!coachOf(s).lines.includes('Nice one.'));
});

test('the headline period is the student\'s own cycles, so the slip and the strip agree', () => {
    for (const s of [on(q(2), MIKE)]) {
        const r = read(s);
        const mean = r.cycleWidthsMs.reduce((a, b) => a + b, 0) / r.cycleWidthsMs.length;
        assert.ok(Math.abs(r.periodMs - mean) < 0.03, `headline ${r.periodMs} against cycles ${r.cycleWidthsMs}`);
    }
});

test('question 15 gives no free marks to a sine: the labels it draws wait for the square', () => {
    const sine = curve((t) => 0.5 * Math.sin(2 * Math.PI * t), 0, 3, 5);
    const s = { ...on(q(15), sine), checked: true };
    assert.equal(read(s).shape, 'sine');
    assert.equal(scoreOf(s).got, 0, `scored ${scoreOf(s).got}`);
});

test('the common-slip line shows only under the slip the student made', () => {
    // question 4 wants a saw: a sine is not "drawing the square again"
    const sine = curve((t) => 0.5 * Math.sin(2 * Math.PI * t), 0, 3, 5);
    assert.equal(slipFor({ ...on(q(4), sine), checked: true }), null);
    const square = hand([[0, 0.5], [0.5, 0.5], [0.51, -0.5], [1, -0.5], [1.01, 0.5], [1.5, 0.5], [1.51, -0.5], [2, -0.5], [2.01, 0.5], [2.5, 0.5], [2.51, -0.5], [3, -0.5]], 5);
    assert.match(slipFor({ ...on(q(4), square), checked: true }) || '', /square again/);
    // question 2: one and a bit cycles is not "a period of 2 ms"
    const short = hand([[0, 0.5], [0.5, 0.5], [0.51, -0.5], [1, -0.5], [1.01, 0.5], [1.3, 0.5]], 5);
    assert.equal(slipFor({ ...on(q(2), short), checked: true }), null);
});
