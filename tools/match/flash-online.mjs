/**
 * The flash grenade between two browsers, on a game server this harness starts itself (FLASH_PORT, default 8806,
 * scratch accounts): Ana throws one with its key, Rui sees that very grenade fly, and is blinded when it bursts in front
 * of him, not when it bursts behind a wall or far away; it hurts nobody.
 *
 *   node match/flash-online.mjs [outdir]     pictures in tools/out/flash-online
 *
 * Exits 1 on a failure or page error.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openGame, outDir, sleep } from '../lib/game.mjs';

const dir = outDir('flash-online', process.argv[2]);
fs.mkdirSync(dir, { recursive: true });
const PORT = Number(process.env.FLASH_PORT || 8806), SERVER = `http://localhost:${PORT}`;
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'airblops-flash-'));
// (its own small environment: never the real database or password)
const server = spawn(process.execPath, [new URL('../../server/src/index.js', import.meta.url).pathname], {
  env: { PATH: process.env.PATH, PORT: String(PORT), ACCOUNTS_FILE: path.join(scratch, 'accounts.json') }, cwd: scratch, stdio: 'ignore'
});
process.on('exit', () => { server.kill(); fs.rmSync(scratch, { recursive: true, force: true }); });
for (let i = 0; i < 50; i++) { try { if ((await fetch(`${SERVER}/status`)).ok) break; } catch { await sleep(100); } }

let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };
async function player(name) {
  const g = await openGame({ start: false, server: SERVER, width: 1100, height: 620 }), get = (fn, arg) => g.page.evaluate(fn, arg);
  check(await get(async (name) => (await window.airblops.Net.signup({ username: name, password: 'harness-pass-1' }, false)).ok, name), `${name} has an account`);
  return { ...g, get, start: () => get(() => { const { Match, S } = window.airblops; Match.start(); S.player.god = false; }) };
}
const a = await player('Ana_Teste'), b = await player('Rui_Teste');
const id = await a.get(async () => {
  const { Net } = window.airblops;
  Net.createServer({ name: 'Flashes', mode: 'ffa', map: 'oriente', players: 2, skill: 0.5 });
  while (!Net.server()) await new Promise((r) => setTimeout(r, 50));
  return Net.code();
});
await a.start(); await sleep(1500);
await b.get(async (id) => { const { Net } = window.airblops; Net.joinServer(id); while (!Net.server()) await new Promise((r) => setTimeout(r, 50)); }, id);
await sleep(500); await b.start(); await sleep(2500);

/** Both in the open: Rui `gap` metres in front of Ana and facing her, a clear line between them. */
const spot = await a.get(() => {
  const { S, World } = window.airblops, P = S.player, V = P.pos.constructor, eye = new V(P.pos.x, P.pos.y + 1.6, P.pos.z), to = new V();
  for (let i = 0; i < 72; i++) {
    const yaw = i / 72 * Math.PI * 2;
    to.set(eye.x - Math.sin(yaw) * 13, eye.y, eye.z - Math.cos(yaw) * 13);
    if (World.lineClear(eye, to)) return { x: P.pos.x, y: P.pos.y, z: P.pos.z, yaw };
  }
  return null;
});
check(!!spot, 'an open place');
const stand = (p, at) => p.get((at) => { const P = window.airblops.S.player; P.pos.set(at.x, at.y, at.z); P.vel.set(0, 0, 0); P.yaw = at.yaw; P.pitch = 0; P.hp = P.maxHp; window.airblops.Player.blind(0); }, at);
const ahead = (d) => ({ x: spot.x - Math.sin(spot.yaw) * d, y: spot.y, z: spot.z - Math.cos(spot.yaw) * d, yaw: spot.yaw + Math.PI });
const rui = () => b.get(() => { const P = window.airblops.S.player; return { t: P.blindT, hp: P.hp, max: P.maxHp, dead: P.dead }; });

await stand(a, spot); await stand(b, ahead(12)); await sleep(300);
await a.get(() => { window.airblops.S.player.pitch = -0.4; });   // (short of him, so it bursts in front)
await a.page.bringToFront();
await a.page.keyboard.press('KeyY');
let flying = [];
for (let i = 0; i < 40 && !flying.length; i++) { await sleep(40); flying = await b.get(() => window.airblops.Effects.grenades.map((g) => g.kind)); }
check(flying.join() === 'flash', `Rui sees it fly (${flying.join() || 'nothing'})`);
let most = 0, r;
for (let i = 0; i < 50; i++) { await sleep(50); r = await rui(); if (r.t > most) { most = r.t; await b.page.screenshot({ path: `${dir}/1-rui.png` }); } }
check(most > 1, `and is blinded by it for ${most.toFixed(2)} s`);
check(!r.dead && r.hp === r.max, 'unhurt');
check(await b.get(() => window.airblops.Effects.grenades.length) === 0, 'the grenade is gone from his screen');

/** One of Ana's bursts, at a place. */
const burst = async (at) => {
  await a.get((at) => { const { S, Effects } = window.airblops, V = S.player.pos.constructor; Effects.spawnGrenade(new V(at.x, at.y + 1.6, at.z), new V(), 'player', 0.001, 555, 'flash'); }, at);
  await sleep(350);
  return (await rui()).t;
};
await stand(b, ahead(12)); await sleep(200);
check(await burst(ahead(8)) > 2, 'one 4 m in front of him: nearly the longest');
await stand(b, { ...ahead(12), yaw: spot.yaw }); await sleep(200);
const behind = await burst(ahead(8));
check(behind > 0.2 && behind < 1.2, `the same with his back turned: ${behind.toFixed(2)} s`);
await stand(b, ahead(12)); await sleep(200);
check(await burst({ ...spot, x: spot.x + 60 }) === 0, 'one far away: nothing');

const errors = [...a.errors, ...b.errors];
check(!errors.length, `no page errors ${errors.slice(0, 3).join(' | ')}`);
await a.browser.close(); await b.browser.close();
process.exit(bad ? 1 : 0);
