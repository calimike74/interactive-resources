// The one lock screen on resources (13 Dec 2026): same words, price and links as the lessons,
// workshops and member sites. Read from the source, since the component is JSX.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const lock = read('components/lock/MembersLock.jsx');
const revise = read('app/revise/[topicId]/RevisePageClient.js');
const exam = read('app/exam/[topicId]/ExamModeClient.js');
const gate = read('app/revise/[topicId]/AuthGate.js');

test('the lock carries the price and the four ways on', () => {
    assert.match(lock, /price: '£39 a year for a student\. £199 a year for a whole school, from the day the school pays\.'/);
    assert.match(lock, /join: 'https:\/\/member\.musictechstudio\.co\.uk\/\?start'/);
    assert.match(lock, /schools: 'https:\/\/musictechstudio\.co\.uk\/for-schools'/);
    assert.match(lock, /freeLesson: 'https:\/\/musictechstudio\.co\.uk\/lessons\/gate-threshold'/);
    for (const words of ['Join for £39 a year', 'Sign in', 'How a school orders', 'Try a free lesson']) {
        assert.ok(lock.includes(words), words);
    }
});

test('quiz and exam locks say what is in the membership, and nothing the member site lacks', () => {
    assert.match(revise, /Practice questions are in the membership\./);
    assert.match(exam, /Exam questions, with the marks, are in the membership\./);
    assert.doesNotMatch(exam, /[Tt]imed/);
});

test('plain words for school students, and the error is announced', () => {
    assert.doesNotMatch(gate.slice(gate.indexOf('const tokenForm'), gate.indexOf('const tokenForm') + 4000), /token here/);
    assert.match(gate, /role="alert"/);
    assert.doesNotMatch(lock, /pupil|\u2014/i); // the quiz and exam files carry older comments with dashes
});
