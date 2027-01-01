/**
 * The Armoury and weapon skins against a game server this harness starts itself (port 8798, a scratch account):
 * everything is open to a guest and to a new account, looking at a skin, putting it on and taking it off, gold and
 * diamond too, turning the gun, every gun, the skin on the operator and in a match, a reload, and each account's own
 * picks.
 *
 *   node ui/armoury.mjs [outdir] [width] [height]       defaults: tools/out/armoury 1280 720
 *
 * Exits 1 on a failure or page error.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openGame, outDir, sleep } from '../lib/game.mjs';
import { SKINS, SKIN_GUNS } from '../../shared/skins.js';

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
const home = async () => { for (let i = 0; i < 3 && await screen() !== 'start'; i++) await click('#btn-back', 700); };
/** The skins showing anywhere in the scenes: "gun:skin" of every visible painted mesh. */
const painted = (scene = 'scene') => page.evaluate((scene) => {
  const found = new Set();
  window.airblops.S.three[scene].traverseVisible((o) => { const s = o.isMesh && o.material.userData?.skin; if (s) found.add(`${s.gun}:${s.skin}`); });
  return [...found].sort().join(' ');
}, scene);
const reload = async () => { await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => window.airblops?.World, { timeout: 30000 }); await sleep(2500); };
/** What the list says is on that gun ("" for its own finish). */
const worn = (gun) => page.evaluate((gun) => { const t = document.querySelector(`#arm-guns [data-v="${gun}"] .ci-meta`).textContent.split(' · ')[0]; return t === 'Own finish' ? '' : t; }, gun);

// A guest may look at everything and wear it
await shot('start');
await page.keyboard.press('3'); await sleep(2500);
check(await screen() === 'armoury', 'key 3 opens the Armoury');
await shot('guest');
check(await painted() === '' && await button() === 'No skin on it (off)', `the gun starts in its own finish ("${await button()}")`);
await see('azulejo');
check(await painted() === 'm4a1:azulejo' && await button() === 'Put it on' && await worn('m4a1') === '', `clicking a skin only shows it (${await painted()}, "${await button()}")`);
for (const skin of Object.keys(SKINS)) { await see(skin); check(await button() === 'Put it on', `${skin} is open to a guest ("${await button()}")`); }
await click('#arm-action');
check(await button() === 'On your gun (off)' && await painted() === 'm4a1:diamond' && await worn('m4a1') === 'Diamond', `a guest wears diamond (${await painted()}, "${await button()}")`);
await shot('guest_diamond');
const words = await page.evaluate(() => document.getElementById('scr-armoury').innerText);
check(!/credit|level|\bxp\b|kills|buy|locked|log in/i.test(words), 'nothing on the screen speaks of levels, kills or credits');

// A new account has its own guns, all of it open too
await click('#btn-login', 400);
await page.evaluate(() => [...document.querySelectorAll('#login button')].find((b) => /create/i.test(b.textContent) && b.id !== 'login-submit')?.click());
await sleep(300);
await page.type('#acc-username', 'Ana_Teste');
for (const id of ['password', 'confirm']) await page.type(`#acc-${id}`, PASS);
await click('#login-submit', 2500);
check(await screen() === 'armoury' && await worn('m4a1') === '' && await painted() === '', `a new account starts with plain guns (${await painted() || 'unpainted'})`);
await pick('awp'); await see('gold'); await click('#arm-action'); await shot('awp_gold');
check(await painted() === 'awp:gold' && await worn('awp') === 'Gold', `gold goes on at once (${await painted()})`);
await pick('m9'); await see('diamond'); await click('#arm-action'); await shot('knife_diamond');
check(await worn('m9') === 'Diamond', 'diamond on the knife too');
await pick('m4a1'); await see('ramp'); await click('#arm-action'); await shot('ramp');
await see('woodland'); await click('#arm-action');
check(await worn('m4a1') === 'Woodland' && await worn('awp') === 'Gold', 'one skin replaces another, on that gun only');

// Turning the gun
const yaw = () => page.evaluate(() => { let y = null; window.airblops.S.three.scene.traverseVisible((o) => { if (o.userData.frame?.length) y = o.rotation.y; }); return y; });
const before = await yaw();
await page.mouse.move(+w / 2, +h / 2); await page.mouse.down(); await page.mouse.move(+w / 2 + 160, +h / 2, { steps: 8 }); await page.mouse.up(); await sleep(150);
check(Math.abs(await yaw() - before) > 0.7, `dragging turns it (${before?.toFixed(2)} -> ${(await yaw())?.toFixed(2)})`);
await shot('turned');

// Every gun and every skin
for (const gun of [...SKIN_GUNS.slice(1), SKIN_GUNS[0]]) { await pick(gun); if (gun === 'awp') { await see('titanium'); await shot('awp_titanium'); } if (gun === 'deagle') { await see('arctic'); await shot('deagle_arctic'); } }
check(!errors.length, 'every gun shows');

// The loadout screen's operator and the match carry it; what isn't looked at any more is gone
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

// Logging out goes back to the guest's own guns
await click('#btn-logout', 1200); await shot('logged_out');
check(await screen() === 'armoury' && await worn('m4a1') === 'Diamond' && await worn('awp') === '' && await worn('m9') === '', `logging out shows the guest's own guns (M4A1 ${await worn('m4a1')}, AWP ${await worn('awp') || 'plain'})`);

const real = errors.filter((e) => !/8798|NetworkError|Cross-Origin/.test(e));
check(!real.length, `no page errors ${real.slice(0, 5).join(' | ')}`);
console.log(`${n} shots in ${dir}`);
await browser.close();
process.exit(bad ? 1 : 0);
