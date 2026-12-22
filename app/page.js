// The Explore home (8 Nov 2026). The front door's menu sends "Explore" here, so this
// page now wears the Music Tech Studio design system (paper, Bebas Neue, Public Sans,
// Explore teal for wayfinding) instead of the old "Interactive Resources" hub look.
// Every tool is listed under its topic, so nothing hides behind a hover, and a topic
// without a bench yet is named once, still linked.

import { getAllTopicDefs } from '@/lib/topics';
import { getResource } from '@/lib/resources';
import { chapterUrl, kindOf, isHandsOn } from '@/lib/chapters';
import { workshopExplores, sheetHref, pageHref } from '@/lib/workshop-benches';
import { MembersTag, MembersWord } from '@/components/lock/MembersLock';
import CommandPalette from '@/components/CommandPalette';
import s from './explore-home.module.css';

export const metadata = {
    title: { absolute: 'Explore: benches you play | Music Tech Studio' },
    description: 'Benches for the Edexcel A level in Music Technology: machines drawn on screen that you play, every control making a sound. Every bench is free to use.',
    alternates: { canonical: '/' },
};

const AREAS = [
    { num: '1', name: 'Making and shaping sound', test: (t) => t.specRef.startsWith('1.') && t.id !== 'general' },
    { num: '2', name: 'How sound works', test: (t) => t.specRef.startsWith('2.') },
    { num: '+', name: 'Across every topic', test: (t) => t.id === 'general' },
];

const ROOMS = [
    { name: 'The Library', href: 'https://member.musictechstudio.co.uk/the-library', desc: 'Every book behind the course, with the reading list as a shelf.' },
    { name: 'The Reading Room', href: 'https://member.musictechstudio.co.uk/reading-room', desc: 'Take a volume down from the shelf and turn it over.' },
];

const BOOKS = [
    { name: 'The Story of the Studio', href: '/story-of-the-studio', desc: 'How recording grew up, 1930 to now. 82 pages, free.' },
    { name: 'The Story of Synthesis', href: '/story-of-synthesis', desc: 'A century of electronic sound. 69 pages, free.' },
    { name: 'The History of Recorded Music', href: '/recording-history', desc: 'Five eras as a listening playlist, with every "first" checked.' },
];

function toolsFor(topic) {
    const own = topic.resourceIds
        .map((id) => getResource(id))
        .filter((r) => r && !r.hidden && isHandsOn(r))
        .sort((a, b) => kindOf(a).order - kindOf(b).order);
    return [...own, ...workshopExplores(topic.id)];
}

function Topic({ topic }) {
    const tools = toolsFor(topic);
    const chapter = chapterUrl(topic.id);
    // one Explore: its topic opens that page; more than one: the topic page, to choose from
    const href = tools.length === 1 ? pageHref(tools[0]) : `/topic/${topic.id}`;
    return (
        <li className={s.topic}>
            <a className={s.pic} href={href} tabIndex={-1} aria-hidden="true">
                <img src={`/explore/${topic.id}.webp`} alt="" width="132" height="132" loading="lazy" />
            </a>
            <div>
                <div className={s.topicHead}>
                    <h3 className={s.topicName}><a href={href}>{topic.name}</a></h3>
                    {topic.specRef ? <span className={s.spec}>{topic.specRef}</span> : null}
                </div>
                {chapter ? (
                    <p className={s.read}><a href={chapter}>Read the chapters</a> first, free.</p>
                ) : null}
                <ul className={s.tools}>
                    {tools.map((r) => {
                        return (
                            <li key={r.id}>
                                <a href={pageHref(r)}>
                                    <span className={s.toolName}>{r.title}{r.members ? <><MembersWord /><MembersTag /></> : null}</span>
                                </a>
                                {sheetHref(r) ? <a className={s.sheet} href={sheetHref(r)}>Worksheet<span className={s.srOnly}> for {r.title}</span></a> : null}
                            </li>
                        );
                    })}
                </ul>
            </div>
        </li>
    );
}

