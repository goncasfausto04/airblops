/**
 * Zombies balance check. It prints the round table from zombies/rules.js (health, horde size,
 * spawn gap, speed mix, and the last round each gun kills in one shot). Then, in a real game, it
 * fires single shots at zombies and checks the kills the table promises: the USP's headshot
 * in round 2 but not 3, the AWP's body shot in round 4 but not 5, and so on.
 *
 *   node match/zbalance.mjs [map]          default ponte; the game must be served (see lib/game.mjs)
 *   node match/zbalance.mjs --table        the table only (no browser)
 *
 * The shot goes through the player's own fire() and traceShots(), from the camera aimed at the
 * zombie's head or chest (aiming, so the spread is the gun's ADS spread). Each case sets the
 * zombie's health to that round's and reports the zone hit, the damage and whether it died. Results
 * are read once the shot has hit: a Zephyr bolt hurts when it lands. The Zephyr also gets a burst
 * case (a zombie beside the one hit takes splash) and a self-splash case (fired at the ground just
 * ahead, the shooter takes some of it).
 *
 * The horde is frozen (the admin panel's freeze) and every case spawns its own zombie, alone at a set
 * distance in the open. In a horde let loose, one zombie walks in front of another and takes its shot,
 * and the last of a round stands too close to aim at, so no round ends and no more of them come.
 */
import { openGame } from '../lib/game.mjs';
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
  { gun: 'm870', round: 5, zone: 'body', kill: true, near: true }, { gun: 'm870', round: 9, zone: 'body', kill: false, near: true },   // near: the pellets spread (all nine on the body reach round 6)
  { gun: 'spas12', round: 3, zone: 'body', kill: true, near: true }, { gun: 'spas12', round: 7, zone: 'body', kill: false, near: true }
];
const FAR = 8, NEAR = 2.5, BESIDE = 1.1;   // metres: to the zombie, to a shotgun's, and between the two of the burst case
const map = process.argv[2] || 'ponte';
const { browser, page, errors } = await openGame({ map, mode: 'ZM' });
await page.waitForFunction(() => window.airblops.S.game.phase === 'playing' && window.airblops.Zombies.isHost(), { timeout: 60000 });
/** The range: the horde frozen and gone, the player facing open, level ground (nothing solid up to FAR, nor BESIDE that). False if there is none. */
const range = await page.evaluate((FAR, BESIDE) => {
  const A = window.airblops, P = A.S.player, eye = A.S.three.camera.position, V = eye.constructor, down = new V(0, -1, 0);
  A.S.admin.freeze = true;
  A.Horde.reset();
  A.Player.setGod(true);
  window.__hits = [];
  const orig = A.Zombies.damage;
  A.Zombies.damage = (z, dmg, zone) => { window.__hits.push({ dmg, zone }); return orig(z, dmg, zone); };
  /** The place `ahead` metres in front of the player and `side` to the right. */
  window.__spot = (ahead, side = 0) => {
    const sin = Math.sin(P.yaw), cos = Math.cos(P.yaw);
    return new V(P.pos.x - sin * ahead + cos * side, P.pos.y, P.pos.z - cos * ahead - sin * side);
  };
  const open = (p) => {
    const floor = A.World.raycast(new V(p.x, p.y + 1, p.z), down, 3);
    return floor && Math.abs(floor.point.y - P.pos.y) < 0.05 && [0.2, 1, 1.8].every((h) => A.World.lineClear(eye, new V(p.x, p.y + h, p.z)));
  };
  for (let i = 0; i < 24; i++) {
    P.yaw = i * Math.PI / 12;
    if ([1, 2, 3, 4, 5, 6, 7, FAR, FAR + 0.5].every((d) => open(window.__spot(d))) && open(window.__spot(FAR, BESIDE))) return true;
  }
  return false;
}, FAR, BESIDE);
if (!range) { console.log(`no open lane of ${FAR} m round the start of ${map}`); await browser.close(); process.exit(1); }

