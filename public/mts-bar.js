/* mts-bar.js: behaviour for the one top bar (source: mts-shared mts-bar.src.js, built by
   build-bar.mjs; never edit a copy). The bar's HTML is mts-bar.html, its look mts-bar.css.
   - Signed in (cookie on .musictechstudio.co.uk, a flag that opens nothing): Sign in and Start
     here give way to Search and Your studio, For teachers moves into Menu, Revise goes to the
     reader's own Revise page.
   - Menu opens the panel: the words the bar has folded away, the topics, More.
   - Search (signed in only) and its shortcut go to the member site with the search open. The
     search itself stays on the member site, behind its own sign-in.
   window.mtsBar() sets up any bar on the page that is not set up yet. */
(function () {
    'use strict';
    var COOKIE = 'mts_signed_in';
    var SEARCH = 'https://member.musictechstudio.co.uk/member/topics?search=1';
    var FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

    var apply = /*APPLY*/function (w, cookie) {
        if (!w || w.getAttribute('data-reader') !== 'visitor') return;
        if (!new RegExp('(^|;\\s*)' + cookie + '=1(;|$)').test(document.cookie)) return;
        w.setAttribute('data-reader', 'member');
        var each = function (sel, fn) { Array.prototype.forEach.call(w.querySelectorAll(sel), fn); };
        each('.mts-bar-links [data-area="teachers"], .mts-bar-fold-links [data-area="teachers"]', function (a) {
            var n = a.parentNode.tagName === 'LI' ? a.parentNode : a;
            n.parentNode.removeChild(n);
        });
        each('a[data-in-href]', function (a) { a.setAttribute('href', a.getAttribute('data-in-href')); });
        var tools = w.querySelector('.mts-bar-tools');
        var menu = tools.querySelector('[data-menu-toggle]');
        each('.mts-bar-tools .in, .mts-bar-tools .go', function (a) { tools.removeChild(a); });
        tools.insertBefore(w.querySelector('template[data-mts-bar-in]').content.cloneNode(true), menu);
        var fold = w.querySelector('.mts-bar-fold-right');
        var studio = tools.querySelector('.l.mts-bar-right').cloneNode(true);
        var li = document.createElement('li');
        studio.className = 'mts-bar-fold-item';
        li.appendChild(studio);
        fold.innerHTML = '';
        fold.appendChild(li);
        var inner = w.querySelector('.mts-bar-panel-inner');
        inner.insertBefore(w.querySelector('template[data-mts-bar-find]').content.cloneNode(true), inner.querySelector('.mts-bar-topics'));
        each('[data-in-only]', function (n) { n.removeAttribute('hidden'); });
    }/*END APPLY*/;

    function setUp(w) {
        if (w.getAttribute('data-mts-bar') === 'ready') return;
        w.setAttribute('data-mts-bar', 'ready');
        apply(w, COOKIE);

        var here = w.getAttribute('data-here');
        if (here) {
            Array.prototype.forEach.call(w.querySelectorAll('a[data-area="' + here + '"]'), function (a) {
                a.setAttribute('aria-current', 'page');
            });
        }
        if (!/Mac|iPod|iPhone|iPad/.test(navigator.platform || navigator.userAgent)) {
            Array.prototype.forEach.call(w.querySelectorAll('.mts-bar-key'), function (k) { k.textContent = 'Ctrl K'; });
        }

        var toggle = w.querySelector('[data-menu-toggle]');
        var panel = w.querySelector('.mts-bar-panel');
        var scrim = w.querySelector('.mts-bar-scrim');
        var open = false;

        function set(next, refocus) {
            open = next;
            toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
            if (open) { panel.removeAttribute('hidden'); scrim.removeAttribute('hidden'); panel.focus(); }
            else { panel.setAttribute('hidden', ''); scrim.setAttribute('hidden', ''); if (refocus) toggle.focus(); }
        }
        toggle.addEventListener('click', function () { set(!open, false); });
        scrim.addEventListener('click', function () { set(false, true); });
        panel.addEventListener('click', function (ev) { if (ev.target.closest && ev.target.closest('a[href]')) set(false, false); });
        document.addEventListener('keydown', function (ev) {
            if (!open) return;
            if (ev.key === 'Escape') { set(false, true); return; }
            if (ev.key !== 'Tab') return;
            var f = Array.prototype.filter.call(panel.querySelectorAll(FOCUSABLE), function (n) { return n.offsetParent !== null; });
            if (!f.length) return;
            var first = f[0], last = f[f.length - 1], active = document.activeElement;
            if (ev.shiftKey && (active === first || active === panel)) { ev.preventDefault(); last.focus(); }
            else if (!ev.shiftKey && active === last) { ev.preventDefault(); first.focus(); }
        });
        document.addEventListener('focusin', function (ev) {
            if (open && !panel.contains(ev.target) && ev.target !== toggle) panel.focus();
        });
    }

    function all() {
        Array.prototype.forEach.call(document.querySelectorAll('[data-mts-bar]'), setUp);
    }

    // One shortcut for the page, however many times this runs. Signed in only: a visitor has no
    // search, here or on the member site.
    if (!window.mtsBar) {
        document.addEventListener('keydown', function (ev) {
            if (!(ev.metaKey || ev.ctrlKey) || ev.altKey || ev.shiftKey || String(ev.key).toLowerCase() !== 'k') return;
            if (!document.querySelector('[data-mts-bar][data-reader="member"]')) return;
            ev.preventDefault();
            window.location.href = SEARCH;
        });
    }
    window.mtsBar = all;
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', all);
    else all();
})();
