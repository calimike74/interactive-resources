// mts-ball.js: BUILT FILE, do not edit. Source: Professional (AI)/mts-shared/mts-ball.src.js + bar-links.json,
// built by build-ball.mjs. Every site's copy must match it byte for byte.
// sha256 dbcc8d524a6fdc3b4429919992e2fd16ee899417d3f97e148ff6d153b52d3cde
// The ball: Music Tech Studio's one menu, folded into a round button, for the full-screen work pages
// (Explore benches, 3D rooms, workshop benches) where a full top bar has no room. Step 4 of the one
// path plan, Mike's yes 12 Dec 2026: same words and links as every top bar (bar-links.json, embedded
// below at build), same tab everywhere, "Your studio" the member home's one name.
//
// It is the main site's paper ball (mts-fresh-start/ball.js) and the lesson player's ball: a paper
// circle with the wave mark, opening a paper menu. It sits bottom-left, where the return rails sat.
// Hover opens it on a computer, a click or tap keeps it open, Escape or a click outside closes it.
//
// Drawn inside a shadow root, so it cannot restyle the page and the page's CSS cannot reach it.
// Vanilla on purpose: the sites share no framework.
//
// Options, on the script tag or set on window.MTS_BALL before it loads:
//   data-here="explore"           marks the current item (any link key in bar-links.json)
//   data-topic="eq-filters"       the member topic this page belongs to (a member topic slug)
//   data-topic-label="EQ & Filters"
//   data-z="900"                  stacking order (default 99990)
//   data-inset="8"                distance from the corner in px (default 16), for a page whose controls
//                                 come close to the corner
//   data-tuck                     rest half tucked past the left edge, the wave mark showing, for pages
//                                 whose controls reach the corner (the workshop rooms and benches, as the
//                                 rail tucked into its edge tab there). It comes out on hover, focus or tap.
//   data-place="middle"           sit halfway up the left edge instead of the bottom, for the few pages
//                                 with a control in the bottom-left corner itself
// At run time: window.mtsBall.set({ here, topic: { slug, label } | null, hidden, tuck, place }).
// The topic link shows only to a member who came from their studio (?from=studio, kept per tab).
// Signed in (cookie mts_signed_in=1, or a studio arrival this tab) the end of the menu is
// Your studio; signed out it is Sign in and Start here. Revise goes to their own Revise page signed in,
// to the free topic's Revise signed out. The cookie only picks the words and that link.
//
// Edit mts-ball.src.js in Professional (AI)/mts-shared, then run `node build-ball.mjs` there, which
// writes mts-ball.js with the links embedded. Never edit a site's copy: each site checks it.
(function () {
    'use strict';
    if (window.mtsBall) return;

    var LINKS = {"brand":{"label":"Music Tech Studio","href":"https://musictechstudio.co.uk/"},"links":[{"key":"learn","label":"Topics","href":"https://member.musictechstudio.co.uk/member/topics"},{"key":"lessons","label":"Lessons","href":"https://musictechstudio.co.uk/lessons"},{"key":"explore","label":"Explore","href":"https://resources.musictechstudio.co.uk/"},{"key":"revise","label":"Revise","href":"https://member.musictechstudio.co.uk/member/topics/dynamic-processing#revise","signedInHref":"https://member.musictechstudio.co.uk/member/revise"},{"key":"figures","label":"Figures","href":"https://musictechstudio.co.uk/figures"},{"key":"teachers","label":"For teachers","href":"https://musictechstudio.co.uk/for-teachers"}],"signedOut":[{"key":"signin","label":"Sign in","href":"https://member.musictechstudio.co.uk/"},{"key":"start","label":"Start here","href":"https://musictechstudio.co.uk/#start-route"}],"signedIn":[{"key":"studio","label":"Your studio","href":"https://member.musictechstudio.co.uk/member"}],"signedInCookie":"mts_signed_in"};

    var script = document.currentScript;
    var ds = (script && script.dataset) || {};
    var given = window.MTS_BALL || {};
    var state = {
        here: given.here || ds.here || '',
        topic: given.topic || (ds.topic ? { slug: ds.topic, label: ds.topicLabel || '' } : null),
        hidden: !!given.hidden,
    };
    var z = parseInt(given.z || ds.z, 10) || 99990;
    var inset = parseInt(given.inset || ds.inset, 10);
    if (!(inset >= 0)) inset = 16;
    state.tuck = !!(given.tuck || 'tuck' in ds);
    state.middle = (given.place || ds.place) === 'middle';

    // The studio arrival, as the return rails kept it (same keys, so a site's own code and the ball
    // agree): ?from=studio marks a member's tab, ?home= names which member host their session lives
    // on (checked against the list, never trusted), ?back= the member topic they left. Stored for
    // the tab, then taken off the address so a copied link does not carry it.
    var KEY = 'mts-from-studio', HOME_KEY = 'mts-studio-home', BACK_KEY = 'mts-studio-back';
    var STUDIO_HOSTS = ['https://member.musictechstudio.co.uk', 'https://grades.musictechstudio.co.uk'];
    var DEV_RE = /^http:\/\/(?:localhost|127\.0\.0\.1):\d{2,5}$/;
    var SLUG_RE = /^[a-z0-9-]{1,40}$/;
    // A dev server counts as a studio host only when this page is itself on a dev server, so the flow
    // can be walked locally; on the live sites only the two exact member hosts are kept.
    var onDev = /^(?:localhost|127\.0\.0\.1)$/.test(window.location.hostname);
    var okHost = function (h) { return !!h && (STUDIO_HOSTS.indexOf(h) !== -1 || (onDev && DEV_RE.test(h))); };
    var studioHome = LINKS.signedIn[0].href;
    var studioOrigin = new URL(studioHome).origin;
    var fromStudio = false;
    try {
        var url = new URL(window.location.href), p = url.searchParams, touched = false;
        if (p.get('from') === 'studio') {
            sessionStorage.setItem(KEY, '1');
            var back = p.get('back');
            if (back && SLUG_RE.test(back)) sessionStorage.setItem(BACK_KEY, back);
            p.delete('from');
            p.delete('back');
            touched = true;
        }
        if (p.has('home')) {
            if (okHost(p.get('home'))) sessionStorage.setItem(HOME_KEY, p.get('home'));
            p.delete('home');
            touched = true;
        }
        if (touched) window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
        fromStudio = sessionStorage.getItem(KEY) === '1';
        var stored = sessionStorage.getItem(HOME_KEY);
        if (okHost(stored)) studioOrigin = stored;
    } catch (e) { /* no storage: a public visit */ }

    var signedIn = function () {
        var re = new RegExp('(^|;\\s*)' + LINKS.signedInCookie + '=1(;|$)');
        return fromStudio || re.test(document.cookie);
    };
    var onStudio = function (href) {
        var u = new URL(href);
        return studioOrigin + u.pathname + u.search + u.hash;
    };

    var CSS = [
        ':host{all:initial}',
        '.mb{position:fixed;left:max(var(--inset,16px),env(safe-area-inset-left,0px));bottom:max(var(--inset,16px),env(safe-area-inset-bottom,0px));',
        '  font-family:var(--font-public,"Public Sans"),"Public Sans",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;',
        '  color:#2D2D2D;line-height:1.3;letter-spacing:normal;text-align:left;-webkit-font-smoothing:antialiased;',
        '  transition:transform .32s cubic-bezier(.33,1,.68,1),opacity .22s ease-out}',
        '.mb.is-away{transform:translateY(76px);opacity:0;pointer-events:none}',
        /* half tucked past the left edge, the mark moved into the half that shows; out on hover, focus or open */
        '.mb.tuck{left:env(safe-area-inset-left,0px)}',
        '.mb.tuck .btn{transform:translateX(-22px)}',
        '.mb.tuck .btn svg{transform:translateX(10px) scale(.82);transition:transform .3s cubic-bezier(.22,1,.36,1)}',
        '.mb.tuck.out .btn,.mb.tuck.is-open .btn{transform:translateX(8px)}',
        '.mb.tuck.out .btn svg,.mb.tuck.is-open .btn svg{transform:none}',
        '.mb.tuck .menu{left:8px}',
        '.mb.tuck.is-away{transform:translateX(-40px)}',
        /* halfway up the left edge: the menu opens to the right of the ball */
        '.mb.mid{bottom:auto;top:calc(50% - 22px)}',
        '.mb.mid .menu{bottom:auto;top:50%;left:60px;transform:translate(-6px,-50%) scale(.98);transform-origin:0 50%}',
        '.mb.mid.is-open .menu{transform:translate(0,-50%)}',
        '.btn{display:grid;place-items:center;box-sizing:border-box;width:44px;height:44px;margin:0;padding:0;border:0;border-radius:50%;',
        '  background:#FFFBF5;color:#2D2D2D;cursor:pointer;-webkit-tap-highlight-color:transparent;',
        '  box-shadow:0 0 0 1px rgba(45,45,45,.12),0 8px 22px -10px rgba(45,45,45,.3);transition:transform .3s cubic-bezier(.22,1,.36,1)}',
        '.btn svg{display:block;width:22px;height:22px}',
        '.btn:hover,.mb.is-open .btn{transform:scale(1.06)}',
        '.btn:active{transform:scale(.96)}',
        '.btn:focus-visible{outline:2px solid #2E6BBF;outline-offset:3px}',
        '.menu{position:absolute;left:0;bottom:52px;box-sizing:border-box;min-width:232px;max-width:calc(100vw - 32px);',
        '  max-height:calc(100vh - 92px);max-height:calc(100dvh - 92px);overflow:auto;padding:8px;border-radius:16px;',
        '  background:#FFFBF5;color:#2D2D2D;box-shadow:0 0 0 1px rgba(45,45,45,.12),0 22px 44px -20px rgba(45,45,45,.32);',
        '  display:grid;gap:2px;opacity:0;transform:translateY(6px) scale(.98);transform-origin:22px 100%;visibility:hidden;',
        '  transition:opacity .18s cubic-bezier(.22,1,.36,1),transform .3s cubic-bezier(.22,1,.36,1),visibility 0s .3s}',
        '.mb.is-open .menu{opacity:1;transform:none;visibility:visible;',
        '  transition:opacity .18s cubic-bezier(.22,1,.36,1),transform .3s cubic-bezier(.22,1,.36,1)}',
        '.menu a{display:block;padding:10px 12px;border-radius:10px;font-family:inherit;font-size:15px;font-weight:400;line-height:1.3;',
        '  color:rgba(45,45,45,.72);text-decoration:none;white-space:nowrap}',
        '.menu a:hover,.menu a:focus-visible{color:#2D2D2D;background:rgba(45,45,45,.05);outline:none}',
        '.menu a:focus-visible{box-shadow:inset 0 0 0 2px #2E6BBF}',
        '.menu a[aria-current]{color:#2D2D2D;font-weight:600}',
        '.menu a.brand{color:#2D2D2D;font-size:16px;font-weight:500}',
        '.menu a.topic{color:#2D2D2D;font-weight:600;white-space:normal}',
        '.menu a.go{margin-top:4px;background:#2D2D2D;color:#FFFBF5;font-weight:500;text-align:center}',
        '.menu a.go:hover{background:#2D2D2D;color:#FFFBF5;opacity:.9}',
        '.menu a.go:focus-visible{box-shadow:0 0 0 2px #FFFBF5,0 0 0 4px #2E6BBF}',
        '.menu hr{height:0;border:0;border-top:1px solid rgba(45,45,45,.1);margin:6px 4px}',
        '@media (prefers-reduced-motion:reduce){.mb,.mb *{transition:none!important}}',
    ].join('\n');

    var MARK = '<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false"><path d="M4 28 C10 28 10 12 16 12 S22 28 28 28 S34 12 38 12" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/></svg>';

    var host, shadow, wrap, btn, menu;
    var isOpen = false, pinned = false, openT, closeT;

    function link(text, href, cls, here) {
        var a = document.createElement('a');
        a.href = href;
        a.textContent = text;
        if (cls) a.className = cls;
        if (here) a.setAttribute('aria-current', 'page');
        menu.appendChild(a);
        return a;
    }
    function rule() { menu.appendChild(document.createElement('hr')); }

    function fill() {
        menu.textContent = '';
        var t = state.topic;
        if (fromStudio && t && SLUG_RE.test(t.slug || '')) {
            link(t.label ? 'Back to ' + t.label : 'Back to your topic', studioOrigin + '/member/topics/' + t.slug, 'topic');
            rule();
        }
        link(LINKS.brand.label, LINKS.brand.href, 'brand');
        LINKS.links.forEach(function (l) {
            link(l.label, l.signedInHref && signedIn() ? onStudio(l.signedInHref) : l.href, '', l.key === state.here);
        });
        rule();
        if (signedIn()) {
            LINKS.signedIn.forEach(function (l) { link(l.label, onStudio(l.href), '', l.key === state.here); });
        } else {
            LINKS.signedOut.forEach(function (l, i, all) { link(l.label, l.href, i === all.length - 1 ? 'go' : '', false); });
        }
    }

    function place() {
        if (state.tuck) wrap.classList.add('tuck'); else wrap.classList.remove('tuck');
        if (state.middle) wrap.classList.add('mid'); else wrap.classList.remove('mid');
    }

    function open(pin) {
        clearTimeout(closeT);
        if (!isOpen) fill();
        isOpen = true;
        if (pin) pinned = true;
        wrap.classList.add('is-open');
        wrap.classList.remove('is-away');
        btn.setAttribute('aria-expanded', 'true');
    }
    function close() {
        clearTimeout(openT);
        isOpen = false;
        pinned = false;
        wrap.classList.remove('is-open');
        btn.setAttribute('aria-expanded', 'false');
        if (shadow.activeElement !== btn) wrap.classList.remove('out');
    }

    function mount() {
        if (host) return;
        host = document.createElement('div');
        host.setAttribute('data-mts-ball', '');
        host.style.cssText = 'all:initial;position:fixed;left:0;bottom:0;width:0;height:0;z-index:' + z + (state.hidden ? ';display:none' : '');
        var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;
        shadow = host.attachShadow ? root : document;
        var style = document.createElement('style');
        style.textContent = CSS;
        root.appendChild(style);
        wrap = document.createElement('div');
        wrap.className = 'mb';
        place();
        wrap.style.setProperty('--inset', inset + 'px');
        wrap.innerHTML = '<button class="btn" type="button" aria-expanded="false" aria-controls="mb-menu" aria-label="Music Tech Studio menu">'
            + MARK + '</button><nav class="menu" id="mb-menu" aria-label="Music Tech Studio"></nav>';
        root.appendChild(wrap);
        btn = wrap.querySelector('.btn');
        menu = wrap.querySelector('.menu');
        fill();
        document.body.appendChild(host);

        var canHover = window.matchMedia('(hover: hover) and (pointer: fine)');
        wrap.addEventListener('mouseenter', function () {
            if (!canHover.matches) return;
            clearTimeout(closeT);
            openT = setTimeout(function () { open(false); }, 90);
        });
        wrap.addEventListener('mouseleave', function () {
            if (!canHover.matches) return;
            clearTimeout(openT);
            if (!pinned) closeT = setTimeout(close, 320);
        });
        btn.addEventListener('click', function () { if (isOpen && pinned) close(); else open(true); });
        btn.addEventListener('focus', function () { wrap.classList.remove('is-away'); wrap.classList.add('out'); });
        btn.addEventListener('blur', function () { wrap.classList.remove('out'); });
        wrap.addEventListener('mouseenter', function () { if (canHover.matches) wrap.classList.add('out'); });
        wrap.addEventListener('mouseleave', function () { if (!isOpen) wrap.classList.remove('out'); });
        menu.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('a')) close(); });
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && isOpen) { close(); btn.focus(); }
        }, true);
        document.addEventListener('pointerdown', function (e) {
            if (isOpen && e.composedPath().indexOf(host) === -1) close();
        });
        wrap.addEventListener('focusout', function (e) {
            if (e.relatedTarget && !wrap.contains(e.relatedTarget)) close();
        });

        // On a phone, on a page that scrolls, the ball steps off while the page is read downwards and comes
        // back when it is scrolled up or back to the top, so it never sits on text or controls for long.
        var small = window.matchMedia('(max-width: 640px)');
        var lastY = Math.max(0, window.scrollY), frame = 0;
        window.addEventListener('scroll', function () {
            if (frame) return;
            frame = requestAnimationFrame(function () {
                frame = 0;
                var y = Math.max(0, window.scrollY);
                if (!small.matches || y < 32 || y < lastY - 4) wrap.classList.remove('is-away');
                else if (y > lastY + 4 && !isOpen) wrap.classList.add('is-away');
                lastY = y;
            });
        }, { passive: true });
    }

    window.mtsBall = {
        set: function (o) {
            o = o || {};
            if ('here' in o) state.here = o.here || '';
            if ('topic' in o) state.topic = o.topic || null;
            if ('hidden' in o) state.hidden = !!o.hidden;
            if ('tuck' in o) state.tuck = !!o.tuck;
            if ('place' in o) state.middle = o.place === 'middle';
            if (!host) return;
            place();
            if (state.hidden) close();
            host.style.display = state.hidden ? 'none' : '';
            fill();
        },
    };

    if (document.body) mount();
    else document.addEventListener('DOMContentLoaded', mount);
})();
