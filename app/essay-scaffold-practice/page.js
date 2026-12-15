/**
 * Retired 2026-12-15 (Mike, 14 Dec: the pastel AI look comes off the site,
 * "fix them"). Essay Scaffold Practice was a dark mock app window with tinted
 * AO chips and markdown chrome; its dynamics essay content forwards to the
 * Dynamic processing topic. Removed from the registry, lib/topics.js and the
 * free manifest; same stub pattern as essay-scaffold (retired 9 Nov).
 */

const TARGET = 'https://resources.musictechstudio.co.uk/topic/dynamics';

export const metadata = {
    title: 'Retired: Essay Scaffold Practice',
    robots: { index: false, follow: true },
    alternates: { canonical: TARGET },
};

export default function RetiredPage() {
    return (
        <>
        {/* metadata.other renders name="refresh", which browsers ignore;
            only http-equiv="refresh" fires. App Router hoists this into <head>. */}
        <meta httpEquiv="refresh" content={`0; url=${TARGET}`} />
        <main
            style={{
                minHeight: '60vh',
                display: 'grid',
                placeContent: 'center',
                gap: '0.75rem',
                padding: '4rem 1.5rem',
                textAlign: 'center',
                background: '#f5f4f2',
                color: '#181410',
            }}
        >
            <p style={{ margin: 0, fontSize: '1.05rem' }}>This resource has been retired.</p>
            <p style={{ margin: 0 }}>
                <a href={TARGET} style={{ color: '#2d5d4f' }}>
                    Go to Dynamic processing
                </a>
            </p>
        </main>
        </>
    );
}
