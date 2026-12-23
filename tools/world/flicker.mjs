/**
 * Flickering surfaces (z-fighting) on a map, on the guns in first person, or on the people: see lib/flicker.mjs for
 * how they are found. The map is looked at from all over its play area, standing, crouched and upstairs, every way.
 *
 *   node world/flicker.mjs ponte|aeroporto|escritorio|hangar [json file to write]
 *   node world/flicker.mjs guns [json]        every gun, at the hip, aimed and through its reloads
 *   node world/flicker.mjs attachments [json] every gun with each sight, muzzle, magazine and grip that fits it
 *   node world/flicker.mjs soldiers|zombies [json]   seven soldiers with their guns, or one zombie of each kind, from
 *                                             1 to 25 m and all round
 *   MOOD=night, STEP=5 (metres between standing places), MIN_FLIP=10 (what counts as seen), LINES=40 (pairs printed)
 *
 * Exits 1 when a pair flickers by MIN_FLIP or more (0 to 255) over at least 25 pixels of the views together.
 */
import fs from 'node:fs';
import { installFlicker, printFlicker } from '../lib/flicker.mjs';
import { openGame, sleep, weaponIds } from '../lib/game.mjs';
import { ATTACHMENTS, SLOTS, choices } from '../../shared/attachments.js';

const [what = 'ponte', out] = process.argv.slice(2);
const MIN_FLIP = +(process.env.MIN_FLIP || 10), LINES = +(process.env.LINES || 40);
const guns = ['guns', 'attachments'].includes(what), people = ['soldiers', 'zombies'].includes(what);
const { browser, page, errors, threeUrl } = await openGame({
  map: guns || people || what === 'hangar' ? 'ponte' : what, mode: what === 'zombies' ? 'ZM' : 'FFA', players: what === 'soldiers' ? 8 : 1, trace: true, start: what !== 'hangar'
});
if (what === 'zombies') await sleep(2500);
await page.evaluate(({ mood, keep }) => {
  const A = window.airblops;
  A.S.player.god = true; A.S.player.noclip = true; if (!keep) A.Bots.clear?.();
  if (mood) { A.World.setMood(mood); A.World.finishLight(); }
}, { mood: process.env.MOOD || null, keep: people });
await installFlicker(page, threeUrl);
/** Stop the frame loop: from now on only the views asked for are drawn. */
const freeze = async () => { await page.evaluate(() => { window.requestAnimationFrame = () => 0; }); await sleep(100); };
/** Look from a list of places, a few at a time. */
const lookAll = async (views) => { for (let i = 0; i < views.length; i += 60) await page.evaluate((list) => { list.forEach((v) => window.__flicker.look(v)); }, views.slice(i, i + 60)); };

