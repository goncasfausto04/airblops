/**
 * The sticky charge (free-for-all): one browser against bots, then two on a game server this harness starts itself
 * (STICKY_PORT, default 8803; scratch accounts). It throws with Match.launchGrenade, as Player does.
 *
 *   node match/sticky.mjs [outdir]     pictures in tools/out/sticky
 *
 * Alone: it holds on to a wall, the ground and a window (and falls when that breaks); it beeps faster and faster and
 * goes off 1.5 s after it touched; on a bot it follows the bot and kills it.
 * Two players: the one who wears it is warned, sees no charge in the view, and is hurt; the thrower's screen and the
 * other's agree on where one on a wall is. Exits 1 on a failure or page error.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openGame, outDir, sleep } from '../lib/game.mjs';

const dir = outDir('sticky', process.argv[2]);
fs.mkdirSync(dir, { recursive: true });
let bad = 0;
const errors = [];
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

function driver(g) {
  const { page } = g;
  const get = (fn, arg) => page.evaluate(fn, arg);
  return {
    ...g, get,
    shot: (n) => page.screenshot({ path: `${dir}/${n}.png` }),
    /** The charges in flight or stuck, and the last blasts and beeps (counted by `spy`). */
    state: () => get(() => {
      const { S, Effects } = window.airblops, P = S.player, at = ({ x, y, z }) => ({ x, y, z });
      return {
        charges: Effects.grenades.filter((n) => n.kind === 'sticky').map((n) => ({ pos: at(n.mesh.position), shown: n.mesh.visible, set: n.set, fuse: n.fuse, what: n.hold ? n.hold.what || 'wall' : null, pane: !!n.hold?.pane })),
        log: window.__log ?? [], hp: P.hp, dead: P.dead, kills: P.kills, phase: S.game.phase,
        toast: document.getElementById('toast').textContent
      };
    }),
    /** Remember when each sound of the charge played, and when it was gone, in ms of game time (a busy machine is slower). */
    spy: () => get(() => {
      const { S, Sfx } = window.airblops, play = Sfx.play;
      window.__log = [];
      Sfx.play = (type, o) => { if (type.startsWith('sticky')) window.__log.push([type, Math.round(S.game.clock * 1000)]); return play(type, o); };
      const remove = () => { if (window.airblops.Effects.grenades.some((n) => n.kind === 'sticky')) window.__gone = S.game.clock * 1000; requestAnimationFrame(remove); };
      remove();
    }),
    /** Look at a point and throw at it. */
    throwAt: (p, speed = 15) => get(({ p, speed }) => {
      const { S, Match } = window.airblops, P = S.player, cam = S.three.camera.position, V = P.pos.constructor;
      const d = new V(p.x, p.y, p.z).sub(cam).normalize();
      P.yaw = Math.atan2(-d.x, -d.z); P.pitch = Math.asin(d.y);
      Match.launchGrenade(cam.clone().addScaledVector(d, 0.5), d.multiplyScalar(speed), 0, 'sticky');
    }, { p, speed })
  };
}
async function until(g, fn, ms = 15000) {
  const end = Date.now() + ms;
  let s;
  do { s = await g.state(); if (fn(s)) return s; await sleep(25); } while (Date.now() < end);
  return s;
}

