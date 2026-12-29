// The Piano Roll's three levels, as three jobs (the pattern set on the
// Delay bench, 27 Aug 2026):
//
//   Core       the bench SHOWS: names what the roll is playing and says
//              what to try.
//   A-level    the bench JUDGES the way the paper does: the list editor
//              open beside the roll, the papers' questions answered off
//              the file that is loaded, each part tagged with the half of
//              the mark it earns.
//   Extension  the bench OPENS THE MACHINE: the bytes on the wire, the
//              flag bit, the pitch bend's two data bytes and the two ways
//              a DAW displays them.
//
// Every scheme line quoted here is from the 9MT0/04 and 9MT0/41 mark
// schemes as extracted from the vault's exam PDFs (2019 Q2(a)-(c), 2021
// Q1(a)-(c) and Q2(a)-(c), 2022 Q1(b)-(c) and Q4, 2023 Q1(a), Q2(b)-(d),
// Q3(b), 2024 Q1(a)-(c), 2025 Q2(a)-(b) and Q3(d), 2026 Q2(b)-(c)). Pure
// functions over the model; PianoRoll renders them.

import {
    PARTS, KITS, SOUNDS, GRIDS, RANGES, ALL_TASKS, GM_MAP,
    placed, smallestValue, tripletBars, stacked, mapFaults, feelWord, velocityTable, drawCheck, verdict, selectedNote, placedTime,
    bendExtent, bendSemitones, intervalWord, noteName, toBinary, fmtPos, fmtBeat, velWord, bits8, hex2, noteOnBytes, bendBytes, bendUnsigned, BEND_MIN, otherMessages,
} from './midi-model.js';

export const DEPTH_LINES = {
    core: 'the tool names what the roll is playing and tells you what to try. The stage is the piano roll with the velocity lane under it, drawn the way your DAW draws it: drag a note in time or onto another row, drag its velocity bar, click an empty cell to add a note, double-click one to remove it. Hold the button in the play column to hear the reference example.',
    alevel: 'the tool now opens the list editor beside the roll, showing every note with its bar, beat, division and tick position and its velocity in decimal and binary, with the other MIDI messages above. The line checks what is loaded and tags each part AO3 or AO4.',
    extension: 'the tool shows how it works inside: under the roll, what goes out on the wire as it plays, byte by byte. The first bit of every byte says what it is, 1 for a status byte and 0 for data, which is why a velocity stops at 127 and why a pitch bend needs two data bytes; and the two ways a DAW shows the same bend.',
};

export const DEPTH_TEACH = {
    alevel: 'Write it in that order: what the file holds is AO3; what the task needs and how to fix it are AO4.',
    extension: 'Three details from this strip turn up often in MIDI theory: why velocity stops at 127, how many bytes a message uses, and where the pitch bend centre sits.',
};

const seg = (ao, text) => ({ ao, text });
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const soundOn = (state, note) => SOUNDS[state.map[note]]?.label.toLowerCase() || 'nothing';

