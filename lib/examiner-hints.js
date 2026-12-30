// Exam hints in our own words, on the mistakes students commonly make
// Keyed by spec reference (topic code). Each topic has 1-3 actionable hints.
// Components 3 and 4

const examinerHints = {
    '1.2': [
        {
            title: 'Audio Capture',
            hint: 'Vague words such as “sounds cleaner” earn little: say exactly what changed. A DI signal, for example, has less background noise and none of the room’s sound.',
        },
        {
            title: 'Audio Capture',
            hint: 'If a question asks about capture and EQ, answer both. It is easy to write pages on EQ and miss the simpler marks for how the sound was recorded.',
        },
    ],
    '1.3': [
        {
            title: 'Synthesis',
            hint: 'Name the exact synth settings that shape a sound, in the oscillator, filter and envelope. Revise how subtractive synthesis works if that feels shaky.',
        },
        {
            title: 'Synthesis',
            hint: 'Listen before you say how parts were quantised. Do not assume the drums were snapped hard to the grid and sound like a machine.',
        },
    ],
    '1.5': [
        {
            title: 'MIDI & Sequencing',
            hint: 'Converting decimal to binary is usually secure; reading velocity values is where marks slip. Look closely at the piano roll.',
        },
        {
            title: 'MIDI & Sequencing',
            hint: 'Drawing notes into a piano roll is very doable. Use what you know about your DAW to solve the problem.',
        },
    ],
    '1.6': [
        {
            title: 'Audio Editing',
            hint: 'Noise at the very start of a track is easy to leave behind. Zoom in and listen closely before you trim the start and end.',
        },
    ],
    '1.7': [
        {
            title: 'Pitch Correction',
            hint: 'Say what you can hear the pitch correction doing, such as gentle tuning or an obvious effect, not only what the tool is for.',
        },
    ],
    '1.9': [
        {
            title: 'Dynamic Processing',
            hint: 'To lift a vocal above the mix with compression, the threshold must be low enough and the ratio high enough to make a real difference.',
        },
        {
            title: 'Dynamic Processing',
            hint: 'For side-chain compression, explain the routing: the compressor sits on the part being ducked, such as the chords, and the kick feeds its side-chain. Give at least one setting.',
        },
    ],
    '1.10': [
        {
            title: 'Stereo & Panning',
            hint: 'Double tracking often trips students up. For a wide ADT effect, copy the part, shift the copy slightly in time or pitch, and pan the two hard left and right.',
        },
    ],
    '1.11': [
        {
            title: 'EQ & Filters',
            hint: 'Be able to draw filter shapes accurately, especially a shelf boost and a high-pass filter.',
        },
        {
            title: 'EQ & Filters',
            hint: 'Practise working out frequency from a drawn wave. Turn the period in ms into seconds, then use f = 1/T.',
        },
    ],
    '1.12': [
        {
            title: 'Reverb & Delay',
            hint: 'Making a voice seem to move further away is hard: lower the dry signal while raising the reverb.',
        },
        {
            title: 'Reverb & Delay',
            hint: 'Do not stop at “it repeats”. Name the type of delay (slapback, tape, ping-pong), its timing, and any filtering or feedback you hear.',
        },
    ],
    '1.13': [
        {
            title: 'Mixing & Balance',
            hint: 'A frequent mixing slip is a synth so loud in the chorus that it hides the vocal. Always compare with the sound bypassed or a reference.',
        },
    ],
    '2.4': [
        {
            title: 'Digital & Analogue',
            hint: 'For sample rate and bit depth, give the effect as well as the definition: a higher rate captures higher frequencies, and more bits give more dynamic range.',
        },
        {
            title: 'Digital & Analogue',
            hint: 'Know where the ADC sits in the signal chain, and always have a go: a blank answer cannot score.',
        },
    ],
    '2.5': [
        {
            title: 'Numeracy',
            hint: 'Take care with units: 2 ms is 0.002 s, not 0.02 s, because there are 1000 ms in a second.',
        },
        {
            title: 'Numeracy',
            hint: 'Practise the route to frequency: take the period in ms, divide by 1000 to get seconds, then work out f = 1/T.',
        },
    ],
    // Component 3 topics (Listening & Analysing)
    '3.1': [
        {
            title: 'Identifying Sounds',
            hint: 'Name the exact sound. “Drum kit” is too vague when you mean the hi-hats or the snare.',
        },
    ],
    '3.2': [
        {
            title: 'Effects Recognition',
            hint: 'When describing how reverb changes, go through the song section by section and suggest settings, such as decay time and wet/dry mix.',
        },
    ],
    '3.4': [
        {
            title: 'Production Techniques',
            hint: 'For “how would you do this in a DAW” questions, give settings. Describing the process without the compressor values loses marks.',
        },
        {
            title: 'Production Techniques',
            hint: 'DI offers more than “less noise”: think of isolation, a consistent tone, no spill and the chance to re-amp.',
        },
    ],
    '3.8': [
        {
            title: 'Mastering & Remastering',
            hint: 'In remastering answers, stick to mastering tools (EQ, limiting, stereo width), not track-by-track mixing. If AI separates parts from a stereo master, say so clearly.',
        },
    ],
};

/**
 * Get examiner hints for a given topic code
 * @param {string} topicCode - Spec reference like '1.9', '2.4'
 * @returns {Array} Array of { title, hint } objects, or empty array
 */
export function getHintsForTopic(topicCode) {
    return examinerHints[topicCode] || [];
}

/**
 * Check if a topic code has examiner hints available
 * @param {string} topicCode - Spec reference
 * @returns {boolean}
 */
export function hasHints(topicCode) {
    return Boolean(examinerHints[topicCode]?.length);
}
