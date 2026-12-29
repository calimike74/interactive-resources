#!/usr/bin/env python3
"""The Explore pages (public/explore/<slug>/index.html): one for every Explore (17 Dec 2026, Mike: "Build the test copy").
An Explore with a worksheet gets the lesson page's worksheet area (X below). The rest are in explores.py and have no such area.


Mike, 17 Dec 2026: "we need to have the exact same design for the explore area. In other words, don't rewrite this."
So the design is not written here. The styles, the menu ball, the viewer and the footer are cut whole from a saved copy of a
lesson page on musictechstudio.co.uk (lesson-page.html, beside this file); this only puts an Explore's words and files in.
When the lesson page changes, save it again over lesson-page.html and run:  python3 scripts/explore-pack/build.py
Needs the built sheets (_sandbox/worksheet-spike-throwaway/free/explore-*), pdftoppm and Pillow.
A free sheet's files are copied here. A members' sheet links to the member site, as a members' lesson does.
"""
import html, json, pathlib, re, shutil, subprocess, sys, tempfile
from PIL import Image
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from explores import E as PLAIN
HERE = pathlib.Path(__file__).resolve().parent; ROOT = HERE.parents[1]; OUT = HERE.parents[1] / "public/explore"
WS = pathlib.Path.home() / "Obsidian/_sandbox/worksheet-spike-throwaway"
sys.path.insert(0, str(WS / "tools"))
T = (HERE / "lesson-page.html").read_text()
MAIN, MEMBER = "https://musictechstudio.co.uk", "https://member.musictechstudio.co.uk"
WORK = "https://workshops.musictechstudio.co.uk"
E = lambda s: html.escape(s, quote=False)

def cut(a, b, start=0, inc=True):
    i = T.index(a, start); j = T.index(b, i); return T[i:j + (len(b) if inc else 0)]
STYLE = cut("<style>", "</style>")
BALLCSS = cut("<style>\n  /* The ball", "</style>")
LOCK = re.search(r'<svg class="lk".*?</svg>', T)[0]
# The top bar (22 Dec 2026, Mike: "We need to have a universal way of looking at this") is the one bar every Music Tech Studio
# site shares, not the lesson page's own: lib/mts-bar.json holds its HTML, public/mts-bar.css its look, public/mts-bar.js what it
# does. All three are copies of the kit (Professional (AI)/mts-shared-step3, mts-shared at go-live), never edited here;
# tests/mts-bar.test.mjs checks them and checks that every page carries the bar whole. BARCSS is the little this site adds for
# the ball: it lies over the bar (z 100), the bar's name gives way to the ball's, as the old bar's did, and the ball's name is
# in the bar's ink while the bar is still on screen.
NAV = json.loads((ROOT / "lib/mts-bar.json").read_text())["html"].replace("{{HERE}}", "explore") + '\n<script src="/mts-bar.js"></script>'
BARCSS = '<link rel="stylesheet" href="/mts-bar.css">\n<style>.mts-ball { z-index: 101 } .mts-bar nav.nav .brand.mts-ball-held { color: transparent } .mts-ball:not(.is-rest) .mts-ball-btn .word { color: #1d1f21 }</style>'
FOOT = re.sub(r'href="/', f'href="{MAIN}/', cut("<footer>", "</footer>")).replace('href="https://resources.musictechstudio.co.uk/"', 'href="/"')
FOOT = re.sub(r"</nav>.*?</div>", "</nav>Ableton and Live are trademarks of Ableton AG. Music Tech Studio is independent and is not affiliated with, authorised, sponsored or endorsed by Ableton AG.</div>", FOOT, flags=re.S)
assert FOOT.count('</nav>') == 1
FOOT = FOOT.replace('</nav>', '<a href="#" id="cookie-prefs">Cookie preferences</a></nav>')
COPYJS = cut("<script>\n  const msg", "</script>")
BALLJS = cut("<script>\n// The ball", "</script>")
VIEWJS = cut("<script>\n(function(){\n  const vimg", "</script>")
# Visitor counting (Mike, 17 Dec 2026: "Add the counting"), as on the rest of this site, not as on the lesson page: this site's
# privacy page says PostHog runs "only with your consent". So the same cookie question (words from lib/consentWords.js, look from
# components/CookieBanner.jsx), the same mts_consent cookie, and the same settings as app/posthog-provider.js, started on Accept.
_w = json.loads(subprocess.run(["node", "--input-type=module", "-e", "import * as w from './lib/consentWords.js'; console.log(JSON.stringify({...w.COOKIE_WORDS, ask: w.ASK_SCRIPT, id: w.ASK_ID}))"],
    cwd=ROOT, capture_output=True, text=True, check=True).stdout)
