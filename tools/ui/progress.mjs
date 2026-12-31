/**
 * Levels and credits against a game server this harness starts itself (port 8799, scratch accounts):
 * a guest, a new account, matches that pay, every fifth level's bonus, a server that is down, admin tools.
 *
 *   node ui/progress.mjs [outdir] [width] [height]       defaults: tools/out/progress 1280 720
 *
 * The matches are real ones started from the menu, but their kills and time are fed in by hand (Match.onPlayerKill,
 * Progress.tick). Exits 1 on a failure or page error.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PRIMARIES, PRIMARY_CLASSES } from '../../client/src/core/loadouts.js';
import { loaded, openGame, openGunClass, outDir, sleep } from '../lib/game.mjs';

const [dirArg, w = 1280, h = 720] = process.argv.slice(2);
const dir = outDir('progress', dirArg);
fs.mkdirSync(dir, { recursive: true });
const PORT = 8799, SERVER = `http://localhost:${PORT}`, PASS = 'harness-pass-1';
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'airblops-progress-'));
let server = null;
async function serve() {
  // (its own small environment: never the real database or password)
  server = spawn(process.execPath, [new URL('../../server/src/index.js', import.meta.url).pathname], {
    env: { PATH: process.env.PATH, PORT: String(PORT), SESSION_SECRET: 'harness-'.repeat(8), ACCOUNTS_FILE: path.join(scratch, 'accounts.json') }, cwd: scratch, stdio: 'ignore'
  });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(`${SERVER}/status`)).ok) break; } catch { await sleep(100); } }
}
process.on('exit', () => { server.kill(); fs.rmSync(scratch, { recursive: true, force: true }); });
await serve();

let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };
const { browser, page, errors } = await openGame({ start: false, server: SERVER, width: +w, height: +h, admin: false });
let n = 0;
const shot = (name) => page.screenshot({ path: `${dir}/${String(++n).padStart(2, '0')}_${name}.png` });
const click = async (sel, wait = 700) => { await page.click(sel); await sleep(wait); };
const text = (id) => page.evaluate((id) => { const e = document.getElementById(id); return e.hidden ? '' : e.innerText.replace(/\s+/g, ' ').trim(); }, id);
const ffaScreen = async () => { await click('#play-sp'); await click('#mode-mp', 1200); };
const home = async () => { for (let i = 0; i < 6 && await page.evaluate(() => document.getElementById('lobby').dataset.screen) !== 'start'; i++) await click('#btn-back'); };
/** Play a free-for-all from the menu: `seconds` long, `kills` with the M4A1 (every 4th a headshot), then end it. */
async function match(kills, seconds, { cheat = false } = {}) {
  await ffaScreen();
  await page.evaluate(() => window.airblops.Match.start());
  await sleep(1200);
  await page.evaluate(({ kills, seconds, cheat }) => {
    const { Match, Progress, S, Config } = window.airblops;
    S.player.cheated = cheat;
    Progress.tick(seconds);
    for (let i = 0; i < kills; i++) Match.onPlayerKill({ name: 'Bot' }, Config.WEAPONS.m4a1.name, i % 4 === 0);
    Match.finish({ headline: 'Victory', sub: 'Harness', win: true, delay: 0.2 });
  }, { kills, seconds, cheat });
  await page.waitForFunction(() => window.airblops.S.game.phase === 'results', { timeout: 10000 });
  await sleep(1000);
}
const toMenu = async () => { await click('#btn-menu', 1200); await home(); };

// A guest: every part of a loadout is open
await shot('guest');
check(await text('progress-card') === '', 'a guest sees no progress card');
await ffaScreen();
await click('#class-detail [data-act="edit"]', 700); await click('[data-slot-open="primary"]');
const open = [];
for (const { ids } of PRIMARY_CLASSES) {
  await openGunClass(page, ids[0]);
  open.push(...await page.$$eval('#edit-list [data-choice]:not(:disabled)', (all) => all.map((b) => b.dataset.choice)));
}
check(open.join() === PRIMARIES.join() && !/level/i.test(await text('scr-edit')), 'a guest has every gun open, whatever the level');
await home();
await match(5, 100);
check(/guest/.test(await text('res-progress')), `the results tell a guest (${await text('res-progress')})`);
await shot('guest_results');
await toMenu();

// A new account
await click('#btn-login');
await page.evaluate(() => [...document.querySelectorAll('#login button')].find((b) => /create/i.test(b.textContent) && b.id !== 'login-submit')?.click());
await sleep(300);
await page.type('#acc-username', 'Ana_Teste');
for (const id of ['password', 'confirm']) await page.type(`#acc-${id}`, PASS);
await click('#login-submit', 2000);
check(/Level 1 0 \/ 900 XP Credits 0/i.test(await text('progress-card')), `a new account starts at level 1 (${await text('progress-card')})`);
await shot('new_account');

// 20 bot kills, 5 headshots, finished and won: 500 + 25 + 50 + 75
await match(20, 100);
check(/\+650 XP/.test(await text('res-progress')) && !/Saving|Not saved/.test(await text('res-progress')), `a match pays (${await text('res-progress')})`);
check(/New attachments M4A1: Flash hider, Red dot/i.test(await text('res-progress')), 'its 20 M4A1 kills open the M4A1\'s flash hider and red dot');
await shot('paid');
await toMenu();
check(/650 \/ 900 XP Credits 65/i.test(await text('progress-card')), `the card follows (${await text('progress-card')})`);

