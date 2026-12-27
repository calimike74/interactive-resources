// check-bench — the Bench Standard's laws, measured on the rendered page
// rather than by eye (Planning-and-Admin/Interactive-Resources-Upgrade/
// BENCH-STANDARD.md §3 and §6). Exits 1 if anything fails, so it can gate
// a merge.
//
//   npx next build && node scripts/serve-out.mjs &   # the built export
//   node scripts/check-bench.mjs http://localhost:3416/delay-effects [more urls]
//
// Point it at the export, not at a dev server: law 9 reads the delivered
// bundles, and a dev server fails it. A `.html` URL fails the fixture lookup
// below (it keys on the last path segment) and the app's own router with it.
//
// Checks, at 1280×700 and 1440×900:
//   1. no vertical or horizontal page scroll, console does not overflow
//   2. no site header above the bench, no site footer below it
//   3. the plate is white, the stage is the dark panel, no cream, no status reds/greens
//   4. sentences resolve to Manrope, the title to Playfair Display, labels to Manrope too
//      (Mike's Fonts-Try note, 21 Aug 2026); no coding font anywhere (Mike, 27 Nov 2026)
//   5. no em-dash in rendered text; no "utilise"
//   6. the drawer opens from its handle, closes on Escape, returns focus
//   7. More, once opened, does not close
//   8. before the first gesture no AudioContext exists; after Play one does
//   9. no createOscillator in the page's scripts unless the bench declares synthesis
//  10. the space bar stops and starts the bench
//  11. every console label fits inside its own box (no text under a slider)
//  12. the start button's two lines share a left edge
//  13. the stage draws a hit as a bar however long its sample rings; only the
//      vocal (a phrase) keeps an envelope. Read from the canvas's data-shapes.
//  14. the three levels are three jobs: each announces itself when chosen;
//      A-level's line judges a setting and tags AO3 / AO4; Extension's line
//      is a different sentence with no tags; the bench's "judge it" preset
//      lands its numbers (Delay: the past task sets 120 BPM; EQ: Too much
//      sets +12 dB)
//  15. (EQ bench) the dot on the stage is the dial: the canvas reports the
//      chosen band's frequency and gain, they equal the console's, and
//      dragging the dot moves the dial
//
//  19. (Edit bench) the cut line on the stage is the Cut dial: the canvas
//      reports the cut (data-cut) and it equals the dial; dragging the join's
//      handle to the right moves the cut later on both
//  25. (Synth bench) the dot on the harmonics screen is the Cutoff dial: the
//      canvas reports the cutoff (data-cutoff) and it equals the console's;
//      dragging the dot right raises it on both; and the keys on the stage
//      play the voice (pressing the C key makes the stage report a note)
//  26. (Reverb bench) the tail's end on the stage is the Reverb time dial:
//      the canvas reports the reverb time (data-rt60) and the pre-delay
//      (data-predelay), both equal the console's readouts, and dragging the
//      tail's end to the right lengthens the drawing and the dial together
//  28. (Acoustics bench) the first notch's marker on the comb is the Delay
//      dial: the canvas reports the notch (data-notch-hz) and the reverb time
//      (data-rt60), both equal the console's readouts, and dragging the marker
//      to the right raises the notch and shortens the delay on both
//  29. (Acoustics bench) the picture names itself: at every station and every
//      level the stage reports a plain-words title and a one-line caption
//      (data-title, data-caption), and the Room at Core carries two of each
//      because it draws two pictures
//  30. (Sequence bench) the grid on the stage is the sequencer and the gold
//      curve is the Cutoff dial: the canvas reports the cutoff (data-cutoff)
//      and it equals the console's; dragging the curve's handle right raises
//      both; clicking the first dark Snare step lights it (data-lit counts
//      up, data-pattern changes); and a key in the console plays the voice
//      (pressing C2 makes the stage report note 48)
//  31. (ADC Explorer) the bracket over one sample's time is the Sample rate
//      dial: the canvas reports the rate (data-rate) and it equals the
//      dial's; dragging the bracket's end to the right (a longer sample
//      period) lowers the rate on both
//  24. (every bench) the stage note holds still and reads whole: while the
//      bench plays, at every level, the prose beside the setting keeps its
//      left edge (a live readout sits in a reserved slot) and is not clipped
//
//  32. (every bench, at 390×844) the drawing leaves the caption clear: on a
//      phone the stage note wraps to between two and five lines, and at every
//      level no bright mark on the canvas and no overlay sits inside its box
//
//  Laws 13 to 15 read the bench's fixtures from BENCHES below, keyed by the
//  URL's last path segment; a bench with no entry skips them.
//
//   BENCH_ENGINE=webkit node scripts/check-bench.mjs <url>   # Safari's engine
//   (27 Aug 2026: an open-hat envelope showed only in Safari, whose decoder
//   reads the sample 40 ms longer; the laws now run in both engines)

import { chromium, webkit } from 'playwright';

const urls = process.argv.slice(2);
if (!urls.length) {
    console.error('usage: node scripts/check-bench.mjs <url> [url…]');
    process.exit(2);
}

const SIZES = [
    { width: 1280, height: 700 },
    { width: 1440, height: 900 },
];
const PHONE = { width: 390, height: 844 }; // law 32
const FORBIDDEN_BG = [
    'rgb(247, 242, 232)', // Botanical cream
    'rgb(10, 15, 26)', 'rgb(17, 24, 39)', // the old dark canvas
];
const STATUS_HUES = (rgb) => {
    const m = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (!m) return false;
    const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const red = r > 170 && g < 90 && b < 90;
    const amber = r > 200 && g > 120 && g < 190 && b < 60;
    const green = g > 150 && r < 110 && b < 110;
    return red || amber || green;
};

// Per-bench fixtures for the laws that must name a preset or a control.
const BENCHES = {
    'delay-effects': {
        shapes: true,
        presets: { first: 'Rhythmic 1/8', second: 'Slapback', judge: 'Practice task' },
        judgeLands: { selector: '[aria-label="Tempo"]', attr: 'aria-valuenow', value: '120', says: 'sets 120 BPM' },
    },
    'dynamics-bench': {
        threshold: true,
        presets: { first: 'Vocal level', second: 'Limiter', judge: 'Task: vocal' },
        judgeLands: { selector: '[aria-label="Ratio"]', attr: 'aria-valuetext', value: '20:1', says: 'sets 20:1' },
        stages: { core: 'lane', alevel: 'graph', extension: 'machine' },
    },
    'edit-bench': {
        cut: true,
        presets: { first: 'Repair fade', second: 'Linear, long', judge: 'Task: a click' },
        judgeLands: { selector: '[aria-label="Cut"]', attr: 'aria-valuenow', value: '1000', says: 'sets the cut at 1.000 s' },
        stages: { core: 'join', alevel: 'drawing', extension: 'machine' },
    },
    'automation-lane': {
        lane: true,
        presets: { first: 'Sweep', second: 'Filter build', judge: 'Late step' },
        judgeLands: { selector: '[aria-label="Stage"] canvas', attr: 'data-verdict', value: 'placement', says: 'loads a common fault: the step landed off the barline (data-verdict = placement)' },
        stages: { core: 'lane', alevel: 'paper', extension: 'machine' },
    },
    'piano-roll': {
        roll: true,
        presets: { first: 'Hi-hat roll', second: 'Bend range', judge: 'Triplet trap' },
        // 'Wrong sounds' is held (lib/bench/held-papers.js, 2019 A-level C4 Q2(c))
        judgeLands: { selector: '[aria-label="Stage"] canvas', attr: 'data-verdict', value: 'triplets', says: 'loads the bass with bar 2 in triplets (data-verdict = triplets)' },
        stages: { core: 'roll', alevel: 'list', extension: 'wire' },
    },
    oscilloscope: {
        bracket: true,
        presets: { first: 'Read the period', second: 'Louder', judge: '200 Hz' },
        // '294 Hz, an octave up' is held (lib/bench/held-papers.js, 2019 A-level C4 Q4(c)(ii))
        judgeLands: { selector: '[aria-label="Stage"] canvas', attr: 'data-hz', value: '200', says: 'loads a 200 Hz sine (data-hz = 200)' },
        stages: { core: 'scope', alevel: 'paper', extension: 'digital' },
    },
    'synth-bench': {
        cutoffDot: true,
        presets: { first: 'Task: bass', second: 'Task: keys', judge: 'Judge: a bass' },
        judgeLands: { selector: '[aria-label="Attack"]', attr: 'aria-valuetext', value: '600 ms', says: 'loads a pad envelope on the bass: a 600 ms attack (Attack = 600 ms)' },
        stages: { core: 'scope', alevel: 'sections', extension: 'machine' },
    },
    'acoustics-bench': {
        notch: true,
        captions: { stations: ['Loudness', 'Masking', 'The Room'], two: 'The Room' },
        presets: { first: 'Task: two mics', second: 'Task: panels', judge: 'Judge: soundproofing' },
        judgeLands: { selector: '[aria-label="Stage"] canvas', attr: 'data-verdict', value: 'soundproofing', says: 'loads the soundproofing trap: bare walls with soundproofing asked for (data-verdict = soundproofing)' },
        stages: { core: 'ear', alevel: 'paper', extension: 'machine' },
    },
    'reverb-bench': {
        tailHandle: { preset: 'Hall' },
        presets: { first: 'Task: vocal', second: 'Task: gate', judge: 'Judge: swamped' },
        judgeLands: { selector: '[aria-label="Wet"]', attr: 'aria-valuetext', value: '70 %', says: 'loads the classic fault, a hall at 70 % wet (Wet = 70 %)' },
        stages: { core: 'tail', alevel: 'path', extension: 'machine' },
    },
    'balance-desk': {
        faders: { stem: 'Vocal', louder: 'down' },
        presets: { first: 'Drums too quiet', second: 'Synth over the vocal', judge: 'The reference' },
        judgeLands: { selector: '[aria-label="Vocal fader"]', attr: 'aria-valuenow', value: '9', says: 'lands the vocal fader at +9 dB, undoing the trim' },
        stages: { core: 'plan', alevel: 'spectrum', extension: 'ladder' },
    },
    'sequence-bench': {
        seqGrid: true,
        presets: { first: 'Hats and swing', second: 'Filter sweep', judge: 'Judge: straight' },
        judgeLands: { selector: '[aria-label="Swing"]', attr: 'aria-valuenow', value: '0', says: 'loads sixteenth hats hard quantised with Swing at 0, the tight side of the comparison (Swing = 0)' },
        stages: { core: 'steps', alevel: 'spectrum', extension: 'chain' },
    },
    'adc-explorer': {
        sampleBracket: true,
        presets: { first: 'Aliasing', second: '4-bit file', judge: 'Akai S900, 7.5k' },
        judgeLands: { selector: '[aria-label="Sample rate"]', attr: 'aria-valuetext', value: '7.5 kHz', says: 'loads the vintage sampler at its lowest rate (Sample rate = 7.5 kHz)' },
        stages: { core: 'samples', alevel: 'nyquist', extension: 'chain' },
    },
    'eq-bench': {
        curve: true,
        bells: { group: 'Bells', chip: '3', adds: 2, band: 'mid3' },
        presets: { first: 'Vocal clean-up', second: 'Telephone', judge: 'Too much' },
        judgeLands: { selector: '[aria-label="Gain"]', attr: 'aria-valuenow', value: '12', says: 'sets +12 dB' },
    },
};
const fixtureOf = (url) => BENCHES[new URL(url).pathname.split('/').filter(Boolean).pop()] || {};

