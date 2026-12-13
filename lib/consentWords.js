// Plain values (not a client module), so the root layout can put ASK_SCRIPT in <head>.
// The one cookie question's words (13 Dec 2026), the same on the member site and the resources
// site, and on the member sign-in page's strip. Keep them true to what the analytics does: the
// member site's student pages tell PostHog a student's id, cohort and target grade (never a
// name or an email), so the words do not promise that "grades" are never sent.
export const COOKIE_WORDS = {
    head: 'Cookies.',
    body: 'One analytics cookie counts which pages and tools get used, so I can make the site better. It never holds your name or your email.',
    yes: 'Accept',
    no: 'Essential only',
    // The one current privacy notice. resources and lessons still carry older copies of their own (May 2026).
    more: 'https://member.musictechstudio.co.uk/privacy',
};

// Before the first paint, when no choice has been made, ASK_SCRIPT (in the root layout's <head>)
// adds an empty <template id="mts-ask-cookies"> to <head>, and the strip shows while it is there
// (:root:has(#mts-ask-cookies)). A class on <html> does not last: React resets <html> as it hydrates.
export const ASK_ID = 'mts-ask-cookies';
export const ASK_SCRIPT = `(function(){try{if(!/(^|;\\s*)mts_consent=/.test(document.cookie)&&!document.getElementById('${ASK_ID}')){var t=document.createElement('template');t.id='${ASK_ID}';document.head.appendChild(t)}}catch(e){}})();`;

/** Show or hide the strip (the marker in <head>). Browser only. */
export function setAsking(on) {
    const el = document.getElementById(ASK_ID);
    if (on && !el) {
        const t = document.createElement('template');
        t.id = ASK_ID;
        document.head.appendChild(t);
    } else if (!on && el) {
        el.remove();
    }
}
