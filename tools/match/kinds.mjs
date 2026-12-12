/**
 * The zombie kinds (round 44): a picture of the four side by side, and a bloater's burst checked with
 * real kills (the walkers have round 8's health). In a singleplayer zombies game on the bridge, the horde frozen (the admin panel's freeze):
 *   1. a walker, a runner, a sprinter and a bloater stand 4 m ahead, mid-stride  → kinds.png
 *      (and the same from the side → kinds-side.png); their heights and widths are printed
 *   2. a bloater 2 m ahead is killed: the player (god mode off) must take damage, a walker 2.4 m
 *      from it must die (counted as our kill), a second bloater beside it must burst in turn, a walker
 *      8 m away must be untouched, and the bloaters must leave no body  → burst.png just after
 *   3. the horde let go at round 12: some runner or sprinter must be screaming within a few seconds
 *
 *   AIRBLOPS_URL=http://localhost:5180 node match/kinds.mjs [outdir]
 */
import fs from 'node:fs';
import { openGame, outDir, sleep } from '../lib/game.mjs';
import { zombieHealth, ZM } from '../../client/src/zombies/rules.js';

const dir = outDir('zkinds', process.argv[2]);
fs.mkdirSync(dir, { recursive: true });
const { browser, page, errors } = await openGame({ mode: 'ZM', map: 'ponte' });
let bad = 0;
const check = (ok, text) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); };

await sleep(2500);
// one of each kind, the rest of the horde gone; the player on open deck looking along it
const got = await page.evaluate(() => {
  const A = window.airblops, P = A.S.player;
  A.S.admin.freeze = true;
  A.Player.setGod(true);
  A.Horde.reset();
  // spawns of a kind already had are dropped from the list (only the first 32 zombies are drawn and get hit spheres)
  window.__drop = (z) => A.Horde.list.splice(A.Horde.list.indexOf(z), 1);
  const one = [];
  for (let i = 0; i < 400 && one.filter(Boolean).length < 4; i++) {
    const z = A.Horde.spawn(15, []);
    if (!one[z.tier]) one[z.tier] = z; else window.__drop(z);
  }
  window.__kinds = one.map((z) => z.id);
  P.pitch = 0;
  return one.map((z) => z.tier);
});
check(got.length === 4 && got.every((t, i) => t === i), `one zombie of each kind spawned (${got.join(',')})`);

/** Stand the kinds in a row `ahead` metres in front of the player, `side`: seen from the side instead. */
const lineup = (side) => page.evaluate((side) => {
  const A = window.airblops, P = A.S.player;
  const f = { x: -Math.sin(P.yaw), z: -Math.cos(P.yaw) }, r = { x: -f.z, z: f.x };
  return window.__kinds.map((id, i) => {
    const z = A.Horde.byId(id), off = (i - 2.3) * 1.15;   // left of the gun
    z.pos.set(P.pos.x + f.x * 4 + r.x * off, 0, P.pos.z + f.z * 4 + r.z * off);
    z.yaw = side ? P.yaw + Math.PI / 2 : P.yaw;   // facing the camera (yaw 0 faces -Z), or side on
    Object.assign(z, { state: 'chase', dead: false });
    Object.assign(z.anim, { yOff: 0, fall: 0, climb: false, attack: -1, speed: z.speed, phase: 1.1 });
    return { tier: z.tier, scale: +z.look.scale.toFixed(2), w: z.look.build.w, hp: z.hp };
  });
}, side);
const kinds = await lineup(false);
await sleep(300);
await page.screenshot({ path: `${dir}/kinds.png` });
await lineup(true);
await sleep(300);
await page.screenshot({ path: `${dir}/kinds-side.png` });
const names = ['walker', 'runner', 'sprinter', 'bloater'];
kinds.forEach((k) => console.log(`     ${names[k.tier].padEnd(8)} height ×${k.scale}  width ×${k.w}  ${k.hp} hp`));
check(kinds[3].scale > kinds[0].scale && kinds[1].scale < kinds[0].scale && kinds[2].scale < kinds[0].scale,
  'bloaters tallest, runners and sprinters shorter than walkers');

