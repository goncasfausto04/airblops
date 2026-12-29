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
    states.push(await page.evaluate(async (doors, places) => {
      const { World, Zombies, S } = window.airblops;
      S.player.god = true;
      if (doors.length) Zombies.admin.doors(doors[doors.length - 1]);
      const s = places.start[0], f = World.flowField(s.x, s.z), out = S.player.pos.clone();
      const lost = places.entries.map((e, i) => ({ name: `entry ${i}`, zone: e.zone, p: World.nearestFreePoint(e.x1 ?? e.x, e.z1 ?? e.z) }))
        .filter((e) => !e.p || (Math.hypot(e.p.x - s.x, e.p.z - s.z) > 1 && !World.flowStep(f, e.p.x, e.p.z, out)));
      const b = World.bounds;
      return { doors, lost, bounds: { minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ },
        colliders: World.colliders.filter((c) => c.move).map(({ cx, cz, hx, hz, cos, sin, minY, maxY, aabbMinX, aabbMaxX, aabbMinZ, aabbMaxZ, thin }) => ({ cx, cz, hx, hz, cos, sin, minY, maxY, aabbMinX, aabbMaxX, aabbMinZ, aabbMaxZ, thin: !!thin })) };
    }, doors, places));
  }
  await browser.close();
  return { places, phys, states, errors };
}

