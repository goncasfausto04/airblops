/**
 * Dropping guns and picking them up, and the weapon-slot inventory, between two browsers in co-op zombies on a game
 * server this harness starts itself (port 8797, scratch accounts).
 *
 *   node match/guns.mjs [outdir]     pictures in tools/out/guns
 *
 * Ana drops a gun with its key and Rui takes it with the rounds, reserve and overhaul it had; both asking at once gives
 * it to one; with two guns it is a swap and the old one lies there; going down before the answer leaves it on the ground;
 * an upstairs drop stays upstairs and one against a wall stays on this side; a player who joins later sees the guns.
 * An overhauled gun shows its Mk II engraving in a teammate's hands, and stops when a plain one of the same kind replaces it.
 * The inventory: its key, then a number, moves the weapon in hand; the keys, the wheel and the HUD follow.
 * Exits 1 on a failure or page error.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openGame, outDir, sleep } from '../lib/game.mjs';

const dir = outDir('guns', process.argv[2]);
fs.mkdirSync(dir, { recursive: true });
const PORT = Number(process.env.GUNS_PORT || 8797), SERVER = `http://localhost:${PORT}`;
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'airblops-guns-'));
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
  const { page } = g, get = (fn, arg) => page.evaluate(fn, arg);
  check(await get(async (name) => {
    document.querySelector('#set-quality [data-v="LOW"]').click();
    const Real = window.WebSocket;   // `__mute` keeps our messages from going out, `__late` delays them (ms)
    window.WebSocket = class extends Real { send(d) { if (window.__late) setTimeout(() => super.send(d), window.__late); else if (!window.__mute) super.send(d); } };
    return (await window.airblops.Net.signup({ username: name, password: 'harness-pass-1' }, false)).ok;
  }, name), `${name} has an account`);
  const state = () => get(() => {
    const { S, Net } = window.airblops, P = S.player, prompt = document.getElementById('zm-prompt-text');
    const mate = Net.matchPeers()[0];
    return {
      order: P.order.join(''), slot: P.activeSlot, inv: !document.getElementById('zm-inv').hidden, ground: window.airblops.Zombies.groundGuns(),
      held: Object.values(P.slots).filter((s) => s?.reserve !== undefined).map((s) => `${s.id}${s.up ? '+' : ''} ${s.mag}/${s.reserve}`).join(', '),
      phase: S.game.phase, dead: P.dead, down: !!P.down, hp: P.hp, points: P.score, pos: P.pos.toArray(), perks: P.perks.size,
      guns: Object.values(P.slots).filter((s) => s?.id).map((s) => s.id), prompt: prompt?.offsetParent ? prompt.textContent : '', death: !document.getElementById('death').hidden,
      mate: mate && { gun: mate.weaponId, dead: !!mate.dead, down: !!mate.down, pos: mate.pos.toArray() }
    };
  });
  const until = async (fn, ms = 15000) => { const end = Date.now() + ms; let s; do { s = await state(); if (fn(s)) return s; await sleep(50); } while (Date.now() < end); return s; };
  return {
    ...g, name, get, state, until,
    shot: (n) => page.screenshot({ path: `${dir}/${n}.png` }),
    key: async (k) => { await page.bringToFront(); await page.keyboard.press(k); await sleep(120); },
    give: (id, mag, reserve, up = false) => get(({ id, mag, reserve, up }) => { const { Player } = window.airblops; Player.giveWeapon(id, up); Object.assign(Player.findWeapon(id), { mag, reserve }); }, { id, mag, reserve, up }),
    face: ([x, y, z]) => get(({ x, y, z }) => { const { S } = window.airblops, P = S.player, c = S.three.camera.position; P.yaw = Math.atan2(-(x - c.x), -(z - c.z)); P.pitch = Math.atan2(y + 0.12 - c.y, Math.hypot(x - c.x, z - c.z)); }, { x, y, z }),
    use: (times = 1) => get((n) => { for (let i = 0; i < n; i++) window.airblops.Zombies.interact(); }, times),
    points: (n) => get((n) => { window.airblops.Zombies.admin.points(n - window.airblops.S.player.score); }, n),
    put: (x, y, z, to) => get(({ x, y, z, to }) => {
      const P = window.airblops.S.player;
      P.pos.set(x, y, z); P.smoothY = y; P.vel.set(0, 0, 0);
      if (to) { P.yaw = Math.atan2(-(to[0] - x), -(to[1] - z)); P.pitch = -0.35; }
    }, { x, y, z, to })
  };
}
const a = await player('Ana_Teste'), b = await player('Rui_Teste'), both = [a, b];
await a.get(() => document.getElementById('play-mp').click()); await sleep(300);
await a.get(() => document.getElementById('mode-zm').click()); await sleep(1200);
await a.get(() => document.getElementById('srv-create').click()); await sleep(2000);
await a.get(() => document.getElementById('btn-play').click());
await a.until((s) => s.phase === 'playing');
await b.get(() => document.getElementById('play-mp').click()); await sleep(300);
await b.get(() => document.getElementById('mode-zm').click()); await sleep(1200);
await b.page.waitForSelector('.srv-row', { timeout: 15000 });
await b.get(() => document.querySelector('.srv-row').click()); await sleep(2000);
await b.get(() => document.getElementById('btn-play').click());
await b.until((s) => s.phase === 'playing' && s.mate);
let sa = await a.until((s) => s.mate), sb;
check(!!sa.mate, 'both are in the same game');
await Promise.all(both.map((p) => p.get(() => { const A = window.airblops; A.S.admin.freeze = true; A.Horde.reset(); })));


const near = (p, q, d = 1.6) => Math.hypot(p[0] - q[0], p[2] - q[2]) < d && Math.abs(p[1] - q[1]) < 0.4;
const settle = () => sleep(450);
const SPOT = [0, 0.05, 6], ACROSS = [0, 0.05, 8.8];
await a.put(...SPOT, [0, 12]); await b.put(...ACROSS, [0, 6]); await sleep(300);

// Drop and take
await a.give('m4a1', 12, 34); await settle();
sb = await b.until((s) => s.mate.gun === 'm4a1', 3000);
check(sb.mate.gun === 'm4a1', 'Rui sees the gun Ana holds');
await a.key('KeyH');
sa = await a.state(); sb = await b.until((s) => s.ground.length === 1, 3000);
check(sa.held === 'usp 12/' + sa.held.split('/')[1] && sa.ground.length === 1 && sb.ground.length === 1, `dropped: Ana has ${sa.held}; both see ${sb.ground.map((g) => g.weapon)}`);
check(near(sa.ground[0].pos, sa.pos) && Math.abs(sa.ground[0].pos[1]) < 0.3, `it lies ahead of her, on the floor (${sa.ground[0].pos.map((v) => v.toFixed(2))})`);
await b.get(() => { window.airblops.S.player.pitch = 0; }); await sleep(200);
check((await b.state()).prompt === '', 'no prompt while looking level');
await b.face(sb.ground[0].pos);
sb = await b.until((s) => s.prompt, 3000); await settle(); await b.shot('1-offer');
check(/Take the M4A1.* 12 \/ 34/.test(sb.prompt), `the offer: ${sb.prompt}`);
await b.key('KeyF');
sb = await b.until((s) => s.guns.includes('m4a1'), 3000); sa = await a.until((s) => !s.ground.length, 3000);
check(/m4a1 12\/34/.test(sb.held) && !sa.ground.length && !sb.ground.length, `Rui has it as it was: ${sb.held}`);

check((await Promise.all(both.map((p) => p.get(() => window.airblops.Zombies.isHost())))).filter(Boolean).length === 1, 'one host, though the horde is frozen');

// Both at once, five times
let once = true;
for (let i = 0; i < 5; i++) {
  const owner = (await a.state()).guns.includes('m4a1') ? a : b;
  await owner.get(() => window.airblops.Player.switchSlot([1, 2].find((n) => window.airblops.S.player.slots[n]?.id === 'm4a1')));
  await owner.get(() => window.airblops.Zombies.dropWeapon());
  sa = await a.until((s) => s.ground.length === 1, 3000); await b.until((s) => s.ground.length === 1, 3000);
  await a.face(sa.ground[0].pos); await b.face(sa.ground[0].pos);
  await Promise.all(both.map((p) => p.until((s) => s.prompt, 3000)));
  await Promise.all(both.map((p) => p.use(2))); await sleep(500);
  sa = await a.state(); sb = await b.state();
  if ([sa, sb].filter((s) => s.guns.includes('m4a1')).length !== 1 || sa.ground.length || sb.ground.length) { once = false; console.log(`${sa.held} | ${sb.held} | ${sa.ground.length} ${sb.ground.length}`); }
}
check(once, 'both press at once: one of them gets it, every time');

// A swap, with an overhauled gun
await a.get(() => window.airblops.Player.setupZombies()); await b.get(() => window.airblops.Player.setupZombies());
await a.give('mp5k', 7, 21, true);
// (first, how it looks in her hands: Rui stands at her side, and draws his own gun, which must not dim hers)
const engraved = (p) => p.get(() => {
  const mate = window.airblops.Net.matchPeers()[0]; let n = 0;
  mate.group.traverse((o) => { if (o.isMesh && o.material.userData.skin?.mk2) n++; });
  return { gun: mate.weaponId, mk2: !!mate.look?.mk2, meshes: n };
});
const seenAs = async (gun, mk2) => { const end = Date.now() + 3000; let s; do { s = await engraved(b); if (s.gun === gun && s.mk2 === mk2) break; await sleep(50); } while (Date.now() < end); return s; };
let look = await seenAs('mp5k', true);
check(look.gun === 'mp5k' && look.mk2 && look.meshes > 0, `Rui sees the Mk II engraving on Ana's gun (${JSON.stringify(look)})`);
sa = await a.state(); const wasAt = (await b.state()).pos, yaw = await a.get(() => window.airblops.S.player.yaw);
const side = [sa.pos[0] - Math.cos(yaw) * 1.3 - Math.sin(yaw) * 0.6, sa.pos[1], sa.pos[2] + Math.sin(yaw) * 1.3 - Math.cos(yaw) * 0.6];
await b.put(...side); await b.face([sa.pos[0] - Math.sin(yaw) * 0.3, sa.pos[1] + 1.2, sa.pos[2] - Math.cos(yaw) * 0.3]); await sleep(900); await b.shot('6-mk2-in-her-hands');
await a.give('mp5k', 7, 21); look = await seenAs('mp5k', false);
check(!look.mk2 && look.meshes === 0, `a plain MP5K in its place: no engraving (${JSON.stringify(look)})`);
await b.put(...wasAt); await a.get(() => window.airblops.Player.setupZombies());
await a.give('mp5k', 7, 21, true); await settle(); await a.key('KeyH');
await b.give('awp', 3, 9);
sb = await b.until((s) => s.ground.length === 1, 3000); await b.face(sb.ground[0].pos); await settle();
sb = await b.until((s) => /Swap/.test(s.prompt), 3000); await b.shot('2-swap');
check(/Swap your AWP for the .*Mk II · 7 \/ 21/.test(sb.prompt), `the swap: ${sb.prompt}`);
await b.key('KeyF');
sb = await b.until((s) => /mp5k\+/.test(s.held), 3000); sa = await a.until((s) => s.ground[0]?.weapon === 'awp', 3000);
check(/mp5k\+ 7\/21/.test(sb.held) && sa.ground.length === 1 && sa.ground[0].mag === 3, `${sb.held}; the AWP lies there with ${sa.ground[0]?.mag}`);
await settle(); await a.face(sa.ground[0].pos); await settle(); await a.shot('3-swapped');

// Down before the answer
await b.face(sa.ground[0].pos); await b.until((s) => s.prompt, 3000);
await a.get(() => { window.__late = 700; }); await b.get(() => { window.__late = 700; });
const guest = await a.get(() => window.airblops.Zombies.isHost()) ? b : a, host = guest === a ? b : a;
await guest.face(sa.ground[0].pos); await guest.until((s) => s.prompt, 3000);
await guest.use(); await guest.get(() => window.airblops.Zombies.admin.down()); await sleep(3500);
await a.get(() => { window.__late = 0; }); await b.get(() => { window.__late = 0; }); await sleep(900);
sa = await a.state(); sb = await b.state();
check(sa.ground.length === 1 && sb.ground.length === 1 && sa.ground[0].weapon === 'awp', 'down before the answer: the gun stays on the ground for both');
const before = (await guest.state()).held; await guest.key('KeyH');
check((await guest.state()).held === before, 'no dropping while down');
const d = await guest.state(); await host.put(d.pos[0] + 0.8, d.pos[1] + 0.05, d.pos[2], [d.pos[0], d.pos[2]]);
await host.page.bringToFront(); await host.page.keyboard.down('KeyF'); await guest.until((s) => !s.down, 9000); await host.page.keyboard.up('KeyF');
check(!(await guest.state()).down, 'revived');

// Upstairs, and against a wall
const spot = await a.get(async () => (await import('/src/zombies/places/index.js')).placesFor('ponte').perkSpots.find((p) => p.id === 'armour'));
const up = [spot.x - Math.sin(spot.ry) * 4, spot.y + 0.02, spot.z - Math.cos(spot.ry) * 4];
await a.get(() => window.airblops.Player.setupZombies());
await a.put(...up, [spot.x, spot.z]); await sleep(300); await a.key('KeyH');
sa = await a.state(); let last = sa.ground[sa.ground.length - 1];
check(sa.guns.join() === 'm9' && Math.abs(last.pos[1] - spot.y) < 0.1, `the last gun, upstairs, stays on that floor (${last.pos[1].toFixed(2)}, floor ${spot.y}); Ana has only the knife`);
sb = await b.until((s) => s.mate.gun === 'm9', 3000);
check(sb.mate.gun === 'm9', 'Rui sees the knife in her hand');
await a.give('awp', 5, 5); await a.get(() => { window.airblops.S.player.yaw += Math.PI; });
const wall = await a.get(() => { const { World, S } = window.airblops, P = S.player, o = P.pos.clone(); o.y += 0.9; const h = World.raycast(o, o.clone().set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)), 30, 'move'); const d = h.dist - 0.4; P.pos.x -= Math.sin(P.yaw) * d; P.pos.z -= Math.cos(P.yaw) * d; return h.point.toArray(); });
await sleep(200); await a.key('KeyH');
sa = await a.state(); last = sa.ground[sa.ground.length - 1];
check(near(last.pos, sa.pos, 0.6) && Math.abs(last.pos[1] - spot.y) < 0.1, `against a wall it falls at her feet (wall ${wall.map((v) => v.toFixed(1))}, gun ${last.pos.map((v) => v.toFixed(1))})`);

// The inventory
await a.get(() => window.airblops.Player.setupZombies()); await a.put(...SPOT, [0, 12]);
await a.give('m4a1', 30, 90); await settle();
await a.key('KeyT'); await sleep(200); sa = await a.state(); await a.shot('4-inventory');
check(sa.inv && sa.slot === 2, 'its key opens the inventory');
await a.key('Digit1'); sa = await a.state(); await a.shot('5-moved');
check(sa.order === '2134' && sa.slot === 2 && await a.get(() => document.querySelector('#hud-slots .on').textContent) === '1', `the M4A1 is weapon 1 now (${sa.order})`);
await sleep(1400); check(!(await a.state()).inv, 'it closes by itself');
await a.key('Digit2'); check((await a.state()).slot === 1, '2 takes out the pistol');
await a.key('Digit1'); check((await a.state()).slot === 2, '1 takes out the M4A1');
await a.key('Digit3'); await sleep(500); await a.key('KeyT'); await a.key('Digit1'); sa = await a.state();
check(sa.order === '3124' && sa.slot === 3, `the knife can go on 1 (${sa.order})`);
await sleep(1400); await a.key('Digit3'); await sleep(600);
await a.key('KeyF'); await sleep(1200); check((await a.state()).slot === 2, 'the quick stab still comes back to the gun');
await a.get(() => window.dispatchEvent(new WheelEvent('wheel', { deltaY: 100 }))); await sleep(200);
check((await a.state()).slot === 3, 'the wheel goes round in the new order');
await a.key('KeyT'); await a.key('KeyT'); check(!(await a.state()).inv, 'pressed again, it closes');

// He leaves and comes back
const lying = (await a.state()).ground.length;
await b.get(() => window.airblops.Match.leave()); await sleep(2500);
if (!(await b.get(() => window.airblops.Net.code()))) { await b.get(() => document.querySelector('.srv-row').click()); await sleep(2000); }
await b.get(() => document.getElementById('btn-play').click());
sb = await b.until((s) => s.phase === 'playing' && s.ground.length === lying, 15000);
check(lying > 1 && sb.ground.length === lying, `joining later, he sees the ${lying} guns (${sb.ground.length})`);
await a.get(() => window.airblops.Match.leave()); await sleep(1500);
check((await a.state()).ground.length === 0, 'none are left after the game');

const errors = both.flatMap((p) => p.errors.map((e) => `${p.name}: ${e}`));
errors.forEach((e) => console.log('page error:', e));
await Promise.all(both.map((p) => p.browser.close()));
console.log(bad || errors.length ? `${bad} failed, ${errors.length} page errors` : 'all good');
process.exit(bad || errors.length ? 1 : 0);
