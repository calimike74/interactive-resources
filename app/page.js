// The Explore home (8 Nov 2026). The front door's menu sends "Explore" here, so this
// page now wears the Music Tech Studio design system (paper, Bebas Neue, Public Sans,
// Explore teal for wayfinding) instead of the old "Interactive Resources" hub look.
// Every tool is listed under its topic, so nothing hides behind a hover, and a topic
// without a bench yet is named once, still linked.
// 27 Dec 2026 (Mike's "Yes, build it"): the history rooms lead, then the 3D rooms, then the benches. The old
// /topic/<id> pages now go to the member site's topic pages (vercel.json); /#<id> opens a topic here.

import { getAllTopicDefs } from '@/lib/topics';
import { getResource } from '@/lib/resources';
import { chapterUrl, kindOf, isHandsOn } from '@/lib/chapters';
import { inOrder, sheetHref, pageHref } from '@/lib/workshop-benches';
import { MembersTag, MembersWord } from '@/components/lock/MembersLock';
import CommandPalette from '@/components/CommandPalette';
import rooms from '@/lib/rooms.json';
import s from './explore-home.module.css';

export const metadata = {
    title: { absolute: 'Explore: studios and equipment you play | Music Tech Studio' },
    description: 'Studios from 1952 to now, 3D recording rooms and benches for the Edexcel A level in Music Technology. You do the job yourself and hear the result. One Microphone, 1952 and every bench are free.',
    alternates: { canonical: '/' },
};

const AREAS = [
    { num: '1', name: 'Making and shaping sound', test: (t) => t.specRef.startsWith('1.') && t.id !== 'general' },
    { num: '2', name: 'How sound works', test: (t) => t.specRef.startsWith('2.') },
    { num: '+', name: 'Across every topic', test: (t) => t.id === 'general' },
];

const WORKSHOPS = 'https://workshops.musictechstudio.co.uk';
const DATED = rooms.history.filter((r) => r.dated);
const ACROSS = rooms.history.filter((r) => !r.dated);
const FREE_ROOM = rooms.history.find((r) => r.free);
// A Second Kit has no picture of its own: it is the next step after Miking the Kit, so it sits on that card.
const SECOND_KIT = rooms.rooms.find((r) => r.slug === 'kit-room-2');
const ROOMS_3D = rooms.rooms.filter((r) => r !== SECOND_KIT);

const READING = [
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
    return inOrder(own, topic.id);
}

function RoomCard({ room, wide }) {
    return (
        <li className={s.room}>
            <a href={WORKSHOPS + room.path}>
                <img src={`/explore/rooms/${room.slug}.webp`} alt="" width="720" height={wide ? 405 : 540} loading="lazy"
                    className={wide ? s.roomPicWide : s.roomPic} />
                <span className={s.roomHead}>
                    {room.when ? <span className={s.roomWhen}>{room.when}</span> : null}
                    <span className={s.roomName}>{room.name}</span>
                    {room.free ? <span className={s.free}>Free</span> : <><MembersWord /><MembersTag /></>}
                </span>
                <span className={s.roomLine}>{room.line}</span>
            </a>
            {room.slug === 'kit-room' ? (
                <p className={s.roomNext}>Then <a href={WORKSHOPS + SECOND_KIT.path}>{SECOND_KIT.name}</a>, with new faults and less help.</p>
            ) : null}
        </li>
    );
}

function Head({ id, name, count }) {
    return (
        <header className={`${s.areaHead} bar`}>
            <div className={`${s.areaInner} inner`}>
                <h2 id={id} className={`${s.display} ${s.areaName}`}>{name}</h2>
                <span className={s.areaCount}>{count}</span>
            </div>
        </header>
    );
}

function Topic({ topic }) {
    const tools = toolsFor(topic);
    const chapter = chapterUrl(topic.id);
    // one Explore: its topic opens that page; more than one: each is named below, so the name is not a link
    const href = tools.length === 1 ? pageHref(tools[0]) : null;
    const picture = <img src={`/explore/${topic.id}.webp`} alt="" width="132" height="132" loading="lazy" />;
    return (
        <li className={s.topic} id={topic.id}>
            {href
                ? <a className={s.pic} href={href} tabIndex={-1} aria-hidden="true">{picture}</a>
                : <span className={s.pic}>{picture}</span>}
            <div>
                <div className={s.topicHead}>
                    <h3 className={s.topicName}>{href ? <a href={href}>{topic.name}</a> : topic.name}</h3>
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
                        <h1 className={`${s.display} ${s.title}`}>Go into the studio.<br />Make the record.</h1>
                        <p className={s.lede}>
                            Each history room puts you in a studio of its time with a record to make. In 1952 that
                            is one microphone and one take, so you balance the band by moving the players.
                        </p>
                        <p className={s.lede} style={{ marginTop: 0 }}>
                            One Microphone, 1952 and all {toolCount} <a href="#benches">benches</a> are free, with no
                            sign-in. The other history rooms and the <a href="#rooms">3D rooms</a> are for members.
                        </p>
                        <CommandPalette />
                    </div>
                    <a className={s.shot} href={WORKSHOPS + FREE_ROOM.path}>
                        <img src="/explore/rooms/one-microphone-wide.webp" width="1600" height="800"
                            alt="One Microphone, 1952: a studio floor with a double bass, drums, a guitar amp and a music stand around one microphone" />
                        <span className={s.shotCap}><span>One Microphone, 1952</span><span className={s.shotGo}>Go in, free</span></span>
                    </a>
                </header>

                <section className={s.area} aria-labelledby="history">
                    <Head id="history" name="History rooms" count={`${rooms.history.length} rooms`} />
                    <ol className={s.rooms3}>{DATED.map((r) => <RoomCard key={r.slug} room={r} />)}</ol>
                    <h3 className={s.across}>Across the years</h3>
                    <ul className={s.rooms4}>{ACROSS.map((r) => <RoomCard key={r.slug} room={r} />)}</ul>
                </section>

                <section className={s.area} aria-labelledby="rooms">
                    <Head id="rooms" name="3D rooms: recording and mixing" count={`${rooms.rooms.length} rooms`} />
                    <ul className={s.rooms3}>{ROOMS_3D.map((r) => <RoomCard key={r.slug} room={r} wide />)}</ul>
                </section>

                <section className={s.benchesIntro} aria-labelledby="benches">
                    <h2 id="benches" className={`${s.display} ${s.benchesName}`}>Benches</h2>
                    <div>
                        <p>
                            {toolCount} benches on {benches.length} topics of the Edexcel A level, all free. Turn a
                            control, and the drawing moves with the sound. The few machines listed beside them
                            are marked Members.
                        </p>
                        {/* 22 Dec 2026 (Mike: the Lessons page says its lessons have worksheets; "the same thing needs to be done now for Explore") */}
                        <p>
                            Every bench has a worksheet for class or homework. The worksheets and their answers are for
                            members, and <a href="/explore/eq-bench#pack">the EQ bench worksheet</a> is free.
                        </p>
                    </div>
                </section>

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
                                    <li key={t.id} id={t.id}>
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
                            {READING.map((r) => (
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
