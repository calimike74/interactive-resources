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
import RoomFilm from '@/components/explore/RoomFilm';
import { MembersTag, MembersWord } from '@/components/lock/MembersLock';
import CommandPalette from '@/components/CommandPalette';
import rooms from '@/lib/rooms.json';
import s from './explore-home.module.css';

export const metadata = {
    title: { absolute: 'Explore: studios and equipment you play | Music Tech Studio' },
    description: 'Studios from 1952 to now, 3D recording rooms and tools for the Edexcel A level in Music Technology. You do the job yourself and hear the result. Two history rooms, one recording room and the 24 tools are free.',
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

// The free row under the title: one tool each from the topics students ask for most, in spec order.
const FREE_FIRST = [
    { name: 'Synth', href: '/explore/synth-bench', pic: '/explore/synthesis.webp', line: 'Build a sound from the oscillator, filter and envelope.' },
    { name: 'Dynamics', href: '/explore/dynamics-bench', pic: '/explore/dynamics.webp', line: 'Turn a compressor’s controls and watch the level change.' },
    { name: 'EQ', href: '/explore/eq-bench', pic: '/explore/eq.webp', line: 'Drag the curve and hear each part of the sound change.' },
    { name: 'Delay', href: '/explore/delay-bench', pic: '/explore/delay.webp', line: 'Set the time and feedback, and see every repeat.' },
    { name: 'Reverb', href: '/explore/reverb-bench', pic: '/explore/reverb.webp', line: 'Change the size and length of a space around a sound.' },
    { name: 'ADC Explorer', href: '/explore/adc-explorer', pic: '/explore/digital-analogue.webp', line: 'Lower the sample rate and bit depth, and hear what is lost.' },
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
                {room.film
                    ? <RoomFilm slug={room.slug} className={wide ? s.roomPicWide : s.roomPic} width="720" height={wide ? 405 : 540} />
                    : <img src={`/explore/rooms/${room.slug}.webp`} alt="" width="720" height={wide ? 405 : 540} loading="lazy"
                        className={wide ? s.roomPicWide : s.roomPic} />}
                <span className={s.roomHead}>
                    {room.when ? <span className={s.roomWhen}>{room.when}</span> : null}
                    <span className={s.roomName}>{room.name}</span>
                    {room.free ? <span className={s.free}>Free</span> : <><MembersWord /><MembersTag /></>}
                </span>
                <span className={s.roomLine}>{room.line}</span>
            </a>
            {room.slug === 'kit-room' ? (
                <p className={s.roomNext}>When you&apos;ve done that, try <a href={WORKSHOPS + SECOND_KIT.path}>{SECOND_KIT.name}</a>. It has different problems and gives you less help.</p>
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
    // benches only: a machine (Inside the Monitor) is listed, not counted (lib/naming.json)
    const benches = withTools.map((t) => toolsFor(t).filter((r) => !r.machine).length).filter(Boolean);
    const toolCount = benches.reduce((a, b) => a + b, 0);

    return (
        <div className={s.page}>
            <main className={s.wrap}>
                <div className={s.top}><CommandPalette /></div>
                <header className={s.hero}>
                    <div>
                        <h1 className={`${s.display} ${s.title}`}>Work in the<br />studio yourself</h1>
                        <p className={s.lede}>
                            This is where you get to use the equipment. You can move microphones, change settings and hear
                            what difference it makes.
                        </p>
                        <p className={s.lede} style={{ marginTop: 0 }}>
                            Everything is listed on this page. If you&apos;re working on one topic, you&apos;ll usually find its
                            rooms and tools under the Explore tab on that topic&apos;s page too.
                        </p>
                    </div>
                    <a className={s.shot} href={WORKSHOPS + FREE_ROOM.path}>
                        <img src="/explore/rooms/one-microphone-wide.webp" width="1600" height="800"
                            alt="One Microphone, 1952: a studio floor with a double bass, drums, a guitar amp and a music stand around one microphone" />
                        <span className={s.shotCap}><span>One Microphone, 1952</span><span className={s.shotGo}>Go in, free</span></span>
                    </a>
                </header>

                {/* 29 Dec 2026 (Mike: "Why is this called Tools when this is on the Explore page? Is this yet another area?") */}
                <section aria-labelledby="parts-h">
                    <h2 id="parts-h" className={s.partsHead}>Three ways to explore</h2>
                    <ul className={s.parts}>
                        <li>
                            <a href="#history">History rooms</a>
                            <p>Work in a studio from a particular year, using only the equipment they had at the time.</p>
                        </li>
                        <li>
                            <a href="#rooms">3D rooms</a>
                            <p>Take on one recording or mixing job, such as putting microphones on a drum kit or making a kick and a bass work together.</p>
                        </li>
                        <li>
                            <a href="#benches">Tools</a>
                            <p>Practise with one piece of technology, such as an EQ or a synth. All {toolCount} are free.</p>
                        </li>
                    </ul>
                </section>

                {/* 29 Dec 2026 (Mike: "everything is locked down ... people are going to see this and leave"): what is free comes first */}
                <section className={s.area} aria-labelledby="free">
                    <Head id="free" name="Free tools to start with" count="No account needed" />
                    <ul className={s.freeList}>
                        {FREE_FIRST.map((f) => (
                            <li key={f.href}>
                                <a href={f.href}>
                                    <img src={f.pic} alt="" width="132" height="132" loading="lazy" />
                                    <span><b className={s.toolName}>{f.name}</b><span className={s.freeLine}>{f.line}</span></span>
                                </a>
                            </li>
                        ))}
                    </ul>
                    <p className={s.freeAll}><a href="#benches">See all {toolCount} free tools, by topic</a></p>
                </section>

                <section className={s.area} aria-labelledby="history">
                    <Head id="history" name="History rooms" count={`${rooms.history.length} rooms`} />
                    <div className={s.roomsIntro}>
                        <p>
                            Each history room gives you a recording job from that year. Depending on the room, you might
                            move the players, program a drum machine, set up a synth sound or cut the tape.
                        </p>
                        <p>
                            You&apos;re guided through it one step at a time, with questions along the way, and you can hear
                            every change you make. The thirteen rooms below run from 1952 to 2024. One Microphone and One Echo
                            Chamber are free, and the others come with membership.
                        </p>
                    </div>
                    <ol className={s.rooms3}>{DATED.map((r) => <RoomCard key={r.slug} room={r} />)}</ol>
                    <h3 className={s.across}>Across the years</h3>
                    <ul className={s.rooms4}>{ACROSS.map((r) => <RoomCard key={r.slug} room={r} />)}</ul>
                </section>

                <section className={s.area} aria-labelledby="rooms">
                    <Head id="rooms" name="3D rooms: recording and mixing" count={`${rooms.rooms.length} rooms`} />
                    <ul className={s.rooms3}>{ROOMS_3D.map((r) => <RoomCard key={r.slug} room={r} wide />)}</ul>
                </section>

                <section className={s.benchesIntro} aria-labelledby="benches">
                    <h2 id="benches" className={`${s.display} ${s.benchesName}`}>Tools</h2>
                    <div>
                        <p>
                            There are {toolCount} free tools covering {benches.length} topics. When you change a setting you
                            hear it, and you see it on the diagram too. The four 3D models listed with them are for members.
                        </p>
                        {/* 22 Dec 2026 (Mike: the Lessons page says its lessons have worksheets; "the same thing needs to be done now for Explore") */}
                        <p>
                            Members also get a worksheet with answers for each tool, to use in class or at home. <a href="/explore/eq-bench#pack">See the EQ worksheet, free</a>.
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
            </main>
        </div>
    );
}
