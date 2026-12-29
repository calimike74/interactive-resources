// The Balance Desk's three levels, as three jobs (the pattern set on the
// Delay bench, 27 Aug 2026):
//
//   Core       the bench SHOWS: names what you hear and says what to try.
//   A-level    the bench JUDGES the way the paper does: the fault it heard,
//              the line of the scheme the mix sits on, the change, each part
//              tagged with the half of the mark it earns.
//   Extension  the bench OPENS THE MACHINE: what the examiner did to the
//              files, why a fader is not a level, what masking is and what
//              mono does to a pan.
//
// Every examiner's sentence quoted here is from the 9MT0 mark schemes and
// Principal Examiner reports as held in the vault's per-question files
// (1.13 Balance and Blend/05 - Assessment Tools/Past Paper Questions):
// 2018 AS Q5(e), 2019 A Q5(f), 2020 A Q5(f), 2022 A Q5(f), 2023 A Q5(g),
// 2024 A Q5(g), 2024 AS Q5(e), 2025 A Q5(e). Pure functions over the
// model's numbers; BalanceDesk renders them.

import { STEMS, SONGS, BAND_SHORT, band, faults, hierarchy, masking, pairOf, delta, maskingExtra, maskingAdded, bandWords, panWord, sendWord, deltaWord, fmtDb, FLOOR, TOL, STEM_IDS } from './balance-model.js';

export const DEPTH_LINES = {
    core: 'the tool names what you are hearing and tells you what to try, one fader at a time. The stage is the mix seen from above: each dot is a part, left to right is its pan, nearer you is louder as you hear it (not the fader number: the files are not equally loud), and a halo is its reverb. Hold the button in the play column to hear the reference on the same beat.',
    alevel: "the tool now judges your balance: what it hears as AO3, and how well the mix works plus what to fix as AO4. Under the stereo picture, every part's live spectrum sits on one axis: where two ride together, the shaded region is masking.",
    extension: 'the tool shows how it works inside: what was done to each file before you got it, why a fader at unity is not a level, how the ear weights what it hears, what masking is in a spectrum, and what folding the mix to mono does to every pan.',
};

export const DEPTH_TEACH = {
    alevel: 'Write it in that order: what you hear and where it sits in the spectrum are AO3; what it does to the mix and how to fix it are AO4.',
    extension: 'Going deeper than the syllabus, this shows why the balance judgements work and where a mix engineer starts.',
};

const seg = (ao, text) => ({ ao, text });
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const said = (id) => STEMS[id].said;
// the backing vocals', the drums'; a singular (the bass's) keeps its s
const saidPoss = (id) => (said(id).endsWith('s') && !said(id).endsWith('ss') ? `${said(id)}'` : `${said(id)}'s`);
const hasHave = (id) => (id === 'drums' || id === 'bvox' ? 'have' : 'has');
const isAre = (id) => (id === 'drums' || id === 'bvox' ? 'are' : 'is'); // "the drums are", not "is"

// ---- Core: the hearing line and the next move -----------------------------
export function hearingLine(state) {
    const h = hierarchy(state);
    const fs = faults(state);
    const top = said(h.top);
    if (fs.some((f) => f.kind === 'missing')) {
        const m = fs.find((f) => f.kind === 'missing');
        return `You are hearing the mix with ${said(m.stem)} gone: the fader is at the floor. Every part needs to be heard in the mix, so bring it back before anything else.`;
    }
    if (state.presetId === 'supplied') {
        return `You are hearing the five raw stems as they arrived, every fader at unity: ${top} on top, the vocal somewhere behind the bass and the synth. Nothing about the fader positions tells you that; only listening does.`;
    }
    if (fs.length === 0) return `You are hearing the balance the track was released with: the vocal on top, the drums driving under it, the bass present, the backing vocals and the synth blended behind. Hold the reference and nothing should change.`;
    const bits = [];
    if (!h.vocalOnTop) bits.push(`the vocal is not on top, ${top} is`);
    const loud = fs.filter((f) => f.kind === 'loud' || f.kind === 'dominant').map((f) => said(f.stem));
    const quiet = fs.filter((f) => f.kind === 'quiet' || f.kind === 'buried').map((f) => said(f.stem));
    if (loud.length) bits.push(`${loud.join(' and ')} ${loud.length > 1 ? 'sit' : 'sits'} over where ${loud.length > 1 ? 'they were' : 'it was'} released`);
    if (quiet.length) bits.push(`${quiet.join(' and ')} ${quiet.length > 1 ? 'are' : 'is'} under`);
    const mk = fs.find((f) => f.kind === 'masking');
    if (mk) bits.push(`${said(mk.stem)} and ${said(mk.with)} share ${bandWords(mk.bands)}`);
    const pc = fs.find((f) => f.kind === 'offCentre');
    if (pc) bits.push(`${said(pc.stem)} ${hasHave(pc.stem)} left the centre`);
    const w = fs.find((f) => f.kind === 'washed');
    if (w) bits.push('the vocal is washed back in the reverb');
    return `You are hearing a mix where ${bits.join('; ')}.`;
}

