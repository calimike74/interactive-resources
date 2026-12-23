// Sound stops when the page is hidden (the phone locked, another tab opened)
// and stays off until the student presses play again (23 Dec 2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

function sources(dir) {
    return readdirSync(new URL(`${dir}/`, root), { withFileTypes: true }).flatMap((e) => {
        const p = `${dir}/${e.name}`;
        if (e.isDirectory()) return sources(p);
        return /\.jsx?$/.test(e.name) ? [p] : [];
    });
}
const FILES = ['app', 'components', 'lib'].flatMap(sources);

test('onPageHidden: calls back when the page is hidden or left, not when it comes back', async () => {
    globalThis.document = Object.assign(new EventTarget(), { hidden: false });
    globalThis.window = new EventTarget();
    const { onPageHidden } = await import('../lib/onPageHidden.js');
    let calls = 0;
    const off = onPageHidden(() => { calls += 1; });

    document.hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    assert.equal(calls, 1, 'hidden');
    document.hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    assert.equal(calls, 1, 'coming back does nothing');
    window.dispatchEvent(new Event('pagehide'));
    assert.equal(calls, 2, 'left');

    off();
    document.hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('pagehide'));
    assert.equal(calls, 2, 'nothing after it is taken off');
});

// Files that make sound but need no stop of their own, and why.
const STOPPED_ELSEWHERE = {
    'lib/learn/audio-presets.js': 'the Learn widget that started the sound stops it',
    'app/map-room/audio.js': 'app/map-room/MapRoomClient.js stops it',
    'components/BottomTabBar.jsx': 'one tap blip, a twentieth of a second long',
};

// A file makes sound if it opens an AudioContext, starts a Learn preset,
// plays an audio file or reads aloud. (The 14 benches make theirs through
// components/bench/useBenchAudio.js, which opens the context.)
const MAKES_SOUND = /window\.AudioContext|startPreset\(|<audio|new Audio\(|speechSynthesis/;

test('the search finds the sound owners', () => {
    const owners = FILES.filter((f) => MAKES_SOUND.test(read(f)));
    assert.ok(owners.includes('components/bench/useBenchAudio.js'));
    assert.ok(owners.includes('components/learn/AudioBlock.js'));
    assert.ok(owners.length >= 20, `only ${owners.length} found`);
    for (const f of Object.keys(STOPPED_ELSEWHERE)) assert.ok(owners.includes(f), `${f} is no longer a sound owner`);
});

for (const file of FILES.filter((f) => MAKES_SOUND.test(read(f)) && !STOPPED_ELSEWHERE[f])) {
    test(`${file} stops its sound when the page is hidden`, () => {
        assert.match(read(file), /onPageHidden\(/);
    });
}

test('the Map Room stops its sound when the page is hidden', () => {
    assert.match(read('app/map-room/MapRoomClient.js'), /onPageHidden\(/);
});

test('every <video> is muted, so it has no sound to stop', () => {
    for (const file of FILES) {
        const src = read(file);
        const all = src.match(/<video\b/g) || [];
        const muted = src.match(/<video\b[^>]*\bmuted\b/g) || [];
        assert.equal(muted.length, all.length, file);
    }
});
