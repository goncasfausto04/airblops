/**
 * The Armoury and weapon skins against a game server this harness starts itself (port 8798, a scratch account):
 * a guest looking round, kills with the gun and credits that are missing, buying, putting on and taking off, the
 * skin on the gun in the menu and in a match, a reload, a purchase the server refuses, a server that is down, the
 * padlock on guns no open class carries, gold and diamond earned.
 *
 *   node ui/armoury.mjs [outdir] [width] [height]       defaults: tools/out/armoury 1280 720
 *
 * The account's XP, kills per gun and credits are written into the scratch file while the server is down. Exits 1 on a failure or
 * page error.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openGame, outDir, sleep } from '../lib/game.mjs';
import { xpToReach } from '../../shared/progress.js';
import { SKIN_GUNS } from '../../shared/skins.js';

const [dirArg, w = 1280, h = 720] = process.argv.slice(2);
const dir = outDir('armoury', dirArg);
fs.mkdirSync(dir, { recursive: true });
const PORT = 8798, SERVER = `http://localhost:${PORT}`, PASS = 'harness-pass-1';
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'airblops-armoury-')), file = path.join(scratch, 'accounts.json');
let server = null;
async function serve() {
  // (its own small environment: never the real database or password)
  server = spawn(process.execPath, [new URL('../../server/src/index.js', import.meta.url).pathname], {
    env: { PATH: process.env.PATH, PORT: String(PORT), SESSION_SECRET: 'harness-'.repeat(8), ACCOUNTS_FILE: file }, cwd: scratch, stdio: 'ignore'
  });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(`${SERVER}/status`)).ok) break; } catch { await sleep(100); } }
}
const stop = async () => { server.kill(); await sleep(500); };
process.on('exit', () => { server.kill(); fs.rmSync(scratch, { recursive: true, force: true }); });
await serve();

let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };
const { browser, page, errors } = await openGame({ start: false, server: SERVER, width: +w, height: +h, admin: false });
let n = 0;
const shot = (name) => page.screenshot({ path: `${dir}/${String(++n).padStart(2, '0')}_${name}.png` });
const click = async (sel, wait = 500) => { await page.click(sel); await sleep(wait); };
const text = (id) => page.evaluate((id) => document.getElementById(id).innerText.replace(/\s+/g, ' ').trim(), id);
const pick = (gun) => click(`#arm-guns [data-v="${gun}"]`), see = (skin) => click(`#arm-skins [data-v="${skin}"]`);
const button = () => page.evaluate(() => { const b = document.getElementById('arm-action'); return `${b.textContent}${b.disabled ? ' (off)' : ''}`; });
const screen = () => page.evaluate(() => document.getElementById('lobby').dataset.screen);
const me = () => page.evaluate(() => window.airblops.Progress.current());
const home = async () => { for (let i = 0; i < 3 && await screen() !== 'start'; i++) await click('#btn-back', 700); };
/** The skins showing anywhere in the scenes: "gun:skin" of every visible painted mesh. */
const painted = (scene = 'scene') => page.evaluate((scene) => {
  const found = new Set();
  window.airblops.S.three[scene].traverseVisible((o) => { const s = o.isMesh && o.material.userData?.skin; if (s) found.add(`${s.gun}:${s.skin}`); });
  return [...found].sort().join(' ');
}, scene);
const reload = async () => { await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => window.airblops?.World, { timeout: 30000 }); await sleep(2500); };
/** Set the account's kills (and headshots) with every gun, its credits and level on the server, and let the page read them. */
async function grant(kills, credits, heads = 0, level = 1) {
  await stop();
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const guns = Object.fromEntries(SKIN_GUNS.map((g) => [g, [kills, heads, 0, 0]]));
  data.progress.ana_teste = { ...data.progress.ana_teste, xp: xpToReach(level), credits, guns };
  fs.writeFileSync(file, JSON.stringify(data));
  await serve();
  await page.evaluate(() => window.airblops.Progress.refresh()); await sleep(600);
}

// A guest may look at everything and buy nothing
await shot('start');
await page.keyboard.press('3'); await sleep(2500);
check(await screen() === 'armoury', 'key 3 opens the Armoury');
await shot('guest');
check(await painted() === '', 'the gun starts in its own finish');
await see('azulejo');
check(await painted() === 'm4a1:azulejo' && await button() === 'Log in to buy skins', `a guest can look at a skin (${await painted()}, "${await button()}")`);
await click('#arm-action');
check(await page.evaluate(() => !document.getElementById('login').hidden), 'the button opens the login');

// A new account: nothing open yet
await page.evaluate(() => [...document.querySelectorAll('#login button')].find((b) => /create/i.test(b.textContent) && b.id !== 'login-submit')?.click());
await sleep(300);
await page.type('#acc-username', 'Ana_Teste');
for (const id of ['password', 'confirm']) await page.type(`#acc-${id}`, PASS);
await click('#login-submit', 2500);
check(await screen() === 'armoury' && await button() === 'Opens after 90 kills (off)', `no kills: locked ("${await button()}")`);

// Level 1: the guns of the classes still closed have a padlock, and can still be looked at
const locks = () => page.evaluate(() => [...document.querySelectorAll('#arm-guns .locked')].map((b) => b.dataset.v).join(' '));
check(await locks() === 'aug m249 awp m870 deagle', `padlocks at level 1 (${await locks()})`);
await pick('awp'); await shot('locked_gun');
check(/A350 Marksman at level 7/.test(await text('arm-lock')), `it says which class brings it ("${await text('arm-lock')}")`);
await pick('m4a1');
check(await page.evaluate(() => document.getElementById('arm-lock').hidden), 'an open gun has no padlock note');

