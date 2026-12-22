'use client';
import Script from 'next/script';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import './explore/ball.css';
import '../public/mts-bar.css';
import KIT from '@/lib/mts-bar.json';

// The site bar. Since 22 Dec 2026 it is the one bar every Music Tech Studio site shares (Mike: "We need
// to have a universal way of looking at this"): the member site's bar, white, with Search (signed in) and
// Menu. It is not written here. lib/mts-bar.json, public/mts-bar.css and public/mts-bar.js are copies of
// the kit in Professional (AI)/mts-shared-step3 (mts-shared at go-live); never edit a copy,
// tests/mts-bar.test.mjs checks them. This file only says which word is "here" and puts the bar on the page.
//
// How it is drawn: the kit's HTML goes in whole. Its own inline script swaps Sign in and Start here for
// Search and Your studio before the first paint when the member site's cookie (mts_signed_in=1) is there,
// so React is told not to compare what it finds (suppressHydrationWarning). A bar drawn after a move
// inside the site gets no inline script (the browser does not run scripts put in that way), so
// window.mtsBar() sets it up. This site styles nothing on nav.nav itself.
//
// The ball (Mike, 8 Nov: "the exact same thing for all the pages"): once the bar scrolls away the name
// folds into a ball in the corner whose menu opens on hover or tap. public/ball.js finds this bar by
// nav.nav and its classes and copies its links, so it loads after the bar is set up.
// Shown only on the hub pages: the home page and /topic/*. The bench pages carry their
// own way home in the header and the shared ball (StudioBall, public/mts-ball.js), the Map Room has its
// own link in its fixed stage, and the static pages in public/ carry their own bar in their own HTML.
// One object, made once: React puts the HTML in again whenever it is handed a new object here, which
// would wipe the signed-in bar and the Menu's wiring on the next draw.
const BAR = { __html: KIT.html.replace('{{HERE}}', 'explore') };

function isHubPage(pathname) {
    const p = (pathname || '/').replace(/\.html$/, '').replace(/\/$/, '') || '/';
    return p === '/' || p === '/index' || p.startsWith('/topic/');
}

export default function StudioHomeBar() {
    const hub = isHubPage(usePathname());
    const [barReady, setBarReady] = useState(false);
    useEffect(() => { if (hub) window.mtsBar?.(); }, [hub]);
    if (!hub) return null;

    return (
        <>
        <div suppressHydrationWarning dangerouslySetInnerHTML={BAR} />
        <Script src="/mts-bar.js" strategy="afterInteractive" onReady={() => { window.mtsBar(); setBarReady(true); }} />
        {barReady && <Script src="/ball.js" strategy="afterInteractive" />}
        </>
    );
}
