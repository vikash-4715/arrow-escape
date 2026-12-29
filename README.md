# Arrow Escape

Hold an arrow to preview its path, then release to slide it off the board. If another arrow is in its way, you lose one of 3 lives.
Levels are more challenging and show no character names. Clear each picture to go on; levels never end.

- **Play:** open `index.html` in a browser.
- **Check levels:** `node tools/check-levels.js 1000` proves that each one can be cleared.

| File | Contents |
| --- | --- |
| `shapes.js` | The animal and item pictures; add your own here |
| `logic.js` | Level generator, difficulty (`spec`) and the blocking rule |
| `game.js` | Drawing, input, lives, sound, saving |
| `poki.js` | Poki SDK: loading, play, stop and ad-break events |
| `style.css` | Styling around the board |
| `fonts/` | The Fredoka font and its licence |

Every third level uses long arrows. Levels choose from more generated layouts to favor trickier puzzles.

The scenery colours change every five levels (`SCENES` in `game.js`).

At the top of `game.js` you can change the lives (`LIVES`), hints (`HINTS`), line thickness (`LINE`)
and the colour of the active arrow (`ACTIVE`).
