/**
 * Proves that a visual change left the play area alone: saves a map's colliders (what blocks players and
 * bullets) to a file, or compares the map with a saved file.
 *
 *   node world/colliders.mjs <map> save <file>
 *   node world/colliders.mjs <map> compare <file>      (exit 1 if any collider came, went or moved)
 *
 * Save from the code before the change, compare after it. Values are rounded to 1 mm.
 */
import fs from 'node:fs';
import { openGame } from '../lib/game.mjs';

const [map, action, file] = process.argv.slice(2);
if (!map || !['save', 'compare'].includes(action) || !file) { console.error('usage: node world/colliders.mjs <map> save|compare <file>'); process.exit(2); }
const { browser, page, errors } = await openGame({ map, players: 1 });
const lines = await page.evaluate(() => window.airblops.World.colliders.map((c) => {
  const n = (v) => (Math.round(v * 1000) / 1000 || 0).toFixed(3);
  return [[c.cx, c.cy, c.cz].map(n).join(' '), 'half ' + [c.hx, c.hy, c.hz].map(n).join(' '), 'turn ' + n(c.rotY), c.surface,
    ...['move', 'shot', 'map', 'thin'].map((k) => k + '=' + (c[k] ? 1 : 0))].join(' | ');
}).sort());
await browser.close();
if (errors.length) { console.log('page errors:', errors.slice(0, 5)); process.exit(1); }
if (!lines.length) { console.log('no colliders: is the map built?'); process.exit(1); }
if (action === 'save') {
  fs.writeFileSync(file, lines.join('\n') + '\n');
  console.log(`${map}: ${lines.length} colliders saved to ${file}`);
  process.exit(0);
}
/** Lines of a that b lacks (counting repeats). */
const minus = (a, b) => { const left = new Map(); b.forEach((l) => left.set(l, (left.get(l) || 0) + 1)); return a.filter((l) => { const k = left.get(l) || 0; if (k) left.set(l, k - 1); return !k; }); };
const before = fs.readFileSync(file, 'utf8').trim().split('\n'), added = minus(lines, before), removed = minus(before, lines);
added.forEach((l) => console.log('+', l)); removed.forEach((l) => console.log('-', l));
console.log(`${map}: ${added.length} added, ${removed.length} removed (of ${before.length})`);
process.exit(added.length || removed.length ? 1 : 0);
