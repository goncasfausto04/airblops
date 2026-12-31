/**
 * The stun grenade between two players. Two browsers on a server this harness starts itself (port 8793, or STUN_PORT;
 * scratch accounts).
 *
 *   node match/stun-online.mjs [outdir]    pictures in tools/out/stun-online
 *
 * Ana throws one with the real key at Rui's feet: he sees it fly as a stun, is dazed when it goes off, loses no health
 * and nothing is left in the air; she gets a hitmarker. Exits 1 on a failure or page error.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openGame, outDir, sleep } from '../lib/game.mjs';

const MODE = 'mp';
const dir = outDir('stun-online', process.argv[2]);
fs.mkdirSync(dir, { recursive: true });
const PORT = Number(process.env.STUN_PORT || 8793), SERVER = `http://localhost:${PORT}`;
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'airblops-stun-'));
// (its own small environment: never the real database or password)
const server = spawn(process.execPath, [new URL('../../server/src/index.js', import.meta.url).pathname], {
  env: { PATH: process.env.PATH, PORT: String(PORT), ACCOUNTS_FILE: path.join(scratch, 'accounts.json') }, cwd: scratch, stdio: 'ignore'
});
process.on('exit', () => { server.kill(); fs.rmSync(scratch, { recursive: true, force: true }); });
for (let i = 0; i < 50; i++) { try { if ((await fetch(`${SERVER}/status`)).ok) break; } catch { await sleep(100); } }

let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };

async function player(name) {
  const g = await openGame({ start: false, server: SERVER, width: 1100, height: 620, quality: 'LOW' });
  const get = (fn, arg) => g.page.evaluate(fn, arg);
  const made = await get(async (name) => {
    document.querySelector('#set-quality [data-v="LOW"]').click();
    return (await window.airblops.Net.signup({ username: name, password: 'harness-pass-1' }, false)).ok;
  }, name);
  check(made, `${name} has an account`);
  return { ...g, name, get, key: (k) => g.page.keyboard.press(k), shot: (n) => g.page.screenshot({ path: `${dir}/${n}.png` }) };
}
const a = await player('Ana_Teste'), b = await player('Rui_Teste');

async function run() {
  for (const p of [a, b]) {
    await p.get(() => { document.getElementById('play-mp').click(); }); await sleep(300);
    await p.get((mode) => document.getElementById(`mode-${mode}`).click(), MODE); await sleep(1200);
    await p.get((open) => (open ? document.getElementById('srv-create') : document.querySelector('.srv-row')).click(), p === a); await sleep(1500);
    await p.get(() => document.getElementById('btn-play').click()); await sleep(2500);
    await p.get(() => { window.airblops.S.player.god = true; });
  }
  for (const p of [a, b]) {
    await p.page.waitForFunction(() => { const { S, Net } = window.airblops, P = S.player; return S.game.phase === 'playing' && Net.matchPeers().length && !P.dead && !P.frozen && !P.ceasefire; }, { timeout: 40000 });
  }


  await a.get(() => { const { S, Player } = window.airblops; Player.loadout({ ...S.player.loadout, tactical: 'stun' }); });
  for (const p of [a, b]) await p.get(() => { setInterval(() => { for (const o of window.airblops.Bots.list) { o.dead = true; o.respawn = 1e9; } }, 16); });   // (the bots would shoot them)
  await sleep(600);
  // Ana goes to an open place beside Rui: 6 m away, a clear line, looking down at the floor before him
  const at = await b.get(() => { const { S, Player } = window.airblops, P = S.player; Player.stun(0); P.god = false; P.hp = P.maxHp; return { x: P.pos.x, y: P.pos.y, z: P.pos.z }; });
  const placed = await a.get(({ at }) => {
    const { S, World } = window.airblops, P = S.player, V = P.pos.constructor;
    const eye = new V(at.x, at.y + 1.6, at.z), to = new V();
    for (let i = 0; i < 72; i++) {
      const t = i / 72 * Math.PI * 2, x = at.x + Math.sin(t) * 6, z = at.z + Math.cos(t) * 6;
      if (!World.lineClear(eye, to.set(x, at.y + 1.6, z)) || !World.lineClear(eye, to.set(x, at.y + 0.4, z))) continue;
      P.pos.set(x, at.y, z); P.vel.set(0, 0, 0); P.yaw = t; P.pitch = -0.35;
      return true;
    }
    return false;
  }, { at });
  check(placed, 'Ana stands 6 m from Rui');
  await sleep(500);
  await b.get(() => {
    window.__kinds = new Set(); window.__most = 0; window.__low = 1e9;
    const { S, Effects } = window.airblops;
    setInterval(() => { Effects.grenades.forEach((g) => window.__kinds.add(g.kind)); window.__most = Math.max(window.__most, S.player.stunT); window.__low = Math.min(window.__low, S.player.hp); }, 16);
  });
  await a.key('KeyY');
  await sleep(900); await b.shot('1-flying');
  let most = 0;
  for (let i = 0; i < 40 && !(most = await b.get(() => window.__most)); i++) await sleep(50);
  await b.shot('2-dazed'); await a.shot('3-thrower');
  const kinds = await b.get(() => [...window.__kinds]);
  check(kinds.join() === 'stun', `Rui sees it fly: ${kinds}`);
  check(most > 1, `Rui is dazed for ${most.toFixed(2)} s`);
  await sleep(500);
  const end = await b.get(() => ({ low: window.__low, max: window.airblops.S.player.maxHp, air: window.airblops.Effects.grenades.length }));
  check(end.low === end.max, `and unhurt (${end.low} of ${end.max})`);
  check(end.air === 0 && await a.get(() => window.airblops.Effects.grenades.length) === 0, 'nothing left in the air');
}
try { await run(); } catch (e) { check(false, e.message); }
for (const p of [a, b]) { check(!p.errors.length, `${p.name}: no page errors ${p.errors.slice(0, 3).join(' | ')}`); await p.browser.close(); }
process.exit(bad ? 1 : 0);
