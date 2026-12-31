/**
 * The stun grenade, in free-for-all (singleplayer).
 *
 *   node match/stun.mjs [outdir]          pictures in tools/out/stun
 *
 * Dazes by distance whichever way we look, only with a clear line, and hurts nobody; dazed, the real keys walk slowly,
 * don't sprint or jump, and the same mouse travel turns less; it wears off, and a spawn or leaving clears it; a dazed
 * bot holds its fire, moves slowly, then fights on. Exits 1 on a failure or page error.
 */
import fs from 'node:fs';
import { openGame, outDir, sleep } from '../lib/game.mjs';

const dir = outDir('stun', process.argv[2]);
fs.mkdirSync(dir, { recursive: true });
let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };

const { browser, page, errors, threeUrl } = await openGame({ map: 'oriente', players: 2 });
const get = (fn, arg) => page.evaluate(fn, arg);
const shot = (name) => page.screenshot({ path: `${dir}/${name}.png` });
const state = () => get(() => {
  const P = window.airblops.S.player;
  return { t: P.stunT, dazed: P.dazed, edge: +document.getElementById('fx-stun').style.opacity || 0, white: P.blindT, hp: P.hp, max: P.maxHp, speed: Math.hypot(P.vel.x, P.vel.z), sprinting: P.sprinting, y: P.vel.y, yaw: P.yaw };
});
/** The bots out of the way, ourselves back at the start, facing `d` clear metres. */
const start = await get(() => { const p = window.airblops.S.player.pos; return { x: p.x, y: p.y, z: p.z }; });
const stage = (d) => get(async ({ url, d, start }) => {
  const THREE = await import(url), { S, World, Bots, Player } = window.airblops, P = S.player;
  Player.spawnAt({ ...start, yaw: 0 });
  P.god = false;
  for (const b of Bots.list) { b.dead = true; b.respawn = 1e9; b.group.visible = false; }
  const eye = new THREE.Vector3(P.pos.x, P.pos.y + 0.6, P.pos.z), to = new THREE.Vector3();
  for (let i = 0; i < 72; i++) {
    const a = i / 72 * Math.PI * 2;
    to.set(eye.x - Math.sin(a) * (d + 1), eye.y, eye.z - Math.cos(a) * (d + 1));
    if (World.lineClear(eye, to)) { P.yaw = a; P.pitch = 0; return a; }
  }
  return null;
}, { url: threeUrl, d, start });
const boom = (d, yaw, up = 0.5) => get(async ({ url, d, yaw, up }) => {
  const THREE = await import(url), { S, Effects } = window.airblops, P = S.player;
  Effects.spawnGrenade(new THREE.Vector3(P.pos.x - Math.sin(yaw) * d, P.pos.y + up, P.pos.z - Math.cos(yaw) * d), new THREE.Vector3(), 'player', 0.001, 999, 'stun');
}, { url: threeUrl, d, yaw, up });
/** Walk with real keys for a moment; the speed reached. */
const walk = async (...keys) => {
  for (const k of keys) await page.keyboard.down(k);
  await sleep(700);
  const s = await state();
  for (const k of [...keys].reverse()) await page.keyboard.up(k);
  await sleep(250);
  return s;
};
const turn = async () => get(() => { const { S, Player } = window.airblops, y = S.player.yaw; Player.look(200, 0); const d = Math.abs(S.player.yaw - y); S.player.yaw = y; return d; });

// ---- Carrying and throwing: the loadout's tactical, with the real key ----
await get(() => { const { S, Player } = window.airblops; Player.loadout({ ...S.player.loadout, tactical: 'stun' }); });
await stage(12);
await get(() => { window.airblops.S.player.pitch = 0.1; });
await sleep(200);
const carried = () => get(() => { const { S, Effects } = window.airblops, P = S.player; return { left: P.tacticals, frags: P.grenades, hud: document.getElementById('hud-nades').textContent, air: Effects.grenades.map((g) => `${g.kind} ${g.fuse > 0.9}`) }; });
const had = await carried();
await page.keyboard.press('KeyY');
await sleep(500);
const threw = await carried(); await shot('0-thrown');
check(had.left === 1 && /stun/i.test(had.hud) && threw.left === 0 && threw.frags === had.frags && threw.air.join() === 'stun true', `the tactical key throws it: "${had.hud}" then "${threw.hud}", ${threw.air}`);
await sleep(2000);
check((await carried()).air.length === 0, 'it went off');

// ---- Fine, for comparison ----
await stage(12);
const fine = await walk('KeyW'), fineTurn = await turn();
await stage(12);
const run = await walk('ShiftLeft', 'KeyW');
check(run.sprinting && run.speed > fine.speed, `fine: walks at ${fine.speed.toFixed(1)}, sprints at ${run.speed.toFixed(1)} m/s`);

// ---- Dazed ----
let yaw = await stage(12);
await sleep(200); await shot('1-before');
await boom(2.5, yaw); await sleep(120); await shot('2-burst');
let s = await state();
check(s.t > 3.5 && s.dazed === 1 && s.edge === 1, `2.5 m away: ${s.t.toFixed(2)} s`);
check(s.hp === s.max && s.white === 0, 'it hurts nobody and blinds nobody');
const slowTurn = await turn();
check(slowTurn < fineTurn * 0.6 && slowTurn > 0, `the same mouse travel turns ${(slowTurn / fineTurn * 100).toFixed(0)}%`);
const slow = await walk('ShiftLeft', 'KeyW');
check(!slow.sprinting && slow.speed < fine.speed * 0.55 && slow.speed > 0.5, `dazed: ${slow.speed.toFixed(1)} m/s, no sprint`);
await shot('3-dazed');
await page.keyboard.down(' '); await sleep(60); s = await state(); await page.keyboard.up(' ');
check(s.y < 1, 'no jump');
await sleep(3600); s = await state();
check(s.t === 0 && s.dazed === 0 && s.edge === 0, 'it wears off');
const back = await walk('KeyW');
check(Math.abs(back.speed - fine.speed) < 0.6, `and we walk as before (${back.speed.toFixed(1)} m/s)`);

