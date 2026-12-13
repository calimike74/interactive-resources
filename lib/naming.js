// One name for each topic, on every Music Tech Studio address (13 Dec 2026).
//
// lib/naming.json is a copy of Professional (AI)/mts-shared/naming.json; never edit the copy
// and never retype a name here. tests/naming.test.mjs fails when the copy drifts.
//
// lib/spec-topics.js keeps its labels ("1.2 Microphones", "1.0 General Skills"): they are KEYS,
// matched against Mike's Curriculum-Topics folders and every resource's `topic` field. What a
// visitor reads comes from here: the spec number and the name in naming.json, keyed by this
// site's topic id (naming.json `explore`).

import NAMING from './naming.json' with { type: 'json' };

const BY_EXPLORE = new Map();
for (const t of NAMING.topics) if (t.explore) BY_EXPLORE.set(t.explore, { spec: t.spec, name: t.name, slug: t.slug });
// Not a spec topic: shown with its name alone, no number.
for (const t of NAMING.notASpecTopic) BY_EXPLORE.set(t.explore, { spec: '', name: t.name, slug: null });

/** This site's topic id -> { spec, name, slug }, or null. `spec` is '' for a non-spec topic. */
export function namingFor(exploreId) {
    return BY_EXPLORE.get(exploreId) || null;
}

/** "1.11 EQ", "1.9 Dynamic processing", "Exam skills": what a visitor reads for a topic id. */
export function topicLabel(exploreId) {
    const n = namingFor(exploreId);
    if (!n) throw new Error(`"${exploreId}" has no entry in lib/naming.json (topics[].explore or notASpecTopic)`);
    return n.spec ? `${n.spec} ${n.name}` : n.name;
}

/** The member topic page slug for a topic id (naming.json `slug`), or null. */
export function memberSlug(exploreId) {
    return namingFor(exploreId)?.slug || null;
}

const SLUG_BY_LABEL = new Map([...BY_EXPLORE.keys()].map((id) => [topicLabel(id), memberSlug(id)]));

/** The member topic slug for a label topicLabel() made ("1.11 EQ" -> "eq-filters"), or null. */
export function memberSlugForLabel(label) {
    return SLUG_BY_LABEL.get(label) || null;
}

/** The footer every address ends with (naming.json `footer`). */
export const FOOTER_LINKS = NAMING.footer.links;