_css = re.search(r"<style>\{`(.*?)`\}</style>", (ROOT / "components/CookieBanner.jsx").read_text(), re.S)[1]
ASK = f'<script>{_w["ask"]}</script>'
COOKIE = f"""<section aria-label="Cookies" data-cookie-banner class="mts-cookie">
  <p><strong>{_w["head"]}</strong> {_w["body"]} <a href="{_w["more"]}">Read more</a>.</p>
  <div class="mts-cookie-btns"><button type="button" data-consent="all">{_w["yes"]}</button><button type="button" data-consent="essential">{_w["no"]}</button></div>
  <style>{_css}</style>
</section>"""
_loader = re.search(r"!function\(t,e\)\{var o,n,p,r;.*?\n", T)[0].strip()
COUNT = """<script>
(function(){
  const said = () => (document.cookie.match(/(?:^|;\\s*)mts_consent=([^;]+)/) || [])[1];
  let on = false;
  function count(){
    if (on) return; on = true;
    """ + _loader + """
    posthog.init('""" + re.search(r"phc_\w+", T)[0] + """', {
      api_host: 'https://eu.i.posthog.com', capture_pageview: true, capture_pageleave: true, cross_subdomain_cookie: true,
      disable_session_recording: true, disable_surveys: true, mask_all_text: true, mask_all_element_attributes: true
    });
  }
  if (said() === 'all') count();
  document.querySelectorAll('[data-consent]').forEach(b => b.addEventListener('click', () => {
    const h = location.hostname, d = h.endsWith('musictechstudio.co.uk') ? '; domain=.musictechstudio.co.uk' : '';
    document.cookie = 'mts_consent=' + b.dataset.consent + '; path=/; max-age=31536000; SameSite=Lax' + d;
    document.getElementById('""" + _w["id"] + """')?.remove(); document.querySelector('.mts-cookie').style.display = '';
    if (b.dataset.consent === 'all') { if (on) posthog.opt_in_capturing(); else count(); }
    else if (on) { posthog.opt_out_capturing(); posthog.reset(); }
  }));
  document.getElementById('cookie-prefs')?.addEventListener('click', e => {
    e.preventDefault(); const s = document.querySelector('.mts-cookie'); s.style.display = 'flex'; s.scrollIntoView({block: 'start'}); s.querySelector('button').focus();
  });
})();
</script>"""
MEM = f'<span class="tag mem" title="For members">{LOCK}Members</span>'
FREE = '<span class="tag free">Free</span>'

