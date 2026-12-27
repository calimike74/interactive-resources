// The stage caption's bottom edge, for a drawing that has to start below it.
//
// On a phone the caption (.stageNote) wraps to between two and five lines, so
// a drawing that starts at a fixed height ends up under it (27 Dec 2026: eight
// benches printed their own labels through the caption). A draw loop makes one
// of these and asks it, each frame, how far down the caption reaches:
//
//     const noteBottom = makeNoteBottom();          // once, in the effect
//     const note = noteBottom(canvas, w, depth);    // each frame, CSS px
//     const top = Math.max(62, note + 18);          // 62 wherever note is 0
//
// It answers 0 above 700px, the width at which bench.module.css starts to wrap
// the caption, so `Math.max` keeps the desktop drawing exactly as it was.
// The caption is measured when the stage's width or the key changes (a level,
// a station), and otherwise once in 20 frames, never on every frame.
import styles from './bench.module.css';

const WRAPS = '(max-width: 700px)';

export function makeNoteBottom() {
    const phone = window.matchMedia(WRAPS);
    let seen = { canvas: null, w: 0, key: null, bottom: 0 };
    let age = 0;
    return (canvas, w, key = '') => {
        if (!phone.matches) return 0;
        age += 1;
        if (seen.canvas !== canvas || seen.w !== w || seen.key !== key || age >= 20) {
            const note = canvas.parentElement?.querySelector(`.${styles.stageNote}`);
            seen = { canvas, w, key, bottom: note ? note.offsetTop + note.offsetHeight : 0 };
            age = 0;
        }
        return seen.bottom;
    };
}
