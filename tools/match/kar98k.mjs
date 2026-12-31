/**
 * The Kar98k's damage, with real shots at bots: a chest shot kills every body type at any range, whether or not an
 * arm is in the way; a leg shot kills nobody; suppressed, only close shots at the lighter bodies kill.
 *
 *   node match/kar98k.mjs          exits 1 on a failure
 */
import { applyAttachments } from '../../shared/attachments.js';
import { openGame, sleep } from '../lib/game.mjs';

const { browser, page, errors } = await openGame({ players: 8 });
const def = await page.evaluate(() => { window.airblops.Player.setGod(true); window.airblops.Player.giveWeapon('kar98k'); return window.airblops.Config.WEAPONS.kar98k; });
await sleep(1500);   // the draw
const BODIES = await page.evaluate(async () => Object.fromEntries(Object.entries((await import('/src/core/loadouts.js')).BODIES).map(([id, b]) => [id, b.hp])));
let bad = 0;
/** Up to 12 shots from round the bots at `dist` metres: the damage of each that landed, and whether an arm was in front. */
const volley = (wep, dist, zone) => page.evaluate(({ wep, dist, zone }) => {
  const A = window.airblops, P = A.S.player, cam = A.S.three.camera, V = cam.position.constructor, out = [];
  const slot = A.Player.currentSlot(), was = cam.position.clone(), turn = cam.quaternion.clone(), own = slot.wep;
  slot.wep = wep;
  for (const bot of A.Bots.list.filter((b) => !b.dead)) {
    const boxes = bot.hitMeshes.filter((m) => m.userData.hitZone === zone), box = zone === 'body' ? boxes.at(-1) : boxes[1];   // the chest, or a shin
    box.updateWorldMatrix(true, false);
    const at = box.localToWorld(new V());
    for (let i = 0; i < 48 && out.length < 12; i++) {
      const a = (i * Math.PI) / 12, rise = i < 24 ? 0.1 : 0.4, from = new V(at.x + Math.sin(a) * dist, at.y + dist * rise, at.z + Math.cos(a) * dist);
      if (!A.World.lineClear(from, at)) continue;
      cam.position.copy(from); cam.lookAt(at); cam.updateMatrixWorld();
      const hp = bot.hp; bot.hp = 1000; slot.mag = 5;
      Object.assign(P, { ads: true, adsProgress: 1, fireCooldown: 0, drawTimer: 0, sprinting: false, reloading: false, action: null });
      A.Player.setFiring(true); A.Player.setFiring(false);
      if (bot.hp < 1000) out.push(1000 - bot.hp);
      bot.hp = hp;
    }
  }
  slot.wep = own; cam.position.copy(was); cam.quaternion.copy(turn); cam.updateMatrixWorld(); P.action = null;
  return out;
}, { wep, dist, zone });

const suppressed = applyAttachments(def, { muzzle: 'suppressor' });
for (const [name, wep, zone, dist, killed] of [
  ['chest', def, 'body', 8, ['light', 'regular', 'sturdy', 'heavy']], ['chest', def, 'body', 85, ['light', 'regular', 'sturdy', 'heavy']],
  ['leg', def, 'limb', 8, []],
  ['suppressed chest', suppressed, 'body', 8, ['light', 'regular', 'sturdy']], ['suppressed chest', suppressed, 'body', 40, ['light', 'regular']],
  ['suppressed chest', suppressed, 'body', 50, ['light']], ['suppressed chest', suppressed, 'body', 80, []]
]) {
  const hits = [];
  for (let i = 0; i < 20 && hits.length < 5; i++) { hits.push(...await volley(wep, dist, zone)); await sleep(250); }
  const kills = Object.keys(BODIES).filter((b) => hits.every((d) => Math.round(d) >= BODIES[b])), some = Object.keys(BODIES).filter((b) => hits.some((d) => Math.round(d) >= BODIES[b]));
  const ok = hits.length >= 3 && kills.join() === killed.join() && (zone !== 'limb' || !some.length);
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} at ${dist} m: ${hits.map(Math.round).join(' ')} -> kills ${kills.join(', ') || 'nobody'}`);
}
if (errors.length) { bad++; console.error(errors.slice(0, 5)); }
await browser.close();
process.exit(bad ? 1 : 0);