# slug: name, spec, topic id here, topic name, learn slug, the Explore's address, shot, members-only Explore, free sheet, key words, lede,
# what is on the sheet, and one way to run it (minutes from the teacher's note on the sheet's answers)
X = {
"eq-bench": dict(name="EQ bench", spec="1.11", topic="eq", tname="EQ", learn="eq-filters", url="/eq-bench", shot="n-eq", free=True, total=60,
  words="Gain, Frequency, Q, Shelf, Filter", lede="Real drums, an 808, a vocal and stabs through a real EQ. Clear the lows under a voice, turn lows down without losing them, find a problem and cut it, and make a telephone voice.",
  run=[(12, "Section 1: meet the EQ"), (24, "Sections 2 to 4: three moves for a mix"), (24, "Sections 5 to 7: telephone voice, draw it, too far")]),
"modulation-pedals": dict(name="Modulation pedals", spec="1.12", topic="modulation", tname="Modulation", learn="modulation", url=WORK + "/pedals/", shot="n-ped", total=65,
  words="LFO, Rate, Depth, Tremolo, Chorus, Flanger, Phaser", lede="Four pedals on a guitar. Give a part a rhythm, make one guitar sound like two, build up to a chorus, and move a part that sits still.",
  run=[(12, "Section 1: meet the pedals"), (12, "Section 2: tremolo in time"), (20, "Sections 3 to 5: chorus, flanger, phaser"), (21, "Sections 6 and 7: copy a sound, too far")]),
"tune-the-take": dict(name="Tune the take", spec="1.7", topic="pitch-rhythm-correction", tname="Pitch and rhythm correction", learn="pitch-correction", url=WORK + "/tune-the-take/", shot="tt2", total=60,
  words="Pitch editor, Cents, Custom scale, Response time, Vibrato", lede="One sung phrase with one bad word. Fix that word by hand, tell the tuner which notes are allowed, then choose between a natural vocal and a robotic one.",
  run=[(20, "Sections 1 and 2: the tuner, one bad word"), (20, "Sections 3 and 4: the scale, the response time"), (20, "Sections 5 to 7: put it together")]),
"inside-the-monitor": dict(name="Inside the Monitor", spec="2.2", topic="monitor-speakers", tname="Monitor speakers", learn="monitor-speakers", url=WORK + "/monitor-speakers/", shot="n-mon-ex", members=True, total=60,
  words="Woofer, Tweeter, Crossover, Active, Passive, Nearfield", lede="Take a monitor apart in 3D. Hear what each driver plays, move the speaker towards a wall and hear the bass grow, then check a mix on a phone speaker.",
  run=[(12, "Section 1: take it apart"), (12, "Sections 2 and 3: the drivers, plugging it in"), (24, "Sections 4 and 5: the wall, the phone check"), (12, "Sections 6 and 7: limits, an exam question")]),
"record-level": dict(name="Set the record level", spec="2.6", topic="levels", tname="Levels", learn="levels", url=WORK + "/record-level/", shot="n-rec-g38", total=70,
  words="Gain, Headroom, Clipping, Noise floor, Peak, RMS", lede="A preamp, a needle and a meter. Leave room for the loud bit, catch a take before it clips, keep the hiss down, and finish with a clean bounce.",
  run=[(20, "Sections 1 and 2: the preamp, headroom"), (15, "Section 3: clipping"), (20, "Sections 4 and 5: hiss, meters"), (15, "Sections 6 to 8: the bounce, an exam question")]),
}

