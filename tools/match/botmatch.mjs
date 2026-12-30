/**
 * A bot match smoke test: plays a singleplayer match for a while and reports kills, frame rate, page
 * errors and the GPU's geometry and texture counts (which must stay flat across restarts).
 *
 *   node match/botmatch.mjs [map] [seconds] [players] [restarts]     defaults: ponte 25 8 1
 *   node match/botmatch.mjs aeroporto 40 8 3
 * Mode ZM (zombies) with MODE=ZM.
 */
import { openGame, sleep } from '../lib/game.mjs';

const [map = 'ponte', secs = 25, players = 8, restarts = 1] = process.argv.slice(2).map((v, i) => (i ? +v : v));
const mode = process.env.MODE || 'FFA';
const { browser, page, errors } = await openGame({ map, players, mode });
// (one frame counter for all the matches: each one starts it again from zero)
await page.evaluate(() => { const tick = () => { window.__frames++; requestAnimationFrame(tick); }; window.__frames = 0; tick(); });
for (let run = 0; run < restarts; run++) {
  if (run) {
    // Leave, and start only once the page has heard that the mouse is free, as when a player presses Deploy: in one go
    // the news reaches the new match, which takes it for Esc and opens the pause menu
    await page.evaluate(() => new Promise((free) => {
      if (document.pointerLockElement) document.addEventListener('pointerlockchange', () => free(), { once: true }); else free();
      window.airblops.Match.leave();
    }));
    await page.evaluate(() => window.airblops.Match.start());
    await sleep(1500);
  }
  const f0 = await page.evaluate(() => { window.__frames = 0; return performance.now(); });
  await sleep(secs * 1000);
  const r = await page.evaluate((f0) => {
    const A = window.airblops, info = A.S.three.renderer.info;
    const kills = A.Bots.list.reduce((s, b) => s + (b.kills || 0), 0) + (A.S.player.kills || 0);
    return {
      map: A.World.mapId(), mode: A.S.game.mode, paused: A.S.game.paused, bots: A.Bots.list.length, kills,
      round: A.Zombies.active() ? +document.getElementById('zm-round').textContent || 0 : undefined,
      fps: Math.round(window.__frames / ((performance.now() - f0) / 1000)),
      drawCalls: info.render.calls, geometries: info.memory.geometries, textures: info.memory.textures
    };
  }, f0);
  console.log(`run ${run + 1}:`, r);
}
console.log(errors.length ? { errors: errors.slice(0, 10) } : 'no page errors');
await browser.close();