// With the server down: kept, shown, sent later. Two level ups.
server.kill(); await sleep(500);
for (let i = 0; i < 2; i++) { await match(39, 200); if (!i) { check(/Not saved yet/.test(await text('res-progress')), `server down: kept for later (${await text('res-progress')})`); await shot('server_down'); } await toMenu(); }
await serve();
await page.evaluate(() => window.airblops.Progress.refresh()); await sleep(1500);
const saved = await page.evaluate(() => ({ waiting: JSON.parse(localStorage.getItem('airblops.reports')).length, me: window.airblops.Progress.current() }));
check(saved.waiting === 0 && saved.me.level === 3, `the waiting matches are paid once it is back (level ${saved.me.level}, ${saved.me.xp} XP, ${saved.waiting} waiting)`);
await shot('level_3');

// Level 5 pays 100 for the level and 500 more
const poor = await page.evaluate(() => window.airblops.Progress.current());
check(/Next bonus/i.test(await text('progress-card')), `the card says when the next bonus comes (${await text('progress-card')})`);
let rich = poor;
for (let i = 0; i < 6 && rich.level < 5; i++) {
  await match(39, 200);
  const last = await text('res-progress'), then = await page.evaluate(() => window.airblops.Progress.current());
  if (then.level === 5) { check(/Bonus: 500 credits/i.test(last), `level 5's results name the bonus (${last})`); await shot('level_5'); }
  rich = then;
  await toMenu();
}
const byXp = Math.floor(rich.xp / 10) - Math.floor(poor.xp / 10);
check(rich.level === 5 && rich.credits - poor.credits === byXp + 100 * (5 - poor.level) + 500, `level ${rich.level}: +${rich.credits - poor.credits} credits, ${byXp} of them from XP`);

// Admin tools: nothing
await match(10, 100, { cheat: true });
check(/admin tools/.test(await text('res-progress')), `admin tools pay nothing (${await text('res-progress')})`);
await toMenu();

// Reloading: the level is there at once; leaving keeps the kills
await page.reload({ waitUntil: 'load' });
await page.waitForFunction(() => window.airblops?.World, { timeout: 30000 });
await loaded(page);
await sleep(2500);
check(/Level 5/i.test(await text('progress-card')), 'a reload keeps the level');
await ffaScreen();
await page.evaluate(() => window.airblops.Match.start()); await sleep(1200);
const before = (await page.evaluate(() => window.airblops.Progress.current())).xp;
await page.evaluate(() => { const { Match, Progress, Config } = window.airblops; Progress.tick(60); for (let i = 0; i < 4; i++) Match.onPlayerKill({ name: 'Bot' }, Config.WEAPONS.m870.name, false); Match.leave(); });
await sleep(1500);
check(await page.evaluate(() => window.airblops.Progress.current().xp) === before + 100, 'leaving early pays the kills only');

// Zombies: five killed with real damage, three by headshot; then one by the frag
const me = () => page.evaluate(() => window.airblops.Progress.current());
const start = async (mode) => { await page.evaluate((mode) => { window.airblops.Config.profile.mode = mode; window.airblops.Match.start(); }, mode); await sleep(1500); };
let was = await me();
await start('ZM');
await page.waitForFunction(() => window.airblops.Horde.list.filter((z) => !z.dead).length >= 5, { timeout: 60000 });
await page.evaluate(() => {
  const { Horde, Zombies, Match } = window.airblops, up = Horde.list.filter((z) => !z.dead);
  up.slice(0, 5).forEach((z, i) => Zombies.damage(z, 99999, i < 3 ? 'head' : 'body', 'awp'));
  Match.leave();
});
await sleep(1500);
let now = await me();
check(now.guns.awp?.join() === '0,0,5,3' && now.xp - was.xp === 50, `zombies count per gun, apart (awp ${now.guns.awp}, +${now.xp - was.xp} XP)`);

// Arena against the bot: one round won pays the round, not the kill; the kill still counts for the gun
was = now;
await start('AR');
await page.waitForFunction(() => window.airblops.S.game.phase === 'playing' && !window.airblops.S.player.frozen && !window.airblops.S.player.ceasefire, { timeout: 20000 });
const gun = await page.evaluate(() => {
  const { Bots, BotSync, Match, S, Config } = window.airblops, id = S.player.slots[1].id, bot = Bots.list[0], name = Config.WEAPONS[id].name;
  if (BotSync.hit(bot, 9999, S.player.pos.clone().set(0, 0, -1), 'body', name, S.player.pos)) Match.onPlayerKill(bot, name, false);
  return id;
});
await page.waitForFunction(() => window.airblops.S.player.frozen, { timeout: 20000 });   // (the next round's countdown)
await page.evaluate(() => window.airblops.Match.leave()); await sleep(1500);
now = await me();
check(now.xp - was.xp === 20 && now.guns[gun][0] - (was.guns[gun]?.[0] ?? 0) === 1, `an arena round pays once (${gun}, +${now.xp - was.xp} XP)`);

// (a dead server's refused requests are this harness's doing)
const real = errors.filter((e) => !/8799|NetworkError|Cross-Origin/.test(e));
check(!real.length, `no page errors ${real.slice(0, 5).join(' | ')}`);
console.log(`${n} shots in ${dir}`);
await browser.close();
process.exit(bad ? 1 : 0);