// ---------------------------------------------------------------- alone
{
  const g = driver(await openGame({ players: 4, map: 'aeroporto', quality: 'HIGH', width: 1100, height: 620 }));
  await g.page.waitForFunction(() => window.airblops.S.game.phase === 'playing', { timeout: 120000 });
  await g.get(() => { const { S } = window.airblops; S.player.god = true; S.game.timeLeft = 3000; });
  await g.spy();

  /** Stand 3 m in front of a wall (or 1.3 m from a whole window that can break: they are in the narrow jet bridges) and return the point to aim at. */
  const facing = (glass) => g.get((glass) => {
    const { S, World, Match } = window.airblops, P = S.player, V = P.pos.constructor;
    const stand = (point, n, y, back = 3) => {
      const at = new V(point.x + n.x * back, y + 0.02, point.z + n.z * back), body = at.clone();
      World.resolveMovement(body, 0.42, 1.8, 0);
      if (Math.hypot(body.x - at.x, body.z - at.z) > 0.03 || !World.lineClear(new V(at.x, y + 1.62, at.z), new V(point.x + n.x * 0.1, point.y, point.z + n.z * 0.1))) return null;
      P.pos.copy(at); P.smoothY = at.y; P.vel.set(0, 0, 0);
      return { x: point.x, y: point.y, z: point.z };
    };
    if (glass) {
      for (const c of World.colliders.filter((o) => o.surface === 'glass' && o.move && !o.shot && o.hy > 0.5)) {
        const mid = new V(c.cx, 0, c.cz), thinX = c.hx < c.hz;
        for (const side of [1, -1]) {
          const n = new V(thinX ? side : 0, 0, thinX ? 0 : side), out = mid.clone().addScaledVector(n, 1.3);
          const ground = World.raycast(new V(out.x, c.cy, out.z), new V(0, -1, 0), 4, 'move');
          if (!ground) continue;
          const y = ground.point.y, aim = Math.min(c.maxY - 0.2, Math.max(c.cy - c.hy + 0.2, y + 1.5));
          if (aim < y + 0.8 || aim > y + 2.2) continue;
          const at = stand(new V(mid.x, aim, mid.z), n, y, 1.3);
          if (at) return at;
        }
      }
      return null;
    }
    for (let i = 0; i < 400; i++) {
      const sp = Match.pickSpawn(i % 2 ? 'A' : 'B', P), y = sp.y ?? 0.05, a = i * 0.7, d = new V(Math.cos(a), 0, Math.sin(a));
      const h = World.raycast(new V(sp.x, y + 1.62, sp.z), d, 25, 'move');
      if (!h || h.dist < 3 || h.surface === 'glass' || Math.abs(h.normal.y) > 0.1 || d.dot(h.normal) > -0.8) continue;
      const at = stand(h.point.clone(), h.normal.clone(), y);
      if (at) return at;
    }
    return null;
  }, glass);

  const wall = await facing(false);
  check(!!wall, 'a wall to throw at');
  await sleep(300);
  await g.throwAt(wall);
  let s = await until(g, (x) => x.charges[0]?.set);
  check(s.charges[0]?.what === 'wall' && dist(s.charges[0].pos, wall) < 0.6, `it holds on to the wall (${s.charges[0] ? dist(s.charges[0].pos, wall).toFixed(2) : '-'} m from the aim)`);
  const p0 = s.charges[0]?.pos;
  await sleep(500); await g.shot('1-wall');
  s = await g.state();
  check(p0 && s.charges[0] && dist(p0, s.charges[0].pos) < 0.001, 'and stays there');
  await g.get(() => { const { S, Effects } = window.airblops, P = S.player, c = Effects.grenades.find((n) => n.kind === 'sticky'), n = c.normal; P.pos.x = c.mesh.position.x + n.x * 0.75; P.pos.z = c.mesh.position.z + n.z * 0.75; P.vel.set(0, 0, 0); c.fuse = 1.5; });
  await sleep(250); await g.shot('2-close');
  await until(g, (x) => !x.charges.length);

  await facing(false); await sleep(200);
  await g.get(() => { window.__log.length = 0; });
  await g.throwAt(wall && await facing(false));
  await until(g, (x) => x.charges[0]?.set);
  s = await until(g, (x) => !x.charges.length);
  const gone = await g.get(() => window.__gone);
  const set = s.log.find(([t]) => t === 'sticky_set')?.[1], beeps = s.log.filter(([t]) => t === 'sticky_beep').map(([, t]) => t);
  const gaps = beeps.slice(1).map((t, i) => t - beeps[i]);
  check(set && Math.abs(gone - set - 1500) < 250, `it goes off 1.5 s after it touched (${Math.round(gone - set)} ms)`);
  check(gaps.length > 4 && gaps[0] > gaps.at(-1) * 2, `its beeps come faster (${gaps.join(', ')} ms)`);

  // the ground
  await g.throwAt(await g.get(() => { const { x, y, z } = window.airblops.S.player.pos; return { x: x + 0.8, y, z: z + 0.8 }; }));
  s = await until(g, (x) => x.charges[0]?.set);
  const y0 = s.charges[0]?.pos.y; await sleep(400); s = await g.state();
  check(s.charges[0]?.what === 'wall' && Math.abs(s.charges[0].pos.y - y0) < 0.001, 'on the ground it does not roll');
  await until(g, (x) => !x.charges.length);

  // a window, then the window goes
  const pane = await facing(true);
  if (pane) {
    await sleep(200); await g.throwAt(pane);
    s = await until(g, (x) => x.charges[0]?.set);
    check(s.charges[0]?.pane, 'it holds on to a window');
    const h0 = s.charges[0]?.pos.y ?? 0;
    await g.shot('3-window');
    await g.get((p) => { const { S, Effects } = window.airblops, V = S.player.pos.constructor; Effects.shatterNear(new V(p.x, p.y, p.z), 0.6); }, pane);
    let low = h0;
    await until(g, (x) => { if (x.charges[0]) low = Math.min(low, x.charges[0].pos.y); return !x.charges.length; });
    check(h0 - low > 0.3, `the window breaks and it falls (${(h0 - low).toFixed(2)} m)`);
  } else check(false, 'a window to throw at');

  // a bot
  const wear = await (async () => {
    for (let tries = 0; tries < 6; tries++) {
      await facing(false); await sleep(150);
      const at = await g.get(() => {
        const { S, Bots } = window.airblops, P = S.player, b = Bots.list.find((o) => !o.dead);
        if (!b) return null;
        const f = { x: -Math.sin(P.yaw), z: -Math.cos(P.yaw) };
        b.pos.set(P.pos.x + f.x * 2.2, P.pos.y, P.pos.z + f.z * 2.2); b.hp = 100;
        window.__bot = b;
        return true;
      });
      if (!at) { await sleep(1500); continue; }
      await sleep(80);
      await g.throwAt(await g.get(() => { const p = window.__bot.pos; return { x: p.x, y: p.y + 1.15, z: p.z }; }), 25);
      const x = await until(g, (y) => y.charges[0]?.set);
      if (x.charges[0]?.what === 'bot') return x;
      await until(g, (y) => !y.charges.length);
    }
    return null;
  })();
  check(!!wear, 'it holds on to a bot');
  if (wear) {
    await g.get(() => { const P = window.airblops.S.player; P.pitch = 0; });
    await g.shot('4-bot');
    const far = await g.get(async () => {
      const { Effects } = window.airblops, b = window.__bot, c = Effects.grenades.find((n) => n.kind === 'sticky');
      b.pos.x += 1.5; await new Promise((r) => setTimeout(r, 120));
      return { d: Math.hypot(c.mesh.position.x - b.pos.x, c.mesh.position.z - b.pos.z), kills: window.airblops.S.player.kills };
    });
    check(far.d < 0.7, `and goes where the bot goes (${far.d.toFixed(2)} m from its middle)`);
    await until(g, (x) => !x.charges.length); await sleep(150); s = await g.state();
    check(s.kills > far.kills, 'its blast kills the bot that wears it');
  }
  // chosen in the loadout and thrown with its key: one a life, two with Danger close
  for (const [perk, n] of [['danger', 2], ['flak', 1]]) {
    await facing(false);
    const has = await g.get((perk) => {
      const { S, Player } = window.airblops, P = S.player;
      P.pitch = 0; Player.loadout({ ...P.loadout, lethal: 'sticky', perk });
      return P.grenades;
    }, perk);
    await sleep(1200); await g.get(() => window.airblops.Player.throwGrenade());
    s = await until(g, (x) => x.charges[0]?.set);
    const left = await g.get(() => ({ n: window.airblops.S.player.grenades, hud: document.getElementById('hud-nades').textContent }));
    check(has === n && left.n === n - 1 && s.charges.length === 1 && left.hud.includes(`Sticky ×${n - 1}`), `the loadout's charge is thrown (${perk}: ${has} carried, HUD "${left.hud}")`);
    await until(g, (x) => !x.charges.length);
  }
  // it hurts its thrower too, near enough
  await facing(false); await sleep(200);
  await g.get(() => { const P = window.airblops.S.player; P.god = false; P.hp = 100; });
  await g.throwAt(await g.get(() => { const { x, y, z } = window.airblops.S.player.pos; return { x: x + 0.6, y, z }; }));
  s = await until(g, (x) => x.dead || x.hp < 60);
  check(s.dead || s.hp < 60, `beside its thrower it hurts them (${s.dead ? 'dead' : Math.round(s.hp)})`);
  errors.push(...g.errors); await g.browser.close();
}

