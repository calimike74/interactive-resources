import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// The one top bar on every Music Tech Studio site (Mike, 22 Dec 2026: "We need to have a universal way
// of looking at this"). The bar is built once, in the shared kit: mts-bar.json ({ html, css, js }),
// mts-bar.css and mts-bar.js. This site keeps copies: lib/mts-bar.json (the HTML that
// components/StudioHomeBar.jsx and scripts/explore-pack/build.py put on the page), public/mts-bar.css
// and public/mts-bar.js (served to the page). These tests fail when a copy drifts or a page's bar is
// not the kit's. Never edit a copy: change the kit, run `node build-bar.mjs` there, copy the three files.
// The kit is Professional (AI)/mts-shared-step3 for now and mts-shared at go-live.

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(repo, f), 'utf8');
const kit = JSON.parse(read('lib/mts-bar.json'));

// The kit folder, when this checkout sits inside the vault (a worktree is one level deeper).
function kitDir() {
    let d = repo;
    for (let i = 0; i < 4; i++) {
        d = dirname(d);
        for (const name of ['mts-shared-step3', 'mts-shared']) {
            if (existsSync(join(d, name, 'mts-bar.json'))) return join(d, name);
        }
    }
    return null;
}

test('the three bar copies agree with each other', () => {
    assert.deepEqual(Object.keys(kit).sort(), ['css', 'html', 'js']);
    assert.equal(read('public/mts-bar.css'), kit.css, 'public/mts-bar.css differs from the css in lib/mts-bar.json');
    assert.equal(read('public/mts-bar.js'), kit.js, 'public/mts-bar.js differs from the js in lib/mts-bar.json');
});

test('the bar copies match the kit, where the vault is to hand', (t) => {
    const dir = kitDir();
    if (!dir) return t.skip('the kit (mts-shared-step3 or mts-shared) not found beside this checkout');
    for (const [copy, file] of [['lib/mts-bar.json', 'mts-bar.json'], ['public/mts-bar.css', 'mts-bar.css'], ['public/mts-bar.js', 'mts-bar.js']]) {
        assert.equal(read(copy), readFileSync(join(dir, file), 'utf8'), `${copy} differs from ${file} in ${dir}`);
    }
});

test('the hub bar is the kit bar, with nothing of its own', () => {
    const bar = read('components/StudioHomeBar.jsx');
    const code = bar.replace(/^\s*\/\/.*$/gm, '');
    assert.ok(code.includes("from '@/lib/mts-bar.json'"));
    assert.ok(code.includes("import '../public/mts-bar.css'"));
    assert.ok(code.includes('src="/mts-bar.js"'));
    assert.ok(code.includes("replace('{{HERE}}', 'explore')"));
    assert.ok(!/musictechstudio\.co\.uk/.test(code), 'a hand-typed address in StudioHomeBar');
    assert.ok(!/<nav|<style|document\.cookie/.test(code), 'StudioHomeBar draws, styles or swaps a bar of its own');
});

// The Explore pages are static files (scripts/explore-pack/build.py), so their bar is in their own HTML.
test('every Explore page carries the kit bar whole, marked Explore, with its stylesheet, script and Public Sans 400 to 700', () => {
    const dir = join(repo, 'public/explore');
    const slugs = readdirSync(dir).filter((d) => existsSync(join(dir, d, 'index.html')));
    assert.ok(slugs.length > 20);
    const want = kit.html.replace('{{HERE}}', 'explore') + '\n<script src="/mts-bar.js"></script>';
    for (const slug of slugs) {
        const html = readFileSync(join(dir, slug, 'index.html'), 'utf8');
        assert.ok(html.includes(want), slug + ': the bar is not the kit bar');
        assert.equal(html.split('<nav class="nav" aria-label="Main">').length, 2, slug + ': one top bar');
        assert.ok(html.includes('<link rel="stylesheet" href="/mts-bar.css">'), slug + ': no bar stylesheet');
        assert.ok(/family=Public\+Sans:wght@[\d;]*400;500;600;700/.test(html), slug + ': Public Sans 400, 500, 600, 700');
        // the ball's own rule (the bar's name gives way to the ball's) is the one .nav rule a page may keep
        const css = html.replace(/<script[\s\S]*?<\/script>/g, '').match(/<style>[\s\S]*?<\/style>/g).join('\n')
            .replace('.nav .brand.mts-ball-held { color: transparent }', '');
        assert.ok(!/(^|[\s},])\.nav\b/.test(css), slug + ': the page still styles .nav itself');
        assert.ok(!html.includes('a.textContent = "Your studio"'), slug + ': the old signed-in swap is still there');
    }
});
