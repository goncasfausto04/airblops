/**
 * A screenshot of every menu screen and in-match state, to review the interface in one go:
 * start, modes, the class screen, the zombies briefing (on both maps), the arena briefing, the controls, settings and patch notes panels, the HUD (hip,
 * aiming, scoreboard, pause, the controls from the pause menu, the FPS counter), the death card, the
 * results, zombies' HUD and the arena's countdown.
 *
 *   node ui/tour.mjs [outdir] [width] [height]       defaults: tools/out/tour 1280 720
 *
 * Shots are numbered in the order they're taken. The game is driven as a player would (clicks and
 * keys) where headless Firefox allows; the pause menu and the end of a match go through the game's
 * own functions (pointer lock isn't granted headless).
 */
import { openGame, sleep, outDir } from '../lib/game.mjs';
import fs from 'node:fs';

const [dirArg, w = 1280, h = 720] = process.argv.slice(2);
const dir = outDir('tour', dirArg);
fs.mkdirSync(dir, { recursive: true });
const { browser, page, errors } = await openGame({ start: false, width: +w, height: +h });
let n = 0;
const shot = async (name) => { await page.screenshot({ path: `${dir}/${String(++n).padStart(2, '0')}_${name}.png` }); };
// (a map the menu hasn't got ready yet comes behind the loading screen)
const loaded = () => page.waitForFunction(() => !document.getElementById('boot-status').offsetParent, { timeout: 20000 });
const click = async (sel, wait = 900) => { await page.click(sel); await sleep(100); await loaded(); await sleep(wait); };
const key = async (k, wait = 700) => { await page.keyboard.press(k); await sleep(wait); };

await sleep(1500);
await shot('start');
await click('#play-sp'); await shot('modes');
await click('#mode-mp', 1500); await shot('class');
await click('#opt-map button[data-v="oriente"]', 2500); await shot('class_oriente');
await click('#opt-map button[data-v="ponte"]', 1500);
await key('Escape'); await click('#mode-zm', 1500); await shot('zombies_briefing');
// the briefing on the airport (its own backdrop, map name and lines), then back to the bridge
await click('#opt-zmap button[data-v="aeroporto"]', 2500); await shot('zombies_briefing_airport');
await click('#opt-zmap button[data-v="ponte"]', 1500);
await key('Escape'); await click('#mode-ar', 2500); await shot('arena_briefing');
await key('Escape'); await key('Escape');
await click('#btn-keys'); await shot('controls');
await click('#btn-keys-close');
await click('#btn-settings'); await shot('settings');
await key('Escape');
await click('#btn-patch-notes'); await shot('patch_notes');
await key('Escape');

// A free-for-all match
await page.evaluate(() => {
  const A = window.airblops;
  Object.assign(A.Config.profile, { players: 6, mode: 'FFA', map: 'ponte' });
  A.Match.start();
});
await sleep(2500);
await page.evaluate(() => { const A = window.airblops; A.S.player.god = true; A.S.player.yaw = Math.PI / 2 + 0.6; A.S.player.pitch = 0; });
await sleep(800);
await shot('hud');
await page.mouse.down({ button: 'right' }); await sleep(600); await shot('hud_ads'); await page.mouse.up({ button: 'right' });
await page.keyboard.down('Tab'); await sleep(500); await shot('scoreboard'); await page.keyboard.up('Tab');
await page.evaluate(() => { window.airblops.Config.settings.showFps = true; });
await key('Escape', 800); await shot('pause');
await click('#btn-pause-keys'); await shot('pause_controls');
await key('Escape', 600); await key('Escape', 800); await shot('hud_fps');
await page.evaluate(() => { window.airblops.Config.settings.showFps = false; });
await page.evaluate(() => { const A = window.airblops; A.S.player.god = false; A.Match.suicide(); });
await sleep(900); await shot('death');
await sleep(3500);
await page.evaluate(() => window.airblops.Match.finish({ headline: 'Victory', sub: 'Score limit reached', win: true, delay: 0.2 }));
await sleep(2500); await shot('results');
await click('#btn-menu', 2500); await shot('after_match');

// Zombies
await page.evaluate(() => {
  const A = window.airblops;
  Object.assign(A.Config.profile, { players: 1, mode: 'ZM', map: 'ponte' });
  A.Match.start();
});
await sleep(3000); await shot('zombies_hud');
await sleep(12000); await shot('zombies_round');

// Arena 1v1
await page.evaluate(() => { const A = window.airblops; A.Match.leave(); A.Config.profile.mode = 'AR'; A.Match.start(); });
await sleep(900); await page.evaluate(() => document.getElementById('btn-resume').click());   // (headless: no pointer lock, so it pauses)
await sleep(700); await shot('arena_countdown');

fs.writeFileSync(`${dir}/errors.txt`, errors.join('\n'));
console.log(`${n} shots in ${dir}`, errors.length ? { errors: errors.slice(0, 8) } : 'no page errors');
await browser.close();
