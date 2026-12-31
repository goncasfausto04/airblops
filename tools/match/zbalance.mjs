/**
 * Zombies balance check. It prints the round table from zombies/rules.js (health, horde size,
 * spawn gap, speed mix, and the last round each gun kills in one shot). Then, in a real game, it
 * fires single shots at live zombies and checks the kills the table promises: the USP's headshot
 * in round 2 but not 3, the AWP's body shot in round 4 but not 5, and so on.
 *
 *   node match/zbalance.mjs [map]          default ponte; the game must be served (see lib/game.mjs)
 *   node match/zbalance.mjs --table        the table only (no browser)
 *
 * The shot goes through the player's own fire() and traceShots(), from the camera aimed at the
 * zombie's head or chest (aiming, so the spread is the gun's ADS spread). Each case sets the
 * zombie's health to that round's and reports the zone hit, the damage and whether it died. Results
 * are read a moment after the shot: a Zephyr bolt hurts when it lands. The Zephyr also gets a burst
 * case (a zombie beside the one hit takes splash) and a self-splash case (fired at the ground just
 * ahead, the shooter takes some of it).
 */
import { openGame, sleep } from '../lib/game.mjs';
import { zombieHealth, zombiesInRound, spawnDelay, speedTier, zombieDamage, CRATE_POOL } from '../../client/src/zombies/rules.js';

const WEAPONS = {   // the stats the table needs (client/src/core/config.js)
  usp: { damage: 34, headMult: 2.1 }, deagle: { damage: 56, headMult: 2.2 }, mp5k: { damage: 25, headMult: 1.6 }, ump45: { damage: 34, headMult: 1.5 }, bizon: { damage: 26, headMult: 1.6 },
  m4a1: { damage: 30, headMult: 1.8 }, aug: { damage: 31, headMult: 1.8 }, g3: { damage: 42, headMult: 1.8 }, scar: { damage: 34, headMult: 1.8 }, m249: { damage: 28, headMult: 1.6 }, negev: { damage: 24, headMult: 1.6 },
  awp: { damage: 115, headMult: 2.5 }, kar98k: { damage: 130, headMult: 2 }, m870: { damage: 24 * 9, headMult: 1.35 }, spas12: { damage: 19 * 8, headMult: 1.3 }, zephyr: { damage: 800, headMult: 1.5 }
};
const lastRound = (dmg) => { if (dmg < zombieHealth(1)) return 0; let r = 1; while (r < 99 && zombieHealth(r + 1) <= dmg) r++; return r; };

console.log('round  health  horde(1p)  spawn s  walk/run/sprint/bloat %');
for (const r of [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30]) {
  const mix = [0, 0, 0, 0];
  for (let i = 0; i < 1000; i++) mix[speedTier(r, (i + 0.5) / 1000)]++;
  console.log(`${String(r).padStart(5)}  ${String(zombieHealth(r)).padStart(6)}  ${String(zombiesInRound(r)).padStart(9)}  ${spawnDelay(r).toFixed(2).padStart(7)}  ${mix.map((n) => Math.round(n / 10)).join('/')}`);
}
console.log('\none shot kills to round (close range; Mk II doubles the damage):');
for (const [id, w] of Object.entries(WEAPONS)) {
  const wep = { id, ...w }, body = w.damage * zombieDamage(wep, 'body'), head = w.damage * zombieDamage(wep, 'head');
  console.log(`  ${id.padEnd(7)} body ${String(Math.round(body)).padStart(4)} → r${lastRound(body)}   head ${String(Math.round(head)).padStart(4)} → r${lastRound(head)}   Mk II head → r${lastRound(head * 2)}`);
}
const total = CRATE_POOL.reduce((s, [, w]) => s + w, 0);
console.log('\ncrate odds: ' + CRATE_POOL.map(([id, w]) => `${id} ${(100 * w / total).toFixed(1)}%`).join(', '));
if (process.argv.includes('--table')) process.exit(0);

