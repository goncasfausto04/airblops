/**
 * The Mk II look: overhauled guns in a zombies game at night and a free-for-all by day, at the hip, aimed, with a
 * skin, and with a skin and attachments. Pictures only, plus a check that an overhauled gun really gets the look.
 *
 *   AIRBLOPS_URL=http://localhost:5181 node viewmodel/mk2.mjs [ids] [outdir] [quality]     (default m4a1,usp HIGH)
 *
 * Exits 1 when the engraving is missing or on a page error.
 */
import fs from 'node:fs';
import { openGame, outDir, sleep } from '../lib/game.mjs';

const ids = (process.argv[2] || 'm4a1,usp').split(','), out = outDir('mk2', process.argv[3]), quality = process.argv[4] || 'HIGH';
fs.mkdirSync(out, { recursive: true });
const LOOKS = {
  own: { mk2: true }, before: {}, arctic: { skin: 'arctic', mk2: true }, gold: { skin: 'gold', mk2: true },
  parts: { skin: 'desert', sight: 'holo', muzzle: 'suppressor', mag: 'extmag', mk2: true }
};
let bad = 0;
for (const [when, mode, map] of [['night', 'ZM', 'ponte'], ['day', 'FFA', 'ponte']]) {
  const { browser, page, errors } = await openGame({ mode, map, quality });
  await page.evaluate((zm) => {
    const A = window.airblops;
    A.Player.setGod(true);
    if (zm) { A.S.admin.freeze = true; A.Horde.reset(); }
  }, mode === 'ZM');
  await sleep(mode === 'ZM' ? 5000 : 500);   // (the round banner goes)
  for (const id of ids) {
    if (mode === 'ZM') {   // the real way in: an overhauled gun in the slot
      await page.evaluate((id) => window.airblops.Player.adminGive(id, true), id);
      await sleep(900);
      const seen = await page.evaluate(() => { let n = 0; window.airblops.S.three.vmScene.traverse((o) => { if (o.material?.userData?.skin?.mk2) n++; }); return n; });
      if (!seen) bad++;
      console.log(`${seen ? 'ok  ' : 'FAIL'} ${id} overhauled: ${seen} engraved meshes`);
    }
    for (const [name, look] of Object.entries(LOOKS)) {
      await page.evaluate(({ id, look }) => {
        const A = window.airblops, P = A.S.player;
        P.slots[1] = { id, mag: 9, size: 9, reserve: 90, up: !!look.mk2, look };
        P.activeSlot = 2; A.Player.switchSlot(1); P.drawTimer = 0;
        P.yaw = Math.PI / 2 + 0.6; P.pitch = 0.1;
      }, { id, look });
      await sleep(900);
      await page.screenshot({ path: `${out}/${when}-${id}-${name}-hip.png` });
      if (name === 'own') { await sleep(1200); await page.screenshot({ path: `${out}/${when}-${id}-own-later.png` }); }
      await page.evaluate(() => window.airblops.Player.setAds(true));
      await sleep(700);
      await page.screenshot({ path: `${out}/${when}-${id}-${name}-ads.png` });
      await page.evaluate(() => window.airblops.Player.setAds(false));
      await sleep(300);
    }
  }
  if (errors.length) { bad++; console.log(when, errors.slice(0, 5)); }
  await browser.close();
}
console.log(`pictures in ${out}`);
process.exit(bad ? 1 : 0);
