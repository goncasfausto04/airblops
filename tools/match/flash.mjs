/**
 * The flash grenade, in free-for-all and the arena (singleplayer).
 *
 *   node match/flash.mjs [outdir]          pictures in tools/out/flash
 *
 * One a life, thrown with its own key through the real throw; blinds by distance, by where we look and only with a
 * clear line; hurts nobody, breaks no glass; a blinded bot loses its target and stops shooting, then goes on; the
 * white clears by itself, on a respawn and on leaving; none in gun game or zombies. Exits 1 on a failure or page error.
 */
import fs from 'node:fs';
import { openGame, outDir, sleep } from '../lib/game.mjs';

const dir = outDir('flash', process.argv[2]);
fs.mkdirSync(dir, { recursive: true });
let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };

const { browser, page, errors, threeUrl } = await openGame({ map: 'oriente', players: 2 });
const get = (fn, arg) => page.evaluate(fn, arg);
const shot = (name) => page.screenshot({ path: `${dir}/${name}.png` });
const state = () => get(() => {
  const P = window.airblops.S.player;
  return { t: P.blindT, white: +document.getElementById('fx-blind').style.opacity || 0, flashes: P.tacticals, frags: P.grenades, hp: P.hp, hud: document.getElementById('hud-nades').textContent };
});
/** Stand in an open place with a clear view of `d` metres, the bot far away and still; returns the direction found. */
const stage = (d) => get(async ({ url, d }) => {
  const THREE = await import(url), { S, World, Bots, Player } = window.airblops, P = S.player;
  P.god = false; P.hp = P.maxHp; Player.blind(0);
  for (const b of Bots.list) { b.dead = true; b.respawn = 1e9; b.group.visible = false; }
  const eye = new THREE.Vector3(P.pos.x, P.pos.y + 1.6, P.pos.z), to = new THREE.Vector3();
  for (let i = 0; i < 72; i++) {
    const a = i / 72 * Math.PI * 2;
    to.set(eye.x - Math.sin(a) * (d + 1), eye.y, eye.z - Math.cos(a) * (d + 1));
    if (World.lineClear(eye, to)) { P.yaw = a; P.pitch = 0; return a; }
  }
  return null;
}, { url: threeUrl, d });
/** A flash bursting `d` metres away, `turn` radians off the way we look, `dy` above the eye. */
const burst = async (d, turn = 0) => {
  const yaw = await stage(d);
  if (yaw === null) return null;
  await get((turn) => { window.airblops.S.player.yaw += turn; }, turn);
  await sleep(150);
  await get(async ({ url, d, yaw }) => {
    const THREE = await import(url), { S, Effects } = window.airblops, P = S.player;
    Effects.spawnGrenade(new THREE.Vector3(P.pos.x - Math.sin(yaw) * d, P.pos.y + 1.6, P.pos.z - Math.cos(yaw) * d), new THREE.Vector3(), 'player', 0.001, 999, 'flash');
  }, { url: threeUrl, d, yaw });
  await sleep(120);
  return state();
};

// ---- Carrying and throwing ----
let s = await state();
check(s.flashes === 1 && /Flash ×1/.test(s.hud), `one flash carried, on the HUD: "${s.hud}"`);
await stage(14);
await get(() => { window.airblops.S.player.pitch = 0.05; });
await page.keyboard.press('KeyY');
await sleep(500);
const flying = await get(() => window.airblops.Effects.grenades.map((g) => ({ kind: g.kind, fuse: g.fuse })));
s = await state();
check(flying.length === 1 && flying[0].kind === 'flash' && s.flashes === 0 && s.frags === 2, `Y throws it, the frags stay: ${JSON.stringify(flying)} ${s.hud}`);
await shot('1-thrown');
await page.keyboard.press('KeyY');
await sleep(700);
check(await get(() => window.airblops.Effects.grenades.length) <= 1, 'no second one');
await sleep(1500);
check(await get(() => window.airblops.Effects.grenades.length) === 0, 'it went off');
s = await state();
check(s.hp === await get(() => window.airblops.S.player.maxHp), 'it hurts nobody');

// ---- Being blinded ----
const near = await burst(4);
check(near && near.t > 2.7 && near.white === 1, `4 m in front: ${near?.t.toFixed(2)} s, white ${near?.white}`);
await shot('2-blind');
await sleep(2000); await shot('3-clearing');
await sleep(1600); s = await state();
check(s.t === 0 && s.white === 0, 'the sight comes back');
const behind = await burst(4, Math.PI);
check(behind && behind.t > 0.4 && behind.t < 1, `4 m behind: ${behind?.t.toFixed(2)} s, white ${behind?.white}`);
const far = await burst(13);
check(far && far.t > 0.8 && far.t < near.t - 0.8, `13 m in front: ${far?.t.toFixed(2)} s`);
await sleep(100);
// (a wall in between: the same place, with the burst under the floor)
await stage(4);
await get(async (url) => {
  const THREE = await import(url), { S, Effects, World } = window.airblops, P = S.player;
  const eye = new THREE.Vector3(P.pos.x, P.pos.y + 1.6, P.pos.z), to = new THREE.Vector3();
  let at = null;
  for (let r = 3; r < 16 && !at; r++) for (let i = 0; i < 48 && !at; i++) {
    const a = i / 48 * Math.PI * 2;
    to.set(eye.x - Math.sin(a) * r, eye.y, eye.z - Math.cos(a) * r);
    if (!World.lineClear(to.clone().setY(to.y + 0.2), eye)) { at = to.clone(); P.yaw = a; }
  }
  window.__hid = !!at;
  if (at) Effects.spawnGrenade(at, new THREE.Vector3(), 'player', 0.001, 998, 'flash');
}, threeUrl);
await sleep(150); s = await state();
check(await get(() => window.__hid) && s.t === 0, 'behind something solid: nothing');
await burst(4);
await get(() => { const A = window.airblops; A.Player.spawnAt({ x: A.S.player.pos.x, z: A.S.player.pos.z, yaw: 0 }); });
s = await state();
check(s.t === 0 && s.white === 0 && s.flashes === 1, 'a spawn clears it and brings another');