// ---------------------------------------------------------------- two players
{
  const PORT = Number(process.env.STICKY_PORT || 8803), SERVER = `http://127.0.0.1:${PORT}`;
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'airblops-sticky-'));
  // (its own small environment: never the real database or password)
  const server = spawn(process.execPath, [new URL('../../server/src/index.js', import.meta.url).pathname], {
    env: { PATH: process.env.PATH, PORT: String(PORT), ACCOUNTS_FILE: path.join(scratch, 'accounts.json') }, cwd: scratch, stdio: 'ignore'
  });
  process.on('exit', () => { server.kill(); fs.rmSync(scratch, { recursive: true, force: true }); });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(`${SERVER}/status`)).ok) break; } catch { await sleep(100); } }
  if (server.exitCode !== null) throw new Error(`the game server did not start (is port ${PORT} taken?)`);

  async function player(name) {
    const g = driver(await openGame({ start: false, server: SERVER, width: 1100, height: 620, quality: 'LOW' }));
    const ok = await g.get(async (name) => {
      document.querySelector('#set-quality [data-v="LOW"]').click();
      return window.airblops.Net.signup({ username: name, password: 'harness-pass-1' }, false);
    }, name);
    check(ok?.ok, `${name} has an account${ok?.ok ? '' : `: ${JSON.stringify(ok)}`}`);
    g.play = async () => {
      await g.page.waitForFunction(() => window.airblops.Net.inServer(), { timeout: 10000 });
      await g.get(() => { window.airblops.Match.start(); });
      await g.page.waitForFunction(() => window.airblops.S.game.phase === 'playing' && window.airblops.S.game.mode === 'FFA', { timeout: 120000 });
      await g.get(() => { const { S } = window.airblops; S.player.god = true; S.game.timeLeft = 3000; });
      await sleep(600);
    };
    return g;
  }
  const a = await player('Ana_Teste'), b = await player('Rui_Teste');
  await a.get(() => window.airblops.Net.createServer({ name: 'Sticky test', mode: 'ffa', map: 'ponte', players: 2, skill: 0.75 }));
  await a.play();
  await b.get(async () => { const { Net } = window.airblops; const l = await Net.listServers(); await Net.joinServer((l.servers ?? l)[0].id); });
  await b.play(); await a.spy(); await b.spy();

  /** Ana stands 4 m from Rui with a clear line. */
  const face = () => a.get(() => {
    const { S, World, Net } = window.airblops, P = S.player, V = P.pos.constructor, r = [...Net.peers.values()].find((p) => p.inMatch);
    if (!r) return null;
    const at = new V(r.pos.x, r.pos.y + 1.15, r.pos.z);
    for (let i = 0; i < 32; i++) {
      const t = i * Math.PI / 16, stand = new V(at.x + Math.cos(t) * 4, r.pos.y + 0.02, at.z + Math.sin(t) * 4), body = stand.clone();
      World.resolveMovement(body, 0.42, 1.8, 0);
      if (body.distanceTo(stand) > 0.03 || !World.lineClear(new V(stand.x, stand.y + 1.62, stand.z), at)) continue;
      P.pos.copy(stand); P.smoothY = stand.y; P.vel.set(0, 0, 0);
      return { x: at.x, y: at.y, z: at.z };
    }
    return null;
  });
  await sleep(1200);
  let aim = await face(); await sleep(500);
  check(!!aim, 'Ana has a clear line to Rui');

  // on the ground between them: the same place on both screens
  await a.throwAt({ x: aim.x, y: aim.y - 2.4, z: aim.z }, 8);
  let s = await until(a, (x) => x.charges[0]?.set), t = await until(b, (x) => x.charges[0]?.set);
  check(s.charges[0] && t.charges[0] && dist(s.charges[0].pos, t.charges[0].pos) < 0.02 && t.log.some(([k]) => k === 'sticky_beep' || k === 'sticky_set'), 'one on the ground is in the same place for both, and heard');
  await until(a, (x) => !x.charges.length); t = await until(b, (x) => !x.charges.length);
  check(!t.charges.length, 'and gone for both after the blast');

  // on Rui
  await b.get(() => { const P = window.airblops.S.player; P.god = false; P.hp = 100; });
  aim = await face(); await sleep(400);
  await a.throwAt(aim, 25);
  s = await until(a, (x) => x.charges[0]?.set); t = await until(b, (x) => x.charges[0]?.set);
  check(s.charges[0]?.what === 'peer', `it holds on to Rui on Ana's screen (${s.charges[0]?.what})`);
  check(t.charges[0]?.what === 'peer' && !t.charges[0].shown && /on you/i.test(t.toast), `Rui is warned ("${t.toast}") and it does not fill the view`);
  await a.shot('5-on-a-player'); await b.shot('6-worn');
  const kills = s.kills;
  t = await until(b, (x) => x.dead); await sleep(300); s = await a.state();
  check(t.dead && s.kills === kills + 1, `it kills Rui, and Ana gets the kill (${kills} -> ${s.kills})`);
  t = await until(b, (x) => !x.dead, 20000);
  check(!t.dead && !t.charges.length, 'Rui comes back without it');
  for (const g of [a, b]) { errors.push(...g.errors); await g.browser.close(); }
}
if (errors.length) { bad++; console.log('page errors:', errors.slice(0, 5)); }
console.log(bad ? `${bad} failed` : 'all good');
process.exit(bad ? 1 : 0);
