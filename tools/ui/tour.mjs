/**
 * A screenshot of every menu screen and in-match state, to review the interface in one go:
 * the play screen, the loadout screen, the zombies briefing (on both maps), the arena and gun game briefings, the controls, settings and patch notes panels, the HUD (hip,
 * aiming, scoreboard, pause, the controls from the pause menu, the FPS counter), the death card, the
 * results, zombies' HUD and the arena's countdown.
 *
 *   node ui/tour.mjs [outdir] [width] [height]       defaults: tools/out/tour 1280 720
 *
 * Shots are numbered in the order they're taken. The game is driven as a player would (clicks and
 * keys) where headless Firefox allows; the pause menu and the end of a match go through the game's
 * own functions (pointer lock isn't granted headless). The loading screen after Deploy is last.
 */
import { openGame, loaded, sleep, outDir } from '../lib/game.mjs';
import fs from 'node:fs';

const [dirArg, w = 1280, h = 720] = process.argv.slice(2);
const dir = outDir('tour', dirArg);
fs.mkdirSync(dir, { recursive: true });
const { browser, page, errors } = await openGame({ start: false, width: +w, height: +h });
let n = 0;
const shot = async (name) => { await page.screenshot({ path: `${dir}/${String(++n).padStart(2, '0')}_${name}.png` }); };
const click = async (sel, wait = 900) => { await page.click(sel); await sleep(wait); };
// (a screen that shows a map keeps the hangar behind it until the menu has got that map ready)
const onMap = (id) => page.waitForFunction((id) => window.airblops.World.mapId() === id, { timeout: 60000 }, id).then(() => sleep(1200));
const key = async (k, wait = 700) => { await page.keyboard.press(k); await sleep(wait); };

await sleep(1500);
await shot('start');
await click('#mode-mp', 4000); await shot('loadouts');
await key('Escape'); await click('#mode-zm'); await onMap('ponte'); await shot('zombies_briefing');
// the briefing on the airport (its own backdrop, map name and lines), then back to the bridge
await click('#opt-map button[data-v="aeroporto"]'); await onMap('aeroporto'); await shot('zombies_briefing_airport');
await click('#opt-map button[data-v="ponte"]', 1500);
await key('Escape'); await click('#mode-ar'); await onMap('escritorio'); await shot('arena_briefing');
await key('Escape'); await click('#mode-gg'); await onMap('ponte'); await shot('gungame_briefing');
await key('Escape');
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
// at once, and alive again if a bot was quicker: the HUD pictures need a live player
await page.waitForFunction(() => window.airblops.S.game.phase === 'playing', { timeout: 60000 });
await page.evaluate(() => { window.airblops.S.player.god = true; });
await sleep(2500);
await page.waitForFunction(() => !window.airblops.S.player.dead, { timeout: 15000 });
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

// The loading screen: Deploy at once on a map the menu hasn't got ready yet
await page.evaluate(() => window.airblops.Match.leave());   // (in a match the page asks before it goes)
await page.reload({ waitUntil: 'load' });
await page.waitForFunction(() => window.airblops?.World, { timeout: 60000 });
await loaded(page);
for (const sel of ['#play-sp', '#mode-mp', '#opt-map button[data-v="aeroporto"]', '#btn-play']) await page.evaluate((s) => document.querySelector(s).click(), sel);
await sleep(700); await shot('loading');
await loaded(page); await sleep(1000); await shot('loaded');
const started = await page.evaluate(() => { const { S, World } = window.airblops; return S.game.phase !== 'menu' && World.mapId() === 'aeroporto'; });
if (!started) errors.push('Deploy on a map that was not ready did not start the match on it');

fs.writeFileSync(`${dir}/errors.txt`, errors.join('\n'));
console.log(`${n} shots in ${dir}`, errors.length ? { errors: errors.slice(0, 8) } : 'no page errors');
await browser.close();