// ---- Core: the hearing line and the next move -------------------------------------
export function hearingLine(state) {
    const notes = placed(state);
    const part = PARTS[state.part];
    const v = verdict(state);
    if (!notes.length) return `You are hearing ${part.said} with an empty roll: nothing plays. Click a cell to add a note, or hold the example.`;
    if (state.part === 'drums') {
        const kit = KITS[state.kit].said;
        const f = mapFaults(state);
        const feel = feelWord(state);
        if (f.length) return `You are hearing the drum file on ${kit} with ${plural(f.length, 'lane')} on the wrong sound: the row at ${noteName(f[0].note)} plays ${soundOn(state, f[0].note)} where ${SOUNDS[f[0].want].said} should be. The rhythm is right; the kit is not.`;
        if (v.key === 'stacked') return `You are hearing the drum file quantised to ${GRIDS[state.grid].label}: ${plural(v.stacked, 'hit')} moved onto a step another hit already holds, so the roll has collapsed. The smallest note value in the part is ${GRIDS[smallestValue(state.notes.drums)]?.label || 'finer than the grid'}.`;
        const t = velocityTable(notes, 2);
        const table = t ? ` In bar 2 the loudest hit is ${t.hi.vel} (${velWord(t.hi.vel)} on ${soundOn(state, t.hi.note)}) and the quietest ${t.lo.vel} (${velWord(t.lo.vel)} on ${soundOn(state, t.lo.note)}).` : '';
        return `You are hearing the drum file on ${kit}, ${feel.word}: ${feel.feel}.${table}`;
    }
    const range = RANGES[state.bendRange];
    const ext = bendExtent(state.bends);
    const bendLine = ext.lo < 0 ? ` The bend in bar 4 falls ${intervalWord(bendSemitones(ext.lo, state.bendRange))} at a range of ${range.word}.` : '';
    if (state.task === 'draw') {
        const d = drawCheck(state);
        if (!d.drawn) return `You are hearing bar 1 of the bass on the square-wave synth; bar 2 is empty for you to draw. Hold the example to hear what goes there.`;
        return `You are hearing the bass with your bar 2: ${plural(d.drawn, 'note')} drawn, ${d.pitches} of ${d.wanted} on the right pitch at the right time${d.extra ? `, ${plural(d.extra, 'extra note')}` : ''}.${bendLine}`;
    }
    const trip = tripletBars(state.notes.bass);
    if (v.key === 'broken') return `You are hearing the bass quantised to ${GRIDS[state.grid].label}: ${plural(v.moved, 'note')} of the triplets in bar ${trip[0] || 2} have been pushed onto the sixteenth grid, so the three-to-a-beat has become a limp. That is the rhythm changed.`;
    if (trip.length) return `You are hearing the bass on the square-wave synth with bar ${trip.join(' and ')} in eighth-note triplets, three to the beat, while the other bars sit in eighths.${bendLine}`;
    return `You are hearing the bass on the square-wave synth, ${plural(notes.length, 'note')} over four bars, louder notes brighter (velocity into the filter).${bendLine}`;
}

const PRESET_MOVES = {
    velocity: 'drag the quietest hat in bar 2 up to the top of the velocity lane and hear the ghost note become an accent',
    wrong: 'select the row that plays the crash on every beat and give it the kick; do not move a note',
    roll: 'set Quantise to 1/16 at full strength and hear the roll collapse; then 1/32, and it is back',
    played: 'turn Strength up to 100 and hear the feel go; back to 50 keeps some of it',
    triplets: 'set Quantise to 1/16 and listen to bar 2 stumble; then 1/12, and the triplets are back',
    bend: 'set the range to 12 and hear the same bend become the octave the example plays; hold the example to compare',
    draw: 'hold the example and listen to bar 2; then click the cells to draw it, pitch up the side, time along the bottom',
};
export function nextMove(state) {
    if (state.presetId && PRESET_MOVES[state.presetId]) return PRESET_MOVES[state.presetId];
    const v = verdict(state);
    if (state.part === 'drums' && mapFaults(state).length) return 'give each row its own sound; the rhythm stays where it is';
    if (v.key === 'stacked' || v.key === 'broken') return `set Quantise to ${GRIDS[smallestValue(state.notes[state.part])]?.label || 'Off'} and the rhythm is whole again`;
    if (state.part === 'bass') return 'switch the lower lane to Bend and watch the data while the range dial changes the sound';
    return 'switch to A-level and read the list editor beside the roll';
}

