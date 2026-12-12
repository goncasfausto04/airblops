/**
 * The same views of two builds of the game, for before-and-after pictures: each weapon at the hip and
 * aiming, from one fixed spot and direction, so the light is the same in both.
 *
 *   node viewmodel/compare.mjs <before url> <after url> [ids] [quality] [outdir]
 *
 * Serve the old version from a git worktree on another port. Writes <id>_<hip|ads>_<before|after>.png;
 * exits 1 on a page error.
 */
import fs from 'fs';
import { outDir } from '../lib/game.mjs';

const [, , before, after, list = 'm4a1,usps', quality = 'HIGH', dir] = process.argv;
const out = outDir('compare', dir);
fs.mkdirSync(out, { recursive: true });
let failed = false;
for (const [name, url] of [['before', before], ['after', after]]) {
  process.env.AIRBLOPS_URL = url;
  const { openGame, equip, sleep } = await import(`../lib/game.mjs?${name}`);   // (it reads the address once)
  const { browser, page, errors } = await openGame({ quality });
  for (const id of list.split(',')) {
    await equip(page, id, 100);
    await page.evaluate(() => { const P = window.airblops.S.player; P.pos.set(9, 0.05, 0); P.vel.set(0, 0, 0); P.yaw = 3.6; P.pitch = 0.02; });
    await sleep(1200);
    await page.screenshot({ path: `${out}/${id}_hip_${name}.png` });
    if (await page.evaluate(() => { window.airblops.Player.setAds(true); return window.airblops.S.player.ads; })) {
      await sleep(700);
      await page.screenshot({ path: `${out}/${id}_ads_${name}.png` });
      await page.evaluate(() => window.airblops.Player.setAds(false));
    }
  }
  if (errors.length) { failed = true; console.log(name, errors.slice(0, 6)); }
  await browser.close();
}
console.log(`${list} in ${out}`);
process.exit(failed ? 1 : 0);