# 22 Dec 2026 (Mike: "we need to get this up in there"): every Explore in explores.py now has a worksheet too. Its words stay in
# explores.py; this adds one way to run it. dir = the sheet's folder name where it is not the Explore's. Its picture is shots/<slug>.webp.
END8, END9 = "Sections 7 and 8: an exam question, your own studio", "Sections 8 and 9: an exam question, your own studio"
RUN = {
"inside-the-microphone": [(20, "Sections 1 and 2: the dynamic, the condenser"), (20, "Sections 3 and 4: phantom power, the ribbon"), (20, "Sections 5 to 7: switches, distance, the right microphone"), (15, END9)],
"the-recording-angle": [(20, "Sections 1 and 2: XY, a spaced pair"), (20, "Sections 3 and 4: ORTF, a mono check"), (20, "Sections 5 to 7: polarity, M/S, the right pair"), (15, END9)],
"synth-bench": [(15, "Sections 1 and 2: the raw sound, the filter"), (20, "Sections 3 and 4: the shape of a note, movement"), (20, "Sections 5 and 6: a bass into a pad, judge a bass"), (10, END8)],
"sampling": [(20, "Sections 1 and 2: catch a bar, put it in time"), (20, "Sections 3 and 4: clicks, one clean note"), (20, "Sections 5 and 6: a bass line, two pads"), (10, END8)],
"sequence-bench": [(15, "Sections 1 and 2: the sequencer, a beat by hand"), (15, "Sections 3 and 4: a bass line, the hi-hats"), (20, "Sections 5 and 6: shape the notes, a groove"), (10, END8)],
"piano-roll": [(15, "Sections 1 and 2: read the roll, write a bar"), (15, "Sections 3 and 4: shape the hits, quantise"), (20, "Sections 5 and 6: the feel, a bass ready to mix"), (10, END8)],
"edit-bench": [(15, "Sections 1 and 2: where to cut, close the gap"), (15, "Sections 3 and 4: the crossfade, its length and shape"), (15, "Sections 5 and 6: the tail, a new edit"), (10, END8)],
"clean-up-the-take": [(15, "Sections 1 and 2: top and tail, cut a knock"), (15, "Sections 3 and 4: a click, a fade"), (20, "Sections 5 and 6: a crossfade, a whole take"), (10, END8)],
"automation-lane": [(15, "Sections 1 and 2: read the lane, mend the pan"), (15, "Sections 3 and 4: how the value travels, a swell"), (20, "Sections 5 and 6: record a move, a filter build"), (10, END8)],
"draw-the-move": [(15, "Sections 1 and 2: a line, a jump"), (15, "Sections 3 and 4: the pencil, a smooth move"), (20, "Sections 5 and 6: a filter, match by ear"), (10, END8)],
"level-the-track": [(25, "Sections 1 and 2: even out a vocal, set a ceiling"), (20, "Sections 3 and 4: attack, release"), (20, "Sections 5 and 6: duck the chords, match by ear"), (5, END8)],
"open-the-gate": [(20, "Sections 1 and 2: clean the gaps, keep the note endings"), (20, "Sections 3 and 4: tighten a snare, chop a pad"), (10, "Section 5: gate to the beat"), (10, "Sections 6 and 7: an exam question, your own studio")],
"dynamics-bench": [(15, "Sections 1 and 2: in and out, a compressor's curve"), (15, "Sections 3 and 4: the corner, a limiter"), (20, "Sections 5 and 6: the quiet parts, a squashed vocal"), (10, END8)],
"delay-bench": [(15, "Sections 1 and 2: hear the delay, thicken or echo"), (15, "Sections 3 and 4: the next line, behind the voice"), (15, "Section 5: judge a delay"), (10, "Sections 6 and 7: an exam question, your own studio")],
"match-the-echo": [(15, "Sections 1 and 2: repeats, in time with the song"), (20, "Sections 3 and 4: how long they carry on, milliseconds"), (20, "Sections 5 and 6: out of the way, match by ear"), (10, END8)],
"reverb-bench": [(15, "Sections 1 and 2: the space, the tail"), (15, "Sections 3 and 4: a gap, a bright tail"), (15, "Sections 5 and 6: balance and sends, the right space"), (10, END8)],
"reverb-by-ear": [(10, "Sections 1 and 2: what reverb adds, three spaces"), (15, "Sections 3 and 4: reverb time, how wet"), (15, "Sections 5 and 6: five blind rounds, exam words"), (10, END8)],
"balance-desk": [(20, "Sections 1 and 2: the faders, a balance from the vocal"), (15, "Sections 3 and 4: the part that is out, synth and vocal"), (20, "Sections 5 and 6: pan and mono, front to back"), (15, END8)],
"acoustics-bench": [(15, "Sections 1 and 2: the room, the walls"), (15, "Sections 3 and 4: next door, live or dead"), (15, "Sections 5 and 6: a reflection, your ears"), (10, END8)],
"inside-the-lead": [(15, "Sections 1 and 2: the plugs, the XLR pins"), (15, "Sections 3 and 4: two jacks, the signal twice"), (20, "Sections 5 and 6: hum, unbalanced leads"), (15, END8)],
"adc-explorer": [(15, "Sections 1 and 2: sound into numbers, the sample rate"), (15, "Sections 3 and 4: false tones, levels"), (15, "Sections 5 and 6: noise, settings for the job"), (10, END8)],
"oscilloscope": [(15, "Sections 1 and 2: the screen, the time base"), (15, "Sections 3 and 4: height, pitch from the trace"), (15, "Sections 5 and 6: the shapes, an unknown trace"), (10, END8)],
"squared-paper": [(15, "Sections 1 and 2: the squares, the axes"), (15, "Sections 3 and 4: a set period, period from a frequency"), (20, "Sections 5 and 6: an octave, level and polarity"), (10, END8)],
}
DIR = {"sampling": "from-the-record-to-the-keys"}
NUM = "no one two three four five six seven eight nine".split()

def head(at, title, desc): return f'''<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<!-- Built by scripts/explore-pack/build.py from a lesson page on musictechstudio.co.uk. Do not edit by hand. -->
<link rel="canonical" href="https://resources.musictechstudio.co.uk{at}">
<meta name="description" content="{html.escape(desc)}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Public+Sans:wght@300;400;500;600;700&display=swap" rel="stylesheet">
{STYLE}
{BALLCSS}
{BARCSS}
{ASK}
<link rel="icon" href="https://musictechstudio.co.uk/icon.svg" type="image/svg+xml" sizes="any">
</head>
<body>

{COOKIE}
{NAV}

'''

TOPICS = {t["explore"]: t for t in json.loads((ROOT / "lib/naming.json").read_text())["topics"] if t["explore"]}
assert set(RUN) == set(PLAIN), set(RUN) ^ set(PLAIN)
for _k, (_n, _spec, _topic, _learn, _url, _mins, _mem, _words, _lede, _do, _learns) in PLAIN.items():
    _w = (WS / f"free/explore-{DIR.get(_k, _k)}/worksheet.md").read_text()
    X[_k] = dict(name=_n, spec=_spec, topic=_topic, tname=TOPICS[_topic]["name"], learn=_learn, url=_url, members=_mem, words=_words, lede=_lede,
                 total=int(re.search(r"About (\d+) minutes", _w)[1]), run=RUN[_k], dir=DIR.get(_k, _k), pic=HERE / f"shots/{_k}.webp")