/** The gun in hand, and only these zombies on the map: walkers standing at `spots` ([ahead, side]), facing the player. */
async function setUp(gun, spots) {
  await page.evaluate((gun, spots) => {
    const A = window.airblops, P = A.S.player;
    A.Player.giveWeapon(gun);
    P.pitch = 0;   // (the last shot's climb)
    A.Horde.reset();
    window.__zombies = spots.map(([ahead, side]) => {
      const z = A.Horde.spawn(1, []);   // (round 1: walkers only)
      z.pos.copy(window.__spot(ahead, side)); z.yaw = P.yaw + Math.PI;
      Object.assign(z, { state: 'chase', climb: null });
      Object.assign(z.anim, { phase: 0, climb: false, yOff: 0 });
      return z;
    });
  }, gun, spots);
  // the gun drawn, and the hit spheres there (drawing a zombie makes them), however slow the frames are
  await page.waitForFunction(() => { const P = window.airblops.S.player; return P.drawTimer === 0 && !P.action && !P.reloading && window.__zombies.every((z) => z.hb); }, { timeout: 30000 });
}
/** One shot, aimed in, at the first zombie's `zone` or at the ground ('ground': 1.2 m ahead). hps: the zombies' health before it. */
const shoot = (zone, hps = []) => page.evaluate((zone, hps) => {
  const A = window.airblops, P = A.S.player, cam = A.S.three.camera, [z] = window.__zombies;
  window.__zombies.forEach((o, i) => { o.hp = o.maxHp = hps[i]; });
  const aim = zone === 'head' ? z.hb.head : zone === 'body' ? z.hb.body[1] : window.__spot(1.2).setY(P.pos.y + 0.05);
  cam.lookAt(aim); cam.updateMatrixWorld();
  Object.assign(P, { ads: true, adsProgress: 1, fireCooldown: 0, sprinting: false });
  window.__hits.length = 0;
  A.Player.setFiring(true); A.Player.setFiring(false);
}, zone, hps);
/** What the shot did, once it has hit (a Zephyr bolt hurts when it lands); nothing hit in 10 s is a miss. */
async function outcome() {
  await page.waitForFunction(() => window.__hits.length > 0, { timeout: 10000 }).catch(() => {});
  return page.evaluate(() => ({
    hits: window.__hits.slice(),
    zombies: window.__zombies.map((z) => ({ dead: z.dead, hp: Math.round(z.hp), took: Math.round(z.maxHp - z.hp) }))
  }));
}

let bad = 0;
const check = (ok, text) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); };
// ---- the Zephyr's burst: a second zombie a metre beside the one hit takes splash damage ----
{
  await setUp('zephyr', [[FAR, 0], [FAR, BESIDE]]);   // square to the line of fire, so the bolt can't hit the second directly
  await shoot('body', [1e5, zombieHealth(5)]);   // the first survives, to see the burst left it out
  const [hit, beside] = (await outcome()).zombies;
  check(hit.took >= 640 && hit.took <= 800 && beside.took > 0,   // the body, or an arm in the way (80%)
    `zephyr burst: the zombie hit took ${hit.took} (the bolt only), one ${BESIDE} m beside it took ${beside.took}${beside.dead ? ' and died' : ''} (want 640-800, and more than 0)`);
  // self-splash: a bolt into the ground a metre ahead hurts the shooter (god mode off for it)
  await setUp('zephyr', []);
  await page.evaluate(() => { const A = window.airblops, P = A.S.player; A.Player.setGod(false); P.hp = P.maxHp; });
  await shoot('ground');
  await page.waitForFunction(() => { const P = window.airblops.S.player; return P.hp < P.maxHp; }, { timeout: 10000 }).catch(() => {});
  const self = await page.evaluate(() => { const A = window.airblops, P = A.S.player, hp = P.hp; A.Player.setGod(true); return P.maxHp - hp; });
  check(self > 0 && self <= 35, `zephyr self-splash: fired into the ground 1.2 m ahead, the shooter took ${self} (want 1-35)`);
}
for (const c of CASES) {
  const dist = c.near ? NEAR : FAR;
  await setUp(c.gun, [[dist, 0]]);
  await shoot(c.zone, [zombieHealth(c.round)]);
  const { hits, zombies: [z] } = await outcome();
  check(hits.length && z.dead === c.kill && hits[0].zone === c.zone,
    `${c.gun.padEnd(6)} round ${String(c.round).padStart(2)} (${zombieHealth(c.round)} hp) ${c.zone}: hit ${hits.map((h) => h.zone).join('+') || 'miss'} for ${hits.map((h) => h.dmg).join('+') || 0} at ${dist} m, ${z.dead ? 'killed' : `left ${z.hp} hp`} (want ${c.kill ? 'a kill' : 'it alive'})`);
}

console.log(errors.length ? `page errors:\n${errors.join('\n')}` : 'no page errors');
await browser.close();
process.exit(bad || errors.length ? 1 : 0);
