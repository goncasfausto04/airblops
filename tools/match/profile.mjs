/**
 * Where a frame's time goes in a bot match: the main thread's time per frame in the game's update
 * (Match.update), the world's (World.update) and each render pass (world, viewmodel), with draw calls and
 * triangles summed over the passes, and the frame interval's percentiles and hitches (frames over 25 ms).
 *
 *   node match/profile.mjs [map] [seconds] [players] [quality]      defaults: ponte 20 8 HIGH
 *   MODE=ZM node match/profile.mjs aeroporto 30 1                   (zombies)
 *
 * The page's own frame loop is measured (no extra animation-frame loop), after a few seconds' warm-up.
 * Headless Firefox caps the frame rate at 60, so judge the milliseconds, not the frame rate.
 */
import { openGame, sleep } from '../lib/game.mjs';

const [map = 'ponte', secs = 20, players = 8, quality = 'HIGH'] = process.argv.slice(2).map((v, i) => (i === 1 || i === 2 ? +v : v));
const mode = process.env.MODE || 'FFA';
const { browser, page, errors } = await openGame({ map, players, mode, quality });
await page.evaluate(() => { window.airblops.S.player.god = true; });
await sleep(4000);
await page.evaluate(() => {
  const A = window.airblops, R = A.S.three.renderer;
  const P = (window.__prof = { upd: [], world: [], pass: [], calls: [], tris: [], gap: [], cur: null, last: 0 });
  const time = (obj, key, list) => {
    const f = obj[key];
    obj[key] = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { P.cur && (P.cur[list] += performance.now() - t); } };
  };
  const startFrame = () => {
    const now = performance.now();
    if (P.cur) {
      P.upd.push(P.cur.upd); P.world.push(P.cur.world); P.pass.push(P.cur.pass); P.calls.push(P.cur.calls); P.tris.push(P.cur.tris);
      if (P.last) P.gap.push(now - P.last);
    }
    P.last = now;
    P.cur = { upd: 0, world: 0, pass: 0, calls: 0, tris: 0 };
  };
  time(A.Match, 'update', 'upd');
  const wu = A.World.update;
  A.World.update = function (...a) { startFrame(); const t = performance.now(); try { return wu.apply(this, a); } finally { P.cur.world += performance.now() - t; } };
  const rr = R.render;
  R.render = function (...a) {
    const t = performance.now(); const r = rr.apply(this, a);
    // The second pass already includes the world and shadow draws.
    if (P.cur) { P.cur.pass += performance.now() - t; P.cur.calls = R.info.render.calls; P.cur.tris = R.info.render.triangles; }
    return r;
  };
});
await sleep(secs * 1000);
const r = await page.evaluate(() => {
  const P = window.__prof, A = window.airblops;
  const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))] || 0; };
  const avg = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1);
  const f = (v) => +v.toFixed(2);
  const kills = A.Bots.list.reduce((s, b) => s + (b.kills || 0), 0) + (A.S.player.kills || 0);
  return {
    map: A.World.mapId(), mode: A.S.game.mode, frames: P.gap.length, kills,
    updateMs: { avg: f(avg(P.upd)), p95: f(pct(P.upd, 0.95)), max: f(Math.max(...P.upd)) },
    worldMs: { avg: f(avg(P.world)), p95: f(pct(P.world, 0.95)), max: f(Math.max(...P.world)) },
    renderMs: { avg: f(avg(P.pass)), p95: f(pct(P.pass, 0.95)), max: f(Math.max(...P.pass)) },
    frameGapMs: { p50: f(pct(P.gap, 0.5)), p95: f(pct(P.gap, 0.95)), p99: f(pct(P.gap, 0.99)), max: f(Math.max(...P.gap)), over25: P.gap.filter((g) => g > 25).length },
    drawCalls: Math.round(avg(P.calls)), triangles: Math.round(avg(P.tris)),
    geometries: A.S.three.renderer.info.memory.geometries, textures: A.S.three.renderer.info.memory.textures
  };
});
console.log(r);
console.log(errors.length ? { errors: errors.slice(0, 10) } : 'no page errors');
await browser.close();
