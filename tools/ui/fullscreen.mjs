/**
 * The Full screen setting (app/fullscreen.js): off by default; On goes in and Off leaves; a match
 * starts and resumes with the mouse still caught; it is kept after a reload, and only what starts or
 * resumes play goes in: no other button, nor a click in the fight. Every Back names the key that works
 * there. In a Chromium browser also the keyboard lock. It can't press the browser's own Ctrl+W: try
 * that by hand. Exits 1 on a failure. Pictures in outdir.
 *
 *   node ui/fullscreen.mjs [outdir]                                default: tools/out/fullscreen
 *   CHROME=<path to chrome> node ui/fullscreen.mjs      in Chrome, not Firefox (Vivaldi refuses the lock)
 */
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
import { GAME_URL, sleep, outDir } from '../lib/game.mjs';

const dir = outDir('fullscreen', process.argv[2]);
fs.mkdirSync(dir, { recursive: true });
const chrome = process.env.CHROME;
const browser = await puppeteer.launch(chrome
  ? { executablePath: chrome, headless: true, args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist'] }
  : { browser: 'firefox', executablePath: process.env.FIREFOX || '/usr/bin/firefox', headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.evaluateOnNewDocument(() => {
  window.__lock = [];
  const k = navigator.keyboard;
  if (!k?.lock) return;
  const lock = k.lock.bind(k), unlock = k.unlock.bind(k);
  k.lock = (codes) => lock(codes).then(() => { window.__lock = codes; }, (e) => { window.__lock = [String(e)]; throw e; });
  k.unlock = () => { window.__lock = []; unlock(); };
});
let failed = 0, n = 0;
const check = (name, ok, got = '') => { n++; if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`, ok ? '' : got); };
const load = async () => {
  await page.goto(`${GAME_URL}/?debug&server=`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.airblops?.World && document.getElementById('boot').hidden !== false, { timeout: 60000 });
  await sleep(3000);
};
const state = () => page.evaluate(() => ({
  full: !!document.fullscreenElement, mouse: !!document.pointerLockElement, paused: window.airblops.S.game.paused,
  phase: window.airblops.S.game.phase, lock: window.__lock, saved: window.airblops.Config.settings.fullscreen
}));
const noteText = () => page.$eval('#full-note', (e) => e.textContent);
/** The key the Backs on the page name. */
const backKey = () => page.$$eval('.back-key', (l) => [...new Set(l.map((k) => k.textContent))].join());
const click = async (sel, wait = 1200) => { await page.click(sel); await sleep(wait); };

await load();
let s = await state();
check('off by default', !s.full && s.saved === false, s);
await click('#btn-settings');
s = await state();
check('a button with it off stays in the window', !s.full, s);
await click('#set-full [data-v="true"]');
s = await state();
check('On goes into full screen', s.full && s.saved, s);
if (chrome) check('the keyboard is locked: W and Esc', s.lock.includes('KeyW') && s.lock.includes('Escape'), s.lock);
check('the note says what Ctrl+W does here', (await noteText()).includes(s.lock.includes('KeyW') ? 'is safe' : 'still closes'), await noteText());
await page.screenshot({ path: `${dir}/settings.png` });
const named = await backKey(), works = s.lock.includes('KeyW') ? 'Esc' : 'Backspace';
await page.keyboard.press(works === 'Esc' ? 'Escape' : works); await sleep(800);
s = await state();
check('every Back names the key that works in full screen, and it does', named === works && s.full && await page.$eval('#settings', (e) => e.hidden), [named, works, s]);
await click('#btn-settings');
await click('#set-full [data-v="false"]');
s = await state();
check('Off leaves', !s.full && !s.saved && s.lock.length === 0, s);
check('and Back is Esc again', await backKey() === 'Esc', await backKey());
await click('#set-full [data-v="true"]');

await load();   // (a reload leaves full screen)
await page.evaluate(() => document.fullscreenElement && document.exitFullscreen());
await sleep(500);
const wentIn = [];
for (const sel of ['#btn-music', '#btn-settings', '#btn-settings-close', '#btn-keys', '#btn-keys-close', '#play-armoury', '#btn-back', '#mode-mp']) {
  await click(sel, 700);
  if ((await state()).full) { wentIn.push(sel); await page.evaluate(() => document.exitFullscreen()); await sleep(500); }
}
s = await state();
check('kept after a reload; the ordinary menu buttons do not go in', s.saved && !wentIn.length, [s, wentIn]);
await page.evaluate(() => Object.assign(window.airblops.Config.profile, { players: 1, map: 'ponte' }));
await page.keyboard.press('Enter'); await sleep(1500);
await page.waitForFunction(() => document.getElementById('boot').hidden && window.airblops.S.game.phase === 'playing', { timeout: 60000 });
await page.evaluate(() => { window.airblops.S.player.god = true; });
s = await state();
check('Deploy (its Enter) goes in', s.full, s);
await page.evaluate(() => document.exitFullscreen()); await sleep(1000);
await page.mouse.click(640, 300); await sleep(800);
s = await state();
check('a click in the fight does not', !s.full && s.phase === 'playing', s);
await page.keyboard.press('Escape'); await sleep(1000);
if (!(await state()).paused) { await page.keyboard.press('Escape'); await sleep(1000); }
await page.screenshot({ path: `${dir}/pause.png` });
const box = await page.evaluate(() => { const r = document.querySelector('#pause .panel').getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom), innerHeight]; });
check('the pause menu fits the screen', box[0] >= 0 && box[1] <= box[2], box);
await click('#btn-resume', 2000);
s = await state();
check('Resume goes in, catches the mouse and plays on', s.full && s.mouse && !s.paused, s);
await page.keyboard.press('Escape'); await sleep(1000);
s = await state();
check('Esc pauses', s.paused, s);
await click('#btn-resume', 2000);
s = await state();
check('and Resume plays on in full screen', s.full && s.mouse && !s.paused, s);
await page.evaluate(() => document.exitFullscreen()); await sleep(1000);
s = await state();
check('leaving it unlocks the keyboard', !s.full && s.lock.length === 0, s);
check('no page errors', errors.length === 0, errors.slice(0, 5));
console.log(`${n - failed} of ${n} ok; pictures in ${dir}`);
await page.evaluate(() => window.airblops.Match.leave());
await browser.close();
process.exit(failed ? 1 : 0);
