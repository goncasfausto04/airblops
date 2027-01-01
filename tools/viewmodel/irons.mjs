/**
 * Every gun's iron sights: at the hip, aimed, and a close crop of the aimed view round the screen's
 * centre (where the shots go) with a thin red cross on it, to judge the sight picture: the front
 * post's tip should sit on the cross, centred in the rear aperture or notch. The AWP is shown with
 * its iron sights attachment (the others with their own irons).
 *
 *   node viewmodel/irons.mjs [ids] [outdir]      e.g. node viewmodel/irons.mjs m4a1,awp
 *   SIGHT=holo node viewmodel/irons.mjs m4a1     an optic instead (reddot, holo, acog), on each gun that takes it
 *
 * Writes <id>_hip.png, <id>_ads.png and <id>_crop.png (the crop needs ImageMagick's `magick`).
 * Exits 1 on page errors.
 */
import { execFileSync } from 'child_process';
import fs from 'fs';
import { openGame, equip, sleep, outDir } from '../lib/game.mjs';

const GUNS = ['m4a1', 'aug', 'g3', 'scar', 'mp5k', 'ump45', 'bizon', 'm249', 'negev', 'awp', 'kar98k', 'm870', 'spas12', 'deagle', 'usp', 'glock', 'fiveseven'];
const out = outDir('irons', process.argv[3]);
fs.mkdirSync(out, { recursive: true });
const ids = process.argv[2] ? process.argv[2].split(',') : GUNS;
// the AWP's and the Kar98k's irons are an attachment (free-for-all only; everything is open offline, whose player is '')
const sight = process.env.SIGHT || 'iron', on = Object.fromEntries((sight === 'iron' ? ['awp', 'kar98k'] : ids).map((id) => [id, { sight }]));
const { browser, page, errors } = await openGame({ storage: { 'airblops.attachments': { '': on } } });
const W = 1280, H = 720;
for (const id of ids) {
  // (equip() sets the slot by hand; adminGive() builds the gun as a class would, with its attachments)
  await equip(page, id, 200);
  await page.evaluate((id) => window.airblops.Player.adminGive(id), id);
  await sleep(1200);
  await page.screenshot({ path: `${out}/${id}_hip.png` });
  await page.evaluate(() => window.airblops.Player.setAds(true));
  await sleep(900);
  await page.screenshot({ path: `${out}/${id}_ads.png` });
  await page.evaluate(() => window.airblops.Player.setAds(false));
  await sleep(300);
  try {
    // 320×200 round the centre, doubled, with a one-pixel red cross through the centre
    execFileSync('magick', [`${out}/${id}_ads.png`, '-crop', `320x200+${W / 2 - 160}+${H / 2 - 100}`, '+repage', '-scale', '200%',
      '-fill', 'none', '-stroke', 'red', '-strokewidth', '1', '-draw', 'line 320,170 320,230', '-draw', 'line 290,200 350,200',
      '-gravity', 'NorthWest', '-stroke', 'none', '-fill', 'yellow', '-pointsize', '18', '-annotate', '+6+4', id, `${out}/${id}_crop.png`]);
  } catch { /* no ImageMagick: the full pictures are still there */ }
}
console.log(`pictures in ${out}`, errors.length ? { errors: errors.slice(0, 10) } : '');
await browser.close();
process.exit(errors.length ? 1 : 0);