function flood(colliders, bounds, from, PH) {
  const R = PH.playerRadius, FR = R * 0.7, DT = 1 / 60, CELL = 0.25;
  const STAND = PH.standHeight, CROUCH = PH.crouchHeight, PRONE = PH.proneHeight;
  const TOP = 6 * 0.8 * PH.sprintMult * 1.08 * 1.2;       // sprinting with a pistol and the power-up
  const grid = new Map(), B = 2, at = (x, z) => Math.floor(x / B) * 4096 + Math.floor(z / B);
  for (const c of colliders) {
    for (let x = Math.floor((c.aabbMinX - 0.6) / B); x <= Math.floor((c.aabbMaxX + 0.6) / B); x++) {
      for (let z = Math.floor((c.aabbMinZ - 0.6) / B); z <= Math.floor((c.aabbMaxZ + 0.6) / B); z++) {
        const k = x * 4096 + z; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(c);
      }
    }
  }
  const none = [], around = (p) => grid.get(at(p.x, p.z)) || none;
  const under = (c, p, fr) => {
    if (p.x + fr <= c.aabbMinX || p.x - fr >= c.aabbMaxX || p.z + fr <= c.aabbMinZ || p.z - fr >= c.aabbMaxZ) return false;
    const dx = p.x - c.cx, dz = p.z - c.cz;
    return Math.abs(dx * c.cos - dz * c.sin) < c.hx + fr && Math.abs(dx * c.sin + dz * c.cos) < c.hz + fr;
  };
  const room = (p, y, h, step) => !around(p).some((c) => c.maxY > y + step && c.minY < y + h - 0.04 && under(c, p, FR));
  /** World.resolveMovement (client/src/world/physics.js), line for line. */
  function resolve(p, h, vy) {
    const step = h === PRONE ? 0.28 : PH.stepHeight, list = around(p);
    for (const c of list) {
      if (p.y + h <= c.minY + 0.04 || p.y >= c.maxY - step) continue;
      if (p.x + R <= c.aabbMinX || p.x - R >= c.aabbMaxX || p.z + R <= c.aabbMinZ || p.z - R >= c.aabbMaxZ) continue;
      if (vy > 0 && p.y < c.minY && p.y + h - c.minY < 0.04 + vy * 0.05 && under(c, p, FR)) continue;
      const dx = p.x - c.cx, dz = p.z - c.cz;
      let lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
      const x = Math.max(-c.hx, Math.min(c.hx, lx)), z = Math.max(-c.hz, Math.min(c.hz, lz)), ex = lx - x, ez = lz - z, q = ex * ex + ez * ez;
      if (q >= R * R) continue;
      if (q > 1e-8) { const d = Math.sqrt(q); lx += (ex / d) * (R - d); lz += (ez / d) * (R - d); }
      else {
        const px = c.hx - Math.abs(lx) + R, pz = c.hz - Math.abs(lz) + R;
        if (px < pz) lx += lx >= 0 ? px : -px; else lz += lz >= 0 ? pz : -pz;
      }
      p.x = c.cx + lx * c.cos + lz * c.sin; p.z = c.cz - lx * c.sin + lz * c.cos;
    }
    let floor = 0, level = 0;
    for (const c of around(p)) {
      if (!under(c, p, FR)) continue;
      if (c.maxY <= p.y + step && c.maxY > floor && !c.thin) floor = c.maxY;
      if (c.maxY <= p.y + 1e-3 && c.maxY > level && !c.thin) level = c.maxY;
      if (vy > 0 && p.y + h > c.minY && p.y < c.minY) { p.y = c.minY - h; vy = 0; }
    }
    if (floor > level && !room(p, floor, h, step)) floor = level;
    let on = false;
    if (p.y <= floor + 0.06 && vy <= 0) { p.y = floor; vy = 0; on = true; }
    return { vy, on, floor };
  }
  const canRise = (p, h) => !around(p).some((c) => {
    if (c.maxY <= p.y + PH.stepHeight || c.minY >= p.y + h - 0.04 || !under(c, p, R)) return false;
    const dx = p.x - c.cx, dz = p.z - c.cz, x = Math.max(0, Math.abs(dx * c.cos - dz * c.sin) - c.hx), z = Math.max(0, Math.abs(dx * c.sin + dz * c.cos) - c.hz);
    return x * x + z * z < R * R - 1e-8;
  });

  const seen = new Set(), nodes = [], cells = new Map();
  const visit = (p, prev, how) => {
    const gx = Math.round(p.x / CELL), gz = Math.round(p.z / CELL), k = `${gx},${gz},${Math.round(p.y * 8)}`;
    if (seen.has(k)) return;
    seen.add(k);
    const n = { x: p.x, y: p.y, z: p.z, prev, how };
    nodes.push(n);
    const c = `${Math.round(p.x)},${Math.round(p.z)}`; if (!cells.has(c)) cells.set(c, []); cells.get(c).push(n);
  };
  const dirs = Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)]);
  /** Move until the feet are on something (`far` metres of walking, or a whole jump or fall). */
  const go = (n, [dx, dz], speed, h, vy, how) => {
    const p = { x: n.x, y: n.y, z: n.z };
    for (let t = 0, walked = 0; t < 150; t++) {
      const v0 = vy; vy -= PH.gravity * DT;
      p.x += dx * speed * DT; p.y += vy * DT; p.z += dz * speed * DT; walked += speed * DT;
      const r = resolve(p, h, vy); vy = r.vy;
      p.x = Math.max(bounds.minX + 0.4, Math.min(bounds.maxX - 0.4, p.x)); p.z = Math.max(bounds.minZ + 0.4, Math.min(bounds.maxZ - 0.4, p.z));
      if (r.on && (how === 'jump' ? v0 <= 0 : walked >= CELL * 1.3)) { visit(p, n, how); return; }
    }
  };
  visit({ x: from.x, y: 0.5, z: from.z }, null, 'start');
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i], up = canRise(n, STAND), mid = up || canRise(n, CROUCH);
    for (const d of dirs) {
      if (up) go(n, d, 5, STAND, 0, 'walk'); else if (mid) go(n, d, 2.5, CROUCH, 0, 'crouch');
      if (n.y > 0.9 || !mid) go(n, d, 1.2, PRONE, 0, 'crawl');
      if (up) {
        go(n, d, TOP, STAND, 0, 'walk');                 // (off an edge at a run)
        for (const v of [1.5, 4, TOP]) for (const h of [STAND, CROUCH]) go(n, d, v, h, PH.jumpSpeed, 'jump');
      }
    }
  }
  return {
    nodes,
    near(s) {
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const n of cells.get(`${Math.round(s.x) + a},${Math.round(s.z) + b}`) || []) if (Math.hypot(n.x - s.x, n.z - s.z) < 0.7 && n.y < 2) return n;
      return null;
    },
    way(n) {
      const out = [];
      for (let m = n; m; m = m.prev) out.push(m);
      return out.reverse().filter((m, i, a) => !i || i === a.length - 1 || m.how !== 'walk' || a[i + 1].how !== 'walk' || Math.abs(m.y - a[i - 1].y) > 0.3)
        .map((m) => `${m.how} (${m.x.toFixed(1)}, ${m.y.toFixed(1)}, ${m.z.toFixed(1)})`).slice(-9).join(' > ');
    },
  };
}
