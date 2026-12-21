import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getAllTopicDefs, displayTopicLabel } from '../lib/topics.js';
import { getAllResources } from '../lib/resources/index.js';
import { topicLabel, memberSlug } from '../lib/naming.js';
import { chapterUrl } from '../lib/chapters.js';

// One name for each topic on every address (13 Dec 2026). The names live once, in
// Professional (AI)/mts-shared/naming.json; lib/naming.json is this site's copy. To update:
// edit mts-shared/naming.json and copy it over lib/naming.json. Never retype a name.

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const naming = JSON.parse(readFileSync(join(repo, 'lib/naming.json'), 'utf8'));

function sharedDir() {
    let d = repo;
    for (let i = 0; i < 4; i++) {
        d = dirname(d);
        if (existsSync(join(d, 'mts-shared/naming.json'))) return join(d, 'mts-shared');
    }
    return null;
}

test('lib/naming.json matches mts-shared, where the vault is to hand', (t) => {
    const shared = sharedDir();
    if (!shared) return t.skip('mts-shared not found beside this checkout');
    assert.deepEqual(naming, JSON.parse(readFileSync(join(shared, 'naming.json'), 'utf8')), 'lib/naming.json differs from mts-shared/naming.json');
});

test('every band shows the spec number and name naming.json gives its id', () => {
    for (const band of getAllTopicDefs()) {
        const entry = naming.topics.find((t) => t.explore === band.id);
        const other = naming.notASpecTopic.find((t) => t.explore === band.id);
        assert.ok(entry || other, `band "${band.id}" has no naming.json entry`);
        if (entry) {
            assert.equal(band.name, entry.name, `band "${band.id}"`);
            assert.equal(band.specRef, entry.spec, `band "${band.id}"`);
            assert.ok(band.specTopic.startsWith(entry.spec + ' '), `band "${band.id}": key ${band.specTopic} vs spec ${entry.spec}`);
        } else {
            assert.equal(band.name, other.name);
            assert.equal(band.specRef, '', `"${band.id}" is not a spec topic: no number`);
        }
    }
});

test('the general band reads "Exam skills", with no spec number', () => {
    const general = getAllTopicDefs().find((b) => b.id === 'general');
    assert.equal(topicLabel('general'), 'Exam skills');
    assert.equal(displayTopicLabel('1.0 General Skills'), 'Exam skills');
    assert.equal(displayTopicLabel('Exam Skills'), 'Exam skills');
    assert.equal(general.specRef, '');
});

test('no topic name a visitor reads has "&" in it', () => {
    for (const band of getAllTopicDefs()) assert.ok(!band.name.includes('&'), band.name);
    for (const r of getAllResources()) {
        for (const label of [r.topic, ...(r.relatedTopics || [])]) {
            assert.ok(!displayTopicLabel(label).includes('&'), `${r.id}: ${displayTopicLabel(label)}`);
        }
    }
});

test('a resource label reads as its band\'s number and naming.json name', () => {
    assert.equal(displayTopicLabel('1.11 EQ'), '1.11 EQ');
    assert.equal(displayTopicLabel('1.9 Dynamic Processing'), '1.9 Dynamic processing');
    assert.equal(displayTopicLabel('1.2 Microphones'), '1.2 Capture of sound');
    assert.equal(displayTopicLabel('2.3 Signals'), '2.3 Leads and signals');
    assert.equal(displayTopicLabel('1.12 Effects'), '1.12 Effects', 'an umbrella label has no band and shows as it is');
});

test('chapter links and bench codes take the member slug from naming.json', () => {
    assert.equal(memberSlug('eq'), 'eq-filters');
    assert.equal(chapterUrl('midi'), 'https://member.musictechstudio.co.uk/member/topics/sequencing');
    assert.equal(chapterUrl('general'), null);
    assert.equal(topicLabel('dynamics'), '1.9 Dynamic processing');
});

test('no bench types its own topic code', () => {
    const files = ['PianoRoll', 'DelayBench', 'DynamicsBench', 'SquaredPaper', 'SequenceBench', 'AcousticsBench', 'ADCExplorer',
        'SynthBench', 'EqBench', 'EditBench', 'BalanceDesk', 'ReverbBench', 'Oscilloscope', 'AutomationLane'];
    for (const f of files) {
        const src = readFileSync(join(repo, `components/resources/${f}.jsx`), 'utf8');
        assert.match(src, /const CODE = topicLabel\('[a-z-]+'\)/, `${f}.jsx types its topic code by hand`);
    }
});

// One way in, step 2 (21 Dec 2026): a bench's topic code is the way back to its topic, on the topic's Explore tab, in the
// same browser tab. With the topic page's tabs, #explore opens that tab at the top of the page (the hero concern of
// 20 Aug 2026 was the old one-long-page layout, where the anchor scrolled past the hero).
test('a bench\'s topic code goes back to its topic\'s Explore tab, in the same tab', () => {
    const src = readFileSync(join(repo, 'components/bench/BenchFrame.jsx'), 'utf8');
    const link = src.split('\n').find((l) => l.includes('className={styles.code} href='));
    assert.ok(link, 'the code is a link');
    assert.match(link, /href=\{MEMBER_TOPICS \+ memberSlugForLabel\(code\) \+ '#explore'\}/);
    assert.doesNotMatch(link, /target=/);
});