// ---- A bot ----
const yaw = await stage(12);
await get(({ yaw }) => {
  const { S, Bots } = window.airblops, P = S.player, b = Bots.list[0];
  P.god = true;
  Object.assign(b, { dead: false, hp: 100, blindT: 0, route: null, path: null });
  b.group.visible = true;
  b.pos.set(P.pos.x - Math.sin(yaw) * 11, P.pos.y, P.pos.z - Math.cos(yaw) * 11);
  b.yaw = yaw + Math.PI;
}, { yaw });
const bot = () => get(() => { const b = window.airblops.Bots.list[0]; return { mode: b.mode, seen: b.targetVisible, blindT: b.blindT, mag: b.mag, reload: b.reloadT }; });
let b = null;
for (let i = 0; i < 40 && !(b = await bot()).seen; i++) await sleep(50);
check(b.seen && b.mode === 'engage', `the bot has seen us (${b.mode})`);
await get(async (url) => {
  const THREE = await import(url), { Bots, Effects } = window.airblops, b = Bots.list[0];
  Effects.spawnGrenade(new THREE.Vector3(b.pos.x - Math.sin(b.yaw) * 2, b.pos.y + 1.4, b.pos.z - Math.cos(b.yaw) * 2), new THREE.Vector3(), 'player', 0.001, 997, 'flash');
}, threeUrl);
await sleep(100); await shot('4-burst'); b = await bot();
check(b.blindT > 2.5 && b.mode === 'blind' && !b.seen, `the flash blinds it for ${b.blindT.toFixed(2)} s`);
await get(() => window.airblops.Player.blind(0));
const mag = b.mag;
await sleep(1200); b = await bot(); await shot('5-bot');
check(b.blindT > 0 && b.mag === mag && !b.seen, 'no shots and no target while blinded');
for (let i = 0; i < 100 && !(b = await bot()).seen; i++) await sleep(80);
check(b.seen && b.blindT <= 0, 'and it fights on afterwards');

// ---- The model, up close ----
await stage(4);
await get(async (url) => {
  const THREE = await import(url), { S, Effects } = window.airblops, cam = S.three.camera;
  const dir = cam.getWorldDirection(new THREE.Vector3()), side = new THREE.Vector3().crossVectors(dir, cam.up);
  for (const [kind, x] of [['flash', -0.1], ['frag', 0.1]]) {
    const g = Effects.spawnGrenade(cam.position.clone().addScaledVector(dir, 0.5).addScaledVector(side, x), new THREE.Vector3(), 'player', 60, 990 + x * 10, kind);
    const at = g.mesh.position.clone(); g.vel.set = () => g.vel;
    g.mesh.onBeforeRender = () => {}; window.__hold = window.__hold || [];
    window.__hold.push(() => { g.mesh.position.copy(at); g.vel.x = g.vel.y = g.vel.z = 0; g.mesh.rotation.set(0.15, 0.4, 0.2); });
  }
  const raf = () => { window.__hold.forEach((f) => f()); window.__holding = requestAnimationFrame(raf); }; raf();
}, threeUrl);
await sleep(400); await shot('6-model');
await get(() => { cancelAnimationFrame(window.__holding); window.airblops.Effects.clear(); });

// ---- Leaving, and the other modes ----
await burst(4);
await get(() => window.airblops.Match.leave());
s = await state();
check(s.t === 0 && s.white === 0, 'leaving the match clears it');
for (const [mode, map, want] of [['AR', 'ponte', 1], ['GG', 'ponte', 0], ['ZM', 'ponte', 0]]) {
  await get(({ mode, map }) => { const A = window.airblops; Object.assign(A.Config.profile, { mode, map }); A.Match.start(); }, { mode, map });
  await sleep(1500); s = await state();
  check(s.flashes === want && /Flash/.test(s.hud) === !!want, `${mode}: ${want} ("${s.hud}")`);
  if (mode === 'AR') await shot('7-arena');
  await get(() => window.airblops.Match.leave());
}
check(!errors.length, `no page errors ${errors.slice(0, 3).join(' | ')}`);
await browser.close();
process.exit(bad ? 1 : 0);
