// Runs `fn` when the page is hidden (the phone is locked, another tab or app
// comes to the front) or left. Whatever is making sound stops there and stays
// off until the student presses play again. Returns the function that takes
// the listeners off, so it can be an effect's return value.
export function onPageHidden(fn) {
    const hidden = () => { if (document.hidden) fn(); };
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pagehide', fn);
    return () => {
        document.removeEventListener('visibilitychange', hidden);
        window.removeEventListener('pagehide', fn);
    };
}
