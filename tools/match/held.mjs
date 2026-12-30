/**
 * The weapon other players see in your hands. Two browsers on a server this harness starts itself (port 8797, or
 * HELD_PORT; scratch accounts).
 *
 *   node match/held.mjs [outdir]           free-for-all; pictures in tools/out/held
 *   MODE=ar node match/held.mjs [outdir]   the arena (no pistol there)
 *
 * Ana takes out her pistol (with a suppressor), her knife, stabs with it, goes back to her first gun, does a quick stab
 * (F) and changes weapon sixty times. Rui's game must show each one on her avatar, with its parts, the arm moving on a
 * stab, her hitboxes in place right after a change, and no geometry or texture left behind. Then she stabs him in the
 * back: the kill reads as a knife's and she stands there with the knife. Exits 1 on a failure or page error.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openGame, outDir, sleep } from '../lib/game.mjs';

const MODE = process.env.MODE === 'ar' ? 'ar' : 'mp', arena = MODE === 'ar';
const dir = outDir(arena ? 'held-arena' : 'held', process.argv[2]);
fs.mkdirSync(dir, { recursive: true });
const PORT = Number(process.env.HELD_PORT || 8797), SERVER = `http://localhost:${PORT}`;
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'airblops-held-'));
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
    await p.get(() => { window.airblops.Config.profile.classId = 'soldier'; document.getElementById('play-mp').click(); }); await sleep(300);
    await p.get((mode) => document.getElementById(`mode-${mode}`).click(), MODE); await sleep(1200);
    await p.get((open) => (open ? document.getElementById('srv-create') : document.querySelector('.srv-row')).click(), p === a); await sleep(1500);
    await p.get(() => document.getElementById('btn-play').click()); await sleep(2500);
    await p.get(() => { window.airblops.S.player.god = true; });
  }
  for (const p of [a, b]) {
    await p.page.waitForFunction(() => { const { S, Net } = window.airblops, P = S.player; return S.game.phase === 'playing' && Net.matchPeers().length && !P.dead && !P.frozen && !P.ceasefire; }, { timeout: 40000 });
  }

  /** Stand Rui in front of Ana, both looking at each other (`behind`: she looks at his back). */
  const face = async (behind = false) => {
    const at = await a.get(() => { const P = window.airblops.S.player; return { x: P.pos.x, y: P.pos.y, z: P.pos.z }; });
    const yaw = await b.get(({ at, behind }) => {
      const P = window.airblops.S.player, dx = P.pos.x - at.x, dz = P.pos.z - at.z, d = Math.hypot(dx, dz) || 1;
      P.pos.x = at.x + (dx / d) * 1.9; P.pos.z = at.z + (dz / d) * 1.9; P.pos.y = at.y;
      P.yaw = Math.atan2(dx, dz) + (behind ? Math.PI : 0); P.pitch = -0.12;
      return Math.atan2(-dx, -dz);
    }, { at, behind });
    await a.get((yaw) => { const P = window.airblops.S.player; P.yaw = yaw; P.pitch = 0; }, yaw);
    await sleep(700);
  };
  /** What Rui's game shows in Ana's hands. */
  const seen = () => b.get(() => { const p = window.airblops.Net.matchPeers()[0]; return p && { gun: p.weaponId, look: p.look, muzzle: p.look?.muzzle || '' }; });
  const until = async (fn, ms = 4000) => { const end = Date.now() + ms; let s; do { s = await seen(); if (s && fn(s)) return s; await sleep(40); } while (Date.now() < end); return s; };
  const held = () => a.get(() => window.airblops.Player.currentWeapon().id);
  /** Watch her avatar in Rui's game for `ms`: each frame's weapon and how far the hand is from its rest; `film` keeps the view. */
  const watch = (ms, film = false) => b.get(({ ms, film }) => new Promise((done) => {
    const { S, Net } = window.airblops, out = [], t0 = performance.now(), canvas = S.three.renderer.domElement;
    let stale = 0, seen = 0;
    // between frames, as a shot would find them: the hitboxes must be at her place already
    const tick = setInterval(() => {
      const p = Net.matchPeers()[0], head = p?.hitMeshes.find((m) => m.userData.hitZone === 'head'); if (!head) return;
      const e = head.matrixWorld.elements; seen++;
      if (Math.hypot(e[12] - p.pos.x, e[14] - p.pos.z) > 1 || Math.abs(e[13] - p.pos.y - 1.6) > 0.5) stale++;
    }, 1);
    const frame = () => {
      const p = Net.matchPeers()[0], t = performance.now() - t0;
      if (p) {
        const f = { t: Math.round(t), gun: p.weaponId, reach: p.rig.gun.position.distanceTo(p.rig.gunRest), shown: p.group.visible && !!p.group.parent };
        if (film) { const c = document.createElement('canvas'); c.width = 340; c.height = 360; c.getContext('2d').drawImage(canvas, canvas.width / 2 - 170, canvas.height / 2 - 170, 340, 360, 0, 0, 340, 360); f.view = c; }
        out.push(f);
      }
      if (t < ms) { requestAnimationFrame(frame); return; }
      clearInterval(tick);
      if (film) out.forEach((f) => { f.view = f.view.toDataURL('image/jpeg', 0.9); });
      done({ frames: out, stale, seen });
    };
    requestAnimationFrame(frame);
  }), { ms, film });
  const save = (name, f) => f && fs.writeFileSync(`${dir}/${name}.jpg`, Buffer.from(f.view.split(',')[1], 'base64'));

  await face();
  // a suppressor on her pistol, as if she had put it on before spawning
  const guns = await a.get(() => {
    const { S } = window.airblops, s = S.player.slots;
    if (s[2]) s[2].look = { skin: null, sight: null, muzzle: 'suppressor', mag: null, grip: null };
    return { 1: s[1]?.id, 2: s[2]?.id, 3: s[3]?.id };
  });
  let s = await until((s) => s.gun === guns[1]);
  check(s?.gun === guns[1], `her first gun in hand: Rui sees ${s?.gun} (${guns[1]})`);
  await b.shot('1-primary');

  if (guns[2]) {
    await a.key('Digit2'); s = await until((s) => s.gun === guns[2]);
    check(await held() === guns[2] && s?.gun === guns[2], `the pistol: Rui sees ${s?.gun} (${guns[2]})`);
    check(s?.muzzle === 'suppressor', `with its suppressor (${s?.muzzle || 'none'})`);
    await sleep(300); await b.shot('2-pistol');
  }
  await a.key('Digit3'); s = await until((s) => s.gun === 'm9');
  check(await held() === 'm9' && s?.gun === 'm9', `the knife: Rui sees ${s?.gun} (m9)`);
  await sleep(300); await b.shot('3-knife');

  // a swing with the knife already out
  let w = watch(1100); await sleep(150);
  await a.get(() => { const P = window.airblops.S.player; P.fireCooldown = 0; window.airblops.Player.setFiring(true); window.airblops.Player.setFiring(false); });
  w = await w;
  const far = (w) => Math.max(0, ...w.frames.filter((f) => f.gun === 'm9').map((f) => f.reach));
  check(far(w) > 0.15, `a stab moves the hand (${(far(w) * 100).toFixed(0)} cm)`);

  await a.key('Digit1'); s = await until((s) => s.gun === guns[1]);
  check(s?.gun === guns[1], `back to the first gun: Rui sees ${s?.gun}`);
  await sleep(900);

  // the quick stab
  w = watch(1500, true); await sleep(150);
  await a.key('KeyF');
  w = await w;
  const knife = w.frames.filter((f) => f.gun === 'm9'), order = w.frames.map((f) => f.gun).filter((g, i, l) => g !== l[i - 1]).join(' > ');
  check(order === `${guns[1]} > m9 > ${guns[1]}`, `the quick stab: ${order}, the knife for ${knife.length ? knife.at(-1).t - knife[0].t : 0} ms`);
  check(far(w) > 0.15, `and it moves the hand (${(far(w) * 100).toFixed(0)} cm)`);
  check(w.frames.every((f) => f.shown), `she is drawn in all ${w.frames.length} frames`);
  const top = knife.reduce((m, f) => (f.reach > (m?.reach ?? -1) ? f : m), null), i = w.frames.indexOf(top);
  save('4-quick-0', w.frames[0]); save('4-quick-1', knife[2]); save('4-quick-2', top); save('4-quick-3', i >= 0 && w.frames[Math.min(i + 7, w.frames.length - 1)]); save('4-quick-4', w.frames.at(-1));

  // back and forth: nothing left behind (every kind has been built once by now)
  const memory = () => b.get(() => { const m = window.airblops.S.three.renderer.info.memory; return `${m.geometries} geometries, ${m.textures} textures`; });
  const swaps = (n) => a.get(async ({ n, slots }) => {
    for (let i = 0; i < n; i++) { window.airblops.Player.switchSlot(slots[i % slots.length]); await new Promise((r) => setTimeout(r, 110)); }
    window.airblops.Player.switchSlot(1);
  }, { n, slots: guns[2] ? [2, 3, 1] : [3, 1] });
  await swaps(6); await sleep(500);
  const before = await memory();
  w = watch(7200); await swaps(60); w = await w; await sleep(500);
  const after = await memory(), changes = w.frames.filter((f, i, l) => i && f.gun !== l[i - 1].gun).length;
  check(changes >= 50, `sixty changes of weapon: Rui sees ${changes}`);
  check(before === after, `nothing left behind (${before}, then ${after})`);
  check(w.stale === 0, `her hitboxes are always where she stands (${w.stale} of ${w.seen} looks between frames were not)`);
  check(w.frames.every((f) => f.shown), 'and she never blinks');

  if (!arena) {   // the "ninja" cheat's stars
    await a.get(() => window.airblops.Player.ninja()); s = await until((s) => s.gun === 'shuriken');
    check(s?.gun === 'shuriken', `the stars: Rui sees ${s?.gun} (shuriken)`);
    await a.key('Digit1'); await until((s) => s.gun === guns[1]);
  }

  // killed with a quick stab in the back
  await face(true);
  await b.get(() => { const P = window.airblops.S.player; P.god = false; P.hp = 100; });
  w = watch(900); await sleep(100);
  await a.key('KeyF');
  w = await w;
  const death = await b.get(() => ({ dead: window.airblops.S.player.dead, text: document.getElementById('death')?.textContent.replace(/\s+/g, ' ') || '', feed: document.getElementById('killfeed')?.textContent || '' }));
  check(death.dead && /Knife/.test(death.text + death.feed), `a quick stab in the back kills Rui: "${death.text.trim().slice(0, 60)}" / "${death.feed}"`);
  check(w.frames.some((f) => f.gun === 'm9'), 'and he sees her with the knife');
}

try { await run(); } catch (e) { check(false, `stopped: ${e.message}`); }
for (const p of [a, b]) {
  check(p.errors.length === 0, `${p.name}: no page errors${p.errors.length ? `: ${p.errors.slice(0, 3).join(' | ')}` : ''}`);
  await p.browser.close();
}
console.log(bad ? `${bad} FAILED` : 'all ok');
process.exit(bad ? 1 : 0);
