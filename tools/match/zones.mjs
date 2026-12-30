/**
 * Zombies: is a paid area really shut? Reads a map's colliders from a running game with its doors shut and then opened
 * one at a time, in the order of the places file, and walks, crouches, crawls and jumps everywhere a player could go
 * from the start (a copy of World.resolveMovement; jumps at up to the fastest speed there is, in 16 directions, so it
 * reaches a bit more than a real player does).
 *
 *   node match/zones.mjs [map]           default: oriente
 *   TO=x,z  prints the way to that spot with every door shut
 *
 * With each set of doors open: every place (crate, rack, perk, bench, where a zombie lands) of an open area must be
 * reached and none of a shut one; and zombies must have a way (the flow field) from every entry in use to the start.
 * Then it lists what it reached above 2.2 m. Exits 1 if anything is wrong. Maps with no `zones` only get the list and
 * the zombies' ways.
 */
import { openGame, sleep } from '../lib/game.mjs';
import { flood, readColliders } from '../lib/reach.mjs';

const map = process.argv[2] || 'oriente';
const { places, phys, states, errors } = await read();
let bad = errors.length;
if (errors.length) console.log('page errors:', errors.slice(0, 5));
const spots = spotsOf(places);
for (const st of states) {
  const open = (zone) => !zone || st.doors.includes(places.zones?.[zone]);
  const r = flood(st.colliders, st.bounds, places.start[0], phys);
  console.log(`\n${st.doors.length ? `open: ${st.doors.join(', ')}` : 'every door shut'}: ${r.nodes.length} spots reached`);
  for (const s of spots) {
    const n = r.near(s), ok = open(s.zone) ? !!n : !n;
    if (ok || !places.zones) continue;
    bad++;
    console.log(`  WRONG  ${s.name} at (${s.x.toFixed(1)}, ${s.z.toFixed(1)}), ${s.zone || 'open from the start'}: ${n ? 'reached' : 'not reached'}`);
    if (n) console.log('    ' + r.way(n));
  }
  for (const w of st.lost) if (open(w.zone)) { bad++; console.log(`  WRONG  no way for a zombie from ${w.name} to the start`); }
  const high = new Map();
  for (const n of r.nodes) if (n.y > 2.2) { const k = `${Math.round(n.x / 4) * 4},${Math.round(n.z / 3) * 3}`; if (!high.has(k) || high.get(k) < n.y) high.set(k, n.y); }
  console.log('  above 2.2 m near: ' + [...high].map(([k, y]) => `(${k}) ${y.toFixed(1)}`).join('  '));
  if (process.env.TO && st === states[0]) { const [x, z] = process.env.TO.split(',').map(Number), n = r.near({ x, z }); console.log(n ? r.way(n) : 'not reached'); }
}
console.log(bad ? `\n${bad} wrong` : '\nok');
process.exit(bad ? 1 : 0);

function spotsOf(p) {
  const front = (s, d) => ({ x: s.x - Math.sin(s.ry) * d, z: s.z - Math.cos(s.ry) * d });
  return [
    ...p.crateSpots.map((s, i) => ({ name: `crate spot ${i}`, zone: s.zone, ...front(s, 1) })),
    ...p.wallBuys.map((s) => ({ name: `the ${s.id} rack`, zone: s.zone, x: s.x + s.nx * 0.8, z: s.z + s.nz * 0.8 })),
    ...p.perkSpots.map((s) => ({ name: `the ${s.id} machine`, zone: s.zone, ...front(s, 1) })),
    { name: 'the bench', zone: p.bench.zone, ...front(p.bench, 1) },
    ...p.entries.map((e, i) => ({ name: `entry ${i}`, zone: e.zone, x: e.x1 ?? e.x, z: e.z1 ?? e.z })),
  ];
}

/** The map's places and, for each set of open doors, its colliders and the entries zombies can't leave. */
async function read() {
  const { browser, page, errors } = await openGame({ map, mode: 'ZM', players: 1, quality: 'LOW' });
  await sleep(1500);
  const places = await page.evaluate(async (id) => JSON.parse(JSON.stringify((await import('/src/zombies/places/index.js')).placesFor(id))), map);
  const phys = await page.evaluate(() => ({ ...window.airblops.Config.PHYS }));
  const states = [];
  for (let i = 0; i <= places.doors.length; i++) {
    const doors = places.doors.slice(0, i).map((d) => d.id);
    const state = await page.evaluate(async (doors, places) => {
      const { World, Zombies, S } = window.airblops;
      S.player.god = true;
      if (doors.length) Zombies.admin.doors(doors[doors.length - 1]);
      const s = places.start[0], f = World.flowField(s.x, s.z), out = S.player.pos.clone();
      const lost = places.entries.map((e, i) => ({ name: `entry ${i}`, zone: e.zone, p: World.nearestFreePoint(e.x1 ?? e.x, e.z1 ?? e.z) }))
        .filter((e) => !e.p || (Math.hypot(e.p.x - s.x, e.p.z - s.z) > 1 && !World.flowStep(f, e.p.x, e.p.z, out)));
      return { doors, lost };
    }, doors, places);
    states.push({ ...state, ...await readColliders(page) });
  }
  await browser.close();
  return { places, phys, states, errors };
}
