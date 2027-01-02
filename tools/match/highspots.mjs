/**
 * Zombies: is anywhere up high a safe place? Finds every spot above the ground a player can get to (lib/reach.mjs), then
 * holds a pretend player on a sample of them with six zombies set down 7 to 12 m away, and times the first hit. The
 * horde's own update is stepped at 60 a second as fast as it goes with the game paused, so the seconds are the game's
 * and a busy machine changes nothing.
 *
 *   node match/highspots.mjs [map] [spots]       default: aeroporto, 150 spots (0: only the ones in AT)
 *   AT="x,y,z x,y,z"   hold these spots too, first, whether or not a player can get there (it says which)
 *   DOORS=open         with every paid door open (default: all shut, where a safe place costs nothing)
 *   LIMIT=40           seconds without a hit that make a spot safe
 *   PLAY="x,y,z"       at the end, hold the real player there in the running game for LIMIT seconds and count the hits
 *
 * A spot fails when no zombie hits in LIMIT seconds; a second try with other zombies must fail too. Spots on the same
 * 1 m square and at the same height count once. Exits 1 if a spot a player can reach is safe, or on a page error.
 */
import { openGame, sleep } from '../lib/game.mjs';
import { flood, readColliders } from '../lib/reach.mjs';

const map = process.argv[2] || 'aeroporto', count = Number(process.argv[3] ?? 150), LIMIT = Number(process.env.LIMIT || 40);
const parse = (s) => (s || '').trim().split(/\s+/).filter(Boolean).map((p) => { const [x, y, z] = p.split(',').map(Number); return { x, y, z }; });
const asked = parse(process.env.AT), play = parse(process.env.PLAY)[0];

const { browser, page, errors } = await openGame({ map, mode: 'ZM', players: 1, quality: 'LOW' });
let safe = 0;
try {
  await sleep(1000);
  const { start, phys } = await page.evaluate(async (id, open) => {
    const { Config, S, Zombies } = window.airblops;
    const places = (await import('/src/zombies/places/index.js')).placesFor(id);
    S.player.god = true;
    if (open) places.doors.forEach((d) => Zombies.admin.doors(d.id));
    S.game.paused = true;
    return { start: { ...places.start[0] }, phys: { ...Config.PHYS } };
  }, map, process.env.DOORS === 'open');
  const { colliders, bounds } = await readColliders(page);
  const nodes = flood(colliders, bounds, start, phys).nodes.filter((n) => !n.slips);
  const high = new Map();
  for (const n of nodes) if (n.y > 1.2) { const k = `${Math.round(n.x)},${Math.round(n.z)},${Math.round(n.y * 2)}`; if (!high.has(k)) high.set(k, { x: n.x, y: n.y, z: n.z }); }
  const all = [...high.values()], step = Math.max(1, all.length / Math.max(1, count));
  const sample = Array.from({ length: count ? Math.min(count, all.length) : 0 }, (_, i) => all[Math.floor(i * step)]);
  for (const s of asked) s.reach = nodes.some((n) => Math.hypot(n.x - s.x, n.z - s.z) < 0.5 && Math.abs(n.y - s.y) < 0.35);
  console.log(`${map}, doors ${process.env.DOORS === 'open' ? 'open' : 'shut'}: ${all.length} spots above 1.2 m a player can get to; trying ${sample.length}${asked.length ? ` and the ${asked.length} asked for` : ''}`);
  const times = [];
  for (const s of [...asked, ...sample]) {
    let r = await hold(s, 1);
    if (r.t === null) r = await hold(s, 2);
    const at = `(${s.x.toFixed(2)}, ${s.y.toFixed(2)}, ${s.z.toFixed(2)})`, own = s.reach !== undefined, there = s.reach !== false;
    if (r.t === null && there) safe++;
    if (r.t !== null) times.push({ t: r.t, at });
    if (own || r.t === null) console.log(`  ${r.t === null ? (there ? 'SAFE' : 'no hit') : `hit after ${r.t.toFixed(1)} s`}  ${at}${there ? '' : ', but no player gets there'}${r.t === null ? `; zombies at ${r.where}` : ''}`);
  }
  times.sort((a, b) => a.t - b.t);
  if (times.length) console.log(`hit in ${times.length} of ${asked.length + sample.length}: half within ${times[times.length >> 1].t.toFixed(1)} s, the slowest ${times.slice(-3).reverse().map((h) => `${h.t.toFixed(1)} s at ${h.at}`).join(', ')}`);
  if (play) {
    const hits = await page.evaluate(async (p, limit) => {
      const { S, Zombies, Horde } = window.airblops, P = S.player;
      Horde.reset(); S.game.paused = false; P.god = false;
      const out = [], t0 = performance.now();
      Zombies.admin.round?.(3);
      for (let hp = P.hp; performance.now() - t0 < limit * 1000;) {
        P.pos.set(p.x, p.y, p.z); P.velY = 0;
        if (P.hp < hp) out.push((performance.now() - t0) / 1000);
        P.hp = hp = 100;
        await new Promise(requestAnimationFrame);
      }
      P.god = true;
      return out;
    }, play, LIMIT);
    console.log(`the real player held at (${play.x}, ${play.y}, ${play.z}): ${hits.length} hits in ${LIMIT} s${hits.length ? `, the first after ${hits[0].toFixed(1)} s` : ''}`);
    if (!hits.length) safe++;
  }
} finally { await browser.close(); }
if (errors.length) console.log('page errors:', errors.slice(0, 5));
console.log(safe || errors.length ? `${safe} safe` : 'ok');
process.exit(safe || errors.length ? 1 : 0);

