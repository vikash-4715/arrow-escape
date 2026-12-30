// Level generation and rules. No DOM here, so tools/check-levels.js can run it in Node.
// Every level number always gives the same puzzle, so nothing has to be stored and there is no last level.
{
  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

  function rng(seed) {
    let a = Math.imul(seed, 0x9e3779b1) ^ 0x5bd1e995;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const SHAPES = globalThis.ArrowShapes, MAX_COLS = 20, MAX_ROWS = 26;

  // Every round shows each picture once; after the first round the order is shuffled.
  function pictureFor(n) {
    const k = SHAPES.length, round = Math.floor((n - 1) / k), order = SHAPES.map((_, i) => i);
    if (round) { const r = rng(round * 31 + 5); for (let i = k - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } }
    return SHAPES[order[(n - 1) % k]];
  }

  // Pictures grow quickly at first, then level off at the largest board a phone can show.
  function spec(n) {
    const t = 1 - Math.exp(-(n - 1) / 22), r = rng(n * 7 + 3), shape = pictureFor(n);
    const scale = Math.min(MAX_COLS / shape.w, MAX_ROWS / shape.h, Math.max(Math.sqrt((60 + 250 * t) / shape.area), (n < 3 ? 11 : 15) / Math.max(shape.w, shape.h)));
    const cols = Math.round(shape.w * scale), rows = Math.round(shape.h * scale);
    return {
      cols, rows, name: shape.name,
      mask: globalThis.rasterShape(shape, cols, rows, n > SHAPES.length && r() < 0.5),
      long: n % 3 === 0, // every third level uses long, winding arrows
      maxLen: n % 3 === 0 ? Math.round(18 + t * (14 + r() * 14)) : Math.round(4 + t * (5 + r() * 6)),
      straight: 0.35 + r() * 0.4,
      tries: 4 + Math.min(4, Math.floor(n / 10)),
    };
  }

  function build(s, r) {
    const { cols, rows } = s, size = cols * rows;
    const owner = new Int16Array(size).fill(-1); // -1 free, -2 outside the picture
    const crossed = Array.from({ length: size }, () => []); // arrows whose way out passes each cell
    const arrows = [];
    s.mask.forEach((on, i) => { if (on !== 1) owner[i] = -2; });
    const step = (c, d) => {
      const x = c % cols + DIRS[d][0], y = Math.floor(c / cols) + DIRS[d][1];
      return x < 0 || y < 0 || x >= cols || y >= rows ? -1 : y * cols + x;
    };
    const rayFrom = (c, d) => { const out = []; while ((c = step(c, d)) >= 0) out.push(c); return out; };

    // Cells on the rim of the picture. Arrows are laid along these first, so they draw the outline.
    const rim = s.mask.map((on, i) => {
      if (on !== 1) return false;
      const x = i % cols, y = Math.floor(i / cols);
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++)
        if (x + a < 0 || y + b < 0 || x + a >= cols || y + b >= rows || !s.mask[i + b * cols + a]) return true;
      return false;
    });

    // An arrow may be added only if "A waits for B" never forms a loop. That is what makes
    // every level solvable, whatever order the player clears it in.
    function fits(path) {
      const head = path[path.length - 1], prev = path[path.length - 2];
      const dir = DIRS.findIndex((_, d) => step(prev, d) === head);
      const ray = rayFrom(head, dir);
      if (ray.some(c => path.includes(c))) return null;
      const ahead = waitsOn(ray);
      return path.some(c => crossed[c].some(a => ahead.has(a))) ? null : { path, dir, ray };
    }
    function waitsOn(ray) { // every arrow that has to leave before this way out is clear
      const seen = new Set(), stack = [ray];
      while (stack.length) for (const c of stack.pop()) { const o = owner[c]; if (o >= 0 && !seen.has(o)) { seen.add(o); stack.push(arrows[o].ray); } }
      return seen;
    }

    function grow(start, max, onRim) {
      const path = [start]; let d = Math.floor(r() * 4);
      while (path.length < max) {
        const here = path[path.length - 1];
        const open = [0, 1, 2, 3].filter(k => { const c = step(here, k); return c >= 0 && owner[c] === -1 && (!onRim || rim[c]) && !path.includes(c); });
        if (!open.length) break;
        if (!(open.includes(d) && r() < s.straight)) {
          d = open[Math.floor(r() * open.length)];
          if (s.long) { // hug what is already placed, so a long arrow does not trap itself
            const exits = k => [0, 1, 2, 3].filter(q => { const c = step(step(here, k), q); return c >= 0 && owner[c] === -1 && !path.includes(c); }).length;
            for (const k of open) if (exits(k) < exits(d)) d = k;
          }
        }
        path.push(step(here, d));
      }
      return path;
    }

    const cells = [...Array(size).keys()].filter(i => owner[i] === -1);
    for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
    for (let pass = 0; pass < 6; pass++) for (const start of cells) {
      const onRim = pass < 2;
      if (owner[start] !== -1 || onRim && !rim[start]) continue;
      const len = s.long ? s.maxLen * (0.6 + 0.4 * r()) : onRim ? Math.max(5, s.maxLen * (0.5 + 0.5 * r())) : 2 + r() * (s.maxLen - 1);
      let path = grow(start, Math.floor(len), onRim), got = null;
      while (!got && path.length > 1) {
        const back = [...path].reverse();
        got = r() < 0.5 ? fits(path) || fits(back) : fits(back) || fits(path);
        if (!got) path = path.slice(0, -1);
      }
      if (!got) continue;
      const id = arrows.length;
      arrows.push(got);
      for (const c of got.path) owner[c] = id;
      for (const c of got.ray) crossed[c].push(id);
    }

    // Close leftover gaps by letting a neighbouring arrow's tail grow into them.
    for (let again = true; again;) {
      again = false;
      for (const c of cells) if (owner[c] === -1) for (let d = 0; d < 4; d++) {
        const id = step(c, d) < 0 ? -1 : owner[step(c, d)], a = arrows[id];
        if (!a || a.path[0] !== step(c, d) || a.ray.includes(c)) continue;
        const ahead = waitsOn(a.ray);
        if (crossed[c].some(k => ahead.has(k))) continue;
        a.path.unshift(c); owner[c] = id; again = true; break;
      }
    }
    const eyes = s.mask.flatMap((v, i) => v === 2 ? [i] : []);
    return { cols, rows, eyes, long: s.long, name: s.name, owner, arrows };
  }

  // Cells an arrow can move before it touches another one; blocker is -1 if it can leave.
  function trace(level, id) {
    const { ray } = level.arrows[id];
    for (let i = 0; i < ray.length; i++) if (level.owner[ray[i]] >= 0) return { gap: i, blocker: level.owner[ray[i]] };
    return { gap: ray.length, blocker: -1 };
  }
  function remove(level, id) { for (const c of level.arrows[id].path) level.owner[c] = -1; }

  function makeLevel(n) {
    const s = spec(n); let best = null, low = Infinity;
    for (let k = 0; k < s.tries; k++) { // later levels keep the draft with the fewest arrows free at the start
      const l = build(s, rng(n * 101 + k * 7919));
      const share = l.arrows.filter((_, i) => trace(l, i).blocker < 0).length / l.arrows.length;
      if (share < low) { low = share; best = l; }
    }
    best.n = n;
    return best;
  }

  globalThis.ArrowLogic = { DIRS, makeLevel, trace, remove };
}
