# Arrow Escape

Tap an arrow to slide it off the board. If another arrow is in its way, you lose one of 3 lives.
Each level is an animal or item made of thin black arrows. Clear it to go on. Levels never end.

- **Play:** open `index.html` in a browser.
- **Check levels:** `node tools/check-levels.js 1000` proves that each one can be cleared.

| File | Contents |
| --- | --- |
| `shapes.js` | The animal and item pictures; add your own here |
| `logic.js` | Level generator, difficulty (`spec`) and the blocking rule |
| `game.js` | Drawing, input, lives, sound, saving |
| `style.css` | Styling around the board |

Every third level uses long arrows.

The scenery colours change every five levels (`SCENES` in `game.js`).

At the top of `game.js` you can change the lives (`LIVES`), hints (`HINTS`), line thickness (`LINE`)
and the colour of the active arrow (`ACTIVE`).