export function nextMove(state) {
    const fs = faults(state);
    if (!fs.length) return 'hold the reference and listen for any part that moves; then press Drums too quiet and hear the most common mix fault';
    const m = fs.find((f) => f.kind === 'missing');
    if (m) return `bring ${said(m.stem)} back up off the floor`;
    const w = fs.find((f) => f.kind === 'washed');
    if (w) return 'turn the vocal\'s send down until it comes to the front again';
    const pc = fs.find((f) => f.kind === 'offCentre');
    if (pc) return `bring ${said(pc.stem)} back to the centre; the low end and the lead belong there`;
    const byLevel = fs.filter((f) => ['loud', 'quiet', 'dominant', 'buried'].includes(f.kind)).sort((a, b) => Math.abs(b.by) - Math.abs(a.by));
    if (byLevel.length) {
        const f = byLevel[0];
        const dir = f.by > 0 ? 'down' : 'up';
        return `${dir === 'up' ? 'push' : 'pull'} ${said(f.stem)} ${dir}, about ${Math.round(Math.abs(f.by))} dB, then hold the reference and check`;
    }
    const u = fs.find((f) => f.kind === 'under');
    if (u) return `lift the vocal until it sits clear of ${said(u.over)}, or ease ${said(u.over)} down`;
    const mk = fs.find((f) => f.kind === 'masking');
    if (mk) {
        if (state.mono) return `ease ${said(mk.with)} down in ${bandWords(mk.bands)}; a pan does nothing in mono`;
        return `pan ${said(mk.stem)} and ${said(mk.with)} apart, or ease the one that matters less down in ${bandWords(mk.bands)}`;
    }
    return 'hold the reference and compare';
}

// ---- A-level: the judge -----------------------------------------------------
const QUOTES = {
    drums: 'the drums sit too far back to drive the track',
    cd: 'leaving the bass and backing vocals at the level they arrived',
    drumsLine: 'the lead vocal sits clearly on top with the drums matching or driving underneath',
    bass: 'the bass is too quiet to hold up the low end',
    over: 'one part sitting too loud or too quiet',
    full: 'the vocal leads cleanly, every part is easy to hear, the bass holds up the low end, nothing clashes and the levels stay steady',
    two: 'A loud synth crowding the vocal is a classic mid-range clash',
};

