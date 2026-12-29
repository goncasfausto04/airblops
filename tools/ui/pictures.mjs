/**
 * Takes the menu's pictures in the game itself (the mode tiles' and the loading screen's; client/src/app/photos.js says
 * from where) and saves them as WebP files.
 *
 *   node ui/pictures.mjs [--save] [--try file.json] [name ...]     no names: all of them
 *
 * They go to tools/out/pictures to be looked at; with --save, to client/src/assets/pictures, where the game takes them
 * from. --try changes or adds shots for one run: { "ponte": { "cam": [x, y, z], "look": [x, y, z] }, ... }, each
 * name's fields over its own. Exits 1 on a page error or a picture that couldn't be taken.
 */
import fs from 'node:fs';
import { openGame, outDir } from '../lib/game.mjs';

const args = process.argv.slice(2), save = args.includes('--save'), at = args.indexOf('--try');
const tries = at < 0 ? {} : JSON.parse(fs.readFileSync(args[at + 1], 'utf8'));
const wanted = args.filter((a, i) => a !== '--save' && (at < 0 || (i !== at && i !== at + 1)));
const dir = save ? new URL('../../client/src/assets/pictures', import.meta.url).pathname : outDir('pictures');
fs.mkdirSync(dir, { recursive: true });
// (larger than the largest picture: they are drawn in a corner of the game's own view)
const { browser, page, errors } = await openGame({ start: false, width: 1920, height: 1080 });
await page.evaluate(() => document.querySelector('#set-quality [data-v="HIGH"]').click());
await page.waitForFunction(() => window.__photos, { timeout: 20000 });
const names = wanted.length ? wanted : [...new Set([...await page.evaluate(() => Object.keys(window.__photos.SHOTS)), ...Object.keys(tries)])];
let failed = 0;
const files = [];   // (written at the end: a new file in the game's folder reloads the page)
for (const name of names) {
  const url = await page.evaluate((n, change) => window.__photos.take(n, change), name, tries[name] || {});
  const [type, data] = url.split(',');
  if (!type.includes('webp') || data.length < 4000) { failed++; console.log(`${name}: no picture (${type})`); continue; }
  const file = Buffer.from(data, 'base64');
  files.push([name, file]);
  console.log(`${name}: ${Math.round(file.length / 1024)} KB`);
}
await browser.close();
files.forEach(([name, file]) => fs.writeFileSync(`${dir}/${name}.webp`, file));
console.log(`in ${dir}`, errors.length ? { errors: errors.slice(0, 5) } : 'no page errors');
if (failed || errors.length) process.exit(1);
