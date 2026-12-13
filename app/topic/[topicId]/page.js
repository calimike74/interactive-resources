// An Explore topic page (8 Nov 2026), in the Music Tech Studio look to match the Explore
// home. 13 Dec 2026 (step 5, option B, Mike's pick): the page is the shelf of benches for
// the topic. The topic's one home is the member topic page (lessons, chapters, revision), so
// the first line under the title links there, the spec list is gone (the home covers it) and
// the walkthrough, practice and exam links sit in one small line at the bottom.
import { notFound } from 'next/navigation';
import { getAllTopicIds, getTopic } from '@/lib/topics';
import { getResource, resourceExists } from '@/lib/resources';
import { hasLearnContent } from '@/lib/learn/topics';
import { hasReviseContent } from '@/lib/questions';
import { chapterUrl, kindOf, isHandsOn } from '@/lib/chapters';
import h from '../../explore-home.module.css';
import s from './topic.module.css';
import { MembersTag, MembersWord } from '@/components/lock/MembersLock';

// Explore's own practice and exam sets, checked 13 Dec 2026 against the member Revise
// questions (gemini-jobs/explore-vs-revise-questions, reviewed): on twelve topics the member
// set covers them or Explore's set has faults, so the topic page stops linking them. These two
// test things the member set does not yet (MIDI messages; detection, lookahead, crest factor).
const KEEP_PRACTICE = new Set(['dynamics', 'midi']);

export function generateStaticParams() {
    return getAllTopicIds().map(id => ({ topicId: id }));
}

// "Delay's home", "Acoustics' home": the first line under the title (step 5, option B).
// 13 Dec 2026 (Mike, "Free them too"): seven free benches for these topics are served from the
// workshops address, not from here. They sit on the shelf beside this site's own benches, so
// everything free for a topic is on its shelf.
const WORKSHOPS = 'https://workshops.musictechstudio.co.uk';
const WORKSHOP_BENCHES = {
    modulation: [{ id: 'pedals', title: 'Modulation pedals', description: 'Tremolo, chorus, flanger and phaser on a guitar. Stomp a pedal, turn a knob and hear what the LFO does.' }],
    'pitch-rhythm-correction': [{ id: 'tune-the-take', title: 'Tune the take', description: 'A real sung phrase to fix: pick the word, set the scale and the response time, then try the exam task.' }],
    sampling: [{ id: 'sampling', title: 'From the record to the keys', description: 'Take a sample from a record, set it to the song tempo, and play it from the keys as a one-shot or as slices.' }],
    automation: [{ id: 'draw-the-move', title: 'Draw the move', description: 'Hear a target move on the guitar, then draw the volume or pan automation in the lane until yours matches it.' }],
    delay: [{ id: 'match-the-echo', title: 'Match the echo', description: 'Hear a target echo on the guitar, set the delay to match it, and the page tells you how close you are.' }],
    'audio-editing': [{ id: 'clean-up-the-take', title: 'Clean up the take', description: 'Split, delete and tidy a lead vocal take, then ask the page to check your edit.' }],
    levels: [{ id: 'record-level', title: 'Set the record level', description: 'Turn the gain until the peak sits under 0 dB without cutting flat, and watch the peak and RMS meters.' }],
};

const possessive = (name) => (name.endsWith('s') ? `${name}'` : `${name}'s`);

function toolsFor(topic) {
    return topic.resourceIds
        .filter(id => resourceExists(id))
        .map(id => getResource(id))
        .filter(r => r && !r.hidden && isHandsOn(r))
        .sort((a, b) => kindOf(a).order - kindOf(b).order);
}

