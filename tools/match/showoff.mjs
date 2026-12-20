/**
 * Showing off: what other players see of you. Two browsers on a free-for-all server this harness starts itself (port
 * 8797, scratch accounts).
 *
 *   node match/showoff.mjs [outdir]     pictures in tools/out/showoff
 *
 * Ana (level 10, gold earned with the M4A1, a red dot and a suppressor on it) and Rui (level 3) join the same server.
 * Rui's game must have Ana's level and look on her avatar, her M4A1 painted gold with the red dot on it, her level in
 * the tag over her head and on the scoreboard; Ana must see Rui's level, and no skin on his gun. Then Ana takes the
 * skin off (her gun as at a respawn) and Rui's copy of her gun goes back to its own finish. Exits 1 on a failure or page error.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { xpToReach } from '../../shared/progress.js';
import { openGame, outDir, sleep } from '../lib/game.mjs';

const dir = outDir('showoff', process.argv[2]);
fs.mkdirSync(dir, { recursive: true });
const PORT = 8797, SERVER = `http://localhost:${PORT}`;
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'airblops-showoff-')), file = path.join(scratch, 'accounts.json');
let server = null;
async function serve() {
  // (its own small environment: never the real database or password)
  server = spawn(process.execPath, [new URL('../../server/src/index.js', import.meta.url).pathname], {
    env: { PATH: process.env.PATH, PORT: String(PORT), SESSION_SECRET: 'harness-'.repeat(8), ACCOUNTS_FILE: file }, cwd: scratch, stdio: 'ignore'
  });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(`${SERVER}/status`)).ok) break; } catch { await sleep(100); } }
}
process.on('exit', () => { server?.kill(); fs.rmSync(scratch, { recursive: true, force: true }); });
await serve();

let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };

async function player(name) {
  const g = await openGame({ start: false, server: SERVER, width: 1100, height: 620, quality: 'LOW', admin: false });
  const get = (fn, arg) => g.page.evaluate(fn, arg);
  const made = await get(async (name) => {
    document.querySelector('#set-quality [data-v="LOW"]').click();
    return (await window.airblops.Net.signup({ username: name, password: 'harness-pass-1' }, false)).ok;
  }, name);
  check(made, `${name} has an account`);
  return { ...g, name, get, shot: (n) => g.page.screenshot({ path: `${dir}/${n}.png` }) };
}
const a = await player('Ana_Teste'), b = await player('Rui_Teste');

// Their progress, written on the server while it is stopped
server.kill(); await sleep(500);
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
data.progress.ana_teste = { ...data.progress.ana_teste, xp: xpToReach(10), credits: 0, guns: { m4a1: [150, 30, 0, 0] } };
data.progress.rui_teste = { ...data.progress.rui_teste, xp: xpToReach(3), credits: 0, guns: {} };
fs.writeFileSync(file, JSON.stringify(data));
await serve();
for (const p of [a, b]) await p.get(async () => { await window.airblops.Progress.refresh(); });
await sleep(600);

// (straight into this browser's storage and a reload: an imported Armoury would be a second copy of the module)
await a.get(() => {
  localStorage.setItem('airblops.armoury', JSON.stringify({ ana_teste: { m4a1: 'gold' } }));
  localStorage.setItem('airblops.attachments', JSON.stringify({ ana_teste: { m4a1: { sight: 'reddot', muzzle: 'suppressor', mag: null, grip: 'foregrip' } } }));
});
await a.page.reload({ waitUntil: 'load' });
await a.page.waitForFunction(() => window.airblops?.World && window.airblops.Net.username() && window.airblops.Progress.current(), { timeout: 30000 });
await sleep(1500);
const dressed = await a.get(() => window.airblops.Net.username());
check(dressed === 'Ana_Teste', `Ana is still logged in after the reload (${dressed})`);

// Ana opens a free-for-all server, Rui joins it from the list; both play the soldier (M4A1)
const menu = async (p, open) => {
  await p.get(() => { window.airblops.Config.profile.classId = 'soldier'; document.getElementById('play-mp').click(); }); await sleep(300);
  await p.get(() => document.getElementById('mode-mp').click()); await sleep(1200);
  await p.get((open) => (open ? document.getElementById('srv-create') : document.querySelector('.srv-row')).click(), open); await sleep(1500);
  await p.get(() => document.getElementById('btn-play').click()); await sleep(2500);
  await p.get(() => { window.airblops.S.player.god = true; });
};
await menu(a, true);
await menu(b, false);

/** What this page knows of the other player: level, look and the skins painted on the avatar's meshes. */
const other = (p) => p.get(() => {
  const peer = window.airblops.Net.matchPeers()[0];
  if (!peer) return null;
  const skins = new Set(), sights = new Set();
  peer.group.traverse((o) => {
    const s = o.isMesh && o.material?.userData?.skin; if (s) skins.add(`${s.gun}:${s.skin}`);
    if (/reddot|red dot/i.test(o.name || '')) sights.add(o.name);
  });
  return { level: peer.level, look: peer.look, lookKey: peer.lookKey, gun: peer.weaponId, skins: [...skins].join(' '), parts: [...sights].length };
});
const until = async (p, fn, ms = 15000) => { const end = Date.now() + ms; let s; do { s = await other(p); if (s && fn(s)) return s; await sleep(200); } while (Date.now() < end); return s; };

