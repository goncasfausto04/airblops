/**
 * How good a map's spawns are. For every pair: how far apart, whether one can see the other (a line from eye to eye
 * or to the chest that no bullet-stopping cover breaks), and the walk between them. Prints a line per spawn, the pairs
 * that see each other closer than NEAR metres, and any spawn or patrol point bots can't walk to (exits 1 on those).
 *
 *   node world/spawns.mjs [map]             default: ponte
 *   PLAY=60 node world/spawns.mjs [map] [players]   plays bots for that many seconds instead, and says how close the
 *                                           nearest enemy was at every respawn and how often one could see it (8 players)
 */
import { openGame, sleep } from '../lib/game.mjs';

const map = process.argv[2] || 'ponte', NEAR = +(process.env.NEAR || 25);
const play = +(process.env.PLAY || 0);
const { browser, page, errors } = await openGame({ map, players: play ? +(process.argv[3] || 8) : 1 });
if (play) {
  await page.evaluate(() => {
    const { World, Config, S, Bots } = window.airblops, V = S.player.pos.constructor, was = new Map(), log = window.__spawned = [];
    S.player.god = true;
    const eye = (p) => new V(p.x, p.y + Config.PHYS.eyeStand, p.z);
    const tick = () => {
      Bots.list.forEach((b) => {
        if (was.get(b) && !b.dead) {
          const foes = [S.player, ...Bots.list].filter((o) => o !== b && !o.dead).map((o) => ({ d: o.pos.distanceTo(b.pos), seen: World.lineClear(eye(o.pos), eye(b.pos)) }));
          log.push({ near: Math.min(...foes.map((f) => f.d)), seen: Math.min(Infinity, ...foes.filter((f) => f.seen).map((f) => f.d)), at: `${Math.round(b.pos.x)}, ${Math.round(b.pos.z)}` });
        }
        was.set(b, b.dead);
      });
      requestAnimationFrame(tick);
    };
    tick();
  });
  await sleep(play * 1000);
  const log = await page.evaluate(() => window.__spawned.map((l) => ({ ...l, seen: Number.isFinite(l.seen) ? l.seen : null })));
  const near = log.map((l) => l.near).sort((a, b) => a - b), seen = log.filter((l) => l.seen !== null), at = {};
  log.forEach((l) => { at[l.at] = (at[l.at] || 0) + 1; });
  console.log(`${map}: ${log.length} respawns; nearest enemy: closest ${near[0]?.toFixed(1)} m, half under ${near[near.length >> 1]?.toFixed(1)} m; in sight of one: ${seen.length}, within 25 m: ${seen.filter((l) => l.seen < 25).length}`);
  console.log(Object.entries(at).sort((a, b) => b[1] - a[1]).map(([k, n]) => `(${k}) ${n}x`).join('  '), errors.length ? { errors: errors.slice(0, 5) } : 'no page errors');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
}
const out = await page.evaluate(({ NEAR }) => {
  const { World, Config, S } = window.airblops, V = S.player.pos.constructor;
  const at = (p) => `(${p.x}, ${p.z})`, stand = (p) => { const q = new V(p.x, 0, p.z); World.resolveMovement(q, 0.4, 1.78, 0); return q; };
  const spawns = World.spawns.map((p) => ({ p, at: at(p), q: stand(p), sees: 0, nearest: Infinity }));
  const eye = (q) => new V(q.x, q.y + Config.PHYS.eyeStand, q.z), chest = (q) => new V(q.x, q.y + 1.2, q.z);
  const walk = (a, b) => {
    const path = World.findPath(a.x, a.z, b.x, b.z);
    if (!path || !path.length) return null;
    let d = 0, x = a.x, z = a.z;
    for (const n of path) { d += Math.hypot(n.x - x, n.z - z); x = n.x; z = n.z; }
    return Math.hypot(b.x - x, b.z - z) < 1.2 ? d : null;
  };
  const near = [], cut = [];
  spawns.forEach((a, i) => spawns.forEach((b, j) => {
    if (j <= i) return;
    const d = Math.hypot(a.q.x - b.q.x, a.q.z - b.q.z);
    a.nearest = Math.min(a.nearest, d); b.nearest = Math.min(b.nearest, d);
    const seen = World.lineClear(eye(a.q), eye(b.q)) || World.lineClear(eye(a.q), chest(b.q)) || World.lineClear(eye(b.q), chest(a.q));
    if (seen) { a.sees++; b.sees++; if (d < NEAR) near.push(`${a.at} and ${b.at}: ${d.toFixed(1)} m`); }
  }));
  const home = spawns[0].q;
  spawns.slice(1).forEach((s) => { if (walk(home, s.q) === null) cut.push(`spawn ${s.at}`); });
  World.pois.forEach((p) => { if (walk(home, p) === null) cut.push(`patrol point ${at(p)}`); });
  return { spawns: spawns.map((s) => `${s.at}: nearest ${s.nearest.toFixed(1)} m, sees ${s.sees} of ${spawns.length - 1}`), near, cut };
}, { NEAR });
console.log(out.spawns.join('\n'));
console.log(`see each other within ${NEAR} m:`, out.near.length ? `\n  ${out.near.join('\n  ')}` : 'none');
console.log('no way there on foot:', out.cut.length ? out.cut : 'none', errors.length ? { errors: errors.slice(0, 5) } : 'no page errors');
await browser.close();
process.exit(out.cut.length || errors.length ? 1 : 0);
