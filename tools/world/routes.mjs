/**
 * Walks every elevated route of a map (World.routes: stairs, the bus, the jet bridge, the cabin) there and
 * back with the game's own movement resolver, as a bot-sized body at a bot's pace, straight from waypoint to
 * waypoint. A route fails where the body is held up or ends at the wrong height. Also: every patrol
 * point and spawn must be free to stand on. Check airport tent landings and roof cover. Exits 1 on a failure.
 *
 *   node world/routes.mjs [map]        default: aeroporto
 */
import { openGame } from '../lib/game.mjs';

const map = process.argv[2] || 'aeroporto';
const { browser, page, errors } = await openGame({ map, players: 1 });
const out = await page.evaluate((map) => {
  const { World, Config, S } = window.airblops, V = S.player.pos.constructor, fails = [], done = [];
  const R = 0.4, H = 1.78, dt = 1 / 60, speed = 3;
  const walk = (name, pts) => {
    const pos = new V(...pts[0]); let velY = 0;
    for (let k = 1; k < pts.length; k++) {
      const [x, y, z] = pts[k], limit = (Math.hypot(x - pos.x, z - pos.z) / speed) * 1.8 + 1.5;
      let t = 0;
      for (; t < limit; t += dt) {
        const dx = x - pos.x, dz = z - pos.z, d = Math.hypot(dx, dz);
        if (d < 0.35) break;
        pos.x += (dx / d) * speed * dt; pos.z += (dz / d) * speed * dt;
        velY -= Config.PHYS.gravity * dt; pos.y += velY * dt;
        velY = World.resolveMovement(pos, R, H, velY).velY;
      }
      const at = [pos.x, pos.y, pos.z].map((v) => +v.toFixed(2));
      if (t >= limit) { fails.push(`${name}: held up at ${at} on the way to ${pts[k]}`); return; }
      if (Math.abs(pos.y - y) > 0.9) { fails.push(`${name}: at ${at}, not the height of ${pts[k]}`); return; }
    }
    done.push(name);
  };
  World.routes.forEach((r) => {
    const pts = r.pts.map((p) => (Array.isArray(p) ? p : [p.x, p.y, p.z]));
    walk(r.name, pts); walk(`${r.name} back`, [...pts].reverse());
  });
  if (map === 'aeroporto') {
    // Both ridges run east-west. Body contact includes the footprint, a shot is a point.
    for (const [name, x, z, half] of [['command tent', 41.2, -8.8, 2.25], ['hospital tent', -24.5, 22.8, 2.35]]) {
      for (const t of [-0.85, -0.5, 0, 0.5, 0.85]) {
        const pos = new V(x, 4, z + half * t), down = new V(0, -1, 0);
        const hit = World.raycast(pos, down, 3);
        const roof = 3 - 1.3 * Math.abs(t);
        if (!hit || hit.surface !== 'fabric' || Math.abs(hit.point.y - roof) > 0.06) fails.push(name + ' shot at ' + t);
        let vel = 0, grounded = false;
        for (let frame = 0; frame < 90 && !grounded; frame++) {
          vel -= Config.PHYS.gravity * dt;
          pos.y += vel * dt;
          const step = World.resolveMovement(pos, R, H, vel);
          grounded = step.grounded;
          vel = step.velY;
        }
        if (!grounded || pos.y < roof - 0.06 || pos.y > roof + 0.24) fails.push(name + ' landing at ' + t + ' reached ' + pos.y);
      }
      const across = new V(0, 0, 1);
      const shot = y => World.raycast(new V(x, y, z - half - 0.1), across, 2 * half + 0.2);
      if (shot(2.4)?.surface !== 'fabric' || shot(3.1)) fails.push(name + ' crossfire');
      done.push(name);
    }
  }
  const free = (kind, list) => list.forEach((p) => {
    const q = new V(p.x, 0, p.z); World.resolveMovement(q, R, H, 0);
    if (Math.hypot(q.x - p.x, q.z - p.z) > 0.05 || q.y > Config.PHYS.stepHeight) fails.push(`${kind} (${p.x}, ${p.z}) is blocked`);
  });
  free('spawn', World.spawns || []); free('patrol point', World.pois || []);
  return { done, fails, spawns: (World.spawns || []).length, pois: (World.pois || []).length };
}, map);
console.log(out, errors.length ? { errors: errors.slice(0, 5) } : 'no page errors');
await browser.close();
process.exit(out.fails.length || errors.length ? 1 : 0);
