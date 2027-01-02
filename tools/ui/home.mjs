/**
 * Pictures of the menu's own room (maps/hangar) and the screens over it: the play screen, the same without its panels, the
 * loadout screen, and what a frame of it costs. Also that the buttons' click is heard whole (the Armoury's first press too, which
 * builds a gun), and that a window resized while the game loads gets a picture of its size.
 *
 *   node ui/home.mjs [outdir] [width] [height] [quality]     defaults: tools/out/home 1280 720 HIGH
 *
 * Exits 1 on a page error, a missing mode picture, a name that isn't over the squad, a gun without its picture, a loadout
 * screen that leaves the room, a silent button, or a picture of the wrong size.
 */
import { loaded, openGame, sleep, outDir } from '../lib/game.mjs';
import fs from 'node:fs';

const [dirArg, w = 1280, h = 720, quality = 'HIGH'] = process.argv.slice(2);
const dir = outDir('home', dirArg);
fs.mkdirSync(dir, { recursive: true });
const { browser, page, errors } = await openGame({ start: false, width: +w, height: +h, storage: { airblops_settings_v3: { music: false } } });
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

// The click of each button, as it leaves the game: [its loudest sample, its energy]
await page.click('#btn-back'); await sleep(500);
await page.evaluate(async () => {
  const { ctx, out } = window.airblops.Sfx.bus();
  const code = `registerProcessor('level', class extends AudioWorkletProcessor { process([[c]]) { if (c) { let p = 0, e = 0; for (const v of c) { p = Math.max(p, Math.abs(v)); e += v * v; } if (p > 1e-5) this.port.postMessage([p, e]); } return true; } });`;
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
  const node = new AudioWorkletNode(ctx, 'level'), mute = ctx.createGain(); mute.gain.value = 0;
  out.connect(node); node.connect(mute); mute.connect(ctx.destination);
  window.__level = [0, 0];
  node.port.onmessage = ({ data: [p, e] }) => { window.__level = [Math.max(window.__level[0], p), window.__level[1] + e]; };
});
const clicks = {};
for (const id of ['play-armoury', 'btn-back', 'btn-settings', 'btn-settings-close', 'btn-keys', 'btn-keys-close', 'btn-patch-notes', 'btn-patch-notes-close']) {
  await page.evaluate(() => { window.__level = [0, 0]; });
  await page.click(`#${id}`); await sleep(900);
  clicks[id] = await page.evaluate(() => window.__level.map((v) => +v.toFixed(3)));
}
const full = Math.max(...Object.values(clicks).map(([, e]) => e));
const silent = Object.keys(clicks).filter((id) => clicks[id][0] < 0.05 || clicks[id][1] < full * 0.7);

// The window resized behind the opening screen
await page.setViewport({ width: 900, height: 600 });
await page.reload({ waitUntil: 'load' });
await page.waitForFunction(() => document.getElementById('view').style.width === '900px', { timeout: 30000, polling: 10 });
const early = await page.evaluate(() => !document.getElementById('boot').hidden);
await page.setViewport({ width: +w, height: +h });
await loaded(page); await sleep(500);
const size = await page.evaluate(() => { const c = document.getElementById('view'); return [c.style.width, c.style.height, innerWidth, innerHeight]; });
const fits = early && size[0] === `${size[2]}px` && size[1] === `${size[3]}px`;
await browser.close();
console.log(JSON.stringify({ start, loadouts, tiles, guns, cost, clicks, silent, size, fits, errors }));
if (errors.length || tiles.includes(false) || !guns.length || guns.includes(false) || !start.name || start.at[0] < w * 0.5 || start.at[0] > w || loadouts.map !== start.map || silent.length || !fits) process.exit(1);