export default function ExploreHome() {
    const topics = getAllTopicDefs();
    const withTools = topics.filter((t) => toolsFor(t).length > 0);
    const without = topics.filter((t) => toolsFor(t).length === 0);
    // benches only: a machine (Inside the Monitor) is listed, not counted (lib/naming.json)
    const benches = withTools.map((t) => toolsFor(t).filter((r) => !r.machine).length).filter(Boolean);
    const toolCount = benches.reduce((a, b) => a + b, 0);

    return (
        <div className={s.page}>
            <main className={s.wrap}>
                <header className={s.hero}>
                    <div>
                        <h1 className={`${s.display} ${s.title}`}>Turn a control.<br />Hear it change.</h1>
                        <p className={s.lede}>
                            {toolCount} benches on {benches.length} topics of the Edexcel A level, all free. A lesson shows you
                            something step by step. Here you practise it on the equipment: turn a control, and the
                            drawing moves with the sound.
                        </p>
                        {/* 22 Dec 2026 (Mike: the Lessons page says its lessons have worksheets; "the same thing needs to be done now for Explore") */}
                        <p className={s.lede} style={{ marginTop: 0 }}>
                            Every Explore has a worksheet for class or homework: numbered steps beside pictures of the
                            screen, then questions. The worksheets and their answers are for members, and{' '}
                            <a href="/explore/eq-bench#pack">the EQ bench worksheet</a> is free.
                        </p>
                        <CommandPalette />
                    </div>
                    {/* one real bench on the right, as Figures and Lessons show their real thing (Mike, 24 Nov 2026) */}
                    <a className={s.shot} href="/dynamics-bench">
                        <img src="/explore-hero-dynamics.webp" width="1600" height="828"
                            alt="The Dynamics bench: a compressor's transfer curve beside two bars of drums, with the threshold, ratio, attack and release knobs below" />
                        <span className={s.shotCap}><span>Dynamics bench, 1.9</span><span className={s.shotGo}>Play it</span></span>
                    </a>
                </header>

                {AREAS.map((area) => {
                    const list = withTools.filter(area.test);
                    if (!list.length) return null;
                    return (
                        <section key={area.num} className={s.area} aria-labelledby={`area-${area.num}`}>
                            {/* header.bar + .inner: the ball (public/ball.js) moves this clear of itself while it sticks */}
                            <header className={`${s.areaHead} bar`}>
                                <div className={`${s.areaInner} inner`}>
                                    <span className={`${s.display} ${s.areaNum}`} aria-hidden="true">{area.num}</span>
                                    <h2 id={`area-${area.num}`} className={`${s.display} ${s.areaName}`}>{area.name}</h2>
                                    <span className={s.areaCount}>{list.length} {list.length === 1 ? 'topic' : 'topics'}</span>
                                </div>
                            </header>
                            <ol className={s.topics}>
                                {list.map((t) => <Topic key={t.id} topic={t} />)}
                            </ol>
                        </section>
                    );
                })}

                {without.length ? (
                    <section className={s.coming} aria-labelledby="coming-h">
                        <h2 id="coming-h" className={`${s.display} ${s.comingHead}`}>Benches coming</h2>
                        <div>
                            <p className={s.comingText}>These topics have no bench yet. Their chapters are already free to read.</p>
                            <ul className={s.comingList}>
                                {without.map((t) => (
                                    <li key={t.id}>
                                        <a href={chapterUrl(t.id) || `/topic/${t.id}`}>
                                            {t.name}{t.specRef ? <> <span className={s.spec}>{t.specRef}</span></> : null}
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </section>
                ) : null}

                <div className={s.also}>
                    <section aria-labelledby="rooms-h">
                        <h2 id="rooms-h" className={`${s.display} ${s.alsoHead}`}>Reading and maps</h2>
                        <ul className={s.alsoList}>
                            {ROOMS.map((r) => (
                                <li key={r.name}>
                                    <a href={r.href}>{r.name}</a>
                                    {r.members ? <span className={s.members}>For members</span> : null}
                                    <p>{r.desc}</p>
                                </li>
                            ))}
                        </ul>
                    </section>
                    <section aria-labelledby="books-h">
                        <h2 id="books-h" className={`${s.display} ${s.alsoHead}`}>Free books</h2>
                        <ul className={s.alsoList}>
                            {BOOKS.map((b) => (
                                <li key={b.name}>
                                    <a href={b.href}>{b.name}</a>
                                    <p>{b.desc}</p>
                                </li>
                            ))}
                        </ul>
                    </section>
                </div>
            </main>
        </div>
    );
}