// ---- A-level: the judge -----------------------------------------------------------
export function judge({ state, last }) {
    const task = state.task && ALL_TASKS[state.task]?.part === state.part ? ALL_TASKS[state.task] : null;
    const v = verdict(state);
    const notes = placed(state);
    if (task?.id === 'velocity') {
        const t = velocityTable(notes, 2);
        if (!t) return [seg(3, 'Velocity table: bar 2 is empty, so there is nothing to read.'), seg(4, 'Add a hit to bar 2, or press the preset again.')];
        return [
            seg(3, `Velocity table: the highest velocity in bar 2 is ${t.hi.vel}, in binary ${toBinary(t.hi.vel)}, on ${soundOn(state, t.hi.note)}; the lowest is ${t.lo.vel}, ${toBinary(t.lo.vel)}, on ${soundOn(state, t.lo.note)}. ${plural(t.distinct, 'different value')} in the bar.`),
            seg(4, 'Say: both values in decimal and in 7-bit binary (leading zeros are fine). We get seven digits because an 8-bit MIDI byte uses its first bit as a 0 flag for data, leaving 7 bits: 2^7 = 128 values, 0 to 127.'),
        ];
    }
    if (task?.id === 'map') {
        const f = mapFaults(state);
        if (!f.length) {
            return [
                seg(3, `Wrong sounds, fixed: every row plays its own sound on ${KITS[state.kit].said}, the rhythm untouched, the crash distinct from the ride.`),
                seg(4, `On target. Listen for: each drum sound on the right row, keeping the original rhythm in time, with the crash clearly distinct from the ride. ${state.kit === 'acoustic' ? 'Acoustic kit loaded, matching the brief.' : 'Switch back to the acoustic kit to match the brief.'}`),
            ];
        }
        const first = f[0];
        return [
            seg(3, `Wrong sounds: ${plural(f.length, 'row')} on the wrong sound. ${noteName(first.note)} plays ${soundOn(state, first.note)} where ${SOUNDS[first.want].said} should be${f[1] ? `; ${noteName(f[1].note)} plays ${soundOn(state, f[1].note)} for ${SOUNDS[f[1].want].said}` : ''}. The rhythm is the file's and must stay so.`),
            seg(4, 'Not yet: map each row to the right drum sound on the kit without moving any notes on the roll, and make sure the crash sounds more crash-like than the ride.'),
        ];
    }
    if (task?.id === 'quantise') {
        const ans = GRIDS[task.answer].label;
        if (v.key === 'stacked') {
            return [
                seg(3, `Hi-hat roll, quantised to ${GRIDS[state.grid].label} at ${state.strength}%: ${plural(v.stacked, 'hit')} moved onto a step another hit already holds; the roll in bars 2 and 4 is gone.`),
                seg(4, `Off target. Say: the best quantise value is ${ans}, matching the smallest note value in the part. If a part only goes down to 1/16, pick 1/16; if a hi-hat roll runs in 1/64, pick 1/64. Set ${ans} and every hit keeps its step.`),
            ];
        }
        return [
            seg(3, `Hi-hat roll: the hat runs in thirty-seconds through beats 3 and 4 of bars 2 and 4, rising from ${velWord(52)} to ${velWord(100)}; the rest of the part sits on sixteenths. The smallest note value present is ${ans}.`),
            seg(4, `Say: the best quantise value is ${ans}, because we always match the smallest note value present, whether that is 1/16, 1/32 or 1/64. Any coarser grid pushes hits onto steps already taken.`),
        ];
    }
    if (task?.id === 'feel') {
        const f = feelWord(state);
        const raw = state.notes.drums;
        const off = Math.round(raw.reduce((a, n) => a + Math.abs(n.t - Math.round(n.t * 4) / 4), 0) / raw.length * (60000 / 96));
        if (f.key === 'loose') {
            return [
                seg(3, `Played: the hits sit up to about 28 ms off the sixteenth grid, ${off} ms on average, and the velocities breathe; unquantised, a loose, live feel.`),
                seg(4, 'Say: unquantised, groove, swing, percentage or humanised timing gives a loose, live, human feel, compared with hard quantising to 1/16 or 1/8 for a tight, mechanical feel. Turn Strength up and hear what changes.'),
            ];
        }
        if (f.key === 'hard') {
            return [
                seg(3, `Played, then hard quantised to ${GRIDS[state.grid].label}: every hit exactly on its step, the velocities still varied; mechanical, tight, in time.`),
                seg(4, 'Say: hard quantising to 1/16 or 1/8 gives a tight, mechanical, in-time feel, in contrast to unquantised, groove or percentage quantise for a looser, live feel. Compare this with 0% strength.'),
            ];
        }
        return [
            seg(3, `Played, ${state.strength}% quantise to ${GRIDS[state.grid].label}: each hit moved ${state.strength}% of the way to its step, so the pushes and drags are smaller but still there.`),
            seg(4, 'Say: percentage quantise sits between a loose, unquantised human feel and a tight, hard-quantised mechanical grid, tightening the timing while keeping some live feel.'),
        ];
    }
    if (task?.id === 'triplets') {
        const bars = tripletBars(state.notes.bass);
        if (v.key === 'broken') {
            return [
                seg(3, `Triplet trap, quantised to ${GRIDS[state.grid].label}: ${plural(v.moved, 'note')} of the three-to-a-beat in bar ${bars[0] || task.bar} have been pushed onto sixteenths, and the bar limps where it rolled.`),
                seg(4, `Off target. Say: bar ${task.bar} is the bar where quantising to 1/16 breaks the rhythm, because it uses eighth-note triplets. The grid that holds triplets is 1/12, three to the beat. Set 1/12 and the bar rolls properly again.`),
            ];
        }
        return [
            seg(3, `Triplet trap: bar ${bars.join(' and ') || task.bar} runs in eighth-note triplets, three to the beat, while bars ${[1, 3, 4].join(', ')} sit in eighths. Every triplet note lands on the 1/12 grid and misses the 1/16 grid.`),
            seg(4, `Say: bar ${task.bar} is the bar that a 1/16 grid would ruin. The right quantise grid for triplets is 1/12, three to the beat. Try 1/16 at full strength to hear the rhythm stumble.`),
        ];
    }
    if (task?.id === 'bend') {
        const ext = bendExtent(state.bends);
        const semis = bendSemitones(ext.lo, state.bendRange);
        const word = intervalWord(semis);
        if (v.ok) {
            return [
                seg(3, `Bend range: the lane in bar 4 runs from centre (0) to full downward (${BEND_MIN}) and back over two beats; at a range of ${RANGES[state.bendRange].word} the long A falls an octave, as the example does.`),
                seg(4, 'On target. Listen for: a pitch bend range of 12 semitones (one octave). The MIDI bend data never changed; only the synth range did.'),
            ];
        }
        return [
            seg(3, `Bend range: the lane in bar 4 runs from centre to full downward (${BEND_MIN}) and back, the same data as the example; at a range of ${RANGES[state.bendRange].word} the long A falls only ${word}.`),
            seg(4, 'Not there yet. Listen for: a full octave drop, which needs a range of 12 semitones rather than a small 2-semitone shift. Set the range to 12 and the same bend data plays the full octave.'),
        ];
    }
    if (task?.id === 'draw') {
        const d = drawCheck(state);
        if (!d.drawn) {
            return [
                seg(3, `Draw the part: bar 1 is given, ${plural(d.wanted, 'note')} in eighths from A0 up to A1; bar 2 is empty.`),
                seg(4, 'Listen for: both the pitches and the rhythm matching the reference. Hold the example, then click the cells: the row is the pitch and the column is the beat.'),
            ];
        }
        if (v.ok) {
            return [
                seg(3, `Draw the part: bar 2 drawn, ${plural(d.drawn, 'note')}, every onset on its eighth and every pitch as the example plays it.`),
                seg(4, 'On target: right pitches, right rhythm, and no extra notes. Whether we work on paper or in a DAW, listening one beat at a time is the same method.'),
            ];
        }
        return [
            seg(3, `Draw the part: ${plural(d.drawn, 'note')} in bar 2; ${d.onsets} of ${d.wanted} onsets right, ${d.pitches} of ${d.wanted} pitches right${d.extra ? `, ${plural(d.extra, 'note')} where the example has none` : ''}.`),
            seg(4, `Not yet: ${d.rhythm ? 'the rhythm is right, so check the pitches and move the wrong rows' : 'the rhythm is off, so line up the beats first before checking the pitches'}. Hold the example and match it one beat at a time.`),
        ];
    }
    // no stem: describe the file
    const sel = selectedNote(state);
    if (state.part === 'drums') {
        const f = mapFaults(state);
        const t = velocityTable(notes, 2);
        return [
            seg(3, `The drum file on ${KITS[state.kit].said}: ${plural(notes.length, 'note')} over four bars, ${feelWord(state).word}${f.length ? `, ${plural(f.length, 'row')} on the wrong sound` : ''}${t ? `; bar 2 runs from velocity ${t.lo.vel} (${toBinary(t.lo.vel)}) to ${t.hi.vel} (${toBinary(t.hi.vel)})` : ''}.`),
            seg(4, `No task active: press a preset to load a practice task. ${sel ? `The selected note is ${noteName(sel.note)}, ${soundOn(state, sel.note)}, at ${fmtPos(placedTime(sel.t, state.grid, state.strength))}, velocity ${sel.vel}.` : 'Select a note to read its row.'}`),
        ];
    }
    const ext = bendExtent(state.bends);
    return [
        seg(3, `The bass file on the square-wave synth: ${plural(notes.length, 'note')} over four bars, smallest note value ${GRIDS[smallestValue(state.notes.bass)]?.label || 'unquantised'}; the bend in bar 4 reaches ${ext.lo}, ${intervalWord(bendSemitones(ext.lo, state.bendRange))} at a range of ${RANGES[state.bendRange].word}.`),
        seg(4, `No task active: press a preset to load a practice task. ${sel ? `The selected note is ${noteName(sel.note)} at ${fmtPos(placedTime(sel.t, state.grid, state.strength))}, velocity ${sel.vel} (${toBinary(sel.vel)}).` : 'Select a note to read its row.'}`),
    ];
}

