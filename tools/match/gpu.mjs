/**
 * What a whole frame costs, graphics card included and without the 60 fps cap: each view is drawn many times in a
 * row through the game's own frame function, and the card is made to finish every eighth one (a one-pixel read), so
 * the time covers whichever is slower, the scripts or the card. (Not every frame: a card that waits in between lowers
 * its clock, and a light frame then seems to cost more than a heavy one.) For before/after comparisons of a graphics change: run it
 * alone on an idle machine, since anything else running shows up in the numbers.
 *
 *   node match/gpu.mjs [map] [quality] [json file to write]      defaults: ponte HIGH
 *   MOOD=night, SIZE=2560x1440 (the picture's size, the default), FRAMES=48 (per batch, five batches a view), BURST=8
 *
 * "small" is the same view at a sixteenth of the pixels: what is left there is the scripts, the draw calls, the
 * geometry and the shadow map. The rest of "full" is the cost of the pixels.
 */
import fs from 'node:fs';
import { openGame, sleep } from '../lib/game.mjs';

const [map = 'ponte', quality = 'HIGH', out] = process.argv.slice(2);
const [W, H] = (process.env.SIZE || '2560x1440').split('x').map(Number), FRAMES = +(process.env.FRAMES || 48), BURST = +(process.env.BURST || 8);
/** [name, eye, looked at]: busy views first, then indoors. */
const VIEWS = {
  ponte: [['mid', [-14, 1.7, 9.5], [4, 1.6, -4]], ['south lane', [20, 1.7, 20], [-6, 1.4, 17]], ['north', [6, 1.7, -22], [40, 3, -120]], ['house', [-24.5, 1.7, 3.6], [-20, 1.2, -4]], ['upstairs', [-21.4, 5.1, -0.6], [0, 2, 2]]],
  oriente: [['platform', [30, 2.1, 3.4], [0, 4, -1]], ['bridge', [-20, 6.2, 10], [6, 6, -6]], ['tracks', [-30, 2.1, -15], [10, 3, 4]], ['roof', [-3, 2.1, 2.6], [-10, 14, -2]], ['far platform', [28, 2.1, 17], [-10, 4, -4]]],
  aeroporto: [['apron', [2, 1.7, 30], [6, 4, 0]], ['nose', [38, 1.7, 12], [14, 4, -6]], ['terminal', [5, 1.7, -16], [24, 4, -34]], ['hangar', [-44, 1.7, 4], [-20, 3, -4]], ['cabin', [-5, 5.85, 1.1], [10, 5.6, 1]]],
  escritorio: [['west', [-19.2, 1.7, 12.6], [4, 1.6, 2]], ['loft', [-19.6, 4.9, -0.6], [6, 2.4, 4]], ['mid', [0, 1.7, 10], [16, 2, -6]], ['window', [2, 1.7, 8], [-4, 1.5, 24]]]
};
const { browser, page, errors } = await openGame({ map, quality, width: W, height: H });
await page.evaluate((mood) => {
  const A = window.airblops;
  A.Bots.clear?.();
  A.S.player.god = A.S.player.noclip = true;
  if (mood) { A.World.setMood(mood); A.World.finishLight?.(); }
}, process.env.MOOD || null);
await sleep(1500);
/** Take the frame loop over: the game asks for its next frame, and gets it when the harness says so. */
await page.evaluate(() => {
  const raf = window.requestAnimationFrame.bind(window);
  window.__next = null;
  window.requestAnimationFrame = (f) => { window.__next = f; return 0; };
  window.__raf = raf;
});
await sleep(200);
const measure = (views, frames, small) => page.evaluate(async ({ views, frames, burst, small }) => {
  const A = window.airblops, P = A.S.player, eye = A.Config.PHYS.eyeStand, R = A.S.three.renderer, gl = R.getContext();
  const px = new Uint8Array(4), out = {};
  const w = R.domElement.width, h = R.domElement.height;
  if (small) R.setDrawingBufferSize(Math.round(w / 4), Math.round(h / 4), 1);
  let n = 0;
  const step = () => { const f = window.__next; window.__next = null; f(performance.now()); if (++n % burst === 0) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  for (const [name, [x, y, z], [lx, ly, lz]] of views) {
    P.pos.set(x, y - eye, z); P.smoothY = P.pos.y; P.vel.set(0, 0, 0);
    P.yaw = Math.atan2(-(lx - x), -(lz - z)); P.pitch = Math.atan2(ly - y, Math.hypot(lx - x, lz - z));
    for (let i = 0; i < 40; i++) step();   // the card's clock comes up, the view settles
    const batches = [];
    for (let b = 0; b < 5; b++) {
      const t = performance.now();
      for (let i = 0; i < frames; i++) step();
      batches.push((performance.now() - t) / frames);
      await new Promise((r) => setTimeout(r, 5));
    }
    batches.sort((a, b) => a - b);
    out[name] = { ms: +batches[2].toFixed(2), calls: R.info.render.calls, tris: R.info.render.triangles };
  }
  if (small) R.setDrawingBufferSize(w, h, 1);
  return out;
}, { views, frames, burst: BURST, small });
const views = VIEWS[map], full = await measure(views, FRAMES, false), small = await measure(views, FRAMES, true);
const table = Object.fromEntries(Object.keys(full).map((k) => [k, { full: full[k].ms, small: small[k].ms, pixels: +(full[k].ms - small[k].ms).toFixed(2), calls: full[k].calls, triangles: full[k].tris }]));
console.log(`${map} ${quality}${process.env.MOOD ? ' ' + process.env.MOOD : ''} at ${W}x${H}, ms per frame`);
console.table(table);
if (out) fs.writeFileSync(out, JSON.stringify({ map, quality, W, H, table }, null, 1));
console.log(errors.length ? { errors: errors.slice(0, 5) } : 'no page errors');
await browser.close();
process.exit(errors.length ? 1 : 0);
