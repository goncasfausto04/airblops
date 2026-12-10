/**
 * Frames through a shuriken throw (holding P.starT at each phase), the idle pose, the draw and a sprint.
 *
 *   node viewmodel/throw.mjs [outdir]
 */
import fs from 'fs';
import { openGame, equip, sleep, outDir } from '../lib/game.mjs';

const out = outDir('throw', process.argv[2]);
fs.mkdirSync(out, { recursive: true });
const { browser, page, errors } = await openGame();
await equip(page, 'shuriken');
await page.screenshot({ path: `${out}/t_00idle.png` });
const hold = (fn, arg) => page.evaluate((src, arg) => {
  clearInterval(window.__hold);
  const f = new Function('A', 'arg', src);
  window.__hold = setInterval(() => f(window.airblops, arg), 2);
}, fn, arg);
for (const t of [0.1, 0.25, 0.35, 0.45, 0.6, 0.8, 0.92]) {
  await hold('A.S.player.starT = A.Config.WEAPONS.shuriken.fireRate * (1 - arg);', t);
  await sleep(600);
  await page.screenshot({ path: `${out}/t_${String(Math.round(t * 100)).padStart(2, '0')}.png` });
}
await hold('A.S.player.starT = 0; A.S.player.drawTimer = A.S.player.drawDur * 0.45;');
await sleep(500); await page.screenshot({ path: `${out}/u_draw.png` });
await hold('A.S.player.sprinting = true;');
await sleep(700); await page.screenshot({ path: `${out}/u_sprint.png` });
await page.evaluate(() => clearInterval(window.__hold));
console.log(`frames in ${out}`, errors.length ? { errors: errors.slice(0, 10) } : '');
await browser.close();
