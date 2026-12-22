'use client';
import Script from 'next/script';
import { useLayoutEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import './explore/ball.css';
import BAR from '@/lib/bar-links.json';

// The site bar (8 Nov 2026). The front door's menu sends "Explore" here, so the hub
// pages carry the same menu as musictechstudio.co.uk: brand, the ways in (Explore
// is this site, marked current), For teachers, Sign in, Start here. It replaces the
// 7 Nov one-line "← Music Tech Studio" way back.
//
// The ball (Mike, 8 Nov: "the exact same thing for all the pages"): as on the front door, once the bar
// scrolls away the name folds into a ∿ ball in the corner whose menu opens on hover or tap. public/ball.js
// and ./explore/ball.css are the front door's own files; ball.js finds this bar by nav.nav and its classes.
// Shown only on the hub pages: the home page and /topic/*. The bench pages carry their
// own way home in the header and the shared ball (StudioBall, public/mts-ball.js), the Map Room has its
// own link in its fixed stage, and the static books in public/ carry their own bar in their own HTML.
//
// One set of words (step 4 of the one path plan, Mike's yes 12 Dec 2026): the words and links come from
// lib/bar-links.json, a copy of Professional (AI)/mts-shared/bar-links.json; never type them here.
// "Your studio" is the member home's one name, Topics goes to the member topic list, Start here is the
// visitor's button, every link opens in the same tab. tests/mts-ball.test.mjs checks the copy.

// Signed in (Mike, 24 Nov 2026: the Explore bar said Sign in when the rest of the site did not). The member
// site sets mts_signed_in=1 on .musictechstudio.co.uk while a session lasts; the bar then reads Your studio
// and drops Sign in and Start here. A member who came from their studio this tab (?from=studio, kept per tab
// by lib/studio-return.js) counts too, as on the ball: a school-pass student has no marker. Read in a layout
// effect, so the swap lands before paint and before ball.js (afterInteractive) copies the bar into the ball.
const COOKIE_RE = new RegExp('(^|;\\s*)' + BAR.signedInCookie + '=1(;|$)');
const signedIn = () => {
    if (typeof document === 'undefined') return false;
    if (COOKIE_RE.test(document.cookie)) return true;
    try {
        return sessionStorage.getItem('mts-from-studio') === '1'
            || new URL(window.location.href).searchParams.get('from') === 'studio';
    } catch {
        return false;
    }
};

function isHubPage(pathname) {
    const p = (pathname || '/').replace(/\.html$/, '').replace(/\/$/, '') || '/';
    return p === '/' || p === '/index' || p.startsWith('/topic/');
}

export default function StudioHomeBar() {
    const pathname = usePathname();
    const [member, setMember] = useState(false);
    useLayoutEffect(() => { setMember(signedIn()); }, []);
    if (!isHubPage(pathname)) return null;

    return (
        <>
        <nav aria-label="Main" className="mts-bar nav">
            <a className="brand" href={BAR.brand.href}>{BAR.brand.label}</a>
            {BAR.links.map((l) => (
                <a key={l.key} className={l.key === 'explore' ? 'l on' : 'l'} href={member && l.signedInHref ? l.signedInHref : l.href}
                    aria-current={l.key === 'explore' ? 'page' : undefined}>{l.label}</a>
            ))}
            {member
                ? BAR.signedIn.map((l) => <a key={l.key} className="in" href={l.href}>{l.label}</a>)
                : BAR.signedOut.map((l, i) => (
                    <a key={l.key} className={i === 0 ? 'in' : 'go'} href={l.href}>{l.label}</a>
                ))}
            <style>{`
                .mts-bar { display: flex; align-items: center; gap: 28px; background: #FFFBF5; color: #2D2D2D;
                    padding: 16px max(28px, env(safe-area-inset-right, 0px)) 16px max(28px, env(safe-area-inset-left, 0px));
                    font: 400 15px/1.4 var(--font-public), system-ui, sans-serif; -webkit-font-smoothing: antialiased }
                .mts-bar a { color: inherit; text-decoration: none }
                .mts-bar a:focus-visible { outline: 2px solid #2F5BB7; outline-offset: 3px; border-radius: 3px }
                .mts-bar .brand { font-size: 17px; font-weight: 500; margin-right: auto }
                .mts-bar .l { color: rgba(45, 45, 45, .72) }
                .mts-bar .l:hover { color: #2D2D2D }
                .mts-bar .l.on { color: #2D2D2D; font-weight: 600; text-decoration: underline; text-decoration-color: #3B8F93; text-decoration-thickness: 2px; text-underline-offset: 6px }
                .mts-bar .in { padding: 8px 15px; border: 1px solid rgba(45, 45, 45, .1); border-radius: 8px }
                .mts-bar .go { padding: 9px 16px; background: #2D2D2D; color: #FFFBF5; border-radius: 8px }
                @media (max-width: 1000px) {
                    .mts-bar { flex-wrap: wrap; gap: 12px 20px }
                    .mts-bar::after { content: ""; order: 2; flex-basis: 100% }
                    .mts-bar .l { order: 3; font-size: 14px; padding: 11px 0; margin: -11px 0 }
                }
                @media (max-width: 560px) {
                    .mts-bar { gap: 12px 14px; padding: 14px 16px }
                    /* Sign in stays on a phone, as on the main site: plain words beside Start here */
                    .mts-bar .in { padding: 8px 2px; border: 0 }
                    .mts-bar .go { padding: 9px 14px }
                }
            `}</style>
        </nav>
        <Script src="/ball.js" strategy="afterInteractive" />
        </>
    );
}
