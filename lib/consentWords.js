// Plain values (not a client module), so the root layout can put ASK_SCRIPT in <head>.
// The one cookie question's words (13 Dec 2026), the same on the member site and the resources
// site, and on the member sign-in page's strip. Keep them true to what the analytics does: the
// member site's student pages tell PostHog a student's id, cohort and target grade, and quiz
// scores go as events (never a name or an email: autocapture masks element text), so the words
// say quizzes are counted and that it all sits against a number.
export const COOKIE_WORDS = {
    head: 'Cookies.',
    body: 'One analytics cookie, set by PostHog, our analytics service. It counts which pages and tools get used, and how the quizzes go, so I can make the site better. It is kept against a number, never your name or your email.',
    yes: 'Accept',
    no: 'Essential only',
    // The one current privacy notice. resources and lessons still carry older copies of their own (May 2026).
    more: 'https://member.musictechstudio.co.uk/privacy',
};

// Before the first paint, when no choice has been made, ASK_SCRIPT (in the root layout's <head>)
// adds <style id="mts-ask-cookies">html .mts-cookie{display:flex}</style> to <head>, and the strip
// shows while it is there. A class on <html> does not last (React resets <html> as it hydrates),
// and a <style> survives a root re-render where an empty <template> would not. The rule is
// html .mts-cookie (0,1,1): it beats the strip's own .mts-cookie{display:none}, and a page that
// hides the strip with body [data-cookie-banner]{display:none} (0,1,1, later in the document)
// still wins. No :has(), so older Safari and Firefox are asked too.
export const ASK_ID = 'mts-ask-cookies';
export const ASK_CSS = 'html .mts-cookie{display:flex}';
export const ASK_SCRIPT = `(function(){try{if(!/(^|;\\s*)mts_consent=/.test(document.cookie)&&!document.getElementById('${ASK_ID}')){var t=document.createElement('style');t.id='${ASK_ID}';t.textContent='${ASK_CSS}';document.head.appendChild(t)}}catch(e){}})();`;

/** Show or hide the strip (the marker in <head>). Browser only. */
export function setAsking(on) {
    const el = document.getElementById(ASK_ID);
    if (on && !el) {
        const t = document.createElement('style');
        t.id = ASK_ID;
        t.textContent = ASK_CSS;
        document.head.appendChild(t);
    } else if (!on && el) {
        el.remove();
    }
}
