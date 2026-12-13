// Shuffle the options of each multiple-choice question for one sitting, keeping
// correctIndex pointing at the right answer (13 Dec 2026). The banks were written
// with the answer first in more than half of the questions, so a fixed order
// let students learn the position instead of the topic.

function shuffled(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

export function withShuffledOptions(question) {
    if (!Array.isArray(question?.options) || !Number.isInteger(question.correctIndex)) return question;
    const order = shuffled(question.options.map((_, i) => i));
    return {
        ...question,
        options: order.map(i => question.options[i]),
        correctIndex: order.indexOf(question.correctIndex),
    };
}

export function shuffleAllOptions(questions) {
    return questions.map(withShuffledOptions);
}
