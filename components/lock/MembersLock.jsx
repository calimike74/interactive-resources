// The one lock screen (13 Dec 2026). Every lock on the five Music Tech Studio sites says the same
// things in the same order: what the thing is, that it is in the membership, the price, Join, Sign in,
// how a school orders, one free lesson; then, below a line, the way in for a student at a school
// (here, the box for the code from their own student link). Same words as the lessons site
// (studio-lab lib/lessonLock.js), workshops' gate.js and the member site. The prices are the main
// site's front page's: change them there and here together.
import s from './MembersLock.module.css';

export const LOCK = {
    join: 'https://member.musictechstudio.co.uk/?start',
    signIn: 'https://member.musictechstudio.co.uk/',
    schools: 'https://musictechstudio.co.uk/for-schools',
    freeLesson: 'https://musictechstudio.co.uk/lessons/gate-threshold',
    price: '£39 a year for a student. £199 a year for a whole school, from the day the school pays.',
};

export function LockIcon({ className }) {
    return (
        <svg className={className} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6"
            strokeLinejoin="round" strokeLinecap="round" aria-hidden="true" focusable="false">
            <rect x="3.5" y="7" width="9" height="6.5" rx="1.2" />
            <path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0V7" />
        </svg>
    );
}

/** The small "Members" tag a locked link carries before it is clicked. Hidden from screen readers:
 * put <MembersWord /> inside the link instead. */
export function MembersTag() {
    return (
        <span className={s.tag} title="For members" aria-hidden="true">
            <LockIcon className={s.tagIcon} />Members
        </span>
    );
}

/** Said by a screen reader as part of the link: "Practice questions, for members". */
export function MembersWord() {
    return <span className={s.srOnly}>, for members</span>;
}

/**
 * kicker: what kind of thing it is, in capitals ("QUIZ", "EXAM MODE").
 * name:   the thing itself ("Practice questions: EQ").
 * lede:   one sentence saying it is in the membership and where members use it.
 * school: what a student at a school does instead (the token box goes here).
 */
export default function MembersLock({ kicker, name, lede, school }) {
    return (
        <section className={s.lock} aria-labelledby="mts-lock-h">
            <p className={s.kicker}><LockIcon className={s.icon} />{kicker} · FOR MEMBERS</p>
            <h2 id="mts-lock-h" className={s.name}>{name}</h2>
            <p className={s.lede}>{lede}</p>
            <p className={s.price}>{LOCK.price}</p>
            <div className={s.btns}>
                <a className={`${s.btn} ${s.dark}`} href={LOCK.join}>Join for £39 a year</a>
                <a className={s.btn} href={LOCK.signIn}>Sign in</a>
            </div>
            <p className={s.more}>
                <a href={LOCK.schools}>How a school orders</a>
                <a href={LOCK.freeLesson}>Try a free lesson: the noise gate</a>
            </p>
            {school ? (
                <div className={s.school}>
                    <p className={s.schoolHead}>At a school that uses Music Tech Studio?</p>
                    {school}
                </div>
            ) : null}
        </section>
    );
}
