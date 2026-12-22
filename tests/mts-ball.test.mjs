import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// One set of top-bar words and links on every Music Tech Studio site (step 4, Mike's yes 12 Dec 2026).
// The words live once, in Professional (AI)/mts-shared/bar-links.json, and the ball once, in
// mts-shared/mts-ball.js (built from mts-ball.src.js with the links embedded). This site keeps copies:
// lib/bar-links.json (StudioHomeBar's words) and public/mts-ball.js (the ball on the benches).
// These tests fail when a copy drifts. Copies of a file drift: the three ball.js copies already have.
// To update: edit mts-shared, run `node build-ball.mjs --copy <this repo>/public/mts-ball.js` there,
// and copy bar-links.json to lib/ and mts-ball.behaviour.test.mjs (what the ball decides) to tests/.

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ball = readFileSync(join(repo, 'public/mts-ball.js'), 'utf8');
const links = JSON.parse(readFileSync(join(repo, 'lib/bar-links.json'), 'utf8'));

// The shared folder, when this checkout sits inside the vault (a worktree is one level deeper).
function sharedDir() {
    let d = repo;
    for (let i = 0; i < 4; i++) {
        d = dirname(d);
        if (existsSync(join(d, 'mts-shared/mts-ball.js'))) return join(d, 'mts-shared');
    }
    return null;
}

test('the ball copy has not been edited by hand (its stamp matches its body)', () => {
    const lines = ball.split('\n');
    const stamp = lines[2].match(/^\/\/ sha256 ([0-9a-f]{64})$/);
    assert.ok(stamp, 'third line should be the sha256 stamp');
    const body = lines.slice(3).join('\n');
    assert.equal(createHash('sha256').update(body).digest('hex'), stamp[1]);
});

test('the ball carries exactly the words and links in lib/bar-links.json', () => {
    const { _note, ...want } = links;
    assert.ok(ball.includes('var LINKS = ' + JSON.stringify(want) + ';'), 'embedded links differ from lib/bar-links.json');
});

test('the copies match mts-shared, where the vault is to hand', (t) => {
    const shared = sharedDir();
    if (!shared) return t.skip('mts-shared not found beside this checkout');
    assert.equal(ball, readFileSync(join(shared, 'mts-ball.js'), 'utf8'), 'public/mts-ball.js differs from mts-shared/mts-ball.js');
    assert.deepEqual(links, JSON.parse(readFileSync(join(shared, 'bar-links.json'), 'utf8')), 'lib/bar-links.json differs from mts-shared/bar-links.json');
    assert.equal(
        readFileSync(join(repo, 'tests/mts-ball.behaviour.test.mjs'), 'utf8'),
        readFileSync(join(shared, 'mts-ball.behaviour.test.mjs'), 'utf8'),
        'tests/mts-ball.behaviour.test.mjs differs from mts-shared',
    );
});

test('the words Mike chose: Your studio, Topics to the member list, Revise, Start here, nothing opens a new tab', () => {
    assert.equal(links.signedIn[0].label, 'Your studio');
    assert.deepEqual(links.links.map((l) => l.label), ['Topics', 'Lessons', 'Explore', 'Revise', 'Figures', 'For teachers']);
    assert.equal(links.links.find((l) => l.key === 'learn').href, 'https://member.musictechstudio.co.uk/member/topics');
    assert.equal(links.signedOut.at(-1).label, 'Start here');
    assert.ok(!/target=|_blank/.test(ball), 'the ball must not open a new tab');
});

test('no dead member links anywhere this site draws a way home', () => {
    for (const f of ['public/mts-ball.js', 'lib/studio-return.js', 'components/StudioBall.jsx', 'components/StudioHomeBar.jsx']) {
        const src = readFileSync(join(repo, f), 'utf8').replace(/^\s*(\/\/|\*).*$/gm, '');
        assert.ok(!/\/member\/(map|today)\b/.test(src), `${f} links to /member/map or /member/today`);
        assert.ok(!/Member area/.test(src), `${f} still says Member area`);
    }
});

test('the hub bar takes its words from the JSON, not typed by hand', () => {
    const bar = readFileSync(join(repo, 'components/StudioHomeBar.jsx'), 'utf8');
    assert.ok(bar.includes("from '@/lib/bar-links.json'"));
    assert.ok(!/musictechstudio\.co\.uk/.test(bar.replace(/^\s*\/\/.*$/gm, '')), 'a hand-typed address in StudioHomeBar');
});

// The Explore pages are static files (scripts/explore-pack/build.py), so their bar and footer are in their own HTML.
test('every Explore page has the same bar and footer words and links as lib/bar-links.json', () => {
    const dir = join(repo, 'public/explore');
    const slugs = readdirSync(dir).filter((d) => existsSync(join(dir, d, 'index.html')));
    assert.ok(slugs.length > 20);
    const want = links.links.map((l) => [l.label, l.key === 'explore' ? '/' : l.href]);
    const read = (html) => [...html.matchAll(/<a [^>]*?href="([^"]*)"[^>]*>([^<]*)<\/a>/g)].map((m) => [m[2], m[1]]);
    for (const slug of slugs) {
        const html = readFileSync(join(dir, slug, 'index.html'), 'utf8');
        const nav = html.match(/<nav class="nav" aria-label="Main">[\s\S]*?<\/nav>/)[0];
        assert.deepEqual(read(nav).slice(1, 1 + want.length), want, slug + ' bar');
        assert.equal(nav.match(/data-in="([^"]*)"/)[1], links.links.find((l) => l.key === 'revise').signedInHref, slug);
        assert.deepEqual(read(html.match(/<nav class="foot-nav"[\s\S]*?<\/nav>/)[0]).slice(0, want.length), want, slug + ' footer');
    }
});
