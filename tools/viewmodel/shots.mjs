/**
 * In-game screenshots of weapons at the hip and aiming down the sights.
 *
 *   node viewmodel/shots.mjs [ids|all] [outdir]      e.g. node viewmodel/shots.mjs m4a1,usps
 */
import fs from 'fs';
import { openGame, equip, sleep, weaponIds, outDir } from '../lib/game.mjs';

const out = outDir('shots', process.argv[3]);
fs.mkdirSync(out, { recursive: true });
const { browser, page, errors } = await openGame();
const ids = !process.argv[2] || process.argv[2] === 'all' ? await weaponIds(page) : process.argv[2].split(',');
for (const id of ids) {
  await equip(page, id);
  await page.screenshot({ path: `${out}/${id}_hip.png` });
  const aims = await page.evaluate(() => { window.airblops.Player.setAds(true); return window.airblops.S.player.ads; });
  if (aims) {
    await sleep(700);
    await page.screenshot({ path: `${out}/${id}_ads.png` });
    await page.evaluate(() => window.airblops.Player.setAds(false));
    await sleep(300);
  }
}
console.log(`${ids.join(', ')} in ${out}`, errors.length ? { errors: errors.slice(0, 10) } : '');
await browser.close();