export async function generateMetadata({ params }) {
    const { topicId } = await params;
    const topic = getTopic(topicId);
    if (!topic) return { title: 'Topic not found' };

    const hasAnyContent = toolsFor(topic).length > 0 || hasLearnContent(topicId) || hasReviseContent(topicId);
    return {
        title: topic.specRef ? `${topic.name} (${topic.specRef}): Explore` : `${topic.name}: Explore`,
        description: topic.description,
        alternates: { canonical: `/topic/${topicId}` },
        // Placeholder topics have nothing to show yet: keep them out of search indexes
        ...(hasAnyContent ? {} : { robots: { index: false, follow: false } }),
    };
}

export default async function TopicPage({ params }) {
    const { topicId } = await params;
    const topic = getTopic(topicId);
    if (!topic) notFound();

    const tools = toolsFor(topic);
    const extra = WORKSHOP_BENCHES[topic.id] || [];
    const count = tools.length + extra.length;
    const chapter = chapterUrl(topic.id);
    const walkthrough = hasLearnContent(topic.id);
    const quiz = hasReviseContent(topic.id) && KEEP_PRACTICE.has(topic.id);
    const nearest = topic.nearestLiveTopicId ? getTopic(topic.nearestLiveTopicId) : null;

    return (
        <div className={h.page}>
            <main className={h.wrap}>
                <a className={s.back} href="/">All of Explore</a>

                <header className={s.hero}>
                    <img className={s.pic} src={`/explore/${topic.id}.webp`} alt="" width="200" height="200" />
                    <div className={s.heroText}>
                        <p className={s.eyebrow}>The benches for</p>
                        <h1 className={`${h.display} ${s.title}`}>{topic.name}</h1>
                        {chapter ? (
                            <p className={s.home}>
                                <a href={chapter}>{possessive(topic.name)} home</a>: its lessons, chapters and revision.
                            </p>
                        ) : null}
                    </div>
                </header>

                <div className={s.body}>
                    <section aria-labelledby="tools-h" className={s.main}>
                        <h2 id="tools-h" className={`${h.display} ${s.head}`}>
                            {count ? `${count} ${count === 1 ? 'bench' : 'benches'}` : 'No bench yet'}
                        </h2>
                        {count ? (
                            <ul className={s.tools}>
                                {tools.map(r => {
                                    return (
                                        <li key={r.id}>
                                            <a href={`/${r.id}`} className={s.tool}>
                                                <span className={s.toolTop}>
                                                    <span className={s.toolName}>{r.title}</span>
                                                </span>
                                                {r.description ? <span className={s.toolDesc}>{r.description}</span> : null}
                                                {r.estimatedTime ? <span className={s.time}>{r.estimatedTime}</span> : null}
                                            </a>
                                        </li>
                                    );
                                })}
                                {extra.map(r => (
                                    <li key={r.id}>
                                        <a href={`${WORKSHOPS}/${r.id}/`} className={s.tool}>
                                            <span className={s.toolTop}>
                                                <span className={s.toolName}>{r.title}</span>
                                            </span>
                                            <span className={s.toolDesc}>{r.description}</span>
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className={s.none}>
                                The benches for this topic are still being built.
                                {chapter ? <> The <a href={chapter}>chapters</a> are already free to read.</> : null}
                                {nearest ? <> Meanwhile, try <a href={`/topic/${nearest.id}`}>{nearest.name}</a>.</> : null}
                            </p>
                        )}

                        {walkthrough || quiz ? (
                            <p className={s.more}>
                                More practice on Explore:{' '}
                                {[
                                    walkthrough && <a key="w" href={`/learn/${topic.id}`}>Walkthrough</a>,
                                    quiz && <span key="p"><a href={`/revise/${topic.id}`}>Practice questions<MembersWord /></a><MembersTag /></span>,
                                    quiz && <span key="e"><a href={`/exam/${topic.id}`}>Exam mode<MembersWord /></a><MembersTag /></span>,
                                ].filter(Boolean).reduce((acc, el, i) => (i ? [...acc, ' · ', el] : [el]), [])}
                            </p>
                        ) : null}
                    </section>

                </div>
            </main>
        </div>
    );
}
