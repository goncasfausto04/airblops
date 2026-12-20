/**
 * Frames of weapons while the player really moves (keys held, as a player would): sprinting,
 * walking, crouch-walking or aiming while walking, to see an animation as it plays.
 *
 *   node viewmodel/states.mjs [ids] [state] [frames] [outdir]     e.g. node viewmodel/states.mjs usp,deagle sprint 6
 *   state: sprint (default) | walk | crouch | prone | crawl | ads | idle, or a one-shot action standing still:
 *          attack (one left click: a shot, or the knife's slash) | attack2 (two quick slashes) |
 *          stab (a right click: the knife's heavy stab) | inspect (V) | reload (a shot, then R),
 *          or switch: sprinting, then a press of 2 (from the gun to the class's secondary, mid-run)
 *
 * The player runs along the open lane (the yaw equip() sets); frames are spaced by `gap` ms (GAP env,
 * default 90), about a quarter stride at a sprint. The player is put back between weapons.
 */
import fs from 'fs';
import { openGame, equip, sleep, outDir } from '../lib/game.mjs';

const ids = (process.argv[2] || 'usp,deagle').split(',');
const state = process.argv[3] || 'sprint';
const frames = +(process.argv[4] || 6);
const gap = +(process.env.GAP || 90);
const out = outDir('states', process.argv[5]);
fs.mkdirSync(out, { recursive: true });
const { browser, page, errors } = await openGame();
const keys = { sprint: ['KeyW', 'ShiftLeft'], switch: ['KeyW', 'ShiftLeft'], walk: ['KeyW'], crouch: ['KeyW', 'KeyC'], prone: [], crawl: ['KeyW'], ads: ['KeyW'], idle: [], attack: [], attack2: [], stab: [], inspect: [], reload: [] }[state];
const start = await page.evaluate(() => window.airblops.S.player.pos.toArray());
for (const id of ids) {
  await equip(page, id);
  await page.evaluate((p) => { const P = window.airblops.S.player; P.pos.fromArray(p); P.vel.set(0, 0, 0); }, start);
  if (state === 'ads') await page.evaluate(() => window.airblops.Player.setAds(true));
  const prone = state === 'prone' || state === 'crawl';
  if (prone) await page.keyboard.press('KeyZ');
  for (const k of keys) await page.keyboard.down(k);
  await sleep(800);   // up to speed, into the pose
  if (state === 'attack') { await page.mouse.down(); await sleep(40); await page.mouse.up(); }
  if (state === 'attack2') { await page.mouse.down(); await sleep(40); await page.mouse.up(); await sleep(520); await page.mouse.down(); await sleep(40); await page.mouse.up(); }
  if (state === 'stab') { await page.mouse.down({ button: 'right' }); await sleep(40); await page.mouse.up({ button: 'right' }); }
  if (state === 'inspect') await page.keyboard.press('KeyV');
  if (state === 'switch') await page.keyboard.press('Digit2');
  if (state === 'reload') { await page.mouse.down(); await sleep(60); await page.mouse.up(); await sleep(300); await page.keyboard.press('KeyR'); }
  for (let f = 0; f < frames; f++) {
    await page.screenshot({ path: `${out}/${id}_${state}_${f}.png` });
    await sleep(gap);
  }
  const st = await page.evaluate(() => { const P = window.airblops.S.player; return { sprinting: P.sprinting, speed: +Math.hypot(P.vel.x, P.vel.z).toFixed(1) }; });
  for (const k of keys) await page.keyboard.up(k);
  if (state === 'ads') await page.evaluate(() => window.airblops.Player.setAds(false));
  if (prone) await page.keyboard.press('KeyZ');
  console.log(id, state, st);
  await sleep(300);
}
console.log(`frames in ${out}`, errors.length ? { errors: errors.slice(0, 10) } : '');
await browser.close();
