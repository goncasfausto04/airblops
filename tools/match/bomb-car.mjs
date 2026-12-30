/**
 * The bomb car (a killstreak reward, free-for-all): one browser against bots, then two on a game server this
 * harness starts itself (CAR_PORT, default 8801; scratch accounts).
 *
 *   node match/bomb-car.mjs [outdir]     pictures in tools/out/bomb-car
 *
 * Alone: seven kills in a row earn it; its key puts it down and the movement keys drive it while the soldier stands
 * still; a wall stops it and the camera stays out of the walls; a click blows it up, killing a bot beside it and firing
 * no shot; it blows up by itself after 20 s; the driver's death ends it without a blast, and so does leaving.
 * Two players: one who joins late sees it where it is, shoots it down (no kill for that), knifes one, blasts one, is
 * hurt by one, and it goes with its driver's death or connection. Exits 1 on a failure or page error.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openGame, outDir, sleep } from '../lib/game.mjs';

const dir = outDir('bomb-car', process.argv[2]);
fs.mkdirSync(dir, { recursive: true });
let bad = 0;
const errors = [];
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** What both parts ask of a page. */
function driver(g) {
  const { page } = g;
  const get = (fn, arg) => page.evaluate(fn, arg);
  const state = () => get(() => {
    const { S, BombCar } = window.airblops, P = S.player, mine = BombCar.mine(), $ = (id) => document.getElementById(id);
    const at = ({ x, y, z }) => ({ x, y, z });
    return {
      mine: mine && { ...mine, pos: at(mine.pos) }, driving: P.driving, ready: P.carReady, dead: P.dead, hp: P.hp, kills: P.kills,
      streak: P.streak, firing: P.firing, mag: Object.values(P.slots).map((s) => s?.mag ?? "-"), pos: at(P.pos), cam: at(S.three.camera.position),
      left: P.carUntil - S.game.clock, card: getComputedStyle($('drive')).display !== 'none' && !$('drive').hidden,
      text: $('drive').textContent.replace(/\s+/g, ' ').trim(), cross: getComputedStyle($('crosshair')).display !== 'none' && getComputedStyle($('crosshair')).visibility !== 'hidden',
      banner: $('banner').textContent.replace(/\s+/g, ' ').trim(), others: BombCar.others().map((o) => ({ ...at(o.pos), shown: o.model.visible }))
    };
  });
  return {
    ...g, get, state,
    until: async (fn, ms = 6000) => { const end = Date.now() + ms; let s; do { s = await state(); if (fn(s)) return s; await sleep(40); } while (Date.now() < end); return s; },
    shot: (n) => page.screenshot({ path: `${dir}/${n}.png` }),
    /** Stand somewhere with a long clear run ahead (or, with `wall`, a wall 4 to 9 m ahead), looking along it. */
    place: (wall = false) => get((wall) => {
      const { S, World, Match } = window.airblops, P = S.player, V = P.pos.constructor;
      let best = null;
      for (let i = 0; i < 40; i++) {
        const sp = Match.pickSpawn(i % 2 ? 'A' : 'B', P), y = sp.y ?? 0.05;
        for (let k = 0; k < 24; k++) {
          const yaw = k * Math.PI / 12, d = new V(-Math.sin(yaw), 0, -Math.cos(yaw)), side = new V(-d.z, 0, d.x);
          const ray = (o) => World.raycast(new V(sp.x, y + 0.32, sp.z).addScaledVector(side, o), d, 40, 'move')?.dist ?? 40;
          const all = [0, 0.4, -0.4].map(ray), near = Math.min(...all), far = Math.max(...all);
          if (wall && (near < 4 || far > 9)) continue;
          if (!best || near > best.near) best = { sp, y, yaw, near };
        }
      }
      if (!best) return 0;
      P.pos.set(best.sp.x, best.y, best.sp.z); P.smoothY = P.pos.y; P.vel.set(0, 0, 0); P.yaw = best.yaw; P.pitch = 0;
      return best.near;
    }, wall),
    /** The reward, and its key. */
    deploy: async () => {
      await get(() => { const P = window.airblops.S.player; P.carReady = true; P.god = true; P.hp = P.maxHp; });
      await sleep(250); await page.keyboard.press('KeyN'); await sleep(120);
    }
  };
}

