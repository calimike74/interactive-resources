// Squared Paper (2.5). Built 2026-09-12: the written paper's drawing
// question on the paper's own grid, marked the way the schemes mark it. Not
// a bench, an exam page (see docs/superpowers/specs). It replaces the 2024
// Waveform Drawing Explorer, whose id is a retired stub now
// (see app/waveform-explorer/page.js).
//
// The card says nothing about which papers the questions come from: that
// record lives on each question in lib/bench/paper-model.js and never
// reaches a student.

const squaredPaper = {
    id: 'squared-paper',
    title: 'Squared Paper',
    description: 'Waveform drawing practice on squared paper. Sixteen questions, one sheet at a time: draw a named waveform at a set period, shift a printed wave an octave higher or lower, make it louder, flip its polarity and label the axes. Draw your answer with the pointer and press Check to see what you drew and what to watch out for next.',
    topic: '2.5 Numeracy',
    relatedTopics: ['1.3 Synthesis'],
    type: 'interactive',
    kind: 'bench',
    icon: '',
    estimatedTime: '10-15 minutes',
    learningObjectives: [
        'Draw a named waveform at a named period on a grid marked in milliseconds',
        'Show an octave as a doubling or halving of the width of one cycle, not a change of height or position',
        'Tell amplitude from period: louder is taller, pitch is wider or narrower',
        'Spot a DC offset as a fault, not as a change of loudness',
    ],
    prepFor: ['waveform-drawing-assessment'],
    component: 'SquaredPaper',
    keywords: ['drawing', 'squared paper', 'graph', 'waveform', 'period', 'octave', 'amplitude', 'dc offset', 'displacement', 'milliseconds', 'sine', 'square', 'saw', 'triangle', 'harmonics', 'numeracy'],
    difficulty: 'foundation',
};

export default squaredPaper;
