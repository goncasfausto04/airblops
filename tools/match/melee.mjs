/**
 * Melee through walls: the knife must hit a bot in the open and miss one behind a wall within its
 * reach (2.6 m), break a glass pane within reach, and in zombies a zombie must still hit a player standing in the open.
 *
 *   node match/melee.mjs [map]          default ponte
 *
 * The bot is held still (its update is skipped) and stands facing the player, so a hit is a front stab.
 * The wall case is found by sampling: two free points 1.3 to 1.9 m apart on the same floor with no
 * clear line between them at chest, head or shin height. Prints each case and exits 1 if one fails.
 */
import { openGame } from '../lib/game.mjs';

const map = process.argv[2] || 'ponte';
let failed = 0;
const check = (name, ok, info) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`, info ?? ''); if (!ok) failed++; };

// ---- The knife against a bot, in the open and through a wall ----
{
  const { browser, page, errors, threeUrl } = await openGame({ map, players: 2 });
  const pairs = await page.evaluate(async (threeUrl) => {
    const THREE = await import(threeUrl);
    const W = window.airblops.World, V = (x, y, z) => new THREE.Vector3(x, y, z);
    const found = { open: null, wall: null };
    for (let n = 0; n < 3000 && !(found.open && found.wall); n++) {
      const a = W.randomFreePoint();
      if (!a) continue;
      const floor = (x, z) => { const h = W.raycast(V(x, a.y + 1.2, z), V(0, -1, 0), 3, 'move'); return h ? h.point.y : null; };
      const ay = floor(a.x, a.z);
      if (ay === null) continue;
      for (let k = 0; k < 16; k++) for (const dist of [1.3, 1.6, 1.9]) {
        const ang = (k / 16) * Math.PI * 2, b = { x: a.x + Math.sin(ang) * dist, z: a.z + Math.cos(ang) * dist };
        if (!W.navFree(b.x, b.z)) continue;
        const by = floor(b.x, b.z);
        if (by === null || Math.abs(by - ay) > 0.05) continue;
        const eye = V(a.x, ay + 1.6, a.z), chest = V(b.x, by + 1.1, b.z), head = V(b.x, by + 1.5, b.z);
        const clear = W.lineClear(eye, chest) || W.lineClear(eye, head);
        const blocked = !W.lineClear(eye, chest) && !W.lineClear(eye, head) && !W.lineClear(V(a.x, ay + 0.3, a.z), V(b.x, by + 0.3, b.z));
        const pair = { a: [a.x, ay, a.z], b: [b.x, by, b.z] };
        if (clear && !found.open) found.open = pair;
        if (blocked && !found.wall) found.wall = pair;
      }
    }
    return found;
  }, threeUrl);
  for (const kind of ['open', 'wall']) {
    const pair = pairs[kind];
    if (!pair) { check(`knife ${kind}: found a place`, false); continue; }
    const r = await page.evaluate(async (pair) => {
      const A = window.airblops, P = A.S.player, bot = A.Bots.list[0], eye = A.Config.PHYS.eyeStand;
      A.Bots.update = () => {};
      P.god = true;
      const [ax, ay, az] = pair.a, [bx, by, bz] = pair.b;
      P.pos.set(ax, ay, az); P.vel.set(0, 0, 0);
      const dx = bx - ax, dz = bz - az;
      P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(by + 1.1 - (ay + eye), Math.hypot(dx, dz));
      bot.dead = false; bot.hp = bot.maxHp; bot.pos.set(bx, by, bz); bot.yaw = Math.atan2(dx, dz);
      await new Promise((res) => setTimeout(res, 300));
      const before = bot.hp;
      A.Player.quickKnife();
      await new Promise((res) => setTimeout(res, 1200));
      return { before, after: bot.dead ? 0 : bot.hp, dead: bot.dead, weapon: A.Player.currentWeapon().id, pair };
    }, pair);
    if (kind === 'open') check('knife hits a bot in the open', r.after < r.before, r);
    else check('knife misses a bot behind a wall', r.after === r.before, r);
  }
  // ---- The knife breaks a pane within its reach ----
  const glass = await page.evaluate(async (threeUrl) => {
    const THREE = await import(threeUrl);
    const A = window.airblops, W = A.World, P = A.S.player, eye = A.Config.PHYS.eyeStand, V = (x, y, z) => new THREE.Vector3(x, y, z);
    let spot = null;
    for (let n = 0; n < 6000 && !spot; n++) {
      const a = W.randomFreePoint();
      if (!a) continue;
      const g = W.raycast(V(a.x, a.y + 1.2, a.z), V(0, -1, 0), 3, 'move');
      if (!g) continue;
      const fy = g.point.y;   // (raycast reuses its result object)
      for (let k = 0; k < 16 && !spot; k++) {
        const ang = (k / 16) * Math.PI * 2, d = V(-Math.sin(ang), 0, -Math.cos(ang));
        const h = W.raycast(V(a.x, fy + eye, a.z), d, 2.4, 'move');
        if (h && h.surface === 'glass' && h.dist > 0.5) spot = { x: a.x, y: fy, z: a.z, yaw: ang, dist: h.dist };
      }
    }
    if (!spot) return null;
    const ray = () => W.raycast(V(spot.x, spot.y + eye, spot.z), V(-Math.sin(spot.yaw), 0, -Math.cos(spot.yaw)), 2.4, 'move');
    P.pos.set(spot.x, spot.y, spot.z); P.vel.set(0, 0, 0); P.yaw = spot.yaw; P.pitch = 0;
    await new Promise((res) => setTimeout(res, 300));
    const before = ray()?.surface;
    A.Player.quickKnife();
    await new Promise((res) => setTimeout(res, 1200));
    return { spot, before, after: ray()?.surface ?? 'nothing' };
  }, threeUrl);
  if (!glass) console.log('skip knife breaks a pane: no pane within reach of a sampled standing spot on this map');
  else check('knife breaks a pane in reach', glass.before === 'glass' && glass.after !== 'glass', glass);
  check('no page errors (knife)', !errors.length, errors.slice(0, 5));
  await browser.close();
}

// ---- Zombies still reach a player in the open ----
{
  const { browser, page, errors } = await openGame({ map, players: 1, mode: 'ZM' });
  const r = await page.evaluate(async () => {
    const A = window.airblops, P = A.S.player;
    P.god = false;
    let minHp = P.hp, hits = 0, last = P.hp;
    const t0 = performance.now();
    while (performance.now() - t0 < 70000 && hits < 2) {
      await new Promise((res) => setTimeout(res, 100));
      P.vel.set(0, 0, 0);
      if (P.hp < last) hits++;
      if (P.hp > last || P.down) P.hp = P.maxHp;   // keep standing: a downed player isn't a target
      minHp = Math.min(minHp, P.hp); last = P.hp;
    }
    return { hits, minHp, secs: Math.round((performance.now() - t0) / 1000), zombies: A.Horde.list.filter((z) => !z.dead).length };
  });
  check('zombies hit a player in the open', r.hits > 0, r);
  check('no page errors (zombies)', !errors.length, errors.slice(0, 5));
  await browser.close();
}
process.exit(failed ? 1 : 0);