PLAIN = {}
def every():
    """All the Explores in spec order: (slug, name, topic id, spec, members, has a worksheet)."""
    a = [(k, v[0], v[2], v[1], v[6], False) for k, v in PLAIN.items()] + [(k, v["name"], v["topic"], v["spec"], bool(v.get("members")), True) for k, v in X.items()]
    return sorted(a, key=lambda z: [int(n) for n in z[3].split(".")] + [list(TOPICS).index(z[2])])
def crumb(topic, spec, name):      # a topic with one Explore has nothing more on its own page, so it is not a link
    n = sum(1 for z in every() if z[2] == topic) + (topic == "microphones")      # The Recording Angle is listed there too
    return f'<a href="/topic/{topic}">{spec} {name}</a>' if n > 1 else f"{spec} {name}"
WALK = {"synthesis", "sampling", "midi", "dynamics", "eq", "delay", "reverb", "leads-and-signals", "digital-analogue", "numeracy"}      # topics with a walkthrough (lib/learn/topics)
QUIZ = {"dynamics", "midi"}      # KEEP_PRACTICE in app/topic/[topicId]/page.js
def practice(topic):
    """What the topic page also linked to, so nothing is lost by going past it."""
    a = ([f'<a href="/learn/{topic}">Walkthrough</a>'] if topic in WALK else []) + ([f'<a href="/revise/{topic}">Practice questions</a> {MEM}', f'<a href="/exam/{topic}">Exam mode</a> {MEM}'] if topic in QUIZ else [])
    return "".join(f"\n      <p>{z}</p>" for z in a)

def plain(slug):
    name, spec, topic, learn, url, mins, members, words, lede, do, learns = PLAIN[slug]
    out = OUT / slug; shutil.rmtree(out, ignore_errors=True); (out / "shots").mkdir(parents=True); at = f"/explore/{slug}"
    shutil.copy(HERE / f"shots/{slug}.webp", out / "shots/explore.webp"); w, h = Image.open(out / "shots/explore.webp").size
    tname = TOPICS[topic]["name"]; tab = ' target="_blank" rel="noopener"'; tag = MEM if members else FREE
    B = lambda t: re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", E(t))
    steps = "\n".join(f'      <li style="grid-template-columns:56px minmax(0,1fr)"><span class="n display">{i}</span><p style="grid-column:2"><b>{E(t)}</b> {B(l)}</p></li>' for i, (t, l) in enumerate(do, 1))
    a = every(); i = [z[0] for z in a].index(slug); pair = {topic} | ({"microphones", "stereo"} if slug in ("inside-the-microphone", "the-recording-angle") else set()); same = [z for z in a if z[2] in pair]; rest = [z for z in a[i + 1:] + a[:i] if z[2] not in pair]
    more = "\n".join(f'        <li><span class="n display">{z[3]}</span><div><h3><a href="/explore/{z[0]}">{z[1]}</a> {MEM if z[4] else FREE}</h3><p>{TOPICS[z[2]]["name"]}{", with a worksheet" if z[5] else ""}</p></div></li>' for z in ([z for z in same if z[0] != slug] + rest)[:3])
    (out / "index.html").write_text(head(at, f"{name} · Explore · Music Tech Studio", lede) + f'''<main class="wrap">
  <p class="crumb"><a href="/">Explore</a> › {crumb(topic, spec, tname)} › {name}</p>

  <div class="hero">
    <div>
      <p class="kicker">{spec} {tname.upper()} · EXPLORE</p>
      <h1 class="display">{name}</h1>
      <p class="lede">{E(lede)}</p>
      <div class="meta">{tag}<span class="ctl">{words}</span></div>
      <p class="fp-key">{(mins + ("." if "headphones" in mins else ", with headphones.")) if mins else "Headphones help."}</p>
      <div class="go">
        <a class="btn dark" href="{url}"{tab}>Open the Explore →</a>
      </div>
    </div>
    <div class="plate"><img src="/explore/{topic}.webp" alt="" width="560" height="560"></div>
  </div>

  <section class="band two">
    <div class="side">
      <h2 class="display">What you'll learn</h2>
    </div>
    <ul class="learn">
{chr(10).join(f"      <li>{E(l)}</li>" for l in learns)}
    </ul>
  </section>

  <section class="band two" id="do">
    <div class="side">
      <h2 class="display">What you do</h2>
    </div>
    <div>
      <figure class="viewer" style="position:static;margin-bottom:32px">
        <a href="{url}"{tab}><img src="{at}/shots/explore.webp" alt="{html.escape(name)} on screen" width="{w}" height="{h}" loading="lazy"></a>
        <figcaption>{E(name)} on screen</figcaption>
      </figure>
      <ol class="steps">
{steps}
      </ol>
    </div>
  </section>

  <section class="band two">
    <div class="side">
      <h2 class="display">Where it fits</h2>
      <p>Topic {spec}, {tname}. Use it after the chapters.</p>
      <p><a href="{MEMBER}/member/topics/{learn}">Read the chapters, free</a></p>{practice(topic)}
    </div>
    <div>
      <p class="kicker">MORE TO EXPLORE</p>
      <ol class="course" style="margin-top:14px">
{more}
      </ol>
      <div class="around"><a href="/"><span class="l">Every Explore</span><b>All of Explore</b><span>Every topic, with the worksheets marked.</span></a></div>
    </div>
  </section>
</main>

{FOOT}

{BALLJS}
{COUNT}
</body>
</html>
''')
    print(slug, len(do), "jobs")

