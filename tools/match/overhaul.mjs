/**
 * Pictures of the overhaul machine in a zombies game at night: up close, from the side, from across the room,
 * and a strip of frames of it working on a gun, bought with the use key. Checks the price, the time it takes,
 * that the gun comes back Mk II, that the player can walk up to it, and that none of its surfaces flicker.
 *
 *   AIRBLOPS_URL=http://localhost:5181 node match/overhaul.mjs [map] [quality] [gun] [outdir]
 *
 * Defaults: ponte HIGH m4a1, tools/out/overhaul. Exits 1 on a failure or page error.
 */
import fs from 'node:fs';
import { installFlicker, printFlicker } from '../lib/flicker.mjs';
import { equip, openGame, outDir, sleep } from '../lib/game.mjs';
import { ZM } from '../../client/src/zombies/rules.js';

const [map = 'ponte', quality = 'HIGH', gun = 'm4a1', dirArg] = process.argv.slice(2);
const dir = outDir('overhaul', dirArg);
fs.mkdirSync(dir, { recursive: true });
const { browser, page, errors, threeUrl } = await openGame({ mode: 'ZM', map, quality });
const spot = await page.evaluate(async (map) => (await import('/src/zombies/places/index.js')).placesFor(map).bench, map);
let bad = 0;
const check = (ok, text) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); };
const shot = (s) => page.screenshot({ path: `${dir}/${map}-${quality.toLowerCase()}-${gun}-${s}.png` });

await page.evaluate(() => {
  const A = window.airblops;
  A.S.admin.freeze = true; A.Horde.reset(); A.Player.setGod(true);
  A.Zombies.admin.points(50000);
});
/** Stand `ahead` metres in front of the machine and `side` metres beside it, looking at it at height `at`. */
const stand = (ahead, side, at, fly = false) => page.evaluate(({ spot, ahead, side, at, fly }) => {
  const A = window.airblops, P = A.S.player, f = [-Math.sin(spot.ry), -Math.cos(spot.ry)];
  const x = spot.x + f[0] * ahead - f[1] * side, z = spot.z + f[1] * ahead + f[0] * side;
  P.noclip = fly;
  P.pos.set(x, spot.y + 0.02, z); P.smoothY = P.pos.y; P.vel.set(0, 0, 0);
  P.yaw = Math.atan2(-(spot.x - x), -(spot.z - z));
  P.pitch = Math.atan2(spot.y + at - (P.pos.y + A.Config.PHYS.eyeStand), Math.hypot(spot.x - x, spot.z - z));
  A.S.three.vmScene.visible = false;
}, { spot, ahead, side, at, fly });

await equip(page, gun);
const views = [['close', 1.75, 0, 1.0], ['side', 1.5, Number(process.env.SIDE || 1), 1.0], ['far', Number(process.env.FAR || 6), Number(process.env.FARSIDE || 0), 1.2]];
for (const [n, ahead, side, at] of views) {
  await stand(ahead, side, at, true);
  await sleep(n === 'close' ? 5000 : 700);   // (the round banner goes)
  await shot(n);
}

// Walk up to it from 2.5 m, as a player does
await stand(2.5, 0, 1.1);
await page.keyboard.down('w'); await sleep(1500); await page.keyboard.up('w');
const gap = await page.evaluate((s) => { const p = window.airblops.S.player.pos; return Math.hypot(p.x - s.x, p.z - s.z); }, spot);
check(gap < 0.95, `walked up to ${gap.toFixed(2)} m from its middle`);
await stand(1.3, 0, 1.1);
await sleep(500);
const state = () => page.evaluate(() => { const P = window.airblops.S.player; return { points: P.score, slots: Object.values(P.slots).filter(Boolean).map((s) => `${s.id}${s.up ? '+' : ''}`), prompt: document.getElementById('zm-prompt-text').textContent }; });
const before = await state();
check(before.prompt.includes('Overhaul the'), `the prompt: ${before.prompt}`);
// Frames of it at work, on the game's own clock (the page's screenshots take longer than its beats)
const prompt = () => page.evaluate(() => document.getElementById('zm-prompt-text').textContent);
await page.evaluate(() => {
  const A = window.airblops, real = window.requestAnimationFrame.bind(window);
  window.__shots = []; window.__t0 = 0;
  const canvas = A.S.three.renderer.domElement, want = [0.05, 0.2, 0.32, 0.7, 1.09, 1.85, 2.6, 2.95, 3.25, 3.9];
  window.requestAnimationFrame = (cb) => real((t) => {
    cb(t);
    const u = (performance.now() - window.__t0) / 1000;
    if (window.__t0 && want.length && u >= want[0]) { want.shift(); const c = document.createElement('canvas'); c.width = 640; c.height = 360; c.getContext('2d').drawImage(canvas, 0, 0, 640, 360); window.__shots.push([u, c.toDataURL('image/jpeg', 0.9)]); }
  });
});
await sleep(100);
await page.evaluate(() => { window.__t0 = performance.now(); window.airblops.Zombies.interact(); });
await sleep(1500);
check((await prompt()).includes('Overhauling'), 'it works on the gun');
check(!(await state()).slots.includes(gun), 'the player has handed it over');
await page.waitForFunction(() => /Take/i.test(document.getElementById('zm-prompt-text').textContent), { timeout: 8000 }).catch(() => {});
const took = await page.evaluate(() => (performance.now() - window.__t0) / 1000);
check(took > ZM.upgradeTime - 0.1 && took < ZM.upgradeTime + 0.6, `ready after ${took.toFixed(2)} s: ${await prompt()}`);
await sleep(1200);
await shot('ready');
const frames = await page.evaluate(() => window.__shots);
frames.forEach(([, url], i) => fs.writeFileSync(`${dir}/${map}-${quality.toLowerCase()}-${gun}-work${i}.jpg`, Buffer.from(url.split(',')[1], 'base64')));
console.log(`     frames at ${frames.map(([u]) => u.toFixed(2)).join(" ")} s`);
await page.evaluate(() => window.airblops.Zombies.interact());
await sleep(200);
const after = await state();
check(before.points - after.points === ZM.upgradePrice, `it cost ${before.points - after.points}`);
check(after.slots.includes(`${gun}+`), `the gun is back, Mk II: ${after.slots}`);
// Its layered signs, from all round the front (last: it stops the frame loop)
await installFlicker(page, threeUrl);
await page.evaluate(() => { window.requestAnimationFrame = () => 0; }); await sleep(100);
await page.evaluate((spot) => {
  for (const d of [1.2, 2.5, 5, 9]) for (let k = -4; k <= 4; k++) {
    const a = spot.ry + k * 0.33, look = [spot.x, spot.y + 1.1, spot.z];
    window.__flicker.look({ pos: [spot.x - Math.sin(a) * d, spot.y + 1.6, spot.z - Math.cos(a) * d], look, fov: d > 4 ? 20 : 70 });
  }
}, spot);
const seen = (await page.evaluate(() => window.__flicker.report())).filter((f) => f.flip >= 10 && f.px >= 25 && Math.hypot(f.at[0] - spot.x, f.at[2] - spot.z) < 1);
check(!seen.length, `${seen.length} pairs of surfaces flicker round it`);
printFlicker(seen, 6);
check(!errors.length, `no page errors ${errors.slice(0, 3).join(' | ')}`);
await browser.close();
process.exit(bad ? 1 : 0);