// ---- live shots ----
const CASES = [
  { gun: 'zephyr', round: 15, zone: 'body', kill: true }, { gun: 'zephyr', round: 16, zone: 'body', kill: false },
  { gun: 'usp', round: 2, zone: 'head', kill: true }, { gun: 'usp', round: 3, zone: 'head', kill: false },
  { gun: 'deagle', round: 4, zone: 'head', kill: true }, { gun: 'deagle', round: 5, zone: 'head', kill: false },
  { gun: 'awp', round: 4, zone: 'body', kill: true }, { gun: 'awp', round: 5, zone: 'body', kill: false },
  { gun: 'awp', round: 10, zone: 'head', kill: true }, { gun: 'awp', round: 11, zone: 'head', kill: false },
  { gun: 'm870', round: 5, zone: 'body', kill: true, near: 3 }, { gun: 'm870', round: 9, zone: 'body', kill: false, near: 3 },   // near: the pellets spread (all nine on the body reach round 6)
  { gun: 'spas12', round: 3, zone: 'body', kill: true, near: 3 }, { gun: 'spas12', round: 7, zone: 'body', kill: false, near: 3 }
];
const map = process.argv[2] || 'ponte';
const { browser, page, errors } = await openGame({ map, mode: 'ZM' });
await page.evaluate(() => {
  const A = window.airblops;
  A.Player.setGod(true);
  window.__hits = [];
  const orig = A.Zombies.damage;
  A.Zombies.damage = (z, dmg, zone) => { window.__hits.push({ dmg, zone }); return orig(z, dmg, zone); };
});
let bad = 0;
// ---- the Zephyr's burst: a second zombie a metre beside the one hit takes splash damage ----
if (await page.evaluate(() => !!window.airblops.Config.WEAPONS.zephyr)) {
  await page.evaluate(() => window.airblops.Player.giveWeapon('zephyr'));
  await sleep(1300);
  let res = null;
  for (let tries = 0; tries < 400 && !res; tries++) {
    const pair = await page.evaluate(() => {
      const A = window.airblops, P = A.S.player, cam = A.S.three.camera;
      const ok = (z) => !z.dead && z.tier !== 3 && ['chase', 'attack'].includes(z.state) && z.hb;   // not a bloater: it bursts
      const z1 = A.Horde.list.find((z) => ok(z) && z.pos.distanceTo(P.pos) > 3 && z.pos.distanceTo(P.pos) < 14 && A.World.lineClear(cam.position, z.hb.body[1]));
      const z2 = z1 && A.Horde.list.find((z) => z !== z1 && ok(z));
      if (!z2) return null;
      // beside the first, square to the line of fire, so the bolt can't hit it directly
      const dx = z1.pos.x - P.pos.x, dz = z1.pos.z - P.pos.z, d = Math.hypot(dx, dz);
      z2.pos.set(z1.pos.x - dz / d * 1.1, z1.pos.y, z1.pos.z + dx / d * 1.1);
      return [z1.id, z2.id];
    });
    if (!pair) { await sleep(250); continue; }
    await sleep(60);   // a frame or two: the moved zombie's hit spheres follow it
    res = await page.evaluate(([id1, id2], hp) => {
      const A = window.airblops, P = A.S.player, cam = A.S.three.camera, THREE = cam.position.constructor;
      const z1 = A.Horde.byId(id1), z2 = A.Horde.byId(id2);
      if (!z1 || !z2 || z1.dead || z2.dead) return null;
      z1.hp = z1.maxHp = 1e5; z2.hp = z2.maxHp = hp;   // the first survives, to see the burst left it out
      const aim = z1.hb.body[1];
      cam.lookAt(new THREE(aim.x, aim.y, aim.z)); cam.updateMatrixWorld();
      Object.assign(P, { ads: true, adsProgress: 1, fireCooldown: 0, sprinting: false });
      A.Player.currentSlot().mag = 20;
      A.Player.setFiring(true); A.Player.setFiring(false);
      return { gap: +z1.pos.distanceTo(z2.pos).toFixed(2) };
    }, pair, zombieHealth(5));
    if (!res) continue;
    await sleep(600);   // the bolt's flight
    Object.assign(res, await page.evaluate(([id1, id2], hp) => {
      const z1 = window.airblops.Horde.byId(id1), z2 = window.airblops.Horde.byId(id2);
      return { took1: z1 ? Math.round(1e5 - z1.hp) : -1, took2: z2 ? Math.round(hp - z2.hp) : hp, dead2: !z2 || z2.dead };
    }, pair, zombieHealth(5)));
  }
  if (!res) { console.log('zephyr burst: no pair of zombies'); bad++; } else {
    const ok = res.took1 >= 640 && res.took1 <= 800 && res.took2 > 0;   // the body, or an arm in the way (80%)
    if (!ok) bad++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} zephyr burst: the zombie hit took ${res.took1} (the bolt only), one ${res.gap} m beside it took ${res.took2}${res.dead2 ? ' and died' : ''} (want 640-800, and more than 0)`);
  }
  // self-splash: a bolt into the ground a metre ahead hurts the shooter (god mode off for it)
  await page.evaluate(() => {
    const A = window.airblops, P = A.S.player, cam = A.S.three.camera, THREE = cam.position.constructor;
    A.Player.setGod(false); P.hp = P.maxHp;
    const f = new THREE(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
    cam.lookAt(new THREE(P.pos.x + f.x * 1.2, P.pos.y + 0.05, P.pos.z + f.z * 1.2)); cam.updateMatrixWorld();
    Object.assign(P, { ads: true, adsProgress: 1, fireCooldown: 0 });
    A.Player.setFiring(true); A.Player.setFiring(false);
  });
  await sleep(400);
  const self = await page.evaluate(() => { const A = window.airblops, P = A.S.player, hp = P.hp; A.Player.setGod(true); P.hp = P.maxHp; return P.maxHp - hp; });
  const okSelf = self > 0 && self <= 35;
  if (!okSelf) bad++;
  console.log(`${okSelf ? 'ok  ' : 'FAIL'} zephyr self-splash: fired into the ground 1.2 m ahead, the shooter took ${self} (want 1-35)`);
}
for (const c of CASES) {
  const have = await page.evaluate((gun) => window.airblops.Config.WEAPONS[gun] != null, c.gun);
  if (!have) { console.log(`skip ${c.gun}: no such weapon`); continue; }
  await page.evaluate((gun) => { const A = window.airblops; A.Player.giveWeapon(gun); }, c.gun);
  await sleep(1300);   // the draw
  let res = null;
  for (let tries = 0; tries < 400 && !res; tries++) {
    res = await page.evaluate((c) => {
      const A = window.airblops, P = A.S.player, cam = A.S.three.camera, THREE = cam.position.constructor;
      const z = A.Horde.list.find((z) => {
        if (z.dead || z.tier === 3 || !['chase', 'attack'].includes(z.state) || !z.hb) return false;   // a bloater has more health and bursts
        const d = z.pos.distanceTo(P.pos);
        return d > 1.5 && d < (c.near || 14) && A.World.lineClear(cam.position, z.hb.head) && A.World.lineClear(cam.position, z.hb.body[1]);
      });
      if (!z) return null;
      z.hp = z.maxHp = c.hp;
      const aim = c.zone === 'head' ? z.hb.head : z.hb.body[1];
      cam.lookAt(new THREE(aim.x, aim.y, aim.z)); cam.updateMatrixWorld();
      Object.assign(P, { ads: true, adsProgress: 1, fireCooldown: 0, sprinting: false });
      const slot = A.Player.currentSlot(); slot.mag = Math.max(slot.mag, 1);
      window.__hits.length = 0;
      A.Player.setFiring(true); A.Player.setFiring(false);
      return { id: z.id, dist: +z.pos.distanceTo(P.pos).toFixed(1) };
    }, { ...c, hp: zombieHealth(c.round) });
    if (!res) await sleep(250);
  }
  if (res) {
    await sleep(c.gun === 'zephyr' ? 600 : 50);   // a Zephyr bolt's flight
    Object.assign(res, await page.evaluate((id) => {
      const z = window.airblops.Horde.byId(id);
      return { hits: window.__hits.slice(), dead: !z || z.dead, hp: z ? Math.round(z.hp) : 0 };
    }, res.id));
  }
  if (!res) { console.log(`${c.gun} r${c.round} ${c.zone}: no zombie in a clear line`); bad++; continue; }
  const zoneHit = res.hits.map((h) => h.zone).join('+') || 'miss';
  const ok = res.hits.length && res.dead === c.kill && res.hits[0].zone === c.zone;
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${c.gun.padEnd(6)} round ${String(c.round).padStart(2)} (${zombieHealth(c.round)} hp) ${c.zone}: hit ${zoneHit} for ${res.hits.map((h) => h.dmg).join('+') || 0} at ${res.dist} m, ${res.dead ? 'killed' : `left ${res.hp} hp`} (want ${c.kill ? 'a kill' : 'it alive'})`);
  await sleep(400);
}

console.log(errors.length ? `page errors:\n${errors.join('\n')}` : 'no page errors');
await browser.close();
process.exit(bad || errors.length ? 1 : 0);
