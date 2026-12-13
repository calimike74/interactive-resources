'use client';
import { useEffect, useRef } from 'react';
import { setConsent, onConsentChange } from '@/lib/consent';
import { COOKIE_WORDS, ASK_ID, setAsking } from '@/lib/consentWords';

// The one cookie question (13 Dec 2026). The same component, word for word, on the member
// site and the resources site, and one cookie (mts_consent on .musictechstudio.co.uk, see
// lib/consent.js), so a choice made on either is kept on both. The main site, the lessons
// and the workshops set no analytics cookie, so they have nothing to ask.
//
// It sits in the page flow at the very top, above the site's bar, not floating: a floating
// card covered bench controls on /eq-bench and /adc-explorer. A small script in the page's
// <head> (ASK_SCRIPT in lib/consentWords.js) leaves a marker in <head> before the first paint when no choice
// has been made, so the strip is there from the start and nothing jumps when it goes.
// Both buttons are the same on purpose: weighting "Accept" is the standard consent dark
// pattern, and this site is used by under-18s.
export default function CookieBanner() {
    const strip = useRef(null);

    useEffect(() => {
        const open = () => {
            setAsking(true);
            const el = strip.current;
            if (!el) return;
            el.scrollIntoView({ block: 'start' });
            el.querySelector('button')?.focus();
        };
        window.addEventListener('mts:open-cookie-preferences', open);
        return () => window.removeEventListener('mts:open-cookie-preferences', open);
    }, []);

    // A choice made somewhere else (the member sign-in page's own strip) closes this one too.
    useEffect(() => onConsentChange((value) => {
        if (value) setAsking(false);
    }), []);

    const choose = (value) => () => {
        setConsent(value);
        setAsking(false);
    };

    return (
        <section ref={strip} aria-label="Cookies" data-cookie-banner className="mts-cookie">
            <p>
                <strong>{COOKIE_WORDS.head}</strong> {COOKIE_WORDS.body} <a href={COOKIE_WORDS.more}>Read more</a>.
            </p>
            <div className="mts-cookie-btns">
                <button type="button" onClick={choose('all')}>{COOKIE_WORDS.yes}</button>
                <button type="button" onClick={choose('essential')}>{COOKIE_WORDS.no}</button>
            </div>
            <style>{`
                .mts-cookie { display: none }
                :root:has(#${ASK_ID}) .mts-cookie { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 10px 20px;
                    padding: 10px 20px; background: var(--mts-chrome-surface, #FFFBF5); color: var(--mts-chrome-ink, #2D2D2D);
                    border-bottom: 1px solid var(--mts-chrome-line, rgba(45, 45, 45, .16));
                    font: 400 14.5px/1.5 var(--font-public, var(--mts-body, var(--font-inter))), "Public Sans", system-ui, sans-serif }
                .mts-cookie p { margin: 0; max-width: 68ch }
                .mts-cookie strong { font-weight: 600 }
                .mts-cookie a { color: inherit; text-decoration: underline; text-underline-offset: 3px }
                .mts-cookie-btns { display: flex; gap: 8px; flex-shrink: 0 }
                .mts-cookie button { font: inherit; font-weight: 500; min-height: 40px; padding: 0 14px; border-radius: 8px; cursor: pointer;
                    border: 1px solid var(--mts-chrome-line, rgba(45, 45, 45, .16)); background: transparent; color: inherit }
                .mts-cookie button:hover { border-color: currentColor }
                .mts-cookie button:focus-visible, .mts-cookie a:focus-visible { outline: 2px solid #2F5BB7; outline-offset: 2px }
                @media (max-width: 560px) { .mts-cookie-btns { width: 100% } .mts-cookie button { flex: 1 } }
            `}</style>
        </section>
    );
}
