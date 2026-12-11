/**
 * The admin panel's gun spawner in both modes, and the sprinters' held scream.
 *
 *   node match/admin.mjs [outdir]          (AIRBLOPS_URL for another dev server; pictures in tools/out/admin)
 *
 * Free-for-all: types the admin code, checks the panel lists every gun (no knife, no shuriken) and
 * hides the Mk II switch, takes each gun from its button the real way (typing the code again to
 * reopen the panel): each must be in hand, in its own slot (rifles 1, pistols 2), with a full
 * magazine and no reserve. Fires the Zephyr once.
 * Zombies: the Mk II switch shows; a Mk II Zephyr comes overhauled and marks the run cheated. Then
 * the scream: zombies made sprinters scream while they run (never more than three at once), go
 * quiet when they slow to a walk, and everything goes quiet when the match is left.
 * Exits 1 on any failure or page error.
 */
import fs from 'node:fs';
import { openGame, outDir, sleep } from '../lib/game.mjs';

const dir = outDir('admin', process.argv[2]);
fs.mkdirSync(dir, { recursive: true });
let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };
const panelOpen = (page) => page.evaluate(() => !document.getElementById('admin').hidden);
async function openPanel(page) {
  await page.keyboard.type('metallica1999', { delay: 15 });
  await sleep(250);
  return panelOpen(page);
}
const clickGun = (page, id) => page.evaluate((id) => {
  const name = window.airblops.Config.WEAPONS[id].name;
  const b = [...document.querySelectorAll('#adm-guns button')].find((x) => x.textContent === name);
  if (!b) return false;
  b.click();
  return true;
}, id);

// ---- free-for-all ----
{
  const { browser, page, errors } = await openGame({ mode: 'FFA' });
  check(await openPanel(page), 'the admin code opens the panel');
  const list = await page.evaluate(() => ({
    guns: [...document.querySelectorAll('#adm-guns button')].map((b) => b.textContent),
    want: Object.values(window.airblops.Config.WEAPONS).filter((w) => !w.isMelee && !w.thrown).map((w) => w.name),
    mk2: !document.getElementById('adm-mk2').hidden
  }));
  check(list.guns.join() === list.want.join(), `the panel lists every gun: ${list.guns.join(', ')}`);
  check(!list.mk2, 'no Mk II switch in free-for-all');
  await page.screenshot({ path: `${dir}/panel_ffa.png` });
  const ids = await page.evaluate(() => Object.values(window.airblops.Config.WEAPONS).filter((w) => !w.isMelee && !w.thrown).map((w) => w.id));
  for (const id of ids) {
    if (!(await panelOpen(page)) && !(await openPanel(page))) { check(false, `${id}: the panel didn't open again`); continue; }
    await clickGun(page, id);
    await sleep(150);
    const r = await page.evaluate(() => {
      const A = window.airblops, P = A.S.player, s = A.Player.currentSlot();
      return { id: s.id, n: P.activeSlot, mag: s.mag, size: A.Config.WEAPONS[s.id].magSize, reserve: s.reserve, open: !document.getElementById('admin').hidden };
    });
    const want = (await page.evaluate((id) => window.airblops.Config.WEAPONS[id].slot, id)) === 1 ? 1 : 2;
    check(r.id === id && r.n === want && r.mag === r.size && r.reserve === undefined && !r.open,
      `${id.padEnd(6)} in hand in slot ${r.n} (want ${want}), ${r.mag}/${r.size}, ${r.open ? 'panel still open' : 'back in the game'}`);
  }
  await page.evaluate(() => {
    const A = window.airblops, P = A.S.player;
    A.Player.adminGive('zephyr');
    Object.assign(P, { drawTimer: 0, fireCooldown: 0 });
  });
  await sleep(600);
  const shot = await page.evaluate(async () => {
    const A = window.airblops, s = A.Player.currentSlot(), before = s.mag;
    A.S.player.fireCooldown = 0;
    A.Player.setFiring(true); A.Player.setFiring(false);
    await new Promise((r) => setTimeout(r, 700));
    return { before, after: s.mag };
  });
  check(shot.after === shot.before - 1, `the Zephyr fires in free-for-all (${shot.before} → ${shot.after})`);
  check(!errors.length, errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors (free-for-all)');
  await browser.close();
}

// ---- zombies ----
{
  const { browser, page, errors } = await openGame({ mode: 'ZM' });
  check(await openPanel(page), 'the admin code opens the panel (zombies)');
  check(await page.evaluate(() => !document.getElementById('adm-mk2').hidden), 'the Mk II switch shows in zombies');
  await page.evaluate(() => document.getElementById('adm-mk2').click());
  await page.screenshot({ path: `${dir}/panel_zm.png` });
  await clickGun(page, 'zephyr');
  await sleep(200);
  const z = await page.evaluate(() => { const A = window.airblops, s = A.Player.currentSlot(); return { id: s.id, up: !!s.up, reserve: s.reserve, cheated: A.S.player.cheated }; });
  check(z.id === 'zephyr' && z.up && z.reserve > 0 && z.cheated, `a Mk II Zephyr in hand (up ${z.up}, reserve ${z.reserve}), the run marked cheated (${z.cheated})`);

  // the scream: make zombies sprinters (a sprinter's speed) as they come, then slow them to a walk
  await page.evaluate(() => {
    const A = window.airblops;
    A.Player.setGod(true);
    window.__pace = 4.6;
    window.__pacer = setInterval(() => A.Horde.list.forEach((z) => { if (!z.dead) { z.tier = 2; z.anim.tier = 2; z.speed = window.__pace; } }), 50);
  });
  let most = 0, seen = 0;
  for (let i = 0; i < 80; i++) {
    await sleep(250);
    const n = await page.evaluate(() => window.airblops.Zombies.screaming());
    most = Math.max(most, n); if (n > 0) seen++;
  }
  const running = await page.evaluate(() => window.airblops.Horde.list.filter((z) => !z.dead && z.anim.speed > 2.5).length);
  check(most >= 1 && most <= 3, `running sprinters scream: up to ${most} at once (want 1-3; ${running} running now), screaming in ${seen} of 80 checks`);
  await page.evaluate(() => { window.__pace = 0.6; });
  await sleep(2500);
  const walking = await page.evaluate(() => window.airblops.Zombies.screaming());
  check(walking === 0, `slowed to a walk, they stop (${walking} screaming)`);
  await page.evaluate(() => { window.__pace = 4.6; });
  await sleep(2500);
  const again = await page.evaluate(() => window.airblops.Zombies.screaming());
  await page.evaluate(() => { clearInterval(window.__pacer); window.airblops.Match.leave(); });
  await sleep(500);
  const left = await page.evaluate(() => window.airblops.Zombies.screaming());
  check(left === 0, `leaving the match silences them (${again} before, ${left} after)`);
  check(!errors.length, errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors (zombies)');
  await browser.close();
}
console.log(`pictures in ${dir}`);
process.exit(bad ? 1 : 0);
