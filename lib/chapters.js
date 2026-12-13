// Explore topic id -> its free chapters on the member site (as the front door's /topics links them).
// The member slug comes from lib/naming.json (13 Dec 2026), not a list typed here.
import { memberSlug } from './naming.js';

export const MEMBER_TOPICS = 'https://member.musictechstudio.co.uk/member/topics/';

export function chapterUrl(topicId) {
    const slug = memberSlug(topicId);
    return slug ? MEMBER_TOPICS + slug : null;
}

// What kind of thing a tool is, in words. Benches first, quizzes last.
export const KINDS = {
    bench: { label: 'Bench', order: 0 },
    sandbox: { label: 'Explorer', order: 1 },
    interface: { label: 'In Live', order: 2 },
    practice: { label: 'Practice', order: 3 },
    retrieval: { label: 'Quiz', order: 4 },
};
export const kindOf = (r) => KINDS[r.kind] || KINDS.sandbox;

// Explore is benches only (Mike, 24 Nov 2026): the pieces a student dives into. The older
// explorers, quizzes, practice drills and "In Live" image explorers stay off it; the 3D
// models live on the workshops site and are linked from the member topic pages.
export const isHandsOn = (r) => kindOf(r) === KINDS.bench;
