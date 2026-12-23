import LEDES from './explore-ledes.json';
// The Explores served from the workshops address, by this site's topic id. One list (17 Dec 2026): the topic pages had it
// and the Explore home did not, so the home said "no bench yet" on topics that have one.
// 13 Dec 2026 (Mike, "Free them too"): the benches here are free. A machine is not a bench (lib/naming.json): it is 3D,
// for members, and never counted with the benches.
const WORKSHOPS = 'https://workshops.musictechstudio.co.uk';

const LIST = {
    modulation: [{ id: 'pedals', title: 'Modulation pedals', sheet: 'modulation-pedals', description: 'Tremolo, chorus, flanger and phaser on a guitar. Stomp a pedal, turn a knob and hear what the LFO does.' }],
    'pitch-rhythm-correction': [{ id: 'tune-the-take', title: 'Tune the take', sheet: 'tune-the-take', description: 'A real sung phrase to fix: pick the word, set the scale and the response time, then try the exam task.' }],
    sampling: [{ id: 'sampling', title: 'From the record to the keys', description: 'Take a sample from a record, set it to the song tempo, and play it from the keys as a one-shot or as slices.' }],
    automation: [{ id: 'draw-the-move', title: 'Draw the move', description: 'Hear a target move on the guitar, then draw the volume or pan automation in the lane until yours matches it.' }],
    // 23 Dec 2026 (Mike: "add the two Dynamics machines to the Explore site"). first: listed before the topic's own bench.
    dynamics: [
        { id: 'level-the-track', title: 'Level the track', first: true, description: 'Set a compressor on a vocal, drums and synth chords, and copy each target sound by ear.' },
        { id: 'open-the-gate', title: 'Open the gate', first: true, description: 'Set a gate to cut noise from a bass, tighten a snare and chop synth parts in time.' },
    ],
    delay: [{ id: 'match-the-echo', title: 'Match the echo', description: 'Hear a target echo on the guitar, set the delay to match it, and the page tells you how close you are.' }],
    'audio-editing': [{ id: 'clean-up-the-take', title: 'Clean up the take', description: 'Split, delete and tidy a lead vocal take, then ask the page to check your edit.' }],
    levels: [{ id: 'record-level', title: 'Set the record level', sheet: 'record-level', description: 'Turn the gain until the peak sits under 0 dB without cutting flat, and watch the peak and RMS meters.' }],
    'monitor-speakers': [{ id: 'monitor-speakers', title: 'Inside the Monitor', sheet: 'inside-the-monitor', machine: true, members: true, description: 'Take a monitor apart in 3D, hear what each driver plays, then move it towards a wall and hear the bass grow.' }],
    // 17 Dec 2026 (Mike, "Yes, add them"): the 3D machines these three topics already had, so the home stops saying "no bench yet" on them.
    microphones: [
        { id: 'microphones', title: 'Inside the Microphone', machine: true, members: true, description: 'Take a dynamic, a condenser and a ribbon microphone apart in 3D, sing at them, and move the singer closer to hear the proximity effect.' },
        { id: 'stereo', title: 'The Recording Angle', machine: true, members: true, description: 'Turn and space a stereo pair of microphones, watch the recording angle sweep across the band, and hear where each player lands.' },
    ],
    stereo: [{ id: 'stereo', title: 'The Recording Angle', machine: true, members: true, description: 'Turn and space a stereo pair of microphones, watch the recording angle sweep across the band, and hear where each player lands.' }],
    'leads-and-signals': [{ id: 'leads', title: 'Inside the Lead', machine: true, members: true, description: 'Take an XLR, a TRS jack, a TS jack and a phono plug apart in 3D, follow each wire, and hear the hum cancel on a balanced line.' }],
};

export const workshopExplores = (topicId) => (LIST[topicId] || []).map((r) => ({ ...r, href: `${WORKSHOPS}/${r.id}/` }));

// A topic's list in order: the machines marked first, then this site's own benches, then the rest.
export const inOrder = (own, topicId) => { const w = workshopExplores(topicId); return [...w.filter((r) => r.first), ...own, ...w.filter((r) => !r.first)]; };

// Every Explore has its own page in the lesson page's design (public/explore/<slug>, scripts/explore-pack). Its name opens that page.
// The slug is the Explore's id, unless it is one of these.
const PAGE = { 'delay-effects': 'delay-bench', pedals: 'modulation-pedals', 'monitor-speakers': 'inside-the-monitor', microphones: 'inside-the-microphone', stereo: 'the-recording-angle', leads: 'inside-the-lead' };
export const pageHref = (r) => `/explore/${PAGE[r.id] || r.id}`;
export const ledeFor = (r) => LEDES[PAGE[r.id] || r.id] || r.description;      // written by scripts/explore-pack/build.py

// 22 Dec 2026: every Explore page now has a worksheet (26 of them, scripts/explore-pack/build.py), so every name gets the link.
export const sheetHref = (r) => `${pageHref(r)}#pack`;
