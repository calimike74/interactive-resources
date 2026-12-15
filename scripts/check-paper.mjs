// check-paper - the Squared Paper page's own gate, measured on the rendered
// page rather than by eye. Squared Paper is not a bench (Mike, 12 Sep 2026:
// the resource should reflect the task in front of the student), so it is not
// in scripts/check-bench.mjs and its laws are here.
//
//   npx next build                       # the page is a static export
//   node scripts/serve-out.mjs &          # clean URLs, the way the site serves
//   node scripts/check-paper.mjs http://localhost:3416/squared-paper
//
// Exits 1 if anything fails, so it can gate a merge.
//
// How many questions there are is read off the page ("Question 1 of N"), so
// this script never has to be told when the paper grows.
//
// The laws:
//   1. every question renders: its number, the stem in the paper's own words,
//      and the marks in brackets
//   2. nothing is clipped at 1280 wide, and the page never scrolls sideways
//   3. Back and Next walk question 1 to N and then the blank paper, and
//      neither wraps: Back is dead on the first, Next on the last
//   4. the scheme's own answer, drawn with the pointer and checked, scores
//      full marks on every one of them
//   5. Check marks in the scheme's own words: a tick or a cross a mark, the
//      total beside the marks bracket, the model answer over the grid
//   8. the bare-grid question prints two boxes and earns its two axis marks:
//      unlabelled it scores 3 of 5, labelled 5 of 5
//   9. the sheet can always scroll clear of the floating strip
//   6. Back and Next clear the drawing and the marking
//   7. house style: no em-dash, no "utilise" in anything the page renders
//  10. the sheet names no exam: no year, no paper question number and no part
//      label reaches the student, before or after Check (Mike, 12 Sep 2026:
//      "this is going to tip the students off to which exams have this type
//      of question in them")
//  11. the numbers under the zero line add up to the grid the page measures
//      on: 1 to 5 on a 5 ms grid, 2 to 10 on a 10 ms grid, and none on the
//      bare grid (a U6 student, 15 Sep 2026: question 16 printed 1 to 5 over 10 ms)
//  12. Mike's own hand-drawn square wave (14 Dec 2026, refused by the first
//      version) is read through the pointer: a square, its two cycles
//      measured, the squares of one cycle counted, and the feedback says
//      which cycle is wider
//  13. the ruler: tapping corner to corner builds a 1 ms square wave that
//      scores full marks, and the grid reports the ruler as the tool
//  14. sound waits for a press: no AudioContext before Hear yours, and the
//      press plays without a page error
//
// BENCH_ENGINE=webkit runs the same laws in Safari's engine.

import { chromium, webkit } from 'playwright';

const url = process.argv[2];
if (!url) {
    console.error('usage: node scripts/check-paper.mjs <url>');
    process.exit(2);
}

let failures = 0;
const fail = (msg) => { failures += 1; console.log(`  ✗ ${msg}`); };
const ok = (msg) => console.log(`  ✓ ${msg}`);

const ENGINE = process.env.BENCH_ENGINE === 'webkit' ? webkit : chromium;
console.log(`engine: ${process.env.BENCH_ENGINE === 'webkit' ? 'webkit' : 'chromium'}`);
const browser = await ENGINE.launch(ENGINE === chromium ? { args: ['--use-angle=metal'] } : {});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
const u = new URL(url);
await ctx.addCookies([{ name: 'mts_consent', value: 'essential', domain: u.hostname, path: '/' }]);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

console.log(`\n${url}`);
await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForSelector('[data-paper-page]', { timeout: 15000 });
await page.waitForTimeout(400);

