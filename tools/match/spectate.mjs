/**
 * Watching the living teammates after bleeding out, between three browsers in co-op zombies on a game server this
 * harness starts itself (port 8799, scratch accounts).
 *
 *   node match/spectate.mjs [outdir]     pictures in tools/out/spectate
 *
 * Rui bleeds out: the death card, then the camera behind a teammate, with their name. Real clicks and the wheel switch
 * between Ana and Ze, the mouse looks around, the camera follows and stays out of walls. Rui's own place never moves.
 * One who dies passes the camera on, one who goes down keeps it; paid back, Rui has his own camera and hud again.
 * Exits 1 on a failure or page error.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openGame, outDir, sleep } from '../lib/game.mjs';

const dir = outDir('spectate', process.argv[2]);
fs.mkdirSync(dir, { recursive: true });
const PORT = Number(process.env.SPECTATE_PORT || 8799), SERVER = `http://localhost:${PORT}`;
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'airblops-spectate-'));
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
      phase: S.game.phase, dead: P.dead, down: !!P.down, hp: P.hp, points: P.score, pos: P.pos.toArray(), perks: P.perks.size,
      guns: Object.values(P.slots).filter((s) => s?.id).map((s) => s.id), prompt: prompt?.offsetParent ? prompt.textContent : '', death: !document.getElementById('death').hidden,
      mate: mate && { dead: !!mate.dead, down: !!mate.down, pos: mate.pos.toArray() }
    };
  });
  const until = async (fn, ms = 15000) => { const end = Date.now() + ms; let s; do { s = await state(); if (fn(s)) return s; await sleep(50); } while (Date.now() < end); return s; };
  return {
    ...g, name, get, state, until,
    shot: (n) => page.screenshot({ path: `${dir}/${n}.png` }),
    use: (times = 1) => get((n) => { for (let i = 0; i < n; i++) window.airblops.Zombies.interact(); }, times),
    points: (n) => get((n) => { window.airblops.Zombies.admin.points(n - window.airblops.S.player.score); }, n),
    put: (x, y, z, to) => get(({ x, y, z, to }) => {
      const P = window.airblops.S.player;
      P.pos.set(x, y, z); P.smoothY = y; P.vel.set(0, 0, 0);
      if (to) { P.yaw = Math.atan2(-(to[0] - x), -(to[1] - z)); P.pitch = -0.35; }
    }, { x, y, z, to })
  };
}
const a = await player('Ana_Teste'), b = await player('Rui_Teste'), c = await player('Ze_Teste'), all = [a, b, c];
await a.get(() => document.getElementById('play-mp').click()); await sleep(300);
await a.get(() => document.getElementById('mode-zm').click()); await sleep(1200);
await a.get(() => document.getElementById('srv-create').click()); await sleep(2000);
await a.get(() => document.getElementById('btn-play').click());
await a.until((s) => s.phase === 'playing');
for (const p of [b, c]) {
  await p.get(() => document.getElementById('play-mp').click()); await sleep(300);
  await p.get(() => document.getElementById('mode-zm').click()); await sleep(1200);
  await p.get(() => document.querySelector('.srv-row').click()); await sleep(2000);
  await p.get(() => document.getElementById('btn-play').click());
  await p.until((s) => s.phase === 'playing' && s.mate);
}
await sleep(1500);
await Promise.all(all.map((p) => p.get(() => { const A = window.airblops; A.S.admin.freeze = true; A.Horde.reset(); })));

/** What Rui's screen shows, and where his camera is from each teammate. */
const seen = () => b.get(() => {
  const { S, Net } = window.airblops, cam = S.three.camera, P = S.player, on = (id) => !document.getElementById(id).hidden;
  return {
    card: on('spectate'), name: document.getElementById('spectate-name').textContent, state: document.getElementById('spectate-state').textContent,
    keys: document.getElementById('spectate-keys').textContent, death: on('death'), ammo: document.getElementById('hud-ammo').offsetParent !== null,
    cam: cam.position.toArray(), yaw: cam.rotation.y, body: P.pos.toArray(), bodyYaw: P.yaw, dead: P.dead,
    mates: Object.fromEntries(Net.matchPeers().map((p) => [p.name, { d: cam.position.distanceTo(p.pos), pos: p.pos.toArray(), tag: p.sprite.visible, shown: p.group.visible }]))
  };
});
/** Wait until his screen shows it (three browsers at once draw slowly), then what it shows. */
const wait = async (fn, ms = 4000) => { const end = Date.now() + ms; let r; do { await sleep(80); r = await seen(); } while (!fn(r) && Date.now() < end); return r; };
const click = async (button, name) => { await b.page.mouse.click(550, 300, { button }); return wait((r) => r.name === name); };
const angle = (x, y) => Math.abs(Math.atan2(Math.sin(x - y), Math.cos(x - y)));
const flat = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2]);

