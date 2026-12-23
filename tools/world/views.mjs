/**
 * Screenshots of a map from set camera positions, with the HUD and the first-person gun hidden: for
 * before/after comparisons of scenery, models and lighting.
 *
 *   node world/views.mjs spec.json [outdir]
 *
 * spec: { "map": "aeroporto", "mood": "day" | "night", "quality": "HIGH", "width": 1280, "height": 720,
 *         "views": [ { "name": "nose", "pos": [x, y, z], "look": [x, y, z], "fov": 60 }, ... ] }
 * pos is the eye; look is the point looked at. Shots go to tools/out/views/<name>.png unless an outdir
 * is given. The match has no bots; the player flies (noclip) so the eye can be anywhere.
 */
import fs from 'node:fs';
import { openGame, outDir, sleep } from '../lib/game.mjs';

const [specPath, dirArg] = process.argv.slice(2);
const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
const dir = outDir('views', dirArg);
fs.mkdirSync(dir, { recursive: true });
const { browser, page, errors } = await openGame({ map: spec.map || 'ponte', players: 1, quality: spec.quality || 'HIGH', width: spec.width || 1280, height: spec.height || 720 });
await page.evaluate((mood) => {
  const A = window.airblops;
  A.Bots.clear?.();
  A.S.player.god = true; A.S.player.noclip = true;
  if (mood) { A.World.setMood(mood); A.World.finishLight(); }
  document.getElementById('hud').hidden = true;
  A.S.three.vmScene.visible = false;
}, spec.mood || null);
for (const v of spec.views) {
  await page.evaluate((v) => {
    const A = window.airblops, P = A.S.player, eye = A.Config.PHYS.eyeStand;
    const [x, y, z] = v.pos, [lx, ly, lz] = v.look;
    P.pos.set(x, y - eye, z); P.smoothY = P.pos.y; P.vel.set(0, 0, 0);
    P.yaw = Math.atan2(-(lx - x), -(lz - z));
    P.pitch = Math.atan2(ly - y, Math.hypot(lx - x, lz - z));
    A.Config.settings.fov = v.fov || 70;
  }, v);
  await sleep(500);
  await page.screenshot({ path: `${dir}/${v.name}.png` });
}
console.log(`${spec.views.length} views in ${dir}`, errors.length ? { errors: errors.slice(0, 5) } : 'no page errors');
await browser.close();