const sheet = () => page.evaluate(() => {
    const canvas = document.querySelector('canvas[data-question]');
    const el = (sel) => document.querySelector(sel);
    const text = (sel) => el(sel)?.textContent?.trim() || '';
    const over = (sel) => { const e = el(sel); return e ? e.scrollWidth - e.clientWidth : 0; };
    const marks = [...document.querySelectorAll('[class*="markLine"]')].map((m) => ({
        tick: m.children[0]?.textContent?.trim(),
        words: m.children[1]?.textContent?.trim(),
        note: m.children[2]?.textContent?.trim(),
    }));
    return {
        head: text('[class*="sheetHead"]'),
        // the sheet and the marking slip beside it: everything a student reads
        paper: [el('[aria-label="The question paper"]'), el('aside')].map((e) => e?.innerText || '').join('\n'),
        stem: text('[class*="stem"]'),
        stemOver: over('[class*="stem"]'),
        bullets: [...document.querySelectorAll('[class*="bullets"] li')].map((b) => b.textContent.trim()),
        boxes: [...document.querySelectorAll('input[data-axis]')].map((i) => i.dataset.axis),
        bracket: text('[class*="marks"]'),
        where: text('[class*="where"]'),
        figure: Boolean(document.querySelectorAll('canvas').length > 1),
        marks,
        report: text('[class*="report"]'),
        coach: text('[class*="coach"]'),
        count: text('[class*="countLine"]'),
        cycles: canvas?.dataset.cycles || '',
        counted: canvas?.dataset.counted || '',
        tool: canvas?.dataset.tool || '',
        q: canvas?.dataset.question || '',
        checked: canvas?.dataset.checked || '',
        shape: canvas?.dataset.shape || '',
        period: canvas?.dataset.periodMs || '',
        verdict: canvas?.dataset.verdict || '',
        score: canvas?.dataset.score || '',
        grid: canvas?.dataset.grid || '',
        span: Number(canvas?.dataset.span || 0),
        divisions: canvas?.dataset.divisions || '',
        answer: canvas?.dataset.answer || '',
        pageW: document.documentElement.scrollWidth,
        innerW: window.innerWidth,
        body: document.body.innerText,
    };
});
// Law 10. Anything on the sheet that would tell a student which sitting the
// question came from. "examiner report" is here without its apostrophe on
// purpose: the page signs its lines "(examiner's report)", so the old form
// with a year in front of it is caught the moment it comes back.
const TELLS = [
    [/\b20\d\d\b/, 'a four-digit year'],
    [/\bQ[1-4]\b/, 'a paper question number'],
    [/\bQ\d\(/, 'a paper question reference'],
    [/examiner report/i, 'an examiner report named with its year'],
];
let told = 0;
function noExamOnTheSheet(paper, where) {
    for (const [re, said] of TELLS) {
        const hit = paper.match(re);
        if (hit) { fail(`${where}: ${said} is printed on the sheet ("${hit[0]}")`); told += 1; }
    }
}

const btn = (name) => page.locator('[data-paper-page] button', { hasText: new RegExp(`^(${name})`) }).first();
const next = () => btn('Next|Blank paper');
const back = () => btn('←');

// Write the axes in, where the question asks for them.
async function labelTheAxes() {
    for (const [axis, said] of [['y', 'Displacement'], ['x', 'Time (ms)']]) {
        const box = page.locator(`input[data-axis="${axis}"]`);
        if (await box.count()) { await box.fill(said); await page.waitForTimeout(60); }
    }
}

// Draw the wave the scheme draws, the way a student's pointer would.
async function answerWithThePointer(s) {
    const canvas = page.locator('canvas[data-question]');
    await canvas.scrollIntoViewIfNeeded();
    await page.waitForTimeout(120);
    const box = await canvas.boundingBox();
    const [x0, y0, w, h] = s.grid.split(':').map(Number);
    const [shape, per, amp, inv] = s.answer.split(':');
    const periodMs = Number(per);
    const height = Number(amp);
    const flip = inv === '1' ? -1 : 1;
    const mid = box.y + y0 + h / 2;
    const half = h / 2;
    const at = (t) => {
        const p = (((t * s.span) / periodMs) % 1 + 1) % 1;
        const v = shape === 'sine' ? Math.sin(2 * Math.PI * p)
            : shape === 'square' ? (p < 0.5 ? 1 : -1)
                : shape === 'saw' ? 2 * p - 1
                    : p < 0.25 ? 4 * p : p < 0.75 ? 2 - 4 * p : 4 * p - 4;
        return v * flip;
    };
    const steps = 240;
    await page.mouse.move(box.x + x0 + 2, mid - at(0) * half * height);
    await page.mouse.down();
    for (let i = 1; i <= steps; i += 1) {
        const t = i / steps;
        await page.mouse.move(box.x + x0 + 2 + (w - 4) * t, mid - at(t) * half * height);
    }
    await page.mouse.up();
    await page.waitForTimeout(150);
}

// ---- how many questions the paper sets, in the page's own words ----
const first = await sheet();
const COUNT = Number((first.head.match(/Question 1 of (\d+)/) || [])[1] || 0);
if (!COUNT) {
    fail(`the sheet's head does not say how many questions there are ("${first.head}")`);
    await browser.close();
    console.log('\n1 failure(s)');
    process.exit(1);
}
ok(`the sheet sets ${COUNT} questions and a blank paper`);

// ---- 1, 2, 3 and 10: the walk, and what every question prints ----
const seen = [];
let axisQ = 0; // the question that prints the two axis boxes, found by walking
let axisRead = 0; // the 10 ms grids whose numbers read 2 to 10
for (let i = 1; i <= COUNT + 1; i += 1) {
    const s = await sheet();
    seen.push(s.q);
    const name = s.q === 'blank' ? 'the blank paper' : `question ${s.q}`;
    if (i <= COUNT && s.q !== `${i}/${COUNT}`) fail(`${name}: the page is on ${s.q || 'nothing'} after ${i - 1} presses of Next`);
    if (!s.stem || s.stem.length < 20) fail(`${name}: no stem printed ("${s.stem}")`);
    if (s.stemOver > 0) fail(`${name}: the stem is clipped by ${s.stemOver} px`);
    if (s.pageW > s.innerW) fail(`${name}: the page scrolls sideways (${s.pageW} > ${s.innerW})`);
    noExamOnTheSheet(s.paper, `${name}, before Check`);
    if (s.boxes.length === 2) axisQ = i;
    if (i <= COUNT) {
        if (!new RegExp(`Question \\d+ of ${COUNT}`).test(s.head)) fail(`${name}: the sheet's head does not number the question ("${s.head}")`);
        if (!s.bracket && !s.bullets.length) fail(`${name}: no marks in brackets`);
        if (s.bullets.length && !s.bullets.every((b) => /\(\d\)$/.test(b))) fail(`${name}: a bullet carries no marks bracket`);
        if (!s.bullets.length && !/^\(\d\)$/.test(s.bracket.replace(/\s+/g, ''))) fail(`${name}: the marks bracket reads "${s.bracket}"`);
        if (!s.answer) fail(`${name}: the page does not expose the scheme's answer for the gate`);
        // Law 11: the axis numbers are the grid's own worth
        if (s.boxes.length === 2) {
            if (s.divisions) fail(`${name}: the bare grid prints division numbers (${s.divisions})`);
        } else {
            const want = [1, 2, 3, 4, 5].map((n) => (n * s.span) / 5).join(',');
            if (s.divisions !== want) fail(`${name}: the axis reads ${s.divisions || 'nothing'} on a ${s.span} ms grid, not ${want}`);
            else if (s.span !== 5) axisRead += 1;
        }
    }
    if (i === 1 && !(await back().isDisabled())) fail('Back is not dead on question 1');
    if (i === COUNT + 1 && !(await next().isDisabled())) fail('Next is not dead on the blank paper');
    if (i < COUNT + 1) { await next().click(); await page.waitForTimeout(160); }
}
const walked = [...Array(COUNT)].map((_, i) => `${i + 1}/${COUNT}`).concat('blank').join(' ');
if (seen.join(' ') === walked) ok(`Next walks question 1 to ${COUNT} and then the blank paper, and stops`);
else fail(`the walk went ${seen.join(' ')}`);
if (!axisQ) fail('no question prints the two axis boxes');
if (axisRead) ok(`${axisRead} question${axisRead > 1 ? 's' : ''} on the 10 ms grid number the axis 2 to 10, and every 5 ms grid 1 to 5`);
const bodyText = (await sheet()).body;
if (/—/.test(bodyText)) fail('em-dash in the page\'s own text');
else if (/\butilise/i.test(bodyText)) fail('"utilise" in the page\'s own text');
else ok('no em-dash and no "utilise" in anything the page prints');

// ---- 4 and 5: the scheme's answer, drawn and checked ----
for (let i = COUNT; i >= 1; i -= 1) {
    await back().click();
    await page.waitForTimeout(160);
}
for (let i = 1; i <= COUNT; i += 1) {
    const before = await sheet();
    if (before.q !== `${i}/${COUNT}`) fail(`the walk back left the page on ${before.q}, not ${i}/${COUNT}`);
    if (before.checked !== 'false') fail(`question ${i} opens already marked`);
    await answerWithThePointer(before);
    await labelTheAxes();
    const drawn = await sheet();
    if (!drawn.period) fail(`question ${i}: the scheme's answer drawn by the pointer was not read (verdict ${drawn.verdict})`);
    await btn('Check').click();
    await page.waitForTimeout(220);
    const after = await sheet();
    const [got, total] = after.score.split('/');
    if (after.checked !== 'true') fail(`question ${i}: Check did not mark the page`);
    else if (after.verdict !== 'full' || got !== total) fail(`question ${i}: the scheme's own answer scored ${after.score} (${after.shape || 'no shape'}, ${after.period} ms, ${after.verdict})`);
    else if (!after.marks.length) fail(`question ${i}: nothing in the margin after Check`);
    else if (!after.marks.every((m) => m.tick === '✓')) fail(`question ${i}: a mark is crossed on the scheme's own answer`);
    else if (after.report) fail(`question ${i}: the examiner line shows on full marks`);
    else ok(`question ${i} scores ${after.score} on the scheme's own answer (${after.marks.length} mark line${after.marks.length > 1 ? 's' : ''}, ${after.shape || 'any shape'} at ${after.period} ms)`);
    noExamOnTheSheet(after.paper, `question ${i}, after Check`);
    if (i < COUNT) { await next().click(); await page.waitForTimeout(160); }
}

// ---- 8: the bare-grid question earns its axis marks ----
{
    // back to it, on clean paper
    for (let i = COUNT; i > axisQ; i -= 1) { await back().click(); await page.waitForTimeout(160); }
    const on11 = await sheet();
    if (on11.q !== `${axisQ}/${COUNT}`) fail(`the axis test wanted question ${axisQ}, not ${on11.q}`);
    else if (on11.boxes.join('') !== 'yx') fail(`question ${axisQ} does not print two axis boxes (${on11.boxes.join(', ') || 'none'})`);
    else {
        await answerWithThePointer(on11);
        await btn('Check').click();
        await page.waitForTimeout(220);
        const bare = await sheet();
        noExamOnTheSheet(bare.paper, `question ${axisQ}, after Check with the axes blank`);
        if (bare.score !== '3/5') fail(`an unlabelled answer to the bare grid scored ${bare.score}, not 3/5`);
        else if (!bare.marks.filter((m) => m.tick === '✗').length) fail('the axis marks are not crossed when the axes are unlabelled');
        else ok(`the axes are not given away (${bare.score} with them blank)`);
        await labelTheAxes();
        await btn('Check').click();
        await page.waitForTimeout(220);
        const said = await sheet();
        if (said.score !== '5/5') fail(`a labelled answer to the bare grid scored ${said.score}, not 5/5`);
        else if (!said.marks.some((m) => /labelled for you here/.test(m.note))) fail('the amplitude and period marks do not say the page labelled them');
        else ok(`writing the axes in earns them (${said.score}, and the wave is labelled in red)`);
        // and "Hz" on the vertical axis, the mistake the 2024 report names
        await page.locator('input[data-axis="y"]').fill('Hz');
        await btn('Check').click();
        await page.waitForTimeout(220);
        const wrong = await sheet();
        if (wrong.score !== '4/5') fail(`"Hz" on the vertical axis scored ${wrong.score}, not 4/5`);
        else ok('"Hz" on the vertical axis loses its mark, as the examiner report has it');
    }
}

// ---- 9: the whole of the marking can be read ----
// The marking comes back on a slip beside the paper (under it on a phone);
// scrolled to the bottom at 1280 by 700, its last line is on the screen.
{
    await page.setViewportSize({ width: 1280, height: 700 });
    await page.waitForTimeout(200);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(250);
    const gap = await page.evaluate(() => {
        const marking = document.querySelector('[class*="marking"]');
        const last = marking ? marking.lastElementChild : null;
        return last ? Math.round(window.innerHeight - last.getBoundingClientRect().bottom) : null;
    });
    if (gap == null) fail('nothing to measure on the marking slip at 1280 by 700');
    else if (gap < 8) fail(`the last line of the marking sits ${-gap} px under the bottom of the screen at 1280 by 700`);
    else ok(`the whole marking slip can be read at 1280 by 700 (${gap} px clear)`);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.waitForTimeout(150);
}

// ---- 6: Next and Back carry nothing ----
await back().click();
await page.waitForTimeout(200);
const cleared = await sheet();
if (cleared.checked !== 'false' || cleared.verdict !== 'blank') fail(`Back left the drawing or the marking behind (checked ${cleared.checked}, verdict ${cleared.verdict})`);
else ok('Back clears the drawing and the marking');

// ---- 5 again: a wrong answer is crossed, with the examiner's line ----
// Back has left a clean paper on the question before the one just marked.
const wrongOn = await sheet();
await page.mouse.move(0, 0);
const canvas = page.locator('canvas[data-question]');
await canvas.scrollIntoViewIfNeeded();
const box = await canvas.boundingBox();
const [gx, gy, gw, gh] = wrongOn.grid.split(':').map(Number);
await page.mouse.move(box.x + gx + 4, box.y + gy + gh / 2);
await page.mouse.down();
for (let i = 1; i <= 200; i += 1) {
    const t = i / 200;
    const p = ((t * wrongOn.span) / 1.25) % 1;
    await page.mouse.move(box.x + gx + 4 + (gw - 8) * t, box.y + gy + gh / 2 - Math.sin(2 * Math.PI * p) * (gh / 2) * 0.5);
}
await page.mouse.up();
await page.waitForTimeout(150);
await btn('Check').click();
await page.waitForTimeout(250);
const marked = await sheet();
if (marked.verdict === 'full') fail(`a sine wave at 1.25 ms scored full marks on question ${marked.q}`);
else if (!marked.marks.some((m) => m.tick === '✗')) fail('a lost mark is not crossed in the margin');
else if (!marked.marks.every((m) => m.words && m.note)) fail('a mark line is missing the scheme\'s wording or what the page measured');
else if (marked.report) fail(`the common-slip line shows under a slip the student did not make (${marked.report})`);
else ok(`a wrong answer is crossed in the scheme's own words, and the common-slip line stays away (${marked.score})`);

// ---- 5b: the common slip, when it is the slip made ----
// Question 2 wants a square at 1 ms; a square at 2 ms is the slip the line names.
{
    await page.getByRole('button', { name: 'Question 2', exact: true }).click();
    await page.waitForTimeout(200);
    const on2 = await sheet();
    const c2 = page.locator('canvas[data-question]');
    await c2.scrollIntoViewIfNeeded();
    const b2 = await c2.boundingBox();
    const [x0, y0, w0, h0] = on2.grid.split(':').map(Number);
    await page.mouse.move(b2.x + x0 + 2, b2.y + y0 + h0 * 0.25);
    await page.mouse.down();
    for (let i = 1; i <= 240; i += 1) {
        const t = i / 240;
        const ms = t * on2.span * 0.8;
        const hi = Math.floor(ms / 1) % 2 === 0;
        await page.mouse.move(b2.x + x0 + 2 + (w0 - 4) * 0.8 * t, b2.y + y0 + h0 * (hi ? 0.25 : 0.75));
    }
    await page.mouse.up();
    await page.waitForTimeout(150);
    await btn('Check').click();
    await page.waitForTimeout(250);
    const slipped = await sheet();
    if (!/2 ms/.test(slipped.report || '')) fail(`a square at ${slipped.period} ms on question 2 shows no 2 ms slip line (${slipped.report || 'none'})`);
    else ok(`the 2 ms slip on question 2 brings its common-slip line (${slipped.period} ms, ${slipped.score})`);

    // a stroke begun in the margin, just left of the axis, still draws
    await btn('Clear').click();
    await page.waitForTimeout(150);
    await page.mouse.move(b2.x + x0 - 14, b2.y + y0 + h0 * 0.5);
    await page.mouse.down();
    for (let i = 1; i <= 60; i += 1) await page.mouse.move(b2.x + x0 - 14 + (w0 * 0.5) * (i / 60), b2.y + y0 + h0 * (0.5 - 0.3 * Math.sin(i / 6)));
    await page.mouse.up();
    await page.waitForTimeout(150);
    const margin = await sheet();
    if (margin.verdict === 'blank') fail('a stroke begun in the margin, 14 px left of the axis, was dropped');
    else ok(`a stroke begun in the margin draws on the grid (${margin.verdict})`);
}


// ---- 12: Mike's own square wave, drawn by hand, is read ----
async function goToQuestion(n) {
    await page.locator('nav[aria-label="Pick a question"] button', { hasText: new RegExp(`^${n}$`) }).click();
    await page.waitForTimeout(200);
}
async function drawKnots(knots, span) {
    const s = await sheet();
    const canvas = page.locator('canvas[data-question]');
    await canvas.scrollIntoViewIfNeeded();
    await page.waitForTimeout(120);
    const box = await canvas.boundingBox();
    const [x0, y0, w, h] = s.grid.split(':').map(Number);
    const X = (t) => box.x + x0 + (t / span) * w;
    const Y = (v) => box.y + y0 + h / 2 - (v * h) / 2;
    const yAt = (t) => { for (let k = 0; k < knots.length - 1; k += 1) { const [a, va] = knots[k]; const [b, vb] = knots[k + 1]; if (t >= a && t <= b) return va + ((vb - va) * (t - a)) / (b - a); } return knots[knots.length - 1][1]; };
    const end = knots[knots.length - 1][0];
    await page.mouse.move(X(0.01), Y(yAt(0.01)));
    await page.mouse.down();
    for (let i = 1; i <= 240; i += 1) { const t = 0.01 + ((end - 0.01) * i) / 240; await page.mouse.move(X(t), Y(yAt(t))); }
    await page.mouse.up();
    await page.waitForTimeout(150);
    return { box, x0, y0, w, h, X, Y };
}
{
    await goToQuestion(2);
    await drawKnots([[0, 0.6], [0.55, 0.6], [0.62, -0.55], [0.97, -0.55], [1.0, 0.62], [1.65, 0.58], [1.72, -0.6], [2.24, -0.58], [2.27, 0.6], [2.8, 0.6]], 5);
    await btn('Check').click();
    await page.waitForTimeout(3600);
    const m = await sheet();
    const widths = m.cycles.split(',').map(Number);
    if (m.shape !== 'square') fail(`Mike's square wave read as ${m.shape || 'nothing'} (${m.verdict})`);
    else if (!m.period) fail(`Mike's square wave: no period read (${m.verdict})`);
    else if (widths.length !== 2 || !(widths[1] > widths[0] + 0.15)) fail(`Mike's square wave: cycles read as ${m.cycles}`);
    else if (!m.counted) fail('Mike\'s square wave: the squares of a cycle were not counted');
    else if (!/second is wider/.test(m.coach)) fail(`the feedback does not say which cycle is wider ("${m.coach.slice(0, 120)}")`);
    else if (!/small squares/.test(m.count)) fail(`the count does not say how many squares ("${m.count}")`);
    else ok(`Mike's square wave reads: a square, ${m.period} ms, cycles ${m.cycles} ms, ${m.counted} squares counted, scored ${m.score}`);
    noExamOnTheSheet(m.paper, 'Mike\'s square wave, after Check');
}

// ---- 13: the ruler builds a square wave corner to corner ----
{
    await goToQuestion(2);
    await page.locator('button[aria-pressed]', { hasText: 'Ruler' }).click();
    const s = await sheet();
    if (s.tool !== 'ruler') fail(`the grid does not report the ruler in hand (${s.tool})`);
    const canvas = page.locator('canvas[data-question]');
    await canvas.scrollIntoViewIfNeeded();
    await page.waitForTimeout(120);
    const box = await canvas.boundingBox();
    const [x0, y0, w, h] = s.grid.split(':').map(Number);
    const sq = w / 50;
    // a point a little off each corner, the way a finger lands: the ruler puts it on the corner
    const tap = async (xs, ys) => { await page.mouse.click(box.x + x0 + xs * sq + sq * 0.2, box.y + y0 + h / 2 - ys * sq - sq * 0.2); await page.waitForTimeout(40); };
    const pts = [[0, 10]];
    for (let c = 0; c < 5; c += 1) { const a = c * 10; pts.push([a + 5, 10], [a + 5, -10], [a + 10, -10], [a + 10, 10]); }
    for (const [xs, ys] of pts) await tap(xs, ys);
    await btn('Check').click();
    await page.waitForTimeout(400);
    const r = await sheet();
    if (r.score !== '2/2') fail(`a ruled 1 ms square wave scored ${r.score} (${r.shape || 'no shape'}, ${r.period} ms)`);
    else ok(`a square wave ruled corner to corner scores ${r.score} (${r.shape}, ${r.period} ms)`);
    await page.locator('button[aria-pressed]', { hasText: 'Pencil' }).click();
}

// ---- 14: sound waits for a press ----
{
    const before = await page.evaluate(() => window.__paperAudio || 0);
    if (before) fail(`an AudioContext was made before any press (${before})`);
    const hear = page.locator('button', { hasText: /^Hear yours/ });
    if (!(await hear.count())) fail('no Hear yours button after Check');
    else {
        await hear.click();
        await page.waitForTimeout(300);
        const after = await page.evaluate(() => window.__paperAudio || 0);
        const pressed = await hear.getAttribute('aria-pressed');
        if (after !== 1) fail(`Hear yours made ${after} AudioContexts, not one`);
        else if (pressed !== 'true') fail('Hear yours does not show it is playing');
        else ok('no sound before a press; Hear yours plays the student\'s own wave');
        await page.waitForTimeout(1300);
    }
}

noExamOnTheSheet(marked.paper, `question ${marked.q}, after a wrong answer`);
if (!told) ok('no year, no paper question and no part label reaches the sheet, before or after Check');

if (errors.length) fail(`page errors: ${errors.join(' | ').slice(0, 200)}`);
await browser.close();

console.log(failures ? `\n${failures} failure(s)` : '\nall clear');
process.exit(failures ? 1 : 0);