const start = (await a.state()).pos;
await b.get(() => window.airblops.Zombies.admin.down());
await b.until((s) => s.down, 3000);
await b.until((s) => s.dead, 36000);
let s = await seen();
check(s.death && !s.card, 'the death card first');
const fell = s.body, fellYaw = s.bodyYaw;
await sleep(2200);
s = await seen();
const first = s.name, other = first === 'Ana_Teste' ? 'Ze_Teste' : 'Ana_Teste';
const who = { Ana_Teste: a, Ze_Teste: c };
check(s.card && !s.death && !s.ammo && !!who[first], `then watching ${first} (${s.state}; ${s.keys})`);
check(s.mates[first].d > 0.8 && s.mates[first].d < 4.2 && s.mates[first].shown && !s.mates[first].tag, `the camera is by them (${s.mates[first].d.toFixed(1)} m), no tag in the way`);
await b.shot('1-watching');

s = await click('left', other);
check(s.name === other && s.mates[other].d < 4.2, `left click: ${s.name}`);
await b.shot('2-other');
s = await click('right', first);
check(s.name === first, `right click: back to ${s.name}`);
await b.page.mouse.wheel({ deltaY: 120 }); s = await wait((r) => r.name === other);
check(s.name === other, `the wheel: ${s.name}`);
await click('left', first);

// They turn and walk off; the camera goes along
const w = who[first];
await w.put(start[0] + 3, start[1], start[2] + 1, [start[0] + 13, start[2] + 1]); await sleep(1500);
s = await seen();
const yaw = await w.get(() => window.airblops.S.player.yaw);
check(s.mates[first].d < 4.2 && angle(s.yaw, yaw) < 0.1, `it follows them and where they look (${angle(s.yaw, yaw).toFixed(2)} rad off)`);
await b.shot('3-follows');
await b.get(() => { for (let i = 0; i < 5; i++) dispatchEvent(new MouseEvent('mousemove', { buttons: 1, clientX: 300 + i * 80, clientY: 300, movementX: 80 })); });   // (movementX: a locked mouse)
s = await wait((r) => angle(r.yaw, yaw) > 0.3);
check(angle(s.yaw, yaw) > 0.3, `the mouse looks around them (${angle(s.yaw, yaw).toFixed(2)} rad)`);
await sleep(5000);
s = await seen();
check(angle(s.yaw, yaw) < 0.1, 'left alone, it swings back behind them');
check(flat(s.body, fell) < 0.01 && s.bodyYaw === fellYaw, 'his own place and heading never moved');

// Walls: every way round, in the armour machine's room upstairs
const spot = await a.get(async () => (await import('/src/zombies/places/index.js')).placesFor('ponte').perkSpots.find((p) => p.id === 'armour'));
const at = [spot.x - Math.sin(spot.ry) * 1.2, spot.y + 0.02, spot.z - Math.cos(spot.ry) * 1.2];
let through = 0, nearest = 9;
for (let i = 0; i < 8; i++) {
  await w.put(...at, [at[0] + Math.sin(i * Math.PI / 4), at[2] + Math.cos(i * Math.PI / 4)]); await sleep(900);
  const r = await b.get((name) => {
    const { S, Net, World } = window.airblops, p = Net.matchPeers().find((q) => q.name === name), cam = S.three.camera.position;
    const head = p.pos.clone(); head.y += 1.62;
    return { clear: World.lineClear(head, cam), d: head.distanceTo(cam) };
  }, first);
  if (!r.clear) through++;
  nearest = Math.min(nearest, r.d);
  if (i === 2) await b.shot('4-indoors');
}
check(!through, `indoors, no wall between them and the camera in 8 directions (nearest ${nearest.toFixed(2)} m)`);

// Down keeps the camera, dead passes it on
await w.get(() => window.airblops.Zombies.admin.down()); await sleep(600);
s = await seen();
check(s.name === first && /Down/.test(s.state), `${first} goes down: ${s.state}`);
await b.shot('5-down');
await w.until((x) => x.dead, 36000); await sleep(500);
s = await seen();
check(s.card && s.name === other && !/next ·|: next/.test(s.keys), `${first} is out: watching ${s.name}, nobody to switch to`);

// Paid back
const payer = who[other];
await payer.put(fell[0] + 1.2, fell[1], fell[2], [fell[0], fell[2]]); await payer.points(5000);
await payer.until((x) => /Bring back Rui/.test(x.prompt), 3000);
await payer.use();
await b.until((x) => !x.dead, 4000); await sleep(400);
s = await seen();
check(!s.dead && !s.card && !s.death && s.ammo && flat(s.cam, fell) < 1, `paid back: his own camera and hud, where he fell (${flat(s.cam, fell).toFixed(2)} m)`);
await b.shot('6-back');

const errors = all.flatMap((p) => p.errors.map((e) => `${p.name}: ${e}`));
errors.forEach((e) => console.log('page error:', e));
for (const p of all) await p.browser.close();
console.log(bad || errors.length ? `${bad} failed, ${errors.length} page errors` : 'all good');
process.exit(bad || errors.length ? 1 : 0);
