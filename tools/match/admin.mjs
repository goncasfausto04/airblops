/**
 * The admin panel, in both modes, and the runners' and sprinters' held scream.
 *
 *   node match/admin.mjs [outdir]          pictures in tools/out/admin
 *
 * Who may open it: the server's word (an account's admin flag in the database), except on the dev
 * server, where everyone may (checked with the scream); free-for-all opens with ?admin=0. With SERVER (a game
 * server's URL) and ADMIN=user:password (an account flagged admin there) the page logs in for real;
 * PLAYER=user:password (not flagged) is checked first, if given. Without SERVER, Net.admin is stubbed
 * to say yes after checking that a page without an account can't open the panel. For a local server
 * (`GAME_PASSWORD=… ACCOUNTS_FILE=… PORT=8788 node server/src/index.js`), sign the accounts up, stop
 * it, set `"admin": true` on one in the file, and start it again.
 *
 * Free-for-all: ` (and the pause menu's Admin button) only for an admin; the switches (god mode,
 * noclip, infinite ammo, freeze, speed, stats), every gun from its button, killing every bot.
 * Zombies: Mk II Zephyr, points, every perk, every door, a round started at once, each power-up
 * dropped ahead and picked up, killing every zombie, going down. Then the scream: zombies made
 * runners and sprinters cry out now and then while they run (never more than two at once), go quiet when they
 * slow to a walk (but for those clawing at the player), and everything goes quiet when the match is left. Exits 1 on any failure or page error.
 */
import fs from 'node:fs';
import { openGame, outDir, sleep } from '../lib/game.mjs';

const dir = outDir('admin', process.argv[2]);
fs.mkdirSync(dir, { recursive: true });
const SERVER = process.env.SERVER || '';
const account = (v) => (v ? { username: v.slice(0, v.indexOf(':')), password: v.slice(v.indexOf(':') + 1) } : null);
const ADMIN = account(process.env.ADMIN), PLAYER = account(process.env.PLAYER);
if (SERVER && !ADMIN) { console.log('SERVER needs ADMIN=user:password (an admin account on it)'); process.exit(2); }

let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };
const panelOpen = (page) => page.evaluate(() => !document.getElementById('admin').hidden);
const click = (page, sel) => page.evaluate((sel) => { const b = document.querySelector(sel); b?.click(); return !!b; }, sel);
const toast = (page) => page.evaluate(() => document.getElementById('toast')?.textContent || '');
async function openPanel(page) {
  if (!(await panelOpen(page))) await page.keyboard.press('Backquote');
  await sleep(200);
  return panelOpen(page);
}
/** Open or close the pause menu with Esc (the game ignores an Esc within 450 ms of the pointer lock's release). */
async function setPaused(page, open) {
  for (let i = 0; i < 3 && (await page.evaluate(() => !document.getElementById('pause').hidden)) !== open; i++) {
    await sleep(500); await page.keyboard.press('Escape'); await sleep(300);
  }
}
async function login(page, who) {
  return page.evaluate(async (who) => {
    const r = await window.airblops.Net.login(who, false);
    return { ok: r.ok, message: r.message, admin: window.airblops.Net.admin() };
  }, who);
}
/** Become an admin: a real login, or the stub. */
async function becomeAdmin(page) {
  if (ADMIN) {
    const r = await login(page, ADMIN);
    check(r.ok && r.admin, `logged in as ${ADMIN.username}: the server says admin (${r.ok ? r.admin : r.message})`);
  } else await page.evaluate(() => { window.airblops.Net.admin = () => true; });
}
async function start(page, mode) {
  await page.evaluate((mode) => {
    const A = window.airblops;
    if (A.S.game.phase !== 'menu') A.Match.leave();
    Object.assign(A.Config.profile, { players: 4, mode, map: 'ponte' });
    A.Match.start();
  }, mode);
  await sleep(2000);
}

