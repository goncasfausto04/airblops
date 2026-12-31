/**
 * The Mk II look: overhauled guns in a zombies game at night and a free-for-all by day, at the hip, aimed, with a
 * skin, and with a skin and attachments; and strips of each being drawn (the light runs along the engraving) and
 * fired (the violet flash). Pictures only, plus checks that an overhauled gun really gets the look and the flash.
 *
 *   AIRBLOPS_URL=http://localhost:5181 node viewmodel/mk2.mjs [ids] [outdir] [quality]     (default every gun, HIGH)
 *   LOOKS=own,parts   only those looks
 *
 * Exits 1 when the engraving or the violet flash is missing or on a page error.
 */
import fs from 'node:fs';
import { openGame, outDir, sleep } from '../lib/game.mjs';

const ids = (process.argv[2] || 'm4a1,aug,g3,scar,mp5k,ump45,bizon,m249,negev,awp,kar98k,m870,spas12,deagle,usp,glock,fiveseven,zephyr').split(','), out = outDir('mk2', process.argv[3]), quality = process.argv[4] || 'HIGH';
fs.mkdirSync(out, { recursive: true });
const LOOKS = {
  own: { mk2: true }, before: {}, arctic: { skin: 'arctic', mk2: true }, gold: { skin: 'gold', mk2: true },
  parts: { skin: 'desert', sight: 'holo', muzzle: 'suppressor', mag: 'extmag', mk2: true }
};
const only = process.env.LOOKS?.split(',');
let bad = 0;
/** The gun drawn, then fired, as the player sees it: frames taken inside the game's own loop. */
const strips = (page, id) => page.evaluate(async (id) => {
  const A = window.airblops, P = A.S.player, canvas = A.S.three.renderer.domElement, real = window.requestAnimationFrame, frames = [];
  const grab = (n) => { const c = document.createElement('canvas'); c.width = 640; c.height = 360; c.getContext('2d').drawImage(canvas, 0, 0, 640, 360); frames.push([n, c.toDataURL('image/jpeg', 0.9)]); };
  let each = null;
  window.requestAnimationFrame = (cb) => real.call(window, (t) => { cb(t); each?.(); });
  const slot = P.activeSlot;
  P.activeSlot = 3 - slot; A.Player.switchSlot(slot);
  const t0 = performance.now(), want = [0.2, 0.3, 0.38, 0.46, 0.54, 0.62, 0.9];
  await new Promise((done) => { each = () => { const u = (performance.now() - t0) / 1000; if (u >= want[0]) grab(`draw-${id}-${want.shift()}`); if (!want.length || u > 4) { each = null; done(); } }; });
  let violet = false;
  const lit = () => { let f = null; A.S.three.vmScene.traverse((o) => { if (o.name === 'flash' && o.visible) f = o; }); return f; };
  const blue = (img) => { const [r, , b] = img.getContext('2d').getImageData(img.width * 0.68, img.height / 2, 1, 1).data; return b > r; };
  await new Promise((done) => {
    const end = performance.now() + 1500; let n = 0;
    each = () => { const f = lit(); if (f) { violet = blue(f.children[0].material.map.image); grab(`fire-${id}`); n = 1; } if (n || performance.now() > end) { each = null; done(); } };
    A.Player.setFiring(true);
  });
  A.Player.setFiring(false);
  window.requestAnimationFrame = real;
  return { frames, violet };
}, id);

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
      const { frames, violet } = await strips(page, id);
      if (!violet && id !== 'zephyr') { bad++; console.log(`FAIL ${id}: no violet flash`); }
      frames.forEach(([n, url]) => fs.writeFileSync(`${out}/${n}.jpg`, Buffer.from(url.split(',')[1], 'base64')));
    }
    for (const [name, look] of Object.entries(LOOKS).filter(([n]) => !only || only.includes(n))) {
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