yaw = await stage(12);
await get(() => { window.airblops.S.player.yaw += Math.PI; });
await boom(2.5, yaw); await sleep(120); s = await state();
check(s.t > 3.5, 'looking away does not help');
yaw = await stage(12);
check((await state()).t === 0, 'a spawn clears it');
await boom(6.5, yaw); await sleep(120); s = await state();
check(s.t > 0.8 && s.t < 2.6, `6.5 m away: ${s.t.toFixed(2)} s`);
yaw = await stage(12);
await boom(11, yaw); await sleep(120);
check((await state()).t === 0, '11 m away: nothing');
await stage(4);
const hid = await get(async (url) => {
  const THREE = await import(url), { S, Effects, World } = window.airblops, P = S.player;
  const chest = new THREE.Vector3(P.pos.x, P.pos.y + 1.2, P.pos.z), to = new THREE.Vector3();
  for (let r = 1.5; r < 6; r += 0.5) for (let i = 0; i < 72; i++) {
    const a = i / 72 * Math.PI * 2;
    to.set(chest.x - Math.sin(a) * r, P.pos.y + 0.3, chest.z - Math.cos(a) * r);
    // (well behind it, and not inside something that would push the grenade out)
    const open = [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].every(([x, z]) => {
      const by = new THREE.Vector3(to.x + x, to.y + 0.35, to.z + z);
      return World.lineClear(to, by) && World.lineClear(by, to) && !World.lineClear(by, chest);
    });
    if (open) { Effects.spawnGrenade(to.clone(), new THREE.Vector3(), 'player', 0.001, 998, 'stun'); return r; }
  }
  return 0;
}, threeUrl);
await sleep(120); s = await state();
check(hid > 0, 'cover found near the spawn');
if (hid) check(s.t === 0, `behind something solid ${hid} m away: nothing`);

// ---- A bot ----
yaw = await stage(12);
await get(({ yaw }) => {
  const { S, Bots } = window.airblops, P = S.player, b = Bots.list[0];
  P.god = true;
  Object.assign(b, { dead: false, hp: 100, stunT: 0, blindT: 0, route: null, path: null });
  b.group.visible = true;
  b.pos.set(P.pos.x - Math.sin(yaw) * 11, P.pos.y, P.pos.z - Math.cos(yaw) * 11);
  b.yaw = yaw + Math.PI;
}, { yaw });
const bot = () => get(() => { const b = window.airblops.Bots.list[0]; return { mode: b.mode, seen: b.targetVisible, stunT: b.stunT, mag: b.mag, reload: b.reloadT, hp: b.hp, speed: Math.hypot(b.vel.x, b.vel.z) }; });
let b = null;
for (let i = 0; i < 40 && !(b = await bot()).seen; i++) await sleep(50);
check(b.seen, `the bot has seen us (${b.mode})`);
await boom(9.5, yaw); await sleep(80); b = await bot();
check(b.stunT > 3 && b.hp === 100, `dazed for ${b.stunT.toFixed(2)} s, unhurt`);
await shot('4-bot');
const mag = b.mag;
await sleep(500); b = await bot();
check(b.mag === mag, 'it stops shooting at first');
let top = 0;
for (let i = 0; i < 12; i++) { await sleep(80); b = await bot(); top = Math.max(top, b.speed); }
check(top < 1.9, `and moves slowly (${top.toFixed(1)} m/s at most)`);
await shot('5-bot');
let low = b.mag;
for (let i = 0; i < 80; i++) { await sleep(80); b = await bot(); if (b.mag < low || b.reload > 0) { low = -1; break; } }
check(low === -1, 'then it shoots again');

// ---- The models side by side ----
await stage(4);
await get(async (url) => {
  const THREE = await import(url), { S, Effects } = window.airblops, cam = S.three.camera;
  const dir = cam.getWorldDirection(new THREE.Vector3()), side = new THREE.Vector3().crossVectors(dir, cam.up);
  const hold = [['frag', -0.17], ['stun', 0], ['flash', 0.17]].map(([kind, x], i) => {
    const g = Effects.spawnGrenade(cam.position.clone().addScaledVector(dir, 0.45).addScaledVector(side, x), new THREE.Vector3(), 'player', 60, 990 + i, kind);
    const at = g.mesh.position.clone();
    return () => { g.mesh.position.copy(at); g.vel.set(0, 0, 0); g.mesh.rotation.set(0.25, cam.rotation.y + Math.PI + 0.5, 0.15); };
  });
  const raf = () => { hold.forEach((f) => f()); window.__holding = requestAnimationFrame(raf); }; raf();
}, threeUrl);
await sleep(400); await shot('6-models');
await get(() => { cancelAnimationFrame(window.__holding); window.airblops.Effects.clear(); });

yaw = await stage(6);
await boom(2.5, yaw); await sleep(120);
await get(() => window.airblops.Match.leave());
s = await state();
check(s.t === 0 && s.edge === 0, 'leaving the match clears it');
check(!errors.length, `no page errors ${errors.slice(0, 3).join(' | ')}`);
await browser.close();
process.exit(bad ? 1 : 0);