export function judge({ state, last }) {
    const b = band(state);
    const fs = b.faults;
    const h = hierarchy(state);
    const lineTag = `Balance: ${BAND_SHORT[b.band]}.`;

    // presets the paper wrote
    if (state.presetId === 'reference') {
        return [
            seg(3, `The reference: the vocal on top for the ear, the drums equal under it, the bass present, backing vocals and synth blended behind, nothing shared beyond the release.`),
            seg(4, `${lineTag} Every fader here undoes a level trim built into the raw files: trust your ears, not the fader positions.`),
        ];
    }
    if (state.presetId === 'supplied') {
        return [
            seg(3, `As supplied: every fader at unity and the balance wrong, because the files were trimmed first. Bass and synth over the release, vocal and drums under: ${said(h.top)} ${isAre(h.top)} on top, not the vocal.`),
            seg(4, `${lineTag} Lift the vocal until it is clear, bring the drums up to meet it, pull the rest back: listen, not look.`),
        ];
    }
    if (state.presetId === 'drums') {
        return [
            seg(3, `Drums too quiet: everything at the release except the drums, ${fmtDb(delta(state, 'drums'))} under. The drive has gone; the vocal is on top only because nothing pushes under it.`),
            seg(4, `${lineTag} ${cap(QUOTES.drums)}: push them up until they sit right alongside or just over the vocal.`),
        ];
    }
    if (state.presetId === 'cd') {
        return [
            seg(3, `Bass and BVs loud: the bass ${fmtDb(delta(state, 'bass'))} and the backing vocals ${fmtDb(delta(state, 'bvox'))} over the release. The backing vocals crowd the lead in ${bandWords((pairOf(state, 'bvox') || { bands: [] }).bands) || 'the low mids'}; the low end swamps the kick.`),
            seg(4, `${lineTag} ${cap(QUOTES.cd)} is a common trap: a file that arrives loud should not stay loud. Pull both back until the lead is the only voice on top.`),
        ];
    }
    if (state.presetId === 'synth') {
        return [
            seg(3, `Synth over the vocal: the synth ${fmtDb(delta(state, 'synth'))} over the release, the vocal ${fmtDb(delta(state, 'vocal'))} under, both in the centre, both living in ${bandWords((pairOf(state, 'synth') || { bands: [] }).bands) || 'the low mids'}: the pad masks the lead.`),
            seg(4, `${lineTag} ${QUOTES.two}. Pull the synth back first; if it still crowds the vocal, pan it off centre or ease it down where the vocal lives.`),
        ];
    }
    if (state.presetId === 'buried') {
        return [
            seg(3, `Vocal buried: every other part at the release, the lead ${fmtDb(delta(state, 'vocal'))} under, so ${said(h.top)} ${isAre(h.top)} on top and the words are gone.`),
            seg(4, `${lineTag} When one part is buried, the whole balance falls apart no matter how tidy the rest sounds, and losing the lead vocal hurts the track most.`),
        ];
    }

    // the control that was touched
    const kind = last ? last.split(':')[0] : 'fader';
    const stem = last && last.includes(':') ? last.split(':')[1] : null;
    if (kind === 'pan' && stem) {
        const p = state.pan[stem];
        const pc = fs.find((f) => f.kind === 'offCentre' && f.stem === stem);
        const mk = fs.find((f) => f.kind === 'masking');
        // "cleared" only if these levels would show a fight for this part with every pan at the centre
        const centred = { ...state, pan: Object.fromEntries(STEM_IDS.map((id) => [id, 0])) };
        const was = maskingExtra(centred) > TOL.maskExtra ? maskingAdded(centred).worst : null;
        const other = was && [was.a, was.b].includes(stem) ? [was.a, was.b].find((x) => x !== stem) : null;
        const relieved = !mk && other && Math.abs(state.pan[stem] - state.pan[other]) >= 0.3;
        return [
            seg(3, `${cap(said(stem))} panned ${panWord(p)}.${pc ? ` The ${stem === 'bass' ? 'low end' : stem === 'drums' ? 'beat' : 'lead'} has left the centre, where a mono-compatible mix keeps it.` : relieved ? ` It and ${said(other)} now sit apart in the stereo field: the region they shared is no longer a fight.` : ' A pan makes space sideways; the level and the region are unchanged.'}`),
            seg(4, `${lineTag}${pc ? ` Bring ${said(stem)} back to the centre; the separation belongs to the backing vocals and the synth.` : relieved ? ' Panning the pair apart cleared the masking without touching a fader: that is what making space sounds like.' : ' Pan the parts that fight for a region apart; keep the vocal, the bass and the kick in the middle.'}`),
        ];
    }
    if (kind === 'send' && stem) {
        const sd = state.send[stem];
        const w = fs.find((f) => f.kind === 'washed');
        return [
            seg(3, `${cap(saidPoss(stem))} send at ${Math.round(sd * 100)}%: ${sendWord(sd)}. Reverb is depth: more of it sits a part further back without its fader moving.${w ? ' The lead has been pushed behind the band.' : ''}`),
            seg(4, `${lineTag}${w ? ' Bring the vocal\'s send down: the lead lives at the front, the room belongs to the parts behind it.' : stem === 'synth' || stem === 'bvox' ? ' The right use of the send: set a pad or the backing vocals back in depth without making them quieter. Reverb alone does not clear masking.' : ' Depth is the fourth of the mixer\'s tools after level, pan and frequency; spend it on the parts that sit behind.'}`),
        ];
    }
    if (kind === 'mono') {
        const mk = masking({ ...state, mono: false }).worst; // who the pans had kept apart
        return [
            seg(3, `${state.mono ? 'Folded to mono' : 'Back in stereo'}: ${state.mono ? 'every pan is back in the centre, so the space a pan made is gone and parts that shared a region share it again' : 'the parts that were panned apart sit apart again'}.${mk && mk.apart >= 0.3 ? ` ${cap(said(mk.a))} and ${said(mk.b)} were panned apart; in mono ${state.mono ? 'they fight' : 'they fought'} for ${bandWords(mk.bands)}.` : ''}`),
            seg(4, `${lineTag} A mix that only works in stereo is not mono-compatible: fix what returns with a fader or an EQ, not a pan.`),
        ];
    }
    // a fader (or nothing yet)
    const target = stem || (fs.length ? fs[0].stem : 'vocal');
    const d = delta(state, target);
    const f = fs.find((x) => x.stem === target);
    const mk = fs.find((x) => x.kind === 'masking');
    const parts = [];
    parts.push(`${cap(said(target))} at ${fmtDb(state.fader[target])} on the fader is ${deltaWord(d)} for the ear${state.fader[target] <= FLOOR ? ', which is gone' : ''}.`);
    if (f && (f.kind === 'under')) parts.push(`${cap(said(h.top))} ${isAre(h.top)} on top instead.`);
    else if (!f && !h.vocalOnTop) parts.push(`The vocal is still not on top: ${said(h.top)} is.`);
    else if (!f && fs.length) parts.push(`${cap(said(fs[0].stem))} is the part still off: ${deltaWord(delta(state, fs[0].stem))}.`);
    if (mk) parts.push(`${cap(said(mk.stem))} and ${said(mk.with)} share ${bandWords(mk.bands)}.`);
    const change = fs.length === 0 ? `Nothing to change: ${QUOTES.full}.`
        : f && f.kind === 'dominant' ? `Pull ${said(target)} back by about ${Math.round(d)} dB so it stops taking over the mix.`
            : f && f.kind === 'buried' ? `Lift ${said(target)} by about ${Math.round(-d)} dB so it is no longer buried.`
                : f && f.kind === 'loud' ? `Ease ${said(target)} down by about ${Math.round(d)} dB and hold the reference to check: ${QUOTES.over} throws the blend off.`
                    : f && f.kind === 'quiet' ? `Bring ${said(target)} up by about ${Math.round(-d)} dB: ${target === 'drums' ? QUOTES.drums : target === 'bass' ? QUOTES.bass : QUOTES.over}.`
                        : f && f.kind === 'under' ? `Lift the vocal until it sits clear of ${said(f.over)}: ${QUOTES.drumsLine}.`
                            : `${cap(nextMove(state))}.`;
    return [seg(3, parts.join(' ')), seg(4, `${lineTag} ${change}`)];
}