if (guns) {
  for (const id of await weaponIds(page)) {
    // its own parts through every pose, or each part that fits it in turn
    const looks = what === 'guns' ? [null] : SLOTS.flatMap((slot) => choices(id, slot).filter((c) => c && (ATTACHMENTS[c] || slot === 'sight')).map((c) => ({ [slot]: c })));
    for (const look of looks) for (const pose of look ? ['hip', 'aim'] : ['hip', 'aim', 'reload']) {
      await page.evaluate(({ id, pose, look }) => {
        const A = window.airblops, P = A.S.player, W = A.Config.WEAPONS[id];
        P.slots[1] = { id, mag: pose === 'reload' ? 1 : W.magSize, ...(look ? { look } : {}) }; P.activeSlot = 2; A.Player.switchSlot(1); P.drawTimer = 0;
      }, { id, pose, look });
      await sleep(look ? 200 : 350);
      await page.evaluate(async ({ id, pose, look }) => {
        const A = window.airblops, { vmScene, vmCamera } = A.S.three, P = A.S.player;
        if (pose === 'reload') A.Player.reload?.();
        for (let i = 0; i < (pose === 'reload' ? 24 : look ? 1 : 3); i++) {
          if (pose === 'aim') P.ads = P.adsT = 1;
          await new Promise((r) => setTimeout(r, pose === 'reload' ? 120 : 40));
          vmScene.updateMatrixWorld(); vmCamera.updateMatrixWorld();
          window.__flicker.look({ scene: vmScene, camera: vmCamera, name: `${id} ${look ? JSON.stringify(look) : ''} ${pose} ${i}`, jitter: 0.1 });
        }
      }, { id, pose, look });
    }
  }
} else if (people) {
  if (what === 'zombies') await page.evaluate(() => {   // one of each kind in the open (as in match/kinds.mjs)
    const A = window.airblops, P = A.S.player, one = [];
    A.S.admin.freeze = true; A.Horde.reset();
    for (let i = 0; i < 400 && one.filter(Boolean).length < 4; i++) {
      const z = A.Horde.spawn(15, []);
      if (!one[z.tier]) one[z.tier] = z; else A.Horde.list.splice(A.Horde.list.indexOf(z), 1);
    }
    one.forEach((z, i) => { z.pos.set(P.pos.x - 6 + i * 3, 0, P.pos.z); Object.assign(z, { state: 'chase', dead: false }); Object.assign(z.anim, { yOff: 0, fall: 0, climb: false, attack: -1, speed: z.speed, phase: 1.1 }); });
  });
  await sleep(1500); await freeze();
  const at = await page.evaluate((zm) => { const A = window.airblops; return (zm ? A.Horde.list : A.Bots.list).filter((o) => !o.dead).map((o) => o.pos.toArray()); }, what === 'zombies');
  await lookAll(at.flatMap(([x, y, z]) => [1.1, 3, 9, 25].flatMap((d) => Array.from({ length: 10 }, (_, k) => {
    const a = k * Math.PI / 5 + d, h = k % 3 === 2 ? 2.3 : 1.5;
    return { pos: [x + Math.sin(a) * d, y + h, z + Math.cos(a) * d], look: [x, y + (k % 2 ? 1.35 : 0.8), z], fov: d > 5 ? 12 : 60 };   // (far ones zoomed in, so they fill some of the picture)
  }))));
  console.log(`${what}: ${at.length} of them`);
} else {
  const places = await page.evaluate((step) => {
    const W = window.airblops.World, b = W.bounds, list = [];
    for (let x = b.minX + step / 2; x < b.maxX; x += step) for (let z = b.minZ + step / 2; z < b.maxZ; z += step) if (W.navFree(x, z)) list.push([x, (list.length % 4 === 3 ? 1.1 : 1.7), z]);
    const up = new Set();
    W.routes.forEach((r) => r.pts.forEach(([x, y, z]) => { const k = `${Math.round(x / 2)},${Math.round(y)},${Math.round(z / 2)}`; if (y > 1 && !up.has(k)) { up.add(k); list.push([x, y + 1.7, z]); } }));
    return list;
  }, +(process.env.STEP || 5));
  await freeze();
  const t = Date.now(), views = places.flatMap((pos, i) => Array.from({ length: 6 }, (_, k) => ({ pos, yaw: k * Math.PI / 3 + (i % 3) * 0.35, pitch: [-0.06, -0.06, 0.12, -0.06, -0.5, -0.06][(k + i) % 6] })));
  await lookAll(views);
  console.log(`${what}: ${views.length} views from ${places.length} places in ${((Date.now() - t) / 1000).toFixed(0)} s`);
}

const list = await page.evaluate(() => window.__flicker.report());
if (out) fs.writeFileSync(out, JSON.stringify(list, null, 1));
const bad = list.filter((f) => f.flip >= MIN_FLIP && f.px >= 25);
console.log(`${list.length} pairs too close to tell apart, ${bad.length} of them seen to flicker`);
printFlicker(bad, LINES);
console.log(errors.length ? { errors: errors.slice(0, 5) } : 'no page errors');
await browser.close();
process.exit(bad.length || errors.length ? 1 : 0);