// Kills with the gun without the money, then with it
await grant(10, 100, 0, 3); await see('woodland');
check(await button() === '150 credits short (off)', `too poor ("${await button()}")`);
check(await locks() === 'aug m249 awp', `level 3 opens the Breacher's guns (${await locks()})`);
await grant(120, 2000, 0, 3);
check(await button() === 'Buy for 250 credits', `enough ("${await button()}")`);
await click('#arm-action', 1200);
check(await button() === 'On your gun (off)' && (await me()).credits === 1750, `bought and on ("${await button()}", ${(await me()).credits} credits)`);
check(/M4A1 Woodland/i.test(await text('arm-guns')), 'the list says so');
await shot('bought');
await see('ramp'); await click('#arm-action', 1200); await shot('ramp');
await pick('m9'); await see('desert'); await click('#arm-action', 1200); await shot('knife');
check((await me()).credits === 900, `two more bought (${(await me()).credits} credits)`);
await pick('m4a1'); await see('woodland');
check(await button() === 'Put it on', `an owned one goes on for free ("${await button()}")`);
await click('#arm-action');
check(/M4A1 Woodland/i.test(await text('arm-guns')) && (await me()).credits === 900, 'and it did');

// Turning the gun
const yaw = () => page.evaluate(() => { let y = null; window.airblops.S.three.scene.traverseVisible((o) => { if (o.userData.frame?.length) y = o.rotation.y; }); return y; });
const before = await yaw();
await page.mouse.move(+w / 2, +h / 2); await page.mouse.down(); await page.mouse.move(+w / 2 + 160, +h / 2, { steps: 8 }); await page.mouse.up(); await sleep(150);
check(Math.abs(await yaw() - before) > 0.7, `dragging turns it (${before?.toFixed(2)} -> ${(await yaw())?.toFixed(2)})`);
await shot('turned');

// Every gun and every skin
for (const gun of ['aug', 'mp5k', 'm249', 'awp', 'm870', 'deagle', 'usp', 'glock', 'm9', 'm4a1']) { await pick(gun); if (gun === 'awp') { await see('titanium'); await shot('awp_titanium'); } if (gun === 'deagle') { await see('arctic'); await shot('deagle_arctic'); } }
check(!errors.length, 'every gun shows');

// The class screen's operator and the match carry it; what isn't looked at any more is gone
await home();
check(await painted() === '', 'the gun is gone on the start screen');
await click('#play-sp', 700); await click('#mode-mp', 2500);
check(await painted() === 'm4a1:woodland', `the operator carries it (${await painted()})`);
await shot('operator');
await page.evaluate(() => window.airblops.Match.start()); await sleep(2500);
check(await page.evaluate(() => window.airblops.S.game.phase === 'playing'), 'a match starts (see its picture for the skin on the gun in hand)'); await shot('match');
await page.evaluate(() => window.airblops.Match.leave()); await sleep(1200);

// A reload keeps it
await home(); await reload(); await page.keyboard.press('3'); await sleep(2500);
check(await painted() === 'm4a1:woodland', `a reload keeps it (${await painted()})`);
await see(''); await click('#arm-action');
check(await painted() === '' && /M4A1 Own finish/i.test(await text('arm-guns')), 'it comes off');

// The page thinks there is more money than there is: the server refuses, and its word is shown
await pick('awp'); await see('arctic');
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('airblops.progress')); s.ana_teste.credits = 9000; localStorage.setItem('airblops.progress', JSON.stringify(s)); });
await grantQuietly(100);
await see('arctic'); await click('#arm-action', 1500);
check((await me()).credits === 100 && await button() === '300 credits short (off)', `the server has the last word (${(await me()).credits} credits, "${await button()}", "${await text('arm-note')}")`);
async function grantQuietly(credits) {
  await stop();
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  data.progress.ana_teste.credits = credits;
  fs.writeFileSync(file, JSON.stringify(data));
  await serve();
}

// The server down: nothing is bought, and it says why
await grant(40, 2000); await see('arctic'); await stop();
await click('#arm-action', 2500);
check(/Nothing was bought/.test(await text('arm-note')) && await button() === 'Buy for 400 credits', `server down ("${await text('arm-note')}")`);
await shot('server_down');
await serve();

// Gold: 150 kills and 30 headshots with a gun; diamond: gold on any eight class guns
await grant(150, 0, 29); await pick('awp'); await see('gold');
check(/29\/30 heads/i.test(await text('arm-skins')) && /Earned with kills/.test(await button()),
  `gold one headshot short ("${await button()}", "${await text('arm-desc')}")`);
await grant(150, 0, 30); await pick('awp'); await see('gold');
check(await button() === 'Put it on', `gold earned ("${await button()}")`);
await click('#arm-action'); await shot('awp_gold');
check(await painted() === 'awp:gold', `gold goes on (${await painted()})`);
await pick('m9'); await see('diamond');
check(await button() === 'Put it on', `diamond earned, on the knife too ("${await button()}")`);
await click('#arm-action'); await shot('knife_diamond');

// Logging out takes the skins away
await click('#btn-logout', 1200); await shot('logged_out');
check(await screen() === 'armoury' && (await text('arm-guns')).match(/Own finish/gi).length === await page.evaluate(() => document.querySelectorAll('#arm-guns [data-v]').length) && await text('arm-note') === '', 'logging out leaves the guns plain');

const real = errors.filter((e) => !/8798|NetworkError|Cross-Origin/.test(e));
check(!real.length, `no page errors ${real.slice(0, 5).join(' | ')}`);
console.log(`${n} shots in ${dir}`);
await browser.close();
process.exit(bad ? 1 : 0);