let seen = await until(b, (s) => s.level === 10 && s.look?.skin === 'gold');
check(seen?.level === 10, `Rui sees Ana at level 10 (${seen?.level})`);
check(seen?.gun === 'm4a1' && seen.look?.skin === 'gold' && seen.look?.sight === 'reddot' && seen.look?.muzzle === 'suppressor' && seen.look?.grip === 'foregrip', `and her look: ${JSON.stringify(seen?.look)}`);
const mine = await a.get(() => JSON.stringify(window.airblops.S.player.slots[1].look));
check(/"skin":"gold".*"sight":"reddot"/.test(mine), `Ana's own gun has them (${mine})`);
check(/m4a1:gold/.test(seen?.skins || ''), `her avatar's M4A1 is painted gold (${seen?.skins})`);
const back = await until(a, (s) => s.level === 3);
check(back?.level === 3 && !back.look?.skin && back.skins === '', `Ana sees Rui at level 3, his gun as it came (${JSON.stringify(back)})`);

// Rui walks up to Ana and looks at her
await b.get(() => {
  const { S, Net } = window.airblops, P = S.player, peer = Net.matchPeers()[0];
  const dx = P.pos.x - peer.pos.x, dz = P.pos.z - peer.pos.z, d = Math.hypot(dx, dz) || 1;
  P.pos.x = peer.pos.x + (dx / d) * 2.2; P.pos.z = peer.pos.z + (dz / d) * 2.2; P.pos.y = peer.pos.y;
  P.yaw = Math.atan2(dx, dz); P.pitch = -0.1;
});
await a.get(() => { window.airblops.S.player.frozen = true; });
await sleep(800);
await b.shot('1-ana-seen-by-rui');

// The scoreboard: the level beside each name
const levels = (p) => p.get(async () => {
  const { scoreboard } = await import('/src/ui/menus.js');
  scoreboard(true, window.airblops.Match.scoreboard());
  return [...document.querySelectorAll('#scoreboard .sb-lvl')].map((e) => e.textContent).sort().join(' ');
});
const sb = await levels(b);
check(/10/.test(sb) && /3/.test(sb), `Rui's scoreboard shows both levels (${sb})`);
await b.shot('2-scoreboard');
await b.get(async () => { const { scoreboard } = await import('/src/ui/menus.js'); scoreboard(false); });

// Ana takes the skin off and gets her gun again (as at her next spawn): Rui's copy follows within a few seconds
await a.get(() => { const slot = window.airblops.S.player.slots[1]; slot.look = { ...slot.look, skin: null }; });
seen = await until(b, (s) => !s.look?.skin, 8000);
check(!seen?.look?.skin && !/gold/.test(seen?.skins || '') && seen?.look?.sight === 'reddot', `the skin comes off on Rui's screen too (${JSON.stringify(seen?.look)}, ${seen?.skins || 'unpainted'})`);

for (const p of [a, b]) {
  check(p.errors.length === 0, `${p.name}: no page errors${p.errors.length ? `: ${p.errors.slice(0, 3).join(' | ')}` : ''}`);
  await p.browser.close();
}
console.log(bad ? `${bad} FAILED` : 'all ok');
process.exit(bad ? 1 : 0);