def sheet(slug):
    d = WS / f"free/explore-{X[slug].get('dir', slug)}"; s = (d / "worksheet.md").read_text()
    learn = re.findall(r"^> - (.+)$", s[:s.index("\n## ")], re.M)
    secs = []
    for b in re.split(r"^## ", s, flags=re.M)[1:]:
        t, _, body = b.partition("\n")
        why = re.search(r"\*\*Why do this\?\*\* (.+)", body)
        line = why[1] if why else None
        if line:    # the first sentence, and a second when the first is short
            p = re.split(r"(?<=[.?]) ", line); line = p[0] if len(p[0]) > 70 or len(p) < 2 else " ".join(p[:2])
        marks = sum(int(m) for m in re.findall(r"\((\d+) marks?\)", body))
        if t.startswith("Use it"): k, kw, line = "Make", "m", "The same moves on the student’s own work, after the sheet."
        elif not why: k, kw, line = "Explain", "e", {"Put it together": "Three short tasks on the screen, then a table to finish.", "Put the moves together": "A drawing: three EQ moves for a muddy vocal, on one graph."}.get(t, "One longer question, written the way the paper asks.") 
        else: k, kw = "Try", "t"
        secs.append((t, k, kw, line, marks))
    marks = sum(x[4] for x in secs)
    q = len(re.findall(r"(?:^\| |^\*\*)\d\.\d+", s, re.M))
    twenty = re.search(r"Only 20 minutes\?\*\* Set (sections [^.]+)\.", (d / "answers.md").read_text())[1]
    return d / "downloads", learn, secs, marks, q, twenty

def pages(pdf): return int(re.search(r"Pages:\s+(\d+)", subprocess.run(["pdfinfo", pdf], capture_output=True, text=True).stdout)[1])
def first_page(pdf, to):
    with tempfile.TemporaryDirectory() as t:
        subprocess.run(["pdftoppm", "-r", "200", "-f", "1", "-l", "1", "-singlefile", "-png", pdf, t + "/p"], check=True)
        im = Image.open(t + "/p.png").convert("RGB"); im.thumbnail((1141, 1614)); im.save(to, quality=88); return im.size

