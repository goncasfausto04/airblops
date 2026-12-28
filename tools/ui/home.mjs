/**
 * Pictures of the menu's own room (maps/hangar) and the screens over it: start, modes and the class
 * screen, the start screen without its panels, and what a frame of it costs.
 *
 *   node ui/home.mjs [outdir] [width] [height] [quality]     defaults: tools/out/home 1280 720 HIGH
 *
 * Exits 1 on a page error, a missing mode picture or a map's name beside the logo before one is chosen.
 */
import { openGame, sleep, outDir } from '../lib/game.mjs';
import fs from 'node:fs';

const [dirArg, w = 1280, h = 720, quality = 'HIGH'] = process.argv.slice(2);
const dir = outDir('home', dirArg);
fs.mkdirSync(dir, { recursive: true });
const { browser, page, errors } = await openGame({ start: false, width: +w, height: +h });
const shot = (name) => page.screenshot({ path: `${dir}/${name}.png` });
const state = () => page.evaluate(() => {
  const A = window.airblops;
  return { map: A.World.mapId(), brand: document.getElementById('brand-map').textContent };
});
await page.evaluate((q) => document.querySelector(`#set-quality [data-v="${q}"]`).click(), quality);
await sleep(4000);
await shot('start');
const start = await state();
await page.evaluate(() => { document.getElementById('lobby').style.opacity = 0; });
await sleep(400); await shot('room');
const cost = await page.evaluate(async () => {
  const { renderer, scene, camera } = window.airblops.S.three, info = renderer.info;
  info.autoReset = false; info.reset(); renderer.render(scene, camera);
  const out = { calls: info.render.calls, triangles: info.render.triangles };
  info.autoReset = true;
  return out;
});
await page.evaluate(() => { document.getElementById('lobby').style.opacity = 1; });
await page.click('#play-sp');
// (the pictures come one by one, as the menu gets their maps ready)
const since = Date.now();
await page.waitForFunction(() => ['mode-mp', 'mode-zm', 'mode-ar'].every((id) => document.getElementById(id).querySelector('.mt-art').style.backgroundImage), { timeout: 30000 }).catch(() => {});
const waited = Date.now() - since;
await sleep(1500); await shot('modes');
const tiles = await page.evaluate(() => ['mode-mp', 'mode-zm', 'mode-ar'].map((id) => !!document.getElementById(id).querySelector('.mt-art').style.backgroundImage));
await page.click('#mode-mp');
// (a map the menu hasn't got ready yet comes behind the loading screen)
await page.waitForFunction(() => document.getElementById('brand-map').textContent, { timeout: 20000 }).catch(() => {});
await sleep(2500); await shot('class');
const chosen = await state();
await browser.close();
console.log(JSON.stringify({ start, chosen, tiles, waited, cost, errors }));
if (errors.length || tiles.includes(false) || start.brand || !chosen.brand) process.exit(1);
