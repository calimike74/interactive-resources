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
import { workshopExplores, sheetHref } from '@/lib/workshop-benches';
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
    const extra = workshopExplores(topic.id);
    const count = tools.length + extra.length;
    const noun = extra.some(r => r.machine) && !tools.length ? 'machine' : 'bench';
    const sheetLink = (r) => (sheetHref(r) ? <a className={`${h.sheet} ${s.sheet}`} href={sheetHref(r)}>Worksheet<span className={h.srOnly}> for {r.title}</span></a> : null);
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
                        <p className={s.eyebrow}>{noun === 'machine' ? 'On Explore for' : 'The benches for'}</p>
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
                            {count ? `${count} ${count === 1 ? noun : 'benches'}` : 'No bench yet'}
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
                                            {sheetLink(r)}
                                        </li>
                                    );
                                })}
                                {extra.map(r => (
                                    <li key={r.id}>
                                        <a href={r.href} className={s.tool}>
                                            <span className={s.toolTop}>
                                                <span className={s.toolName}>{r.title}{r.members ? <><MembersWord /><MembersTag /></> : null}</span>
                                            </span>
                                            <span className={s.toolDesc}>{r.description}</span>
                                        </a>
                                        {sheetLink(r)}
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
