'use client';
import Script from 'next/script';
import { useLayoutEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { getResource, resourceExists } from '@/lib/resources';
import { memberTopicFor, useStudioArrival } from '@/lib/studio-return';

// The ball on the full-screen work pages (step 4 of the one path plan, Mike's yes 12 Dec 2026).
// public/mts-ball.js is a copy of Professional (AI)/mts-shared/mts-ball.js, the one menu every site
// shares: a round button bottom-left opening Music Tech Studio, Topics, Lessons, Explore, Revise,
// Figures, For teachers, then Sign in and Start here, or Your studio. It replaces the floating ReturnRail and its
// dead Today and Map links. Never edit the copy: tests/mts-ball.test.mjs checks it.
//
// Where it shows:
//  - every bench (the Bench Standard pages, which fill the viewport and have no room for a bar);
//  - for a member who came from their studio, the other pages the rail used to cover. Not the hub
//    pages (they carry the full bar, StudioHomeBar) and not the older resource pages (their header
//    carries the way home).
// A member who came from their studio also gets their topic's link at the top of the menu.
// z 900 keeps it under the cookie banner (1000): consent keeps priority, as with the rail.
// It rests half tucked past the left edge, 8px up, as on the workshop rooms and benches: the benches'
// Level slider ends 54px above the bottom (38px on the Piano Roll), so a whole ball in the corner would
// sit on it on a 1280 x 700 screen. Hover, focus or a tap brings it out. The Piano Roll's slider reaches
// even the tucked half, so there it sits halfway up the edge. Checked on all 15 benches at 1280 x 700,
// 1280 x 720 and 375 x 812 (12 Dec 2026).

function segments(pathname) {
    return (pathname || '').replace(/\.html$/, '').split('/').filter(Boolean);
}

function isHubPage(pathname) {
    const parts = segments(pathname);
    return parts.length === 0 || (parts.length === 1 && parts[0] === 'index') || parts[0] === 'topic';
}

function resourceId(pathname) {
    const parts = segments(pathname);
    return parts.length === 1 && resourceExists(parts[0]) ? parts[0] : null;
}

export default function StudioBall() {
    const pathname = usePathname();
    const { fromStudio, backSlug } = useStudioArrival();
    const [loaded, setLoaded] = useState(false);

    const id = resourceId(pathname);
    const bench = id ? getResource(id)?.kind === 'bench' : false;
    const show = bench || (fromStudio && !id && !isHubPage(pathname));
    // On a bench the link names the member topic they left (?back=); elsewhere the path names the topic.
    const topic = memberTopicFor(pathname, bench ? backSlug : null);
    // Loaded the first time it is needed, then kept: later pages only hide or show it.
    if (show && !loaded) setLoaded(true);

    // The settings go on window before the script runs (it reads them once), and to the ball itself
    // after, as the page changes without a reload.
    useLayoutEffect(() => {
        const settings = { here: 'explore', z: 900, inset: 8, tuck: true, place: id === 'piano-roll' ? 'middle' : 'bottom', hidden: !show, topic };
        window.MTS_BALL = settings;
        window.mtsBall?.set(settings);
    }, [show, id, topic?.slug, topic?.label]); // eslint-disable-line react-hooks/exhaustive-deps

    return loaded ? <Script src="/mts-ball.js" strategy="afterInteractive" /> : null;
}
