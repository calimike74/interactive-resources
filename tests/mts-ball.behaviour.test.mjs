import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

// What the ball (mts-ball.js) decides, run in a VM with just enough of a browser to read its menu.
// One file, kept identical in Professional (AI)/mts-shared and in each site's tests folder; it finds
// the ball beside it (mts-shared), in ../public (resources) or in .. (workshops).
const here = dirname(fileURLToPath(import.meta.url));
const file = [join(here, 'mts-ball.js'), join(here, '../public/mts-ball.js'), join(here, '../mts-ball.js')].find(existsSync);
const SRC = readFileSync(file, 'utf8');

function el(tag) {
    const e = {
        tagName: tag, children: [], attrs: {}, className: '', href: '', _text: '',
        style: { setProperty() {} },
        classList: { s: new Set(), add(c) { this.s.add(c); }, remove(c) { this.s.delete(c); }, contains(c) { return this.s.has(c); } },
        setAttribute(k, v) { this.attrs[k] = v; },
        getAttribute(k) { return this.attrs[k]; },
        appendChild(c) { this.children.push(c); return c; },
        addEventListener() {},
        attachShadow() { this.shadow = el('#shadow'); return this.shadow; },
        querySelector(sel) { return sel === '.btn' ? this.children[0] : sel === '.menu' ? this.children[1] : null; },
        set innerHTML(v) { this.children = [el('button'), el('nav')]; },
        set textContent(v) { this._text = v; if (v === '') this.children = []; },
        get textContent() { return this._text; },
    };
    return e;
}

function runBall({ href, stored = {}, cookie = '' }) {
    const store = new Map(Object.entries(stored));
    const url = new URL(href);
    const document = { currentScript: { dataset: {} }, body: el('body'), cookie, createElement: el, addEventListener() {} };
    const win = {
        document, URL, setTimeout, clearTimeout, requestAnimationFrame() {},
        location: { href, hostname: url.hostname },
        history: { state: null, replaceState(_s, _t, u) { win.location.href = new URL(u, href).href; } },
        sessionStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) },
        matchMedia: () => ({ matches: false }),
        addEventListener() {},
        scrollY: 0,
    };
    win.window = win;
    vm.runInNewContext(SRC, win);
    const menu = document.body.children[0].shadow.children[1].children[1];
    const links = Object.fromEntries(menu.children.filter((a) => a.tagName === 'a').map((a) => [a._text, a.href]));
    return { links, store, href: win.location.href };
}

const LIVE = 'https://resources.musictechstudio.co.uk/eq-bench';

test('a member host named on the link is kept', () => {
    const r = runBall({ href: LIVE + '?from=studio&home=https://grades.musictechstudio.co.uk' });
    assert.equal(r.links['Your studio'], 'https://grades.musictechstudio.co.uk/member');
    assert.equal(r.href, LIVE, 'the arrival is taken off the address');
});

test('on a live site a dev server is refused, on the link or already stored', () => {
    for (const dev of ['http://localhost:3000', 'http://127.0.0.1:3457']) {
        const a = runBall({ href: LIVE + '?from=studio&home=' + dev });
        assert.equal(a.links['Your studio'], 'https://member.musictechstudio.co.uk/member', dev);
        assert.equal(a.store.get('mts-studio-home'), undefined, 'not stored');
        const b = runBall({ href: LIVE, stored: { 'mts-from-studio': '1', 'mts-studio-home': dev } });
        assert.equal(b.links['Your studio'], 'https://member.musictechstudio.co.uk/member', 'stored ' + dev);
    }
});

test('on a dev server a dev studio is kept, so the flow can be walked locally', () => {
    const r = runBall({ href: 'http://localhost:3481/eq-bench?from=studio&home=http://localhost:3000' });
    assert.equal(r.links['Your studio'], 'http://localhost:3000/member');
});

test('anything else is refused', () => {
    for (const bad of ['https://evil.example', 'https://member.musictechstudio.co.uk.evil.example', 'http://member.musictechstudio.co.uk', 'javascript:alert(1)']) {
        const r = runBall({ href: LIVE + '?from=studio&home=' + encodeURIComponent(bad) });
        assert.equal(r.links['Your studio'], 'https://member.musictechstudio.co.uk/member', bad);
    }
});

test('signed out: Sign in and Start here; the cookie alone gives Your studio', () => {
    const out = runBall({ href: LIVE });
    assert.ok(out.links['Sign in'] && out.links['Start here'] && !out.links['Your studio']);
    const inn = runBall({ href: LIVE, cookie: 'mts_signed_in=1' });
    assert.ok(inn.links['Your studio'] && !inn.links['Sign in']);
});

test('the words are in the order Mike set (17 Dec 2026)', () => {
    const { links } = runBall({ href: LIVE });
    assert.deepEqual(Object.keys(links), ['Music Tech Studio', 'Topics', 'Lessons', 'Explore', 'Revise', 'Figures', 'For teachers', 'Sign in', 'Start here']);
});

test('Revise: the free topic for a visitor, their own page (on their own member host) for someone signed in', () => {
    assert.equal(runBall({ href: LIVE }).links.Revise, 'https://member.musictechstudio.co.uk/member/topics/dynamic-processing#revise');
    assert.equal(runBall({ href: LIVE, cookie: 'mts_signed_in=1' }).links.Revise, 'https://member.musictechstudio.co.uk/member/revise');
    assert.equal(runBall({ href: LIVE + '?from=studio&home=https://grades.musictechstudio.co.uk' }).links.Revise, 'https://grades.musictechstudio.co.uk/member/revise');
});