// ---- Extension: the machine -----------------------------------------------
export function open({ state, last }) {
    const s = SONGS[state.song];
    const kind = last ? last.split(':')[0] : 'fader';
    const stem = last && last.includes(':') ? last.split(':')[1] : 'vocal';
    if (kind === 'mono') {
        return `Mono is the sum of left and right. Every pan comes back to the centre, so the separation a pan bought is spent, and any two parts that share a region fight for it again. Nothing panned cancels in a mono fold unless the two sides are out of phase; what returns is the masking. That is the mono-compatibility check, and a mix that passes it was balanced with faders and EQ, not with pans.`;
    }
    if (kind === 'send') {
        return `The send takes a copy of ${said(stem)} after its fader into one shared reverb, so the part is heard twice: dry from the front, and reverberant from the room behind it. More send is not quieter; it is further away, because the ear reads the ratio of direct to reverberant sound as distance. Pre-fade sends break that link and the desk's are post-fade on purpose.`;
    }
    if (kind === 'pan') {
        return `A pan is two gains: ${said(stem)} at ${panWord(state.pan[stem])} is a little less in one channel and a little more in the other, following an equal-power law so the level for the ear holds as it moves. Two parts in the same region can be told apart by the ear when they arrive from different places; that is why panning them apart relieves masking without either getting quieter.`;
    }
    const sup = s.supplied[stem];
    const d = delta(state, stem);
    return `${cap(saidPoss(stem))} file was trimmed ${fmtDb(sup)} before you got it, so the fader at unity was never a level: what you hear is the file, plus the trim, plus your fader, weighted the way the ear weights each band (the low end counts for less). At ${fmtDb(state.fader[stem])} the part sits ${fmtDb(d)} from the release. The ladder below draws all four numbers for every part; the bass arrived loud and the vocal arrived quiet, so unity gain gives you the wrong balance straight away.`;
}
