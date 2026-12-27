/**
 * Pictures of a perk machine in a zombies game at night: up close, from across the room, from the side and
 * while it hands the perk over, bought with the use key. Checks the price, the effect, and that none of its
 * surfaces flicker (lib/flicker.mjs) from 1 to 9 m, all round its front.
 *
 *   AIRBLOPS_URL=http://localhost:5181 node match/perks.mjs [map] [quality] [perk] [outdir]
 *
 * Defaults: ponte HIGH armour, tools/out/perks. Exits 1 on a failure or page error.
 */
import fs from 'node:fs';
import { installFlicker, printFlicker } from '../lib/flicker.mjs';
import { openGame, outDir, sleep } from '../lib/game.mjs';
import { PERKS } from '../../client/src/zombies/rules.js';

const [map = 'ponte', quality = 'HIGH', perk = 'armour', dirArg] = process.argv.slice(2);
const dir = outDir('perks', dirArg);
fs.mkdirSync(dir, { recursive: true });
const { browser, page, errors, threeUrl } = await openGame({ mode: 'ZM', map, quality });
const spot = await page.evaluate(async (map, perk) => (await import('/src/zombies/places/index.js')).placesFor(map).perkSpots.find((p) => p.id === perk), map, perk);
let bad = 0;
const check = (ok, text) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); };
const name = (s) => `${dir}/${map}-${quality.toLowerCase()}-${perk}-${s}.png`;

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

const shots = [['close', 1.75, 0, 1.0], ['side', 1.6, 1.1, 1.0], ['far', Number(process.env.FAR || 7), Number(process.env.SIDE || 1), 1.2]];
for (const [n, ahead, side, at] of shots) {
  await stand(ahead, side, at, true);
  await sleep(n === 'close' ? 5000 : 700);   // (the round banner goes)
  await page.screenshot({ path: name(n) });
}

await stand(1.2, 0, 0.75);
await sleep(500);
const before = await page.evaluate(() => ({ points: window.airblops.S.player.score, hp: window.airblops.S.player.maxHp, prompt: document.getElementById('zm-prompt-text').textContent }));
check(before.prompt.includes(PERKS[perk].name), `the prompt: ${before.prompt}`);
await page.evaluate(() => window.airblops.Zombies.interact());
await sleep(100);
await page.screenshot({ path: name('work') });
await sleep(1300);
await page.screenshot({ path: name('out') });
const after = await page.evaluate(() => ({ points: window.airblops.S.player.score, hp: window.airblops.S.player.maxHp, perks: [...window.airblops.S.player.perks] }));
check(before.points - after.points === PERKS[perk].price, `it cost ${before.points - after.points}`);
check(after.perks.includes(perk), 'the player has the perk');
if (perk === 'armour') check(before.hp === 100 && after.hp === 250, `health ${before.hp} -> ${after.hp}`);
// Its layered signs, from all round the front (last: it stops the frame loop)
await installFlicker(page, threeUrl);
await page.evaluate(() => { window.requestAnimationFrame = () => 0; }); await sleep(100);
await page.evaluate((spot) => {
  for (const d of [1.1, 2.5, 5, 9]) for (let k = -4; k <= 4; k++) {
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