def build(slug):
    x = X[slug]; free = x.get("free"); src, learn, secs, marks, nq, twenty = sheet(slug)
    out = OUT / slug; shutil.rmtree(out, ignore_errors=True); (out / "shots").mkdir(parents=True)
    f = f"explore-{x.get('dir', slug)}"; at = f"/explore/{slug}"; wpdf, apdf = src / f"{f}-worksheet.pdf", src / f"{f}-answers.pdf"
    ws, an = first_page(wpdf, out / "shots/worksheet.webp"), first_page(apdf, out / "shots/answers.webp")
    from make_explore_figures import load
    im = Image.open(x["pic"]).convert("RGB") if "pic" in x else load(x["shot"]); im.thumbnail((1920, 1920)); im.save(out / "shots/explore.webp", quality=86)
    if free:
        for a in (f"{f}-worksheet.pdf", f"{f}-worksheet.docx", f"{f}-answers.pdf", "onenote.html"):
            (out / "downloads").mkdir(exist_ok=True); shutil.copy(src / a, out / "downloads" / a)
    dl = f"{at}/downloads"; mem = f"{MEMBER}/member/worksheets#{f}"
    tab = ' target="_blank" rel="noopener"'; openx = f'<a href="{x["url"]}"{tab}>Open the Explore</a>'
    locked = f'<a class="mem" href="{mem}"{tab}>{LOCK}Members: open</a>'
    wget = f'<a href="{dl}/{f}-worksheet.pdf" target="_blank">Print</a><a href="{dl}/{f}-worksheet.docx" download>Word</a><a id="copy" role="button" tabindex="0" style="cursor:pointer">Copy to OneNote</a>' if free else locked
    aget = f'<a href="{dl}/{f}-answers.pdf" target="_blank">PDF</a>' if free else locked
    wp, ap = pages(wpdf), pages(apdf); m = "" if free else " · members"; jobs = sum(1 for s in secs if s[1] == "Try")
    def item(id, size, href, cap, name, who, text, get, on=""):
        return f'''          <li data-id="{id}"{on} data-img="{at}/shots/{id}.webp" data-w="{size[0]}" data-h="{size[1]}" data-open="{href}" data-cap="{cap}">
            <button type="button" class="pick"><img src="{at}/shots/{id}.webp" alt="" width="{size[0]}" height="{size[1]}" loading="lazy"><span><b>{name}</b><em>{who}</em><span>{E(text)}</span></span></button>
            <div class="get">{get}</div>
          </li>'''
    whref = f"{dl}/{f}-worksheet.pdf" if free else mem; ahref = f"{dl}/{f}-answers.pdf" if free else mem
    items = "\n".join([
        item("explore", im.size, x["url"], "The Explore on screen", "The Explore on screen", "On the board, or each student", "The controls to move and the sound that changes. Headphones on.", openx),
        item("worksheet", ws, whref, f"Worksheet, {wp} pages", "Worksheet", "Each student" + m, f"{NUM[jobs].capitalize()} studio jobs: numbered steps beside pictures of the screen, what to listen for, and {nq} questions ({marks} marks).", wget, ' class="on"'),
        item("answers", an, ahref, f"Answers, {ap} pages" + ("" if free else ", for members"), "Answers", "For you" + m, "A teacher’s note, the spec points it covers, and the answer to every question.", aget)])
    G = {3: [1, 3, 5], 4: [1, 2, 4, 5]}[len(x["run"])]
    scale = min(1, 20 / max(n for n, _ in x["run"]))    # the lesson page draws a phone's bars at 5% a minute, so 20 is the widest
    period = "\n".join(f'      <button type="button" style="--f:{n * scale:g}" class="g{g}" data-show="worksheet"><i></i><b>{n} min</b><span>{E(t)}</span></button>' for (n, t), g in zip(x["run"], G))
    steps = "\n".join(f'      <li><span class="n display">{i}</span><span class="k {kw}">{k}</span><p><b>{E(t)}{"" if t[-1] in ".?!" else "."}</b> {E(l.replace("**", ""))}</p></li>' for i, (t, k, kw, l, _) in enumerate(secs, 1))
    a = every(); i = [z[0] for z in a].index(slug); pair = {x["topic"]} | ({"microphones", "stereo"} if slug in ("inside-the-microphone", "the-recording-angle") else set()); same = [z for z in a if z[2] in pair]; rest = [z for z in a[i + 1:] + a[:i] if z[2] not in pair]
    others = [f'        <li><span class="n display">{z[3]}</span><div><h3><a href="/explore/{z[0]}">{z[1]}</a> {MEM if z[4] else FREE}</h3><p>{TOPICS[z[2]]["name"]}, with a worksheet</p></div></li>' for z in ([z for z in same if z[0] != slug] + rest)[:3]]
    note = "" if free else f'\n        <p class="note">{LOCK}The worksheet and its answers are for members, on the member site\'s Worksheets page. <a href="{MEMBER}/?start">Join for £39 a year</a>.</p>'
    title = f'{x["name"]} and its worksheet · Music Tech Studio'; desc = x["lede"]
    (out / "index.html").write_text(head(at, title, desc) + f'''<main class="wrap">
  <p class="crumb"><a href="/">Explore</a> › {crumb(x["topic"], x["spec"], x["tname"])} › {x["name"]}</p>

  <div class="hero">
    <div>
      <p class="kicker">{x["spec"]} {x["tname"].upper()} · EXPLORE</p>
      <h1 class="display">{x["name"]}</h1>
      <p class="lede">{E(x["lede"])}</p>
      <div class="meta">{MEM if x.get("members") else FREE}<span class="ctl">{x["words"]}</span></div>
      <p class="fp-key">About {x["total"]} minutes with the worksheet. Only 20 minutes? Set {twenty}.</p>
      <div class="go">
        <a class="btn dark" href="{x["url"]}"{tab}>Open the Explore →</a>{MEM.replace("<span ", '<span style="align-self:center" ', 1) if x.get("members") else ""}
        <a class="btn" href="#pack">See the worksheet</a>
      </div>
    </div>
    <div class="plate"><img src="/explore/{x["topic"]}.webp" alt="" width="560" height="560"></div>
  </div>

  <section class="band" id="pack">
    <div class="two">
      <div class="side">
        <h2 class="display">The worksheet</h2>
      </div>
      <p class="intro" style="margin-top:0">Students work through the Explore with the worksheet beside it, about {x["total"]} minutes in all. Every section stands on its own, so set one, or all of it over two or three sittings. Click a page to see it.</p>
    </div>

    <div class="period" role="group" aria-label="One way to run it, about {x["total"]} minutes">
{period}
    </div>

    <div class="pack">
      <figure class="viewer" id="viewer">
        <a id="vlink" href="{whref}" target="_blank" rel="noopener"><img id="vimg" src="{at}/shots/worksheet.webp" alt="The worksheet, page 1" width="{ws[0]}" height="{ws[1]}"></a>
        <figcaption id="vcap">Worksheet, {wp} pages</figcaption>
      </figure>

      <div>
        <ol class="items" id="items">
{items}
        </ol>
        <p class="msg" id="msg" role="status"></p>{note}
      </div>
    </div>
  </section>

  <section class="band two">
    <div class="side">
      <h2 class="display">What you'll learn</h2>
    </div>
    <ul class="learn">
{chr(10).join(f"      <li>{E(l)}</li>" for l in learn)}
    </ul>
  </section>

  <section class="band two">
    <div class="side">
      <h2 class="display">How it runs</h2>
      <p>{NUM[len(secs)].capitalize()} sections, about {x["total"]} minutes: for class or homework.</p>
    </div>
    <ol class="steps">
{steps}
    </ol>
  </section>

  <section class="band two">
    <div class="side">
      <h2 class="display">Where it fits</h2>
      <p>Topic {x["spec"]}, {x["tname"]}. Set it after the chapters.</p>
      <p><a href="{MEMBER}/member/topics/{x["learn"]}">Read the chapters, free</a></p>{practice(x["topic"])}
    </div>
    <div>
      <p class="kicker">MORE TO EXPLORE</p>
      <ol class="course" style="margin-top:14px">
{chr(10).join(others)}
      </ol>
      <div class="around"><a href="/"><span class="l">Every Explore</span><b>All of Explore</b><span>Every topic, with the worksheets marked.</span></a></div>
    </div>
  </section>
</main>

{FOOT}

{copyjs(dl) if free else ""}
{BALLJS}
{VIEWJS}
{COUNT}
</body>
</html>
''')
    print(slug, f"{wp}pp, {nq} questions, {marks} marks, run {sum(n for n, _ in x['run'])}/{x['total']}")

def copyjs(dl):
    # The host drops ".html" from addresses, so ask for the file without it; a missing file must say so, not copy the error page.
    ask = f"await (await fetch('{dl}/onenote')).text()"
    js = COPYJS.replace("/lessons/gate-threshold/downloads/onenote", dl + "/onenote")
    assert js.count(ask) == 1
    return js.replace(ask, f"await fetch('{dl}/onenote').then(r => {{ if (!r.ok) throw new Error('the file is missing'); return r.text(); }})")

if __name__ == "__main__":
    sys.path.insert(0, str(WS))
    for s in X: build(s)
    for s in PLAIN: plain(s)
    # the topic pages' short lists use the same line as the page each name opens
    (ROOT / "lib/explore-ledes.json").write_text(json.dumps({**{k: v[8] for k, v in PLAIN.items()}, **{k: v["lede"] for k, v in X.items()}}, indent=1, ensure_ascii=False) + "\n")