// ---------------------------------------------------------------- alone
async function alone() {
  const g = driver(await openGame({ players: 4, quality: 'LOW', width: 1100, height: 620 }));
  const { page, get, state, until, place, deploy, shot } = g;
  await get(() => { const { S } = window.airblops; S.player.god = true; S.game.timeLeft = 3000; });
  await get(() => {
    const { S, Bots, BotSync, Match } = window.airblops, P = S.player, b = Bots.list.find((o) => !o.dead);
    P.streak = 6;
    if (BotSync.hit(b, 500, P.pos.clone().set(0, 0, -1), 'body', 'M4A1', P.pos)) Match.onPlayerKill(b, 'M4A1', false);
  });
  let s = await until((x) => x.ready, 1500);
  check(s.ready && s.streak === 7, `the seventh kill in a row earns it (streak ${s.streak}, "${s.banner}")`);
  await shot('1-ready');
  const run = await place();
  await sleep(300);
  await page.keyboard.press('KeyN'); await sleep(150);
  s = await state();
  check(s.driving && s.mine && !s.ready && s.card && !s.cross, `its key puts it down: "${s.text}"`);
  if (!s.mine) throw new Error('no car: the rest cannot run');
  const from = s, ahead = dist(s.mine.pos, s.pos);
  check(ahead > 0.5 && ahead < 1.4, `in front of the soldier (${ahead.toFixed(2)} m)`);
  await page.keyboard.down('KeyW'); await sleep(900);
  s = await state();
  const went = dist(s.mine.pos, from.mine.pos);
  check(went > 3 && s.mine.speed > 6.5 && s.mine.speed <= 8.01, `forward drives it: ${went.toFixed(1)} m, ${s.mine.speed.toFixed(1)} m/s (${run.toFixed(0)} m clear)`);
  check(dist(s.pos, from.pos) < 0.05, 'the soldier stands still');
  const boom = dist(s.cam, s.mine.pos);
  check(boom > 0.4 && boom < 3.4, `the camera follows it (${boom.toFixed(2)} m)`);
  await shot('2-driving');
  await page.keyboard.up('KeyW');
  // the mouse turns the camera round to our own soldier (half a turn)
  await get(() => { const { BombCar, Config } = window.airblops; BombCar.look(Math.PI / (0.0021 * Config.settings.sensitivity), 0); });
  await sleep(150);
  check(await get(() => window.airblops.BombCar.mine()?.soldier), 'our own soldier is there to see');
  await shot('2b-soldier');
  await page.keyboard.down('KeyW'); await sleep(300);
  s = await state();
  await page.keyboard.down('KeyD'); await sleep(350);
  const turned = (await state()).mine.yaw - s.mine.yaw;
  await page.keyboard.up('KeyD'); await page.keyboard.up('KeyW');
  check(turned < -0.4, `right turns it right (${turned.toFixed(2)} rad)`);
  await page.keyboard.down('KeyS'); await sleep(900);
  s = await state();
  await page.keyboard.up('KeyS');
  check(s.mine.speed < -2, `back brakes, then reverses (${s.mine.speed.toFixed(1)} m/s)`);

  // it jumps, once a press, and lands
  await sleep(600);
  const hop = await get(async () => {
    const { BombCar } = window.airblops, y0 = BombCar.mine().pos.y; let top = 0, rises = 0, up = false, last = y0;
    const press = (type) => window.dispatchEvent(new KeyboardEvent(type, { code: 'Space', key: ' ', bubbles: true }));
    press('keydown');
    for (const end = performance.now() + 1500; performance.now() < end;) {
      await new Promise(requestAnimationFrame);
      const y = BombCar.mine().pos.y, rising = y > last + 0.005;
      if (rising && !up) rises++;
      up = rising; last = y; top = Math.max(top, y - y0);
    }
    press('keyup');
    return { top, rises, end: last - y0 };
  });
  check(hop.top > 0.6 && hop.top < 1 && hop.rises === 1 && Math.abs(hop.end) < 0.05, `it jumps ${hop.top.toFixed(2)} m, once a press (${hop.rises}), and lands (${hop.end.toFixed(2)} m)`);

  // a click blows it up on a bot, and fires nothing
  const { mag, kills } = s;
  await get(() => {
    const { Bots, BombCar, World } = window.airblops, c = BombCar.mine().pos, b = Bots.list.find((o) => !o.dead);
    const sides = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => c.clone().add({ x: Math.cos(i * Math.PI / 4) * 0.8, y: 0.02, z: Math.sin(i * Math.PI / 4) * 0.8 }));
    const fits = (p) => { const q = p.clone(); World.resolveMovement(q, 0.4, 1.8, 0); return q.distanceTo(p) < 0.03; };   // (not in the cover)
    b.pos.copy(sides.find(fits) ?? sides[0]); b.hp = 100;
  });
  await page.mouse.move(550, 300); await page.mouse.down(); await sleep(200);
  s = await state();
  await shot('3-blast');
  await sleep(500);
  const later = await state();
  await page.mouse.up();
  check(!s.mine && !s.driving && !s.card, 'a click blows it up and gives the soldier back');
  check(s.kills > kills, `the bot beside it is killed (${kills} -> ${s.kills} kills)`);
  check(String(later.mag) === String(mag) && !later.firing && later.cross, `the button still held fires no shot (${later.mag} rounds), and the gun is back`);
  check(Math.hypot(s.cam.x - s.pos.x, s.cam.z - s.pos.z) < 0.4, 'the camera is back at the soldier');

  // a wall stops it, the camera never goes into one, and its key blows it up too
  const wall = await place(true);
  if (!wall) check(false, 'no wall to drive at was found');
  else {
    await deploy();
    await page.keyboard.down('KeyW');
    let inside = 0, seen = 0, low = 9;
    for (let i = 0; i < 25; i++) {
      await sleep(80);
      const r = await get(() => {
        const { S, World, BombCar } = window.airblops, m = BombCar.mine(), c = S.three.camera.position, V = c.constructor;
        if (!m) return null;
        const a = new V(m.pos.x, m.pos.y + 0.2, m.pos.z), d = c.clone().sub(a), len = d.length();
        return { blocked: !!World.raycast(a, d.divideScalar(len), len, 'view'), y: m.pos.y - S.player.pos.y };
      });
      if (!r) continue;
      seen++; low = Math.min(low, r.y);
      if (r.blocked) inside++;
    }
    s = await state();
    check(s.mine && Math.abs(s.mine.speed) < 1, `a wall stops it (${wall.toFixed(1)} m away, now ${s.mine?.speed.toFixed(2)} m/s)`);
    check(seen > 20 && !inside, `the camera is never behind a wall (${inside} of ${seen})`);
    check(low > -0.5, `it stays on the ground (lowest ${low.toFixed(2)} m from the soldier's feet)`);
    await shot('4-wall');
    await page.keyboard.up('KeyW');
    await page.keyboard.press('KeyN'); await sleep(200);
    check(!(await state()).mine, 'its key blows it up too');
  }

  // time runs out
  await get(() => {
    window.__boom = 0;
    const E = window.airblops.Effects, real = E.explosion;
    E.explosion = (...a) => { window.__boom++; return real(...a); };
  });
  await place(); await deploy();
  s = await state();
  check(s.left > 19 && s.left <= 20, `it lasts 20 s (${s.left.toFixed(1)} left)`);
  await get(() => { const { S } = window.airblops; window.__boom = 0; S.player.carUntil = S.game.clock + 0.6; });
  await sleep(1000);
  s = await state();
  let booms = await get(() => window.__boom);
  check(!s.mine && !s.driving && booms === 1, `then it blows up by itself (${booms} blast)`);

  // the driver dies: gone, and no blast
  await place(); await deploy();
  const drove = (await state()).driving;
  await get(() => { window.__boom = 0; window.airblops.S.player.god = false; window.airblops.Match.suicide(); });
  await sleep(200);
  s = await state(); booms = await get(() => window.__boom);
  check(drove && s.dead && !s.mine && !s.driving && !s.card && !booms, `the driver dies: it is gone without a blast (${booms})`);
  s = await until((x) => !x.dead, 9000);
  check(!s.dead && !s.driving, 'and he comes back on foot');

  // a bot can shoot the soldier dead during the drive
  await place(); await deploy();
  const shotAt = await get(() => {
    const { S, Bots, World } = window.airblops, P = S.player, b = Bots.list.find((o) => !o.dead);
    const eye = P.pos.clone(); eye.y += 1.5;
    for (let i = 0; i < 32; i++) {
      const at = P.pos.clone(); at.x += Math.cos(i * Math.PI / 16) * 5; at.z += Math.sin(i * Math.PI / 16) * 5; at.y += 0.02;
      const fit = at.clone(), head = at.clone(); World.resolveMovement(fit, 0.4, 1.8, 0); head.y += 1.5;
      if (fit.distanceTo(at) > 0.03 || !World.lineClear(eye, head)) continue;
      b.pos.copy(at); b.hp = 100; window.__boom = 0;
      P.god = false; P.hp = 100; P.carUntil = S.game.clock + 40;
      return S.player.driving;
    }
    return false;
  });
  s = await until((x) => x.dead, 25000); booms = await get(() => window.__boom);
  check(shotAt && s.dead && !s.mine && !s.driving && !booms, `a bot shoots the driver dead: the car is gone, no blast (driving ${shotAt}, dead ${s.dead}, ${Math.round(s.hp)} health)`);
  await until((x) => !x.dead, 9000);

  // its blast hurts the driver's own soldier
  await place(); await deploy();
  await get(() => { const P = window.airblops.S.player; P.god = false; P.hp = 100; });
  await page.keyboard.press('KeyN'); await sleep(150);
  s = await state();
  check(!s.mine && (s.dead || s.hp < 60), `blown up beside its driver it hurts him (${s.dead ? 'dead' : `${Math.round(s.hp)} health left`})`);
  await until((x) => !x.dead, 9000);

  // leaving, and the other modes
  await place(); await deploy();
  check((await state()).driving, 'driving once more');
  await get(() => window.airblops.Match.leave()); await sleep(400);
  s = await state();
  check(!s.mine && !s.driving && !s.card, 'leaving the match takes it away');
  for (const [mode, name] of [['GG', 'gun game'], ['ZM', 'zombies']]) {
    await get((mode) => { const A = window.airblops; A.Config.profile.mode = mode; A.Match.start(); }, mode);
    await sleep(2500);
    await deploy();
    const on = await get(() => window.airblops.S.game.mode);
    check(on === mode && !(await state()).mine, `not in ${name}`);
    await get(() => window.airblops.Match.leave()); await sleep(400);
  }
  errors.push(...g.errors.map((e) => `alone: ${e}`));
  await g.browser.close();
}

