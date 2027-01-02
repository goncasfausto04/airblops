/**
 * Pictures of the menu's own room (maps/hangar) and the screens over it: the play screen, the same without its panels, the
 * loadout screen, and what a frame of it costs.
 *
 *   node ui/home.mjs [outdir] [width] [height] [quality]     defaults: tools/out/home 1280 720 HIGH
 *
 * Exits 1 on a page error, a missing mode picture, a name that isn't over the squad, a gun without its picture, or a loadout
 * screen that leaves the room.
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
  const plate = document.getElementById('nameplate').getBoundingClientRect();
  return { map: A.World.mapId(), name: document.getElementById('nameplate').textContent, at: [Math.round(plate.left), Math.round(plate.top)] };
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
const tiles = await page.evaluate(() => ['mode-mp', 'mode-zm', 'mode-ar', 'mode-gg'].map((id) => !!document.getElementById(id).querySelector('.mt-art').style.backgroundImage));
await page.click('#mode-mp');
await sleep(4000); await shot('loadouts');
const loadouts = await state();
const guns = await page.evaluate(() => [...document.querySelectorAll('#scr-mp img.gun-pic')].map((i) => i.naturalWidth > 0));
await browser.close();
console.log(JSON.stringify({ start, loadouts, tiles, guns, cost, errors }));
if (errors.length || tiles.includes(false) || !guns.length || guns.includes(false) || !start.name || start.at[0] < w * 0.5 || start.at[0] > w || loadouts.map !== start.map) process.exit(1);