let failures = 0;
const fail = (url, size, msg) => { failures += 1; console.log(`  ✗ ${size ? `${size.width}×${size.height} ` : ''}${msg}`); };
const ok = (msg) => console.log(`  ✓ ${msg}`);

const ENGINE = process.env.BENCH_ENGINE === 'webkit' ? webkit : chromium;
console.log(`engine: ${process.env.BENCH_ENGINE === 'webkit' ? 'webkit' : 'chromium'}`);
const browser = await ENGINE.launch();
// The cookie banner would otherwise sit over the bench and swallow clicks;
// essential-only consent is what a student who dismissed it has.
async function newPage(viewport, url) {
    const context = await browser.newContext({ viewport });
    const u = new URL(url);
    await context.addCookies([{ name: 'mts_consent', value: 'essential', domain: u.hostname, path: '/' }]);
    return context.newPage();
}
for (const url of urls) {
    console.log(`\n${url}`);
    const fx = fixtureOf(url);
    // 9. oscillators in the delivered scripts
    const page0 = await newPage(SIZES[1], url);
    const scripts = [];
    page0.on('response', async (res) => {
        const ct = res.headers()['content-type'] || '';
        if (ct.includes('javascript')) {
            try { scripts.push({ url: res.url(), body: await res.text() }); } catch { /* streamed */ }
        }
    });
    await page0.goto(url, { waitUntil: 'networkidle' });
    const declaresSynth = await page0.evaluate(() => document.querySelector('[data-bench-frame]')?.dataset.synthesis === 'true');
    const oscHits = scripts.filter((s) => /createOscillator\(/.test(s.body) && /bench|Bench/.test(s.url));
    if (oscHits.length && !declaresSynth) fail(url, null, `createOscillator found in ${oscHits.map((s) => s.url.split('/').pop()).join(', ')} and the bench does not declare synthesis`);
    else ok('no oscillators in the bench bundle');
    await page0.close();

    for (const size of SIZES) {
        const page = await newPage(size, url);
        const errors = [];
        page.on('pageerror', (e) => errors.push(String(e)));
        await page.goto(url, { waitUntil: 'networkidle' });
        await page.waitForSelector('[data-bench-frame]', { timeout: 15000 });
        await page.waitForTimeout(600);

        const m = await page.evaluate(() => {
            const de = document.documentElement;
            const console_ = document.querySelector('[aria-label="Controls"]');
            const frame = document.querySelector('[data-bench-frame]');
            const cs = (el) => (el ? getComputedStyle(el) : null);
            const stage = document.querySelector('[aria-label="Stage"]');
            const texts = [];
            const walker = document.createTreeWalker(frame, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) texts.push(walker.currentNode.nodeValue);
            const text = texts.join(' ');
            const fonts = {};
            for (const el of frame.querySelectorAll('p, span, label, button, h2, h3, dt, dd, td, th, b, small, summary, li, a')) {
                const f = getComputedStyle(el).fontFamily;
                fonts[f] = (fonts[f] || 0) + 1;
            }
            const bgs = new Set();
            for (const el of frame.querySelectorAll('*')) {
                const s = getComputedStyle(el);
                if (s.backgroundColor && s.backgroundColor !== 'rgba(0, 0, 0, 0)') bgs.add(s.backgroundColor);
                if (s.color) bgs.add(`color:${s.color}`);
            }
            return {
                scrollH: de.scrollHeight, innerH: innerHeight, scrollW: de.scrollWidth, innerW: innerWidth,
                consoleOverflow: console_ ? console_.scrollHeight - console_.clientHeight : null,
                siteHeader: Boolean(document.querySelector('body > div > header, main ~ header, header:not([data-bench-frame] header)')),
                siteFooter: Boolean(document.querySelector('footer')),
                stageBg: cs(stage)?.backgroundColor,
                frameBg: cs(frame)?.backgroundColor,
                text,
                fonts,
                colours: [...bgs],
                hasAudioCtx: Boolean(window.__benchAudioContextCreated),
            };
        });

        if (m.scrollH > m.innerH) fail(url, size, `page scrolls vertically (${m.scrollH} > ${m.innerH})`); else ok(`${size.width}×${size.height} no vertical scroll`);
        if (m.scrollW > m.innerW) fail(url, size, `page scrolls horizontally (${m.scrollW} > ${m.innerW})`);
        if (m.consoleOverflow > 0) fail(url, size, `console overflows by ${m.consoleOverflow}px`);
        if (m.siteHeader) fail(url, size, 'a site header sits above the bench');
        if (m.siteFooter) fail(url, size, 'a site footer sits below the bench');
        // The look Mike chose from Claude Design on 21 Aug 2026 (3A): the
        // stage is a dark navy panel on the white plate; the ground stays
        // the greige.
        if (m.stageBg !== 'rgb(23, 23, 43)') fail(url, size, `stage is not the dark panel (${m.stageBg})`);
        if (m.frameBg !== 'rgb(245, 244, 242)') fail(url, size, `ground is not the greige (${m.frameBg})`);
        for (const c of m.colours) {
            const v = c.replace(/^color:/, '');
            if (FORBIDDEN_BG.includes(v)) fail(url, size, `forbidden colour ${c}`);
            if (STATUS_HUES(v)) fail(url, size, `status colour in use: ${c}`);
        }
        if (/—/.test(m.text)) fail(url, size, 'em-dash in rendered text');
        if (/\butilise/i.test(m.text)) fail(url, size, '"utilise" in rendered text');
        const fontNames = Object.keys(m.fonts).join(' | ');
        if (!/Manrope/i.test(fontNames)) fail(url, size, `sentence face is not Manrope (${fontNames.slice(0, 120)})`);
        if (!/Playfair/i.test(fontNames)) fail(url, size, `title face is not Playfair Display (${fontNames.slice(0, 120)})`);
        if (/JetBrains|Mono\b|monospace/i.test(fontNames)) fail(url, size, `a coding font is present (${fontNames.slice(0, 120)})`);
        if (/Hanken|Inter\b|Geist/i.test(fontNames)) fail(url, size, `a retired face is present (${fontNames.slice(0, 120)})`);
        if (/Space Mono/i.test(fontNames)) fail(url, size, 'Space Mono is present');

        // 11. words stay inside their box: no console label paints under a
        //     neighbour (27 Aug 2026: LEVEL sat under its own slider)
        // 12. the start button's two lines share a left edge (27 Aug 2026)
        const t = await page.evaluate(() => {
            const out = { spill: [], begin: null };
            const console_ = document.querySelector('[aria-label="Controls"]');
            const walker = document.createTreeWalker(console_, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
                const node = walker.currentNode;
                if (!node.nodeValue.trim()) continue;
                const el = node.parentElement;
                const rg = document.createRange();
                rg.selectNodeContents(node);
                const tr = rg.getBoundingClientRect();
                const er = el.getBoundingClientRect();
                if (tr.width === 0) continue;
                if (tr.right > er.right + 1 || tr.left < er.left - 1) out.spill.push(`"${node.nodeValue.trim().slice(0, 24)}" ${Math.round(tr.width)}px in a ${Math.round(er.width)}px box`);
            }
            const begin = [...document.querySelectorAll('button')].find((b) => /Play the bench/.test(b.textContent));
            if (begin) {
                const span = begin.querySelector('span');
                const small = begin.querySelector('small');
                const title = [...span.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
                const rg = document.createRange();
                rg.selectNodeContents(title);
                out.begin = { title: Math.round(rg.getBoundingClientRect().left), small: Math.round(small.getBoundingClientRect().left) };
            }
            return out;
        });
        if (t.spill.length) fail(url, size, `label text paints outside its box: ${t.spill.join('; ')}`);
        else ok('every console label fits its box');
        if (t.begin && Math.abs(t.begin.title - t.begin.small) > 1) fail(url, size, `start button lines do not share a left edge (title ${t.begin.title}, line two ${t.begin.small})`);
        else if (t.begin) ok('start button lines share a left edge');

        // 6. drawer
        const handle = page.locator('[data-drawer-handle]').first();
        await handle.focus();
        await handle.click();
        await page.waitForTimeout(350);
        const openState = await page.evaluate(() => document.getElementById('bench-drawer')?.dataset.open);
        if (openState !== 'true') fail(url, size, 'drawer did not open from its handle');
        await page.keyboard.press('Escape');
        await page.waitForTimeout(350);
        const afterEsc = await page.evaluate(() => ({ open: document.getElementById('bench-drawer')?.dataset.open, focus: document.activeElement?.getAttribute('data-drawer-handle') }));
        if (afterEsc.open !== 'false') fail(url, size, 'Escape did not close the drawer');
        if (!afterEsc.focus) fail(url, size, 'focus did not return to the handle after closing');
        else ok('drawer opens, closes on Escape, returns focus');

        // 7. More never re-hides: the row it opens stays, the button goes
        const more = page.locator('[data-more]').first();
        if (await more.count()) {
            await more.click();
            await page.waitForTimeout(200);
            const after = await page.evaluate(() => ({ row: Boolean(document.querySelector('[data-more-row]')), btn: Boolean(document.querySelector('[data-more]')) }));
            if (!after.row) fail(url, size, 'More did not open its row');
            else if (after.btn) fail(url, size, 'More could be pressed again (it must not be able to close)');
            else ok('More stays open');
            const m2 = await page.evaluate(() => { const c = document.querySelector('[aria-label="Controls"]'); return { over: c.scrollHeight - c.clientHeight, scrollH: document.documentElement.scrollHeight, innerH: innerHeight }; });
            if (m2.over > 0) fail(url, size, `console overflows by ${m2.over}px with More open`);
            if (m2.scrollH > m2.innerH) fail(url, size, 'page scrolls with More open');
        }

        // 8. audio only after a gesture
        const ctxBefore = await page.evaluate(() => window.__benchAudioContexts || 0);
        const play = page.locator('button', { hasText: /Play the bench/ }).first();
        if (await play.count()) {
            await play.click();
            await page.waitForTimeout(800);
            const ctxAfter = await page.evaluate(() => window.__benchAudioContexts || 0);
            if (ctxBefore !== 0) fail(url, size, `an AudioContext existed before any gesture (${ctxBefore})`);
            if (ctxAfter < 1) fail(url, size, 'no AudioContext after Play');
            else ok('AudioContext only after Play');
            const stop = page.locator('[aria-label="Stop"]');
            if (!(await stop.count())) fail(url, size, 'transport did not switch to Stop after Play');
            // 10. the space bar stops and starts it (21 Aug walk, note 1)
            await page.mouse.click(5, 5);
            await page.keyboard.press('Space');
            await page.waitForTimeout(200);
            const stopped = await page.locator('[aria-label="Play"]').count();
            await page.keyboard.press('Space');
            await page.waitForTimeout(200);
            const restarted = await page.locator('[aria-label="Stop"]').count();
            if (!stopped || !restarted) fail(url, size, 'space bar does not stop and start the bench');
            else ok('space bar stops and starts');

            // 13. hits are bars, only the phrase is an envelope
            const stageCanvas = '[aria-label="Stage"] canvas';
            if (fx.shapes && await page.locator(stageCanvas).count()) {
                await page.waitForTimeout(300);
                const onDrums = await page.evaluate((sel) => document.querySelector(sel)?.dataset.shapes || '', stageCanvas);
                if (!/bars:[1-9]/.test(onDrums) || !/envelopes:0\b/.test(onDrums)) fail(url, size, `stage on the default source drew ${onDrums || 'nothing readable'} (every hit must be a bar)`);
                else ok(`stage draws hits as bars (${onDrums})`);
                const vocal = page.locator('[aria-label="Source"] button', { hasText: /^Vocal$/ });
                if (await vocal.count()) {
                    await vocal.click();
                    await page.waitForTimeout(600);
                    const onVocal = await page.evaluate((sel) => document.querySelector(sel)?.dataset.shapes || '', stageCanvas);
                    if (!/envelopes:[1-9]/.test(onVocal)) fail(url, size, `stage on the vocal drew ${onVocal || 'nothing readable'} (the phrase keeps its envelope)`);
                    else ok(`stage keeps the vocal's envelope (${onVocal})`);
                }
            }
        }

        // 14. three levels, three jobs (27 Aug 2026)
        const depthBtn = (label) => page.locator('[aria-label="What the bench does for you"] button', { hasText: new RegExp('^' + label + '$') });
        if (fx.presets && await depthBtn('Core').count()) {
            const sayText = () => page.evaluate(() => document.querySelector('[data-bench-frame] [data-depth]')?.textContent?.trim() || '');
            const preset = (name) => page.locator('[aria-label="Presets"] button', { hasText: name });
            await depthBtn('Core').click();
            const coreSays = await sayText();
            await depthBtn('A-level').click();
            const alevelSays = await sayText();
            await preset(fx.presets.first).click();
            await page.waitForTimeout(100);
            const alevelJudges = await sayText();
            await depthBtn('Extension').click();
            const extSays = await sayText();
            await preset(fx.presets.second).click();
            await page.waitForTimeout(100);
            const extOpens = await sayText();
            if (!/^Core:/.test(coreSays) || !/^A-level:/.test(alevelSays) || !/^Extension:/.test(extSays)) fail(url, size, `a level did not announce itself (core "${coreSays.slice(0, 30)}", a-level "${alevelSays.slice(0, 30)}", extension "${extSays.slice(0, 30)}")`);
            else ok('each level announces what it does');
            if (!/AO3/.test(alevelJudges) || !/AO4/.test(alevelJudges)) fail(url, size, `A-level does not judge with AO3 and AO4 tags: "${alevelJudges.slice(0, 80)}"`);
            else ok('A-level judges the setting and tags the mark');
            if (/AO[34]/.test(extOpens) || extOpens === alevelJudges || extOpens.length < 40) fail(url, size, `Extension is not its own sentence: "${extOpens.slice(0, 80)}"`);
            else ok('Extension opens the machine in its own words');
            if (await preset(fx.presets.judge).count()) {
                await preset(fx.presets.judge).click();
                await page.waitForTimeout(150);
                const landed = await page.evaluate(({ selector, attr }) => document.querySelector(selector)?.getAttribute(attr), fx.judgeLands);
                const judgeSays = await sayText();
                if (landed !== fx.judgeLands.value) fail(url, size, `the ${fx.presets.judge} preset did not land (${fx.judgeLands.selector} ${fx.judgeLands.attr} = ${landed}, wanted ${fx.judgeLands.value})`);
                else if (judgeSays === extOpens) fail(url, size, `the ${fx.presets.judge} preset did not change the line`);
                else ok(`the ${fx.presets.judge} preset ${fx.judgeLands.says}`);
            } else fail(url, size, `no ${fx.presets.judge} preset`);
            await depthBtn('A-level').click();
        }

        // 15. (EQ) the dot on the stage is the dial
        if (fx.curve) {
            const canvasSel = '[aria-label="Stage"] canvas';
            const readBand = () => page.evaluate((sel) => document.querySelector(sel)?.dataset.band || '', canvasSel);
            const dial = async (label) => page.evaluate((l) => { const d = document.querySelector(`[aria-label="${l}"]`); return { now: d?.getAttribute('aria-valuenow'), text: d?.getAttribute('aria-valuetext') }; }, label);
            await page.waitForTimeout(200);
            const before = await readBand();
            const [id, hzStr, gainStr] = before.split(':');
            const freq = await dial('Frequency');
            const gain = await dial('Gain');
            const hz = Number(hzStr);
            const hzText = hz >= 1000 ? `${(hz / 1000).toFixed(hz >= 10000 ? 0 : 1).replace(/\.0$/, '')} kHz` : `${hz} Hz`;
            if (!id || Number.isNaN(hz)) fail(url, size, `the stage does not report the chosen band (data-band="${before}")`);
            else if (freq.text !== hzText || gain.now !== gainStr) fail(url, size, `the stage's band (${before}) is not the console's (Frequency "${freq.text}", Gain ${gain.now})`);
            else ok(`the stage reports the chosen band and it matches the dials (${before})`);
            // drag the chosen dot to the right: the frequency must rise on both
            const box = await page.locator(canvasSel).boundingBox();
            const dot = await page.evaluate((sel) => {
                // the canvas keeps no DOM for its dots; find it by walking the pixels is
                // overkill, so the bench exposes the chosen dot's position too
                return document.querySelector(sel)?.dataset.dot || '';
            }, canvasSel);
            const [dx, dy] = dot.split(':').map(Number);
            if (box && dot) {
                await page.mouse.move(box.x + dx, box.y + dy);
                await page.mouse.down();
                await page.mouse.move(box.x + dx + 40, box.y + dy, { steps: 6 });
                await page.mouse.move(box.x + dx + 80, box.y + dy, { steps: 6 });
                await page.mouse.up();
                await page.waitForTimeout(200);
                const after = await readBand();
                const hzAfter = Number(after.split(':')[1]);
                const freqAfter = await dial('Frequency');
                if (!(hzAfter > hz)) fail(url, size, `dragging the dot right did not raise the frequency (${before} -> ${after})`);
                else if (freqAfter.now === freq.now) fail(url, size, 'dragging the dot did not move the Frequency dial');
                else ok(`dragging the dot moves the dial (${hz} Hz -> ${hzAfter} Hz)`);
            } else fail(url, size, 'the stage does not expose the chosen dot for the drag test');
        }

        // 17. (Dynamics) the gold line on the stage is the Threshold dial
        if (fx.threshold) {
            const canvasSel = '[aria-label="Stage"] canvas';
            const readT = () => page.evaluate((sel) => { const c = document.querySelector(sel); return { t: c?.dataset.threshold || '', handle: c?.dataset.handle || '' }; }, canvasSel);
            const dialT = () => page.evaluate(() => document.querySelector('[aria-label="Threshold"]')?.getAttribute('aria-valuenow'));
            await page.waitForTimeout(200);
            const before = await readT();
            const dial = await dialT();
            if (!before.t) fail(url, size, 'the stage does not report the threshold (data-threshold missing)');
            else if (Number(before.t) !== Number(dial)) fail(url, size, `the stage's threshold (${before.t}) is not the dial's (${dial})`);
            else ok(`the stage reports the threshold and it matches the dial (${before.t} dB)`);
            const box = await page.locator(canvasSel).boundingBox();
            const [hx, hy] = before.handle.split(':').map(Number);
            if (box && before.handle) {
                await page.mouse.move(box.x + hx, box.y + hy);
                await page.mouse.down();
                await page.mouse.move(box.x + hx, box.y + hy + 20, { steps: 6 });
                await page.mouse.move(box.x + hx, box.y + hy + 40, { steps: 6 });
                await page.mouse.up();
                await page.waitForTimeout(200);
                const after = await readT();
                const dialAfter = await dialT();
                if (!(Number(after.t) < Number(before.t))) fail(url, size, `dragging the line down did not lower the threshold (${before.t} -> ${after.t})`);
                else if (Number(dialAfter) !== Number(after.t)) fail(url, size, `the dial did not follow the line (${dialAfter} vs ${after.t})`);
                else ok(`dragging the line moves the dial (${before.t} dB -> ${after.t} dB)`);
            } else fail(url, size, 'the stage does not expose the threshold handle for the drag test');
            // 17b. the gain node really follows the drawn series: with the judge preset on and the
            // loop running, the node must dip well below unity at some point in a second
            const judgeBtn = fx.presets?.judge ? page.locator('[aria-label="Presets"] button', { hasText: fx.presets.judge }) : null;
            if (judgeBtn && await judgeBtn.count()) {
                await judgeBtn.click();
                const playBtn = page.locator('[aria-label="Play"], [aria-label="Stop"]').first();
                if ((await playBtn.getAttribute('aria-label')) === 'Play') await playBtn.click();
                await page.waitForTimeout(900);
                const samples = [];
                for (let i = 0; i < 16; i += 1) { samples.push(await page.evaluate(() => (window.__benchGainProbe ? window.__benchGainProbe() : null))); await page.waitForTimeout(90); }
                const seen = samples.filter((v) => typeof v === 'number');
                const lo = Math.min(...seen); const hi = Math.max(...seen);
                if (!seen.length) fail(url, size, 'no gain probe on the page (window.__benchGainProbe)');
                else if (!(lo < 0.5 && hi - lo > 0.1)) fail(url, size, `the gain node did not follow the series (gain stayed between ${lo.toFixed(2)} and ${hi.toFixed(2)})`);
                else ok(`the gain node follows the drawn series (gain ${lo.toFixed(2)} to ${hi.toFixed(2)} over a second)`);
            }
        }

        // 18. (Dynamics) three levels, three pictures: the stage says what it drew (data-stage)
        if (fx.stages && await depthBtn('Core').count()) {
            const canvasSel = '[aria-label="Stage"] canvas';
            const seen = {};
            for (const [id, name] of [['core', 'Core'], ['alevel', 'A-level'], ['extension', 'Extension']]) {
                await depthBtn(name).click();
                await page.waitForTimeout(150);
                seen[id] = await page.evaluate((sel) => document.querySelector(sel)?.dataset.stage || '', canvasSel);
            }
            const wrong = Object.entries(fx.stages).filter(([id, want]) => seen[id] !== want).map(([id, want]) => `${id}=${seen[id] || 'nothing'} (wanted ${want})`);
            if (wrong.length) fail(url, size, `a level did not draw its own stage: ${wrong.join(', ')}`);
            else ok(`each level draws its own stage (${Object.values(seen).join(', ')})`);
            await depthBtn('A-level').click();
        }

        // 19. (Edit) the cut line on the stage is the Cut dial
        if (fx.cut) {
            const canvasSel = '[aria-label="Stage"] canvas';
            const readC = () => page.evaluate((sel) => { const c = document.querySelector(sel); return { cut: c?.dataset.cut || '', handle: c?.dataset.handle || '' }; }, canvasSel);
            const dialC = () => page.evaluate(() => document.querySelector('[aria-label="Cut"]')?.getAttribute('aria-valuenow'));
            await page.waitForTimeout(200);
            const before = await readC();
            const dial = await dialC();
            if (!before.cut) fail(url, size, 'the stage does not report the cut (data-cut missing)');
            else if (Math.abs(Number(before.cut) - Number(dial)) > 0.01) fail(url, size, `the stage's cut (${before.cut}) is not the dial's (${dial})`);
            else ok(`the stage reports the cut and it matches the dial (${before.cut} ms)`);
            const box = await page.locator(canvasSel).boundingBox();
            const [hx, hy] = before.handle.split(':').map(Number);
            if (box && before.handle) {
                await page.mouse.move(box.x + hx, box.y + hy);
                await page.mouse.down();
                await page.mouse.move(box.x + hx + 20, box.y + hy, { steps: 6 });
                await page.mouse.move(box.x + hx + 40, box.y + hy, { steps: 6 });
                await page.mouse.up();
                await page.waitForTimeout(200);
                const after = await readC();
                const dialAfter = await dialC();
                if (!(Number(after.cut) > Number(before.cut))) fail(url, size, `dragging the join right did not move the cut later (${before.cut} -> ${after.cut})`);
                else if (Math.abs(Number(dialAfter) - Number(after.cut)) > 0.01) fail(url, size, `the dial did not follow the line (${dialAfter} vs ${after.cut})`);
                else ok(`dragging the join moves the dial (${before.cut} ms -> ${after.cut} ms)`);
            } else fail(url, size, 'the stage does not expose the join handle for the drag test');
        }

        // 20. (Balance) the block on the plan is the fader: the stage reports the
        // vocal's fader, and dragging its block up moves the strip's fader
        if (fx.faders) {
            const canvasSel = '[aria-label="Stage"] canvas';
            const faderSel = `[aria-label="${fx.faders.stem} fader"]`;
            const readF = () => page.evaluate((sel) => { const c = document.querySelector(sel); return { fader: c?.dataset.fader || '', handle: c?.dataset.handle || '', band: c?.dataset.band || '' }; }, canvasSel);
            const stripF = () => page.evaluate((sel) => document.querySelector(sel)?.getAttribute('aria-valuenow'), faderSel);
            await page.waitForTimeout(200);
            const before = await readF();
            const strip = await stripF();
            if (!before.fader) fail(url, size, 'the stage does not report the fader (data-fader missing)');
            else if (Math.abs(Number(before.fader) - Number(strip)) > 0.01) fail(url, size, `the stage's fader (${before.fader}) is not the strip's (${strip})`);
            else ok(`the stage reports the ${fx.faders.stem.toLowerCase()} fader and it matches the strip (${before.fader} dB)`);
            const box = await page.locator(canvasSel).boundingBox();
            const [hx, hy] = before.handle.split(':').map(Number);
            if (box && before.handle) {
                await page.mouse.move(box.x + hx, box.y + hy);
                await page.mouse.down();
                // louder is up on a fader-like stage, but down (nearer the listener) on the
                // Balance Desk's stereo picture seen from above (13 Dec 2026): fx.faders.louder
                const dir = fx.faders.louder === 'down' ? 1 : -1;
                await page.mouse.move(box.x + hx, box.y + hy + dir * 15, { steps: 6 });
                await page.mouse.move(box.x + hx, box.y + hy + dir * 30, { steps: 6 });
                await page.mouse.up();
                await page.waitForTimeout(200);
                const after = await readF();
                const stripAfter = await stripF();
                if (!(Number(after.fader) > Number(before.fader))) fail(url, size, `dragging the ${fx.faders.louder === 'down' ? 'dot nearer the listener' : 'block up'} did not raise the fader (${before.fader} -> ${after.fader})`);
                else if (Math.abs(Number(stripAfter) - Number(after.fader)) > 0.01) fail(url, size, `the strip did not follow the block (${stripAfter} vs ${after.fader})`);
                else ok(`dragging the block raises the fader and the strip follows (${before.fader} dB -> ${after.fader} dB)`);
            } else fail(url, size, 'the stage does not expose the block handle for the drag test');
            if (!before.band) fail(url, size, 'the stage does not report the line the mix sits on (data-band missing)');
        }

        // 21. (Automation) the point on the lane is the control: the stage
        // reports the handle point's value, and dragging it up raises it
        if (fx.lane) {
            const canvasSel = '[aria-label="Stage"] canvas';
            const readL = () => page.evaluate((sel) => { const c = document.querySelector(sel); return { point: c?.dataset.point || '', handle: c?.dataset.handle || '', lane: c?.dataset.lane || '', verdict: c?.dataset.verdict || '' }; }, canvasSel);
            await page.waitForTimeout(200);
            const before = await readL();
            if (!before.point) fail(url, size, 'the stage does not report the handle point (data-point missing)');
            else ok(`the stage reports the handle point (${before.point})`);
            const box = await page.locator(canvasSel).boundingBox();
            const [hx, hy] = before.handle.split(':').map(Number);
            if (box && before.handle) {
                await page.mouse.move(box.x + hx, box.y + hy);
                await page.mouse.down();
                await page.mouse.move(box.x + hx, box.y + hy - 15, { steps: 6 });
                await page.mouse.move(box.x + hx, box.y + hy - 30, { steps: 6 });
                await page.mouse.up();
                await page.waitForTimeout(200);
                const after = await readL();
                if (!(Number(after.point) > Number(before.point))) fail(url, size, `dragging the point up did not raise it (${before.point} -> ${after.point})`);
                else if (after.lane === before.lane) fail(url, size, 'the lane did not change with the point');
                else ok(`dragging the point raises it on the lane (${before.point} -> ${after.point})`);
            } else fail(url, size, 'the stage does not expose the point handle for the drag test');
            if (!before.verdict) fail(url, size, 'the stage does not report the scheme\'s verdict (data-verdict missing)');
        }

        // 22. (Piano Roll) the note on the roll is the control: the stage
        // reports the selected note's number and the console's Note readout
        // carries the same number; dragging the block up a row raises both
        if (fx.roll) {
            const canvasSel = '[aria-label="Stage"] canvas';
            const readN = () => page.evaluate((sel) => { const c = document.querySelector(sel); return { note: c?.dataset.note || '', handle: c?.dataset.handle || '', roll: c?.dataset.roll || '', verdict: c?.dataset.verdict || '', vel: c?.dataset.vel || '' }; }, canvasSel);
            const consoleN = () => page.evaluate(() => document.querySelector('[data-note-number]')?.getAttribute('data-note-number') || '');
            await page.waitForTimeout(200);
            const before = await readN();
            const cN = await consoleN();
            if (!before.note) fail(url, size, 'the stage does not report the selected note (data-note missing)');
            else if (before.note !== cN) fail(url, size, `the stage's note (${before.note}) is not the console's (${cN})`);
            else ok(`the stage reports the selected note and the console agrees (${before.note})`);
            const box = await page.locator(canvasSel).boundingBox();
            const [hx, hy] = before.handle.split(':').map(Number);
            if (box && before.handle) {
                await page.mouse.move(box.x + hx, box.y + hy);
                await page.mouse.down();
                await page.mouse.move(box.x + hx, box.y + hy - 14, { steps: 6 });
                await page.mouse.move(box.x + hx, box.y + hy - 28, { steps: 6 });
                await page.mouse.up();
                await page.waitForTimeout(200);
                const after = await readN();
                const cAfter = await consoleN();
                if (!(Number(after.note) > Number(before.note))) fail(url, size, `dragging the note up did not raise it (${before.note} -> ${after.note})`);
                else if (after.note !== cAfter) fail(url, size, `the console did not follow the note (${cAfter} vs ${after.note})`);
                else if (after.roll === before.roll) fail(url, size, 'the roll did not change with the note');
                else ok(`dragging the note up raises it on the roll and the console follows (${before.note} -> ${after.note})`);
            } else fail(url, size, 'the stage does not expose the note handle for the drag test');
            if (!before.verdict) fail(url, size, 'the stage does not report the paper\'s verdict (data-verdict missing)');
            // the velocity dial is the lane's bar: set the dial, the stage reports the value
            const velBefore = before.vel;
            await page.locator('[aria-label="Velocity"]').focus();
            await page.keyboard.press('End');
            await page.waitForTimeout(150);
            const velAfter = (await readN()).vel;
            if (velAfter !== '127') fail(url, size, `the Velocity dial at End did not land the note at 127 on the stage (${velBefore} -> ${velAfter})`);
            else ok('the Velocity dial writes the note\'s velocity the stage draws');
        }

        // 23. (Oscilloscope) the bracket on the screen is the control: the stage
        // reports one cycle's period and the console's readout carries the same
        // number; dragging the bracket's end to the right stretches the wave, so
        // the period grows and the frequency falls on both
        if (fx.bracket) {
            const canvasSel = '[aria-label="Stage"] canvas';
            const readB = () => page.evaluate((sel) => { const c = document.querySelector(sel); return { period: c?.dataset.period || '', hz: c?.dataset.hz || '', handle: c?.dataset.handle || '', verdict: c?.dataset.verdict || '' }; }, canvasSel);
            const consoleB = () => page.evaluate(() => ({ period: document.querySelector('[data-period-ms]')?.getAttribute('data-period-ms') || '', hz: document.querySelector('[data-hz]')?.getAttribute('data-hz') || '' }));
            await page.waitForTimeout(400);
            const before = await readB();
            const cB = await consoleB();
            if (!before.period) fail(url, size, 'the stage does not report the period (data-period missing)');
            else if (before.period !== cB.period || before.hz !== cB.hz) fail(url, size, `the stage's reading (${before.period} ms, ${before.hz} Hz) is not the console's (${cB.period} ms, ${cB.hz} Hz)`);
            else ok(`the stage reports one cycle and the console agrees (${before.period} ms, ${before.hz} Hz)`);
            const box = await page.locator(canvasSel).boundingBox();
            const [hx, hy] = before.handle.split(':').map(Number);
            if (box && before.handle) {
                await page.mouse.move(box.x + hx, box.y + hy);
                await page.mouse.down();
                await page.mouse.move(box.x + hx + 30, box.y + hy, { steps: 6 });
                await page.mouse.move(box.x + hx + 60, box.y + hy, { steps: 6 });
                await page.mouse.up();
                await page.waitForTimeout(250);
                const after = await readB();
                const cA = await consoleB();
                if (!(Number(after.period) > Number(before.period))) fail(url, size, `dragging the bracket right did not stretch the period (${before.period} -> ${after.period})`);
                else if (!(Number(after.hz) < Number(before.hz))) fail(url, size, `the frequency did not fall with the stretch (${before.hz} -> ${after.hz})`);
                else if (after.period !== cA.period) fail(url, size, `the console did not follow the bracket (${cA.period} vs ${after.period})`);
                else ok(`dragging the bracket stretches the wave and the console follows (${before.period} -> ${after.period} ms, ${before.hz} -> ${after.hz} Hz)`);
            } else fail(url, size, 'the stage does not expose the bracket handle for the drag test (is the bench playing?)');
            if (!before.verdict) fail(url, size, 'the stage does not report the paper\'s verdict (data-verdict missing)');
        }

        // 25. (Synth) the dot on the harmonics screen is the Cutoff dial, and the
        // keys on the stage play the voice (1 Sep 2026)
        if (fx.cutoffDot) {
            const canvasSel = '[aria-label="Stage"] canvas';
            await depthBtn('Core').click();
            await page.waitForTimeout(300);
            const readS = () => page.evaluate((sel) => { const c = document.querySelector(sel); return { cutoff: c?.dataset.cutoff || '', handle: c?.dataset.handle || '', key: c?.dataset.key || '', note: c?.dataset.note || '', verdict: c?.dataset.verdict || '' }; }, canvasSel);
            const consoleC = () => page.evaluate(() => document.querySelector('[aria-label="Controls"] [data-cutoff]')?.getAttribute('data-cutoff') || '');
            const before = await readS();
            const cB = await consoleC();
            if (!before.cutoff) fail(url, size, 'the stage does not report the cutoff (data-cutoff missing)');
            else if (before.cutoff !== cB) fail(url, size, `the stage's cutoff (${before.cutoff}) is not the console's (${cB})`);
            else ok(`the stage reports the cutoff and the console agrees (${before.cutoff} Hz)`);
            const box = await page.locator(canvasSel).boundingBox();
            const [hx, hy] = before.handle.split(':').map(Number);
            if (box && before.handle) {
                await page.mouse.move(box.x + hx, box.y + hy);
                await page.mouse.down();
                await page.mouse.move(box.x + hx + 30, box.y + hy, { steps: 6 });
                await page.mouse.move(box.x + hx + 60, box.y + hy, { steps: 6 });
                await page.mouse.up();
                await page.waitForTimeout(250);
                const after = await readS();
                const cA = await consoleC();
                if (!(Number(after.cutoff) > Number(before.cutoff))) fail(url, size, `dragging the dot right did not raise the cutoff (${before.cutoff} -> ${after.cutoff})`);
                else if (after.cutoff !== cA) fail(url, size, `the console did not follow the dot (${cA} vs ${after.cutoff})`);
                else ok(`dragging the dot raises the cutoff and the console follows (${before.cutoff} -> ${after.cutoff} Hz)`);
            } else fail(url, size, 'the stage does not expose the cutoff dot for the drag test');
            const [kx, ky] = before.key.split(':').map(Number);
            if (box && before.key) {
                await page.mouse.move(box.x + kx, box.y + ky);
                await page.mouse.down();
                await page.waitForTimeout(250);
                const down = await readS();
                await page.mouse.up();
                await page.waitForTimeout(400);
                if (!down.note) fail(url, size, 'pressing the C key on the stage did not make the stage report a note (data-note empty)');
                else ok(`the keys on the stage play the voice (note ${down.note} while pressed)`);
            } else fail(url, size, 'the stage does not expose its C key for the press test');
            if (!before.verdict) fail(url, size, 'the stage does not report the paper\'s verdict (data-verdict missing)');
            await depthBtn('A-level').click();
        }

        // 30. (Sequence bench) the grid is the sequencer and the gold curve is the
        // Cutoff dial; the console's keys play the voice (16 Sep 2026)
        if (fx.seqGrid) {
            const canvasSel = '[aria-label="Stage"] canvas';
            const presetBtn = (name) => page.locator('[aria-label="Presets"] button', { hasText: name });
            await presetBtn(fx.presets.first).click(); // no sweep running, so the cutoff holds still
            await depthBtn('A-level').click();
            await page.waitForTimeout(350);
            const readS = () => page.evaluate((sel) => { const c = document.querySelector(sel); return { cutoff: c?.dataset.cutoff || '', handle: c?.dataset.handle || '', cell: c?.dataset.cell || '', lit: Number(c?.dataset.lit || 0), pattern: c?.dataset.pattern || '', note: c?.dataset.note || '', verdict: c?.dataset.verdict || '', stage: c?.dataset.stage || '' }; }, canvasSel);
            const consoleC = () => page.evaluate(() => document.querySelector('[aria-label="Controls"] [data-cutoff]')?.getAttribute('data-cutoff') || '');
            const before = await readS();
            const cB = await consoleC();
            if (!before.cutoff) fail(url, size, 'the stage does not report the cutoff (data-cutoff missing)');
            else if (before.cutoff !== cB) fail(url, size, `the stage's cutoff (${before.cutoff}) is not the console's (${cB})`);
            else ok(`the stage reports the cutoff and the console agrees (${before.cutoff} Hz)`);
            const box = await page.locator(canvasSel).boundingBox();
            const [hx, hy] = before.handle.split(':').map(Number);
            if (box && before.handle) {
                await page.mouse.move(box.x + hx, box.y + hy);
                await page.mouse.down();
                await page.mouse.move(box.x + hx + 30, box.y + hy, { steps: 6 });
                await page.mouse.move(box.x + hx + 60, box.y + hy, { steps: 6 });
                await page.mouse.up();
                await page.waitForTimeout(250);
                const after = await readS();
                const cA = await consoleC();
                if (!(Number(after.cutoff) > Number(before.cutoff))) fail(url, size, `dragging the curve right did not raise the cutoff (${before.cutoff} -> ${after.cutoff})`);
                else if (after.cutoff !== cA) fail(url, size, `the console did not follow the curve (${cA} vs ${after.cutoff})`);
                else ok(`dragging the gold curve raises the cutoff and the console follows (${before.cutoff} -> ${after.cutoff} Hz)`);
            } else fail(url, size, 'the stage does not expose the cutoff handle for the drag test');
            const b2 = await readS();
            const [cx, cy] = b2.cell.split(':').map(Number);
            if (box && b2.cell) {
                await page.mouse.click(box.x + cx, box.y + cy);
                await page.waitForTimeout(250);
                const a2 = await readS();
                if (a2.lit !== b2.lit + 1 || a2.pattern === b2.pattern) fail(url, size, `clicking a dark Snare step did not light it (lit ${b2.lit} -> ${a2.lit})`);
                else ok(`clicking a dark step lights it (${b2.lit} -> ${a2.lit} lit)`);
            } else fail(url, size, 'the stage does not expose a dark Snare step for the click test');
            const keyC = page.locator('[aria-label="Controls"] [data-key="48"]');
            const kb = await keyC.boundingBox();
            if (kb) {
                await page.mouse.move(kb.x + kb.width / 2, kb.y + kb.height - 6);
                await page.mouse.down();
                await page.waitForTimeout(250);
                const down = await readS();
                await page.mouse.up();
                await page.waitForTimeout(300);
                if (down.note !== '48') fail(url, size, `pressing the C2 key did not make the stage report note 48 (data-note "${down.note}")`);
                else ok('the console\'s keys play the voice (note 48 while pressed)');
            } else fail(url, size, 'the console has no C2 key for the press test');
            if (!b2.verdict) fail(url, size, 'the stage does not report the paper\'s verdict (data-verdict missing)');
            if (b2.stage !== 'spectrum') fail(url, size, `the stage at A-level did not report data-stage=spectrum (${b2.stage})`);
        }

        // 26. (Reverb) the tail's end on the stage is the Reverb time dial: the
        // canvas reports the reverb time and the pre-delay, both equal the
        // console's readouts, and dragging the end to the right lengthens both
        // (2 Sep 2026, the same law the EQ dot and the Synth cutoff carry)
        if (fx.tailHandle) {
            const canvasSel = '[aria-label="Stage"] canvas';
            await depthBtn('Core').click();
            await page.waitForTimeout(200);
            if (fx.tailHandle.preset) {
                const p0 = page.locator('[aria-label="Presets"] button', { hasText: fx.tailHandle.preset });
                if (await p0.count()) await p0.first().click();
            }
            await page.waitForTimeout(350);
            const readT = () => page.evaluate((sel) => { const c = document.querySelector(sel); return { rt: c?.dataset.rt60 || '', pre: c?.dataset.predelay || '', handle: c?.dataset.handle || '', pre_h: c?.dataset.prehandle || '', verdict: c?.dataset.verdict || '' }; }, canvasSel);
            const consoleT = () => page.evaluate(() => ({
                rt: document.querySelector('[aria-label="Controls"] [data-rt60]')?.getAttribute('data-rt60') || '',
                pre: document.querySelector('[aria-label="Controls"] [data-predelay]')?.getAttribute('data-predelay') || '',
            }));
            const before = await readT();
            const cB = await consoleT();
            if (!before.rt) fail(url, size, 'the stage does not report the reverb time (data-rt60 missing)');
            else if (Number(before.rt) !== Number(cB.rt)) fail(url, size, `the stage's reverb time (${before.rt}) is not the console's (${cB.rt})`);
            else if (Number(before.pre) !== Number(cB.pre)) fail(url, size, `the stage's pre-delay (${before.pre}) is not the console's (${cB.pre})`);
            else ok(`the stage reports the tail and the console agrees (${before.rt} s, ${before.pre} ms)`);
            const box = await page.locator(canvasSel).boundingBox();
            const [hx, hy] = before.handle.split(':').map(Number);
            if (box && before.handle) {
                await page.mouse.move(box.x + hx, box.y + hy);
                await page.mouse.down();
                await page.mouse.move(box.x + hx + 30, box.y + hy, { steps: 6 });
                await page.mouse.move(box.x + hx + 60, box.y + hy, { steps: 6 });
                await page.mouse.up();
                await page.waitForTimeout(300);
                const after = await readT();
                const cA = await consoleT();
                if (!(Number(after.rt) > Number(before.rt))) fail(url, size, `dragging the tail's end right did not lengthen the reverb time (${before.rt} -> ${after.rt})`);
                else if (Number(after.rt) !== Number(cA.rt)) fail(url, size, `the dial did not follow the tail (${cA.rt} vs ${after.rt})`);
                else ok(`dragging the tail's end lengthens the reverb time and the dial follows (${before.rt} -> ${after.rt} s)`);
            } else fail(url, size, 'the stage does not expose the tail\'s end handle for the drag test');
            if (!before.pre_h) fail(url, size, 'the stage does not expose the pre-delay handle (data-prehandle missing)');
            if (!before.verdict) fail(url, size, 'the stage does not report the paper\'s verdict (data-verdict missing)');
            await depthBtn('A-level').click();
        }

        // 28. (Acoustics) the first notch's marker on the comb is the Delay dial:
        // the canvas reports the notch and the reverb time, both match the console,
        // and dragging the marker right raises the notch and shortens the delay
        if (fx.notch) {
            const canvasSel = '[aria-label="Stage"] canvas';
            await depthBtn('Core').click();
            await page.waitForTimeout(200);
            const room = page.locator('[aria-label="Station"] button', { hasText: /^The Room$/ });
            if (await room.count()) { await room.first().click(); await page.waitForTimeout(350); }
            const readA = () => page.evaluate((sel) => { const c = document.querySelector(sel); return { notch: c?.dataset.notchHz || '', rt: c?.dataset.rt60 || '', station: c?.dataset.station || '', handle: c?.dataset.handle || '', tail: c?.dataset.tailhandle || '', verdict: c?.dataset.verdict || '' }; }, canvasSel);
            const consoleA = () => page.evaluate(() => ({
                notch: document.querySelector('[aria-label="Controls"] [data-notch-hz]')?.getAttribute('data-notch-hz') || '',
                rt: document.querySelector('[aria-label="Controls"] [data-rt60]')?.getAttribute('data-rt60') || '',
            }));
            const before = await readA();
            const cB = await consoleA();
            if (before.station !== 'room') fail(url, size, `the stage is not on the room station (data-station = ${before.station || 'nothing'})`);
            if (!before.notch) fail(url, size, 'the stage does not report the first notch (data-notch-hz missing)');
            else if (Number(before.notch) !== Number(cB.notch)) fail(url, size, `the stage's first notch (${before.notch}) is not the console's (${cB.notch})`);
            else if (Number(before.rt) !== Number(cB.rt)) fail(url, size, `the stage's reverb time (${before.rt}) is not the console's (${cB.rt})`);
            else ok(`the stage reports the room and the console agrees (${before.notch} Hz, ${before.rt} s)`);
            const box = await page.locator(canvasSel).boundingBox();
            const [hx, hy] = before.handle.split(':').map(Number);
            const dialDelay = () => page.evaluate(() => document.querySelector('[aria-label="Delay"]')?.getAttribute('aria-valuenow'));
            const delayBefore = await dialDelay();
            if (box && before.handle) {
                await page.mouse.move(box.x + hx, box.y + hy);
                await page.mouse.down();
                await page.mouse.move(box.x + hx + 40, box.y + hy, { steps: 6 });
                await page.mouse.move(box.x + hx + 80, box.y + hy, { steps: 6 });
                await page.mouse.up();
                await page.waitForTimeout(300);
                const after = await readA();
                const cA = await consoleA();
                const delayAfter = await dialDelay();
                if (!(Number(after.notch) > Number(before.notch))) fail(url, size, `dragging the notch right did not raise its frequency (${before.notch} -> ${after.notch})`);
                else if (!(Number(delayAfter) < Number(delayBefore))) fail(url, size, `the Delay dial did not shorten with the notch (${delayBefore} -> ${delayAfter} ms)`);
                else if (Number(after.notch) !== Number(cA.notch)) fail(url, size, `the console did not follow the notch (${cA.notch} vs ${after.notch})`);
                else ok(`dragging the notch raises it and the Delay dial follows (${before.notch} Hz -> ${after.notch} Hz, ${delayBefore} ms -> ${delayAfter} ms)`);
            } else fail(url, size, 'the stage does not expose the notch marker for the drag test');
            if (!before.tail) fail(url, size, 'the stage does not expose the tail\'s end handle (data-tailhandle missing)');
            if (!before.verdict) fail(url, size, 'the stage does not report the paper\'s verdict (data-verdict missing)');
            await depthBtn('A-level').click();
        }

        // 29. (Acoustics) the picture names itself (Mike, 12 Sep 2026: "the
        // visuals, as far as the graphs are concerned, I don't really follow
        // what that is"). Every station at every level carries a title and a
        // one-line caption drawn above the picture.
        if (fx.captions) {
            const canvasSel = '[aria-label="Stage"] canvas';
            const readCap = () => page.evaluate((sel) => { const c = document.querySelector(sel); return { title: c?.dataset.title || '', caption: c?.dataset.caption || '' }; }, canvasSel);
            let named = 0;
            for (const st of fx.captions.stations) {
                const chip = page.locator('[aria-label="Station"] button', { hasText: new RegExp(`^${st}$`) }).first();
                if (!(await chip.count())) { fail(url, size, `no "${st}" station chip`); continue; }
                await chip.click();
                await page.waitForTimeout(250);
                for (const lv of ['Core', 'A-level', 'Extension']) {
                    await depthBtn(lv).click();
                    await page.waitForTimeout(250);
                    const c = await readCap();
                    const want = st === fx.captions.two && lv === 'Core' ? 2 : 1;
                    const titles = c.title ? c.title.split(' / ') : [];
                    const captions = c.caption ? c.caption.split(' / ') : [];
                    if (!titles.length || titles.some((t) => !t.trim())) fail(url, size, `${st} at ${lv} draws no title (data-title = "${c.title}")`);
                    else if (!captions.length || captions.some((t) => !t.trim())) fail(url, size, `${st} at ${lv} draws no caption (data-caption = "${c.caption}")`);
                    else if (titles.length !== want || captions.length !== want) fail(url, size, `${st} at ${lv} names ${titles.length} picture(s), expected ${want}`);
                    else named += 1;
                }
            }
            if (named === fx.captions.stations.length * 3) ok(`every picture names itself: ${named} title and caption pairs across ${fx.captions.stations.length} stations and three levels`);
            await depthBtn('A-level').click();
        }

        // 16. (EQ) asking for three bells puts two more dots on the stage, and the dials go to the newest
        if (fx.bells) {
            const canvasSel = '[aria-label="Stage"] canvas';
            const readDots = () => page.evaluate((sel) => { const c = document.querySelector(sel); return { dots: Number(c?.dataset.dots || 0), band: c?.dataset.band || '' }; }, canvasSel);
            const chip = page.locator(`[role="group"][aria-label="${fx.bells.group}"] button`, { hasText: fx.bells.chip }).first();
            if (!(await chip.count())) fail(url, size, `no "${fx.bells.chip}" chip in the ${fx.bells.group} group`);
            else {
                const before = await readDots();
                await chip.click();
                await page.waitForTimeout(250);
                const after = await readDots();
                if (after.dots !== before.dots + fx.bells.adds) fail(url, size, `${fx.bells.chip} bells drew ${after.dots} dots, expected ${before.dots + fx.bells.adds}`);
                else if (!after.band.startsWith(`${fx.bells.band}:`)) fail(url, size, `the dials did not go to the newest bell (data-band="${after.band}")`);
                else ok(`${fx.bells.chip} bells: ${before.dots} dots became ${after.dots}, dials on ${fx.bells.band}`);
            }
        }

        // 31. (ADC Explorer) the sample bracket on the stage is the Sample rate dial
        if (fx.sampleBracket) {
            const canvasSel = '[aria-label="Stage"] canvas';
            const readR = () => page.evaluate((sel) => { const c = document.querySelector(sel); return { rate: c?.dataset.rate || '', handle: c?.dataset.handle || '' }; }, canvasSel);
            const dialR = () => page.evaluate(() => (document.querySelector('[aria-label="Sample rate"]')?.getAttribute('aria-valuetext') || '').replace(/ kHz$/, ''));
            await page.waitForTimeout(200);
            const before = await readR();
            const dial = await dialR();
            if (!before.rate) fail(url, size, 'the stage does not report the sample rate (data-rate missing)');
            else if (before.rate !== dial) fail(url, size, `the stage's rate (${before.rate}) is not the dial's (${dial})`);
            else ok(`the stage reports the sample rate and it matches the dial (${before.rate} kHz)`);
            const box = await page.locator(canvasSel).boundingBox();
            const [hx, hy] = before.handle.split(':').map(Number);
            if (box && before.handle) {
                await page.mouse.move(box.x + hx, box.y + hy);
                await page.mouse.down();
                await page.mouse.move(box.x + hx + 15, box.y + hy, { steps: 6 });
                await page.mouse.move(box.x + hx + 30, box.y + hy, { steps: 6 });
                await page.mouse.up();
                await page.waitForTimeout(200);
                const after = await readR();
                const dialAfter = await dialR();
                if (!(Number(after.rate) < Number(before.rate))) fail(url, size, `dragging the bracket's end right did not lower the rate (${before.rate} -> ${after.rate})`);
                else if (dialAfter !== after.rate) fail(url, size, `the dial did not follow the bracket (${dialAfter} vs ${after.rate})`);
                else ok(`dragging the bracket moves the dial (${before.rate} kHz -> ${after.rate} kHz)`);
            } else fail(url, size, 'the stage does not expose the sample bracket for the drag test');
        }

        // 24. the stage note holds still and reads whole (30 Aug 2026, Mike:
        // "the top wording is moving slightly"): the live readout's slot is
        // reserved at its widest, so the prose beside it never moves while
        // the bench plays, and at every level the prose fits the line
        {
            if (!(await page.locator('[aria-label="Stop"]').count())) { await page.keyboard.press('Space'); await page.waitForTimeout(300); }
            const levels = (await depthBtn('Core').count()) ? ['Core', 'A-level', 'Extension'] : [null];
            const readNote = () => page.evaluate(() => {
                const note = document.querySelector('[aria-label="Stage"] [class*="stageNote"]');
                const prose = note ? [...note.children].find((c) => c.tagName === 'SPAN') : null;
                return prose ? { left: Math.round(prose.getBoundingClientRect().left * 10) / 10, over: prose.scrollWidth - prose.clientWidth, text: prose.textContent.trim() } : null;
            });
            for (const lv of levels) {
                if (lv) { await depthBtn(lv).click(); await page.waitForTimeout(250); }
                const lefts = new Set(); let over = 0; let seen = false; let text = '';
                for (let i = 0; i < 6; i += 1) {
                    const r = await readNote();
                    if (r) { seen = true; lefts.add(r.left); over = Math.max(over, r.over); text = r.text; }
                    await page.waitForTimeout(220);
                }
                const name = lv ? lv.toLowerCase() : 'the stage';
                if (!seen) { fail(url, size, 'no stage note to read'); break; }
                // 12 Sep 2026: an orientation sentence keyed by the stage's name
                // rather than the level's came out blank at Core, and the law
                // read an empty box as a still one.
                if (!text) fail(url, size, `the stage note has no orientation sentence at ${name}`);
                else if (lefts.size > 1) fail(url, size, `the stage note moves while the bench plays at ${name} (left edge at ${[...lefts].join(', ')})`);
                else if (over > 0) fail(url, size, `the stage note is clipped at ${name} by ${over} px`);
                else ok(`the stage note holds still and reads whole at ${name}`);
            }
            if (levels[0]) await depthBtn('A-level').click();
        }

        if (errors.length) fail(url, size, `page errors: ${errors.join(' | ').slice(0, 200)}`);
        await page.close();
    }

    // 32. the drawing leaves the caption clear on a phone (27 Dec 2026: eight
    // benches printed their own labels through it). The caption is its own
    // element, so the canvas is read alone, inside the caption's box: a label
    // or a line is bright ink, the faint grid (up to a quarter white) is not.
    {
        const page = await newPage(PHONE, url);
        await page.goto(url, { waitUntil: 'networkidle' });
        await page.waitForSelector('[aria-label="Stage"] canvas', { timeout: 15000 });
        const play = page.locator('button', { hasText: /Play the bench/ }).first();
        if (await play.count()) { await play.click(); await page.waitForTimeout(800); }
        const depthBtn = (label) => page.locator('[aria-label="What the bench does for you"] button', { hasText: new RegExp('^' + label + '$') });
        const levels = (await depthBtn('Core').count()) ? ['Core', 'A-level', 'Extension'] : [null];
        const readClear = () => page.evaluate(() => {
            const stage = document.querySelector('[aria-label="Stage"]');
            const canvas = stage.querySelector('canvas');
            const note = stage.querySelector('[class*="stageNote"]');
            if (!note) return null;
            const n = note.getBoundingClientRect(); const c = canvas.getBoundingClientRect();
            const k = canvas.width / c.width;
            const { data } = canvas.getContext('2d').getImageData(Math.round((n.left - c.left) * k), Math.round((n.top - c.top) * k), Math.round(n.width * k), Math.round(n.height * k));
            let ink = 0;
            for (let i = 0; i < data.length; i += 4) if ((0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) * (data[i + 3] / 255) > 77) ink += 1;
            const over = [...stage.children].filter((el) => {
                if (el === canvas || el === note || /begin|tip/i.test(el.className)) return false;
                const r = el.getBoundingClientRect();
                return r.width > 0 && r.height > 0 && r.left < n.right && r.right > n.left && r.top < n.bottom && r.bottom > n.top;
            }).map((el) => el.textContent.trim().slice(0, 24));
            return { ink: Math.round(ink / (k * k)), over, height: Math.round(n.height) };
        });
        for (const lv of levels) {
            if (lv) await depthBtn(lv).click();
            await page.waitForTimeout(900);
            const name = lv ? lv.toLowerCase() : 'the stage';
            let ink = 0; let height = 0; const over = new Set();
            for (let i = 0; i < 5; i += 1) {
                const r = await readClear();
                if (!r) { ink = -1; break; }
                ink = Math.max(ink, r.ink); height = r.height; r.over.forEach((o) => over.add(o));
                await page.waitForTimeout(200);
            }
            if (ink < 0) { fail(url, PHONE, 'no stage note to read'); break; }
            if (ink > 12) fail(url, PHONE, `the drawing runs under the caption at ${name} (${ink} bright px inside its ${height} px)`);
            else if (over.size) fail(url, PHONE, `an overlay sits on the caption at ${name}: ${[...over].join('; ')}`);
            else ok(`on a phone the drawing leaves the caption clear at ${name}`);
        }
        await page.close();
    }
}
await browser.close();

console.log(failures ? `\n${failures} failure(s)` : '\nall clear');
process.exit(failures ? 1 : 0);
