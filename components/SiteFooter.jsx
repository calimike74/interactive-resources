'use client';
import { Fragment } from 'react';
import { usePathname } from 'next/navigation';
import { theme } from '@/lib/theme';
import { openCookiePreferences } from '@/lib/consent';
import { getResource, resourceExists } from '@/lib/resources';
import { TRADEMARK_LINE } from '@/lib/ableton';
import BAR from '@/lib/bar-links.json';
import { FOOTER_LINKS } from '@/lib/naming';

// One footer on every address (13 Dec 2026, mts-shared/naming.json `footer`): the bar's five
// sections, Sign in, then Terms and contact and Privacy, the member site's pages, which cover
// every subdomain. Words and links come from lib/bar-links.json and lib/naming.json, never typed
// here. Cookie preferences stays last: it is this site's own banner.
const LINKS = [...BAR.links, BAR.signedOut[0], ...FOOTER_LINKS];
const linkStyle = { color: 'inherit', textDecoration: 'none' };
const dot = <span style={{ margin: '0 8px', opacity: 0.5 }}>·</span>;

// A bench page (resource kind 'bench', BENCH-STANDARD §3 law 1) is one
// viewport with nothing below it; it carries these two links in its own
// transport strip instead, so the footer steps aside there.
function isBenchPath(pathname) {
    const id = (pathname || '').replace(/^\/+|\/+$/g, '');
    return Boolean(id) && !id.includes('/') && resourceExists(id) && getResource(id).kind === 'bench';
}

export default function SiteFooter() {
    const t = theme.light;
    const pathname = usePathname();
    if (isBenchPath(pathname)) return null;
    return (
        <footer
            style={{
                padding: '24px 20px',
                textAlign: 'center',
                fontSize: 12,
                color: t.text.tertiary,
                borderTop: `1px solid ${t.border.subtle}`,
                background: t.bg.primary,
            }}
        >
            {LINKS.map((l) => (
                <Fragment key={l.key}>
                    <a href={l.href} style={linkStyle}>{l.label}</a>
                    {dot}
                </Fragment>
            ))}
            <button
                type="button"
                onClick={openCookiePreferences}
                style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'inherit',
                    cursor: 'pointer',
                    font: 'inherit',
                    padding: 0,
                }}
            >
                Cookie preferences
            </button>
            <p style={{ margin: '10px auto 0', maxWidth: 640, fontSize: 11, lineHeight: 1.5 }}>{TRADEMARK_LINE}</p>
        </footer>
    );
}