// ---- the burst ----
const before = await page.evaluate((walkerHp) => {
  const A = window.airblops, P = A.S.player;
  const f = { x: -Math.sin(P.yaw), z: -Math.cos(P.yaw) }, r = { x: -f.z, z: f.x };
  const at = (fw, rt) => [P.pos.x + f.x * fw + r.x * rt, P.pos.z + f.z * fw + r.z * rt];
  const make = (tier, fw, rt, hp) => {
    let z;
    do { z = A.Horde.spawn(15, []); if (z.tier !== tier) window.__drop(z); } while (z.tier !== tier);
    const [x, zz] = at(fw, rt);
    z.pos.set(x, 0, zz); z.yaw = P.yaw;
    Object.assign(z, { state: 'chase', hp, maxHp: hp });
    Object.assign(z.anim, { yOff: 0, fall: 0, climb: false });
    return z.id;
  };
  window.__kinds.forEach((id) => window.__drop(A.Horde.byId(id)));
  const ids = { bloat: make(3, 2, 0, 9999), near: make(0, 2, 2.4, walkerHp), chain: make(3, 2.6, -1.4, 50), far: make(0, 8, 3, walkerHp) };
  A.Player.setGod(false); P.hp = P.maxHp;
  window.__ids = ids;
  return { hp: P.hp, kills: P.kills || 0 };
}, zombieHealth(8));
await sleep(150);   // a frame for the hit spheres
await page.evaluate(() => { const A = window.airblops; A.Zombies.damage(A.Horde.byId(window.__ids.bloat), 1e6, 'body'); });
await sleep(120);
await page.screenshot({ path: `${dir}/burst.png` });
const after = await page.evaluate(() => {
  const A = window.airblops, P = A.S.player, ids = window.__ids, z = (k) => A.Horde.byId(ids[k]);
  const s = (k) => (z(k) ? { dead: z(k).dead, burst: !!z(k).burst, hp: Math.round(z(k).hp) } : { gone: true });
  const out = { hp: P.hp, kills: P.kills || 0, bloat: s('bloat'), near: s('near'), chain: s('chain'), far: s('far') };
  A.Player.setGod(true); P.hp = P.maxHp;
  return out;
});
// both bursts reach the player: the first 2 m away, the second 2.95 m
const hurtAt = (d) => Math.round(ZM.bloat.playerDamage * Math.max(0, 1 - d / ZM.bloat.radius));
const took = before.hp - after.hp, want = hurtAt(2) + hurtAt(Math.hypot(2.6, 1.4));
check(Math.abs(took - want) <= 6, `the player took ${took} from the two bursts 2 and 2.95 m away (about ${want})`);
check(after.bloat.burst || after.bloat.gone, 'the bloater burst');
check(after.near.dead || after.near.gone, `the walker 2.4 m away died (${JSON.stringify(after.near)})`);
check(after.chain.burst || after.chain.gone, `the bloater beside it burst in turn (${JSON.stringify(after.chain)})`);
check(!after.far.dead && after.far.hp === zombieHealth(8), `the walker 8 m away was untouched (${JSON.stringify(after.far)})`);
check(after.kills - before.kills === 3, `three kills counted (${after.kills - before.kills})`);
await sleep(400);
await page.evaluate(() => { window.airblops.S.admin.freeze = false; });
await sleep(300);
const left = await page.evaluate(() => ['bloat', 'chain'].filter((k) => window.airblops.Horde.byId(window.__ids[k])).length);
check(left === 0, `the bloaters left no body (${left} still listed)`);

// ---- screams: the horde let go at round 12 ----
await page.evaluate(() => { const A = window.airblops; A.Horde.reset(); A.Zombies.admin.round(12); });
let most = 0, runners = 0;
for (let i = 0; i < 60; i++) {
  await sleep(500);
  const s = await page.evaluate(() => {
    const A = window.airblops;
    return { n: A.Zombies.screaming(), fast: A.Horde.list.filter((z) => !z.dead && (z.tier === 1 || z.tier === 2) && z.anim.speed > 2.3).length };
  });
  most = Math.max(most, s.n); runners = Math.max(runners, s.fast);
  if (most && i > 10) break;
}
check(most > 0, `screaming: up to ${most} at once (${runners} runners or sprinters running)`);

console.log(errors.length ? `page errors:\n${errors.join('\n')}` : 'no page errors');
console.log(`in ${dir}`);
await browser.close();
process.exit(bad || errors.length ? 1 : 0);
