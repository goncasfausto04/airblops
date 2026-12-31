/**
 * Paying to bring back a teammate who bled out, between two browsers in co-op zombies on a game server this harness
 * starts itself (port 8798, scratch accounts).
 *
 *   node match/buyback.mjs [outdir]     pictures in tools/out/buyback
 *
 * Rui bleeds out upstairs on the bridge: no offer with too few points or from far away; Ana pays once, even
 * pressing twice; Rui is up where he fell, on that floor, with a pistol and nothing else. Paying for someone who is
 * already back, or who leaves before answering, gives the points back. A new round still brings the dead back for
 * nothing. Exits 1 on a failure or page error.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ZM } from '../../client/src/zombies/rules.js';
import { openGame, outDir, sleep } from '../lib/game.mjs';

const dir = outDir('buyback', process.argv[2]);
fs.mkdirSync(dir, { recursive: true });
const PRICE = ZM.buyBack, LEFT = 5000 - PRICE;
const PORT = Number(process.env.BUYBACK_PORT || 8798), SERVER = `http://localhost:${PORT}`;
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'airblops-buyback-'));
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
const a = await player('Ana_Teste'), b = await player('Rui_Teste'), both = [a, b];
await a.get(() => document.getElementById('play-mp').click()); await sleep(300);
await a.get(() => document.getElementById('mode-zm').click()); await sleep(1200);
await a.get(() => document.getElementById('srv-create').click()); await sleep(2000);
await a.get(() => document.getElementById('btn-play').click());
await a.until((s) => s.phase === 'playing');
await b.get(() => document.getElementById('play-mp').click()); await sleep(300);
await b.get(() => document.getElementById('mode-zm').click()); await sleep(1200);
await b.get(() => document.querySelector('.srv-row').click()); await sleep(2000);
await b.get(() => document.getElementById('btn-play').click());
await b.until((s) => s.phase === 'playing' && s.mate);
let sa = await a.until((s) => s.mate), sb;
check(!!sa.mate, 'both are in the same game');
await Promise.all(both.map((p) => p.get(() => { const A = window.airblops; A.S.admin.freeze = true; A.Horde.reset(); })));

// The armour machine's room, upstairs
const spot = await a.get(async () => (await import('/src/zombies/places/index.js')).placesFor(window.airblops.World.mapId?.() || 'ponte').perkSpots.find((p) => p.id === 'armour'));
const ahead = (d, side = 0) => [spot.x - Math.sin(spot.ry) * d + Math.cos(spot.ry) * side, spot.y + 0.02, spot.z - Math.cos(spot.ry) * d - Math.sin(spot.ry) * side];
const fell = ahead(4), near = ahead(5.4), far = ahead(7.5);
/** Rui goes down where he stands and bleeds out (30 s). */
const bleed = async () => {
  await b.get(() => window.airblops.Zombies.admin.down());
  await b.until((s) => s.down, 3000);
  sb = await b.until((s) => s.dead, 36000);
  return a.until((s) => s.mate?.dead, 3000);
};
await b.put(...fell); await a.put(...far, [fell[0], fell[2]]);
await b.get(() => window.airblops.Zombies.admin.perks());
sa = await bleed();
check(sb.dead && sb.death && sa.mate.dead, 'Rui bled out, and Ana sees it');
await b.shot('1-out');

await a.points(5000); await sleep(300);
check(!/Bring back/.test((await a.state()).prompt), 'no offer from 3.5 m away');
await a.shot('2-marker');
await a.put(...near, [fell[0], fell[2]]); await a.points(PRICE - 10);
sa = await a.until((s) => /Bring back/.test(s.prompt), 3000);
check(sa.prompt.includes(`Bring back Rui_Teste · ${PRICE}`), `the offer: ${sa.prompt}`);
await a.shot('3-offer');
await a.use(); await sleep(500);
sa = await a.state(); sb = await b.state();
check(sa.points === PRICE - 10 && sb.dead, `with ${PRICE - 10} points nothing happens`);
await a.points(5000); await a.use(2);
sb = await b.until((s) => !s.dead, 3000); await sleep(300);
sa = await a.until((s) => !s.mate.dead, 3000);
check(sa.points === LEFT, `pressed twice, paid once (${sa.points} left of 5000)`);
check(!sb.dead && !sb.down && !sb.death && Math.hypot(sb.pos[0] - fell[0], sb.pos[2] - fell[2]) < 0.8 && Math.abs(sb.pos[1] - fell[1]) < 0.3, `Rui is up where he fell, on that floor (${sb.pos.map((v) => v.toFixed(1))})`);
check(sb.guns.join() === 'usp,m9' && sb.perks === 0 && sb.hp === 100, `with ${sb.guns.join(', ')}, ${sb.hp} health and ${sb.perks} perks`);
await b.shot('4-back'); await a.shot('5-back');
await sleep(600);
check(!/Bring back/.test((await a.state()).prompt), 'the offer is gone');

// Too late: Ana's screen still has him dead
await a.get(() => { const p = window.airblops.Net.matchPeers()[0]; Object.defineProperty(p, 'dead', { get: () => true, set() {}, configurable: true }); });
await a.until((s) => /Bring back/.test(s.prompt), 3000);
await b.get(() => { window.__late = 1000; });
await a.use(); await sleep(300);
const spent = (await a.state()).points;
sa = await a.until((s) => s.points === LEFT, 3000);
await b.get(() => { window.__late = 0; });
check(spent === LEFT - PRICE && sa.points === LEFT, `already back: ${spent} after paying, ${sa.points} after his answer`);
await a.get(() => { const p = window.airblops.Net.matchPeers()[0]; delete p.dead; p.dead = false; });

// A new round brings the dead back for nothing
await bleed();
await Promise.all(both.map((p) => p.get(() => { window.airblops.S.admin.freeze = false; window.airblops.Player.setGod(true); })));
await a.get(() => { if (window.airblops.Zombies.isHost()) window.airblops.Zombies.admin.round(5); });
await b.get(() => { if (window.airblops.Zombies.isHost()) window.airblops.Zombies.admin.round(5); });
sb = await b.until((s) => !s.dead, 20000);
check(!sb.dead && (await a.state()).points === LEFT, 'a new round brings him back for nothing');
await Promise.all(both.map((p) => p.get(() => { const A = window.airblops; A.S.admin.freeze = true; A.Horde.reset(); A.Player.setGod(false); })));

// He leaves before answering
await b.put(...fell); await a.put(...near, [fell[0], fell[2]]); await sleep(500);
await bleed();
await a.until((s) => /Bring back/.test(s.prompt), 3000);
await b.get(() => { window.__mute = true; });
await a.use(); await sleep(300);
const held = (await a.state()).points;
await b.browser.close();
sa = await a.until((s) => s.points === LEFT, 20000);
check(held === LEFT - PRICE && sa.points === LEFT, `he leaves: ${held} after paying, ${sa.points} once he is gone`);

const errors = both.flatMap((p) => p.errors.map((e) => `${p.name}: ${e}`));
errors.forEach((e) => console.log('page error:', e));
await a.browser.close();
console.log(bad || errors.length ? `${bad} failed, ${errors.length} page errors` : 'all good');
process.exit(bad || errors.length ? 1 : 0);
