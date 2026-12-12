/**
 * Checks the airport's site plan (client/src/maps/aeroporto/site.js, pure data): paving joined up, buildings
 * clear of the runway, the taxiways, the play area and each other, and the A321s' route on paving and clear of
 * everything.      node --test world/site.test.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APRONS, BUILDINGS, CYCLE, LANE, LINKS, REMOTE, RUNWAY, SCALE, TAXIWAY, TOWER, movement, paved } from '../../client/src/maps/aeroporto/site.js';
import { BOUNDS } from '../../client/src/maps/aeroporto/layout.js';

const hit = (a, b) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
const box = (b) => [b.x0, b.x1, b.z0, b.z1];
const strip = (w, half) => [w.x0, w.x1, w.z - half, w.z + half];
const tower = [TOWER.x - 8, TOWER.x + 8, TOWER.z - 8, TOWER.z + 8];
const solids = [...BUILDINGS.map((b) => [b.id, box(b)]), ['tower', tower]];

test('positions follow the survey at the scale', () => {
  assert.equal(SCALE, 0.43);
  assert.equal(RUNWAY.z, Math.floor(771 * SCALE)); assert.equal(TAXIWAY.z, Math.round(588 * SCALE));
  const t2 = BUILDINGS.find((b) => b.id === 't2');
  assert.deepEqual(box(t2), [407, 472, -8, 85]);
  assert.deepEqual([TOWER.x, TOWER.z, TOWER.h], [-375, 191, 33]);
});
test('buildings stay clear of the runway, the taxiways, the play area and each other', () => {
  const play = [BOUNDS.minX, BOUNDS.maxX, BOUNDS.minZ, BOUNDS.maxZ];
  solids.forEach(([id, r], i) => {
    assert.ok(!hit(r, strip(RUNWAY, 75)), `${id} in the runway strip`);
    assert.ok(!hit(r, strip(TAXIWAY, 25)), `${id} by the taxiway`);
    [LANE, ...LINKS].forEach((l) => assert.ok(!hit(r, l), `${id} on a taxiway`));
    assert.ok(!hit(r, play), `${id} in the play area`);
    solids.slice(i + 1).forEach(([o, q]) => assert.ok(!hit(r, q), `${id} in ${o}`));
  });
});
test('paving meets edge to edge: no overlaps, and all of it is joined to the apron', () => {
  const all = paved(), seen = new Set([0]), todo = [0];
  all.forEach((a, i) => all.slice(i + 1).forEach((b) => assert.ok(!hit(a, b), `${a} overlaps ${b}`)));
  const touch = (a, b) => a[0] <= b[1] && b[0] <= a[1] && a[2] <= b[3] && b[2] <= a[3];
  while (todo.length) { const a = all[todo.pop()]; all.forEach((b, i) => { if (!seen.has(i) && touch(a, b)) { seen.add(i); todo.push(i); } }); }
  assert.equal(seen.size, all.length);
  assert.ok(APRONS.length > 0);
});
test('the moving A321s stay on paving, clear of everything, and come and go in the haze', () => {
  const on = (x, z) => paved().some((r) => x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3]);
  let last = movement(0);
  assert.ok(last.x < -1600, 'starts in view');
  for (let t = 0.1; t < CYCLE; t += 0.1) {
    const p = movement(t);
    assert.ok(Math.hypot(p.x - last.x, p.z - last.z) < 12, `jumps at ${t.toFixed(1)} s`);
    const turn = Math.abs(Math.atan2(Math.sin(p.heading - last.heading), Math.cos(p.heading - last.heading)));
    assert.ok(turn < 0.1, `spins at ${t.toFixed(1)} s`);
    if (p.y < 0.5) assert.ok(on(p.x, p.z), `off the paving at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`);
    if (p.y < 60) { const r = [p.x - 25, p.x + 25, p.z - 20, p.z + 20]; [...solids, ['the parked Iberia', [REMOTE.x - 23, REMOTE.x + 23, REMOTE.z - 23, REMOTE.z + 23]]].forEach(([id, q]) => assert.ok(!hit(r, q), `meets ${id}`)); }
    last = p;
  }
  assert.ok(last.x < -2300 && last.y > 100, 'ends in view');
});