// ---- Extension: the machine -----------------------------------------------------------
export function open({ state, last }) {
    const part = PARTS[state.part];
    const sel = selectedNote(state);
    if (sel) {
        const b = noteOnBytes(part.channel, sel.note, sel.vel);
        const on = `${noteName(sel.note)} at velocity ${sel.vel} goes out as three bytes: ${bits8(b[0])} (status: Note On, channel ${part.channel}), ${bits8(b[1])} (note ${sel.note}), ${bits8(b[2])} (velocity ${sel.vel}).`;
        if (state.part === 'bass' && (state.lane === 'bend' || last === 'range' || last === 'lane')) {
            const ext = bendExtent(state.bends);
            const lo = bendBytes(part.channel, ext.lo);
            return `The pitch bend is three bytes too: ${bits8(lo[0])} (status: Pitch Bend, channel ${part.channel}) then two data bytes, ${bits8(lo[1])} and ${bits8(lo[2])}, 7 bits each, 14 together: 16,384 values instead of 128. At the bottom of this bend the pair reads ${bendUnsigned(ext.lo)}, shown as ${ext.lo} by a DAW that counts from the centre and 0 by one that counts from the bottom; the centre is 0 in one and 8192 in the other. The range is the synth's, not the file's.`;
        }
        return `${on} The first bit of each byte is the flag: 1 for a status byte, 0 for data, which leaves 7 bits: 128 values from 0 to 127. Two Note Ons a moment apart need two messages each; a pitch bend needs two data bytes for its 14 bits.`;
    }
    return `Nothing selected. Every message on the wire is a status byte (first bit 1) followed by data bytes (first bit 0): Note On, Note Off, a controller, a pitch bend. Select a note and the strip shows its bytes as they go out.`;
}

// The other messages, as one line for the list editor's head.
export const othersLine = (state) => otherMessages(state).join(', ');
export { fmtBeat, hex2 };