// ---------------------------------------------------------------- two players
async function together() {
  const PORT = Number(process.env.CAR_PORT || 8801), SERVER = `http://localhost:${PORT}`;
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'airblops-car-'));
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
    return {
      ...g,
      play: async () => {
        await g.page.waitForFunction(() => window.airblops.Net.inServer(), { timeout: 10000 });
        await g.get(() => { window.airblops.Match.start(); });
        await g.page.waitForFunction(() => window.airblops.S.game.phase === 'playing' && window.airblops.S.game.mode === 'FFA', { timeout: 40000 });
        await g.get(() => { const { S } = window.airblops; S.player.god = true; S.game.timeLeft = 3000; });
        await sleep(600);
      },
      /** Stand `d` metres from the other's car with a clear line, aiming at it. */
      faceCar: (d) => g.get((d) => {
        const { S, World, BombCar } = window.airblops, P = S.player, V = P.pos.constructor, c = BombCar.others()[0];
        if (!c) return false;
        const at = new V(c.pos.x, c.pos.y + 0.12, c.pos.z);
        for (let i = 0; i < 32; i++) {
          const a = i * Math.PI / 16, eye = new V(at.x + Math.cos(a) * d, c.pos.y + 1.64, at.z + Math.sin(a) * d);
          if (!World.lineClear(eye, at)) continue;
          // (where a soldier fits, or he is pushed out of the cover and off his aim)
          const stand = new V(eye.x, c.pos.y + 0.02, eye.z), body = stand.clone();
          World.resolveMovement(body, 0.42, 1.8, 0);
          if (body.distanceTo(stand) > 0.03) continue;
          P.pos.set(eye.x, c.pos.y + 0.02, eye.z); P.smoothY = P.pos.y; P.vel.set(0, 0, 0);
          P.yaw = Math.atan2(eye.x - at.x, eye.z - at.z); P.pitch = Math.atan2(at.y - eye.y, d);
          return true;
        }
        return false;
      }, d)
    };
  }
  const a = await player('Ana_Teste'), b = await player('Rui_Teste');
  await a.get(() => window.airblops.Net.createServer({ name: 'Car test', mode: 'ffa', map: 'ponte', players: 4, skill: 0.75 }));
  await a.play();
  /** Ana drives, with time enough for the check. */
  const anaDrives = async () => {
    await a.place(); await a.deploy();
    await a.get(() => { window.airblops.S.player.carUntil += 60; });
    return (await a.state()).driving;
  };
  const seesIt = () => b.until((x) => x.others.length);
  const click = async () => { await b.page.mouse.down(); await sleep(90); await b.page.mouse.up(); };

  // --- joining late
  check(await anaDrives(), 'Ana drives before Rui is in the match');
  await b.get(async () => { const { Net } = window.airblops; const l = await Net.listServers(); await Net.joinServer((l.servers ?? l)[0].id); });
  await b.play();
  let t = await seesIt(), s = await a.state();
  check(s.mine && t.others.length === 1 && t.others[0].shown && dist(s.mine.pos, t.others[0]) < 0.3, 'Rui joins late and sees the car where it is');
  await a.page.keyboard.down('KeyW'); await sleep(700); await a.page.keyboard.up('KeyW'); await sleep(1500);
  [s, t] = [await a.state(), await b.state()];
  check(s.mine && t.others[0] && dist(s.mine.pos, t.others[0]) < 0.3, 'and it goes where Ana drives it');

  // --- how it looks from far, then shot down
  for (const d of [15, 8]) if (await b.faceCar(d)) { await sleep(400); await b.shot(`5-from-${d}m`); }
  const kills = t.kills;
  await b.page.mouse.move(550, 300);   // (this turns the view: aim after it)
  await b.get(() => window.airblops.Player.setAds(true)); await sleep(900);
  check(await b.faceCar(6), 'Rui has a clear line to it');
  await sleep(150);
  const before = (await a.state()).mine?.hp;
  let first = 0;   // (its spread may miss so small a thing)
  do { first++; await b.faceCar(6); await click(); await sleep(300); s = await a.state(); } while (first < 5 && s.mine?.hp === 100);
  check(before === 100 && s.mine && s.mine.hp < 100 && s.mine.hp > 0, `a shot hurts it without destroying it (click ${first}: ${before} -> ${s.mine?.hp})`);
  await a.shot('6-hit');
  let more = 0;
  for (; more < 12 && (await a.state()).mine; more++) { await b.faceCar(6); await click(); await sleep(260); }
  [s, t] = [await a.state(), await b.until((x) => !x.others.length)];
  check(!s.mine && !s.driving && !s.dead && /destroyed/i.test(s.banner), `${more} more clicks shoot it down ("${s.banner}")`);
  check(!t.others.length && t.kills === kills, 'it is gone for Rui too, and pays no kill');

  // --- the knife and a blast
  await b.get(() => window.airblops.Player.setAds(false));
  await anaDrives(); await seesIt();
  await a.page.keyboard.down('KeyW'); await sleep(700); await a.page.keyboard.up('KeyW'); await sleep(1500);   // (away from Ana: the knife goes for people first)
  await b.faceCar(1); await sleep(100); await b.page.keyboard.press('KeyF'); await sleep(700);
  s = await a.state();
  check(!s.mine || s.mine.hp < 100, `the knife reaches it (${s.mine ? `${s.mine.hp} left` : 'destroyed'})`);
  if (!s.mine) { await anaDrives(); await seesIt(); }
  await b.get(() => { const { Match, BombCar } = window.airblops, p = BombCar.others()[0].pos.clone(); p.y += 0.3; Match.explosion(p); });
  await sleep(400);
  [s, t] = [await a.state(), await b.state()];
  check(!s.mine && !t.others.length, 'and a grenade blows it away');

  // --- it hurts the other player
  await anaDrives(); await seesIt();
  await b.faceCar(2.4);
  await b.get(() => { const P = window.airblops.S.player; P.god = false; P.hp = 100; });
  await sleep(200);
  await a.page.mouse.move(550, 300); await a.page.mouse.down(); await sleep(60); await a.page.mouse.up(); await sleep(400);
  t = await b.state();
  check(t.dead, `blown up 2.4 m from Rui it kills him (${t.dead ? 'dead' : `${Math.round(t.hp)} health left`})`);
  check(!t.others.length, 'and it is gone');
  await b.until((x) => !x.dead, 9000);
  await b.get(() => { window.airblops.S.player.god = true; });

  // --- the driver dies, the driver leaves
  await anaDrives(); await seesIt();
  await a.get(() => { window.airblops.S.player.god = false; window.airblops.Match.suicide(); });
  t = await b.until((x) => !x.others.length, 1500);
  check(!t.others.length && !(await a.state()).driving, 'Ana dies: it is gone for both');
  await a.until((x) => !x.dead, 9000);
  await a.get(() => { window.airblops.S.player.god = true; });   // (the bots are about)
  const again = await anaDrives();
  t = await seesIt(); s = await a.state();
  check(again && t.others.length === 1, `she drives again${again && t.others.length ? '' : ` (driving ${again}, ready ${s.ready}, dead ${s.dead}, grounded at ${s.pos.y.toFixed(2)}, "${s.banner}", Rui sees ${t.others.length})`}`);
  errors.push(...a.errors.map((e) => `Ana: ${e}`));
  await a.browser.close();
  t = await b.until((x) => !x.others.length, 8000);
  check(!t.others.length, 'her page closes: it goes with her');
  errors.push(...b.errors.map((e) => `Rui: ${e}`));
  await b.browser.close();
}

for (const part of [alone, together]) {
  try { await part(); } catch (e) { check(false, `${part.name} stopped: ${e.stack.split("\n").slice(0, 3).join(" ")}`); }
}
errors.forEach((e) => console.log('page error:', e));
console.log(bad || errors.length ? `${bad} failed, ${errors.length} page errors` : 'all good');
process.exit(bad || errors.length ? 1 : 0);
