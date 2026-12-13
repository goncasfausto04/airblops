/**
 * What a frame costs to draw by place and direction: triangles and draw calls (shadows included), looking eight
 * ways from six places. Compare a map before and after a change to its scenery or to world/batching.js.
 *
 *   node match/cost.mjs [map]      default: aeroporto (the places are named for it; the bridge uses the same points)
 */
import { openGame } from '../lib/game.mjs';

const { browser, page, errors } = await openGame({ map: process.argv[2] || 'aeroporto', players: 1 });
const table = await page.evaluate(async () => {
  const A = window.airblops, P = A.S.player, info = A.S.three.renderer.info, out = {}, frame = () => new Promise(requestAnimationFrame);
  P.god = P.noclip = true; A.Bots.clear?.(); info.autoReset = false;
  for (const [name, x, y, z] of [['apron', 2, 0, 30], ['nose', 40, 0, 0], ['terminal', 5, 0, -28], ['hangar', -44, 0, 0], ['cabin', -5, 4.15, 1.1], ['under wing', 0, 0, 14]]) {
    const tris = [], calls = [];
    for (let k = 0; k < 8; k++) {
      P.pos.set(x, y, z); P.smoothY = y; P.vel.set(0, 0, 0); P.yaw = k * Math.PI / 4; P.pitch = 0;
      for (let f = 0; f < 4; f++) await frame();
      info.reset(); await frame(); tris.push(info.render.triangles); calls.push(info.render.calls);
    }
    const avg = (a) => Math.round(a.reduce((p, q) => p + q) / a.length);
    out[name] = { triangles: avg(tris), least: Math.min(...tris), most: Math.max(...tris), calls: avg(calls), mostCalls: Math.max(...calls) };
  }
  return out;
});
console.table(table);
console.log(errors.length ? { errors: errors.slice(0, 5) } : 'no page errors');
await browser.close();
process.exit(errors.length ? 1 : 0);
