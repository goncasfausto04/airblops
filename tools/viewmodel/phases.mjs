/**
 * Viewmodel moves frozen at set phases, so an animation can be judged frame by frame (a screenshot
 * taken while it plays lands anywhere in a 0.1 s cut). Each move is started as the game starts it,
 * then held: its duration is stretched a thousandfold and the timer set to each phase in turn.
 *
 *   node viewmodel/phases.mjs [moves] [phases] [outdir]
 *   moves:  the knife's slash,backhand,stab,inspect (the default), or reload:<weapon id> (one insertion for the
 *           M870; reload!:<id> for an empty one), or pump / bolt (the M870 and AWP between shots)
 *           phases: count across each move (default 8)
 *
 * Frames go to out/phases/<move>_<nn>.png (two digits, so they sort); montage them to compare.
 */
import fs from 'fs';
import { openGame, equip, sleep, outDir } from '../lib/game.mjs';

const moves = (process.argv[2] || 'slash,backhand,stab,inspect').split(',');
const phases = +(process.argv[3] || 8);
const out = outDir('phases', process.argv[4]);
fs.mkdirSync(out, { recursive: true });
const { browser, page, errors } = await openGame();
const SLOW = 1000;
for (const move of moves) {
  const [kind, gun] = move.split(':');
  await equip(page, gun || { pump: 'm870', bolt: 'awp' }[kind] || 'm9');
  for (let i = 0; i < phases; i++) {
    const t = i / (phases - 1) * 0.999;
    await page.evaluate((move, kind, t, SLOW) => {
      const P = window.airblops.S.player;
      if (kind.startsWith('reload')) {
        P.reloading = true; P.reloadEmpty = kind === 'reload!'; P.reloadFlags = {};
        if (window.airblops.Config.WEAPONS[P.slots[P.activeSlot].id].shellReload) {
          P.shellPhase = 'insert'; P.shellDur = SLOW; P.shellTimer = SLOW * (1 - t);
          return;
        }
        P.reloadDuration = 2.5 * SLOW; P.reloadTimer = P.reloadDuration * (1 - t) + 1e-3; return;
      }
      if (kind === 'pump' || kind === 'bolt') { P.action = kind; P.actionDur = SLOW; P.actionT = SLOW * t; P.actionFlags = {}; return; }
      if (move === 'inspect') { P.meleeTimer = 0; P.inspectTimer = 1.2 * (1 - t) + 1e-4; return; }
      P.inspectTimer = 0; P.meleePending = -1;
      P.meleeHeavy = move === 'stab'; P.meleeSide = move === 'backhand' ? -1 : 1;
      P.meleeDur = (move === 'stab' ? 0.7 : 0.42) * SLOW; P.meleeTimer = P.meleeDur * (1 - t) + 1e-3;
    }, move, kind, t, SLOW);
    // the inspect runs at its own speed: hold it by setting the timer back each frame until the shot
    if (move === 'inspect') await page.evaluate((t) => { const P = window.airblops.S.player; const v = 1.2 * (1 - t) + 1e-4; window.__hold = setInterval(() => { P.inspectTimer = v; }, 4); }, t);
    await sleep(350);   // the base pose settles
    await page.screenshot({ path: `${out}/${move.replace(/[:!]/g, '_')}_${String(i).padStart(2, '0')}.png` });
    await page.evaluate(() => clearInterval(window.__hold));
  }
  await page.evaluate(() => { const P = window.airblops.S.player; P.meleeTimer = 0; P.inspectTimer = 0; P.action = null; P.reloadTimer = Math.min(P.reloadTimer, 1e-3); if (P.shellPhase) P.shellTimer = 0; });
  await sleep(300);
}
console.log(`frames in ${out}`, errors.length ? { errors: errors.slice(0, 10) } : '');
await browser.close();