// ---- free-for-all ----
{
  const { browser, page, errors } = await openGame({ mode: 'FFA', players: 4, start: !SERVER, server: SERVER, admin: false });
  if (SERVER) {
    await page.waitForFunction(() => window.airblops.Net.awake(), { timeout: 90_000 });
    if (PLAYER) {
      const r = await login(page, PLAYER);
      check(r.ok && !r.admin, `logged in as ${PLAYER.username}: not an admin (${r.ok ? r.admin : r.message})`);
    }
    await start(page, 'FFA');
  }
  // god mode at once (the switch's own test clicks it twice), or a bot may kill the player before the tests start
  await page.evaluate(() => { window.airblops.S.player.god = true; });
  await page.keyboard.press('Backquote');
  await sleep(200);
  check(!(await panelOpen(page)), `${PLAYER ? 'a player' : 'no account'}: \` doesn't open the panel`);
  await setPaused(page, true);
  check(await page.evaluate(() => !document.getElementById('pause').hidden && document.getElementById('btn-admin').hidden), 'and the pause menu has no Admin button');
  await setPaused(page, false);
  const src = new URL('../../client/src/', import.meta.url).pathname;
  const leftover = fs.readdirSync(src, { recursive: true }).filter((f) => f.endsWith('.js') && /metallica/i.test(fs.readFileSync(src + f, 'utf8')));
  check(!leftover.length, `no admin code left in the game's source${leftover.length ? `: ${leftover.join(', ')}` : ''}`);

  await becomeAdmin(page);
  await setPaused(page, true);
  check(await page.evaluate(() => !document.getElementById('pause').hidden && !document.getElementById('btn-admin').hidden), 'an admin: the pause menu has the Admin button');
  await setPaused(page, false);
  check(await openPanel(page), 'an admin: ` opens the panel');
  check(await page.evaluate(() => document.querySelector('.adm-panel').dataset.mode === 'ffa' && !!document.querySelector('.adm-ffa').offsetParent && !document.querySelector('.adm-zm').offsetParent),
    'free-for-all: its section shows, the zombies one doesn\'t');
  await page.screenshot({ path: `${dir}/panel_ffa.png` });

  // switches
  await click(page, '#admin [data-adm="god"]');
  check(await page.evaluate(() => !window.airblops.S.player.god && document.querySelector('#admin [data-adm="god"]').textContent === 'God mode: off'), 'god mode switches off…');
  for (const k of ['god', 'noclip', 'infAmmo']) await click(page, `#admin [data-adm="${k}"]`);
  await click(page, '#admin [data-world="stats"]');
  await click(page, '#admin [data-world="freeze"]');
  await click(page, '#adm-speed');
  const sw = await page.evaluate(() => { const A = window.airblops; return { p: [A.S.player.god, A.S.player.noclip, A.S.player.infAmmo], a: { ...A.S.admin }, tag: document.getElementById('admin-tag').textContent }; });
  check(sw.p.every(Boolean) && sw.a.freeze && sw.a.stats && sw.a.timeScale === 0.5, `switches on: ${sw.tag}`);
  await click(page, '#admin [data-adm="noclip"]');
  await click(page, '#btn-admin-close');
  await sleep(300);
  const frozen = await page.evaluate(async () => {
    const A = window.airblops, before = A.Bots.list.filter((b) => !b.dead).map((b) => b.pos.clone());
    await new Promise((r) => setTimeout(r, 1200));
    const moved = A.Bots.list.filter((b) => !b.dead).map((b, i) => (before[i] ? b.pos.distanceTo(before[i]) : 0));
    return { n: before.length, moved: Math.max(0, ...moved), stats: document.getElementById('hud-fps').textContent };
  });
  check(frozen.n > 0 && frozen.moved < 0.01, `freeze: ${frozen.n} bots stood still (moved at most ${frozen.moved.toFixed(3)} m)`);
  check(/calls .* tris/.test(frozen.stats), `stats line: ${frozen.stats}`);
  const ammo = await page.evaluate(async () => {
    const A = window.airblops, P = A.S.player, s = A.Player.currentSlot(), before = s.mag, nades = P.grenades;
    P.drawTimer = 0;
    for (let i = 0; i < 3; i++) { P.fireCooldown = 0; A.Player.setFiring(true); A.Player.setFiring(false); await new Promise((r) => setTimeout(r, 150)); }
    A.Player.throwGrenade();
    await new Promise((r) => setTimeout(r, 300));
    return { before, after: s.mag, shots: P.shotsFired, nades, nadesAfter: P.grenades };
  });
  check(ammo.after === ammo.before && ammo.nadesAfter === ammo.nades, `infinite ammo: magazine ${ammo.before} → ${ammo.after}, grenades ${ammo.nades} → ${ammo.nadesAfter}`);

  // guns
  const ids = await page.evaluate(() => Object.values(window.airblops.Config.WEAPONS).filter((w) => !w.isMelee && !w.thrown).map((w) => w.id));
  for (const id of ids) {
    if (!(await openPanel(page))) { check(false, `${id}: the panel didn't open again`); continue; }
    await page.evaluate((id) => {
      const name = window.airblops.Config.WEAPONS[id].name;
      [...document.querySelectorAll('#adm-guns button')].find((x) => x.textContent === name)?.click();
    }, id);
    await sleep(150);
    const r = await page.evaluate((id) => {
      const A = window.airblops, P = A.S.player, s = A.Player.currentSlot();
      return { id: s.id, n: P.activeSlot, want: A.Config.WEAPONS[id].slot === 1 ? 1 : 2, open: !document.getElementById('admin').hidden, dead: P.dead };
    }, id);
    check(r.id === id && r.n === r.want && !r.open, `${id.padEnd(6)} in hand in slot ${r.n} (want ${r.want})${r.id !== id ? `, but ${r.id} is` : ''}${r.open ? ', the panel still open' : ''}`);
  }
  await openPanel(page);
  await click(page, '#admin [data-world="freeze"]');
  await click(page, '#admin [data-act="killBots"]');
  await sleep(300);
  const bots = await page.evaluate(() => window.airblops.Bots.list.filter((b) => !b.dead).length);
  check(bots === 0, `kill every bot: ${bots} left (${await toast(page)})`);
  check(!errors.length, errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors (free-for-all)');

  // ---- zombies, same page (the login carries over) ----
  await start(page, 'ZM');
  errors.length = 0;
  check(await openPanel(page), 'zombies: ` opens the panel');
  check(await page.evaluate(() => document.querySelector('.adm-panel').dataset.mode === 'zm' && !document.querySelector('.adm-ffa').offsetParent && !!document.querySelector('#adm-mk2').offsetParent),
    'zombies: its section and the Mk II switch show, free-for-all\'s doesn\'t');
  await click(page, '#adm-mk2');
  await page.screenshot({ path: `${dir}/panel_zm.png` });
  await page.evaluate(() => [...document.querySelectorAll('#adm-guns button')].find((x) => x.textContent === 'Zephyr')?.click());
  await sleep(200);
  const z = await page.evaluate(() => { const A = window.airblops, s = A.Player.currentSlot(); return { id: s.id, up: !!s.up, cheated: A.S.player.cheated }; });
  check(z.id === 'zephyr' && z.up && z.cheated, `a Mk II Zephyr in hand, the run marked cheated (${z.cheated})`);

  await openPanel(page);
  const pts0 = await page.evaluate(() => window.airblops.S.player.score);
  await click(page, '#admin [data-act="points"]');
  await click(page, '#admin [data-act="perks"]');
  await click(page, '#admin [data-act="doors"]');
  await page.evaluate(() => { document.getElementById('adm-round').value = '12'; });
  await click(page, '#admin [data-act="round"]');
  await click(page, '#btn-admin-close');
  await sleep(400);
  const zs = await page.evaluate(() => { const A = window.airblops, P = A.S.player; return { pts: P.score, perks: [...P.perks], hp: P.maxHp, title: A.Zombies.scoreboard().title }; });
  check(zs.pts >= pts0 + 5000, `+5,000 points: ${pts0} → ${zs.pts}`);
  check(zs.perks.length === 4 && zs.hp === 250, `every perk: ${zs.perks.join(', ')}, health ${zs.hp}`);
  check(/round 12/.test(zs.title), `round started at once: ${zs.title}`);

  for (const kind of ['maxammo', 'instakill', 'double', 'kaboom']) {
    await openPanel(page);
    await page.evaluate((kind) => {
      const label = { maxammo: 'Max Ammo', instakill: 'Insta-Kill', double: 'Double Points', kaboom: 'Kaboom' }[kind];
      [...document.querySelectorAll('#adm-drops button')].find((b) => b.textContent === label)?.click();
    }, kind);
    await click(page, '#btn-admin-close');
    // walk onto it: it lies two metres ahead
    await page.evaluate(() => { const P = window.airblops.S.player; P.pos.x -= Math.sin(P.yaw) * 2; P.pos.z -= Math.cos(P.yaw) * 2; });
    await sleep(500);
    const b = await page.evaluate(() => document.getElementById('banner')?.textContent || '');
    check(/Max Ammo|Insta-Kill|Double Points|Kaboom/.test(b), `${kind}: dropped ahead and picked up (banner "${b.trim().slice(0, 30)}")`);
    await sleep(1200);
  }
  await page.waitForFunction(() => window.airblops.Horde.list.filter((z) => !z.dead).length > 2, { timeout: 30000 }).catch(() => {});
  await openPanel(page);
  const live = await page.evaluate(() => window.airblops.Horde.list.filter((z) => !z.dead).length);
  await click(page, '#admin [data-act="killAll"]');
  await sleep(300);
  const after = await page.evaluate(() => window.airblops.Horde.list.filter((z) => !z.dead).length);
  check(live > 0 && after === 0, `kill every zombie: ${live} → ${after}`);
  await page.evaluate(() => window.airblops.Player.setGod(false));
  await click(page, '#admin [data-act="down"]');
  await sleep(300);
  const down = await page.evaluate(() => ({ down: window.airblops.S.player.down, open: !document.getElementById('admin').hidden }));
  check(down.down && !down.open, `go down: downed (${down.down}), back in the game`);
  check(!errors.length, errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors (zombies)');
  await browser.close();
}

// ---- the scream (offline zombies) ----
{
  const { browser, page, errors } = await openGame({ mode: 'ZM' });
  check(await page.evaluate(() => !window.airblops.Net.username()) && await openPanel(page), 'the dev server without ?admin=0: ` opens the panel with nobody logged in');
  await click(page, '#btn-admin-close');
  await page.evaluate(() => {
    const A = window.airblops;
    A.Player.setGod(true);
    window.__pace = 4.6;
    window.__pacer = setInterval(() => A.Horde.list.forEach((z) => { if (!z.dead) { z.tier = z.anim.tier = z.id % 2 ? 1 : 2; z.speed = window.__pace; } }), 50);
  });
  let most = 0, seen = 0;
  for (let i = 0; i < 80; i++) {
    await sleep(250);
    const n = await page.evaluate(() => window.airblops.Zombies.screaming());
    most = Math.max(most, n); if (n > 0) seen++;
  }
  check(most >= 1 && most <= 2, `running runners and sprinters cry out: up to ${most} at once (want 1-2), screaming in ${seen} of 80 checks`);
  await page.evaluate(() => { window.__pace = 0.6; });
  await sleep(2500);
  const walking = await page.evaluate(() => {
    const A = window.airblops;
    return { n: A.Zombies.screaming(), clawing: A.Horde.list.filter((z) => !z.dead && z.anim.attack >= 0).length };
  });
  check(walking.n <= Math.min(4, walking.clawing), `slowed to a walk, they stop (${walking.n} screaming, ${walking.clawing} clawing at the player, who may)`);
  await page.evaluate(() => { window.__pace = 4.6; });
  await sleep(2500);
  const again = await page.evaluate(() => window.airblops.Zombies.screaming());
  await page.evaluate(() => { clearInterval(window.__pacer); window.airblops.Match.leave(); });
  await sleep(500);
  const left = await page.evaluate(() => window.airblops.Zombies.screaming());
  check(left === 0, `leaving the match silences them (${again} before, ${left} after)`);
  check(!errors.length, errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors (scream)');
  await browser.close();
}
console.log(`${ADMIN ? `logged in for real (${SERVER})` : 'Net.admin stubbed (no SERVER)'}; pictures in ${dir}`);
process.exit(bad ? 1 : 0);