/** A pretend player at s until the first hit: { t (null: none in LIMIT seconds), where the zombies ended up }. */
function hold(s, seed) {
  return page.evaluate((s, seed, limit) => {
    const { Config, Horde, World } = window.airblops, PH = Config.PHYS, random = Math.random;
    let r = seed * 7919;
    Math.random = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };   // the same zombies every run
    try {
      Horde.reset();
      const pos = window.airblops.S.player.pos.clone().set(s.x, s.y, s.z);
      const fits = (h) => { const p = pos.clone(); return World.resolveMovement(p, PH.playerRadius, h, 0).grounded && p.distanceTo(pos) < 0.1; };
      const low = !fits(PH.standHeight) && !fits(PH.crouchHeight);   // he only stays there lying down
      const target = { key: 'held', pos, standing: true, prone: low };
      for (let i = 0; i < 6; i++) {
        const z = Horde.spawn(1, [target]);
        let q = null;
        for (let k = 0; !q && k < 40; k++) {
          const a = (i + Math.random()) * Math.PI / 3, d = 7 + 5 * Math.random();
          const f = World.nearestFreePoint(s.x + Math.cos(a) * d, s.z + Math.sin(a) * d);
          if (f && Math.hypot(f.x - s.x, f.z - s.z) > 4) q = f;
        }
        z.state = 'chase'; z.climb = null; z.anim.yOff = 0; z.anim.climb = false;
        z.tier = i % 3; z.speed = [1.3, 3, 4.6][z.tier];
        z.pos.copy(q || World.nearestFreePoint(s.x, s.z));
        z.pos.y = 0;
      }
      let t = null;
      for (let i = 0; i < limit * 60 && t === null; i++) Horde.update(1 / 60, { players: [target], onAttack: () => { t = i / 60; } });
      const where = Horde.list.map((z) => `(${z.pos.x.toFixed(1)}, ${z.pos.y.toFixed(1)}, ${z.pos.z.toFixed(1)}) ${z.state}`).join(' ');
      Horde.reset();
      return { t, where };
    } finally { Math.random = random; }
  }, s, seed, LIMIT);
}
