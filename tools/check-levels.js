// node tools/check-levels.js [count]  - proves levels can be cleared, playing in a random order.
require('../shapes.js');
require('../logic.js');
const { makeLevel, trace, remove } = globalThis.ArrowLogic;
const count = +process.argv[2] || 1000, ns = Array.from({ length: count }, (_, i) => i + 1).concat([12345, 999999, 1e9]);
let bad = 0, slow = 0;
for (const n of ns) {
  const t = performance.now(), l = makeLevel(n); slow = Math.max(slow, performance.now() - t);
  const cells = l.arrows.flatMap(a => a.path), left = new Set(l.arrows.keys());
  if (new Set(cells).size !== cells.length || left.size < 3) { bad++; console.log('malformed', n); }
  const open0 = [...left].filter(i => trace(l, i).blocker < 0).length;
  const fill = cells.length / l.owner.filter(o => o !== -2).length;
  while (left.size) {
    const open = [...left].filter(i => trace(l, i).blocker < 0);
    if (!open.length) { bad++; console.log('STUCK', n); break; }
    const i = open[Math.floor(Math.random() * open.length)]; remove(l, i); left.delete(i);
  }
  if ([1, 2, 3, 5, 10, 20, 40, 80, 200, 999, 1e9].includes(n)) console.log(`level ${n} (${l.name}): ${l.cols}x${l.rows}, ${l.arrows.length} arrows, ${open0} free at start, ${Math.round(fill * 100)}% filled, longest ${Math.max(...l.arrows.map(a => a.path.length))}`);
}
console.log(`${ns.length} levels checked, ${bad} bad, slowest ${slow.toFixed(0)} ms`);
process.exit(bad ? 1 : 0);
