/**
 * Open the game in headless Firefox (puppeteer-core with the system Firefox) and start a singleplayer match.
 *
 *   const { browser, page, errors, threeUrl } = await openGame({ map: 'aeroporto', players: 8 });
 *   await equip(page, 'awp');
 *   await loaded(page);                 // after a click on Deploy: the loading screen has gone
 *
 * The game must already be served: AIRBLOPS_URL (default http://localhost:5173, `npm run dev`, or
 * `npx vite` in client/ for an offline build). The page is opened with ?debug (window.airblops) and
 * ?server= (offline: singleplayer, no accounts), or ?server=<url> with the `server` option (a game
 * server, for accounts). The dev server makes everyone an admin; `admin: false` opens it with ?admin=0
 * (only an admin account is one). `storage` ({ key: value }) is put in local storage before the game
 * loads (e.g. attachments: { 'airblops.attachments': { '': { awp: { sight: 'iron' } } } }, '' the offline
 * player). `trace` makes every static part remember the lines of code that built it
 * (mesh.userData.items, for lib/flicker.mjs). FIREFOX overrides the browser path.
 * threeUrl is the dev server's own three.js module: import it inside page.evaluate to get the
 * game's THREE instance (importing game modules by path may give a second instance).
 */
import puppeteer from 'puppeteer-core';
import { PRIMARY_CLASSES } from '../../client/src/core/loadouts.js';

export const GAME_URL = process.env.AIRBLOPS_URL || 'http://localhost:5173';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Wait until the opening or loading screen (#boot) has gone. */
export const loaded = (page, timeout = 60000) => page.waitForFunction(() => document.getElementById('boot').hidden, { timeout });

export async function openGame({ width = 1280, height = 720, map = 'ponte', mode = 'FFA', players = 1, quality = 'HIGH', start = true, server = '', admin = true, storage = null, trace = false } = {}) {
  const browser = await puppeteer.launch({ browser: 'firefox', executablePath: process.env.FIREFOX || '/usr/bin/firefox', headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width, height });
  if (trace) await page.evaluateOnNewDocument(() => { window.__traceGeometry = true; });
  const errors = [];
  let broken = '';
  page.on('pageerror', (e) => { errors.push(String(e)); broken = broken || String(e); });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${GAME_URL}/?debug&server=${encodeURIComponent(server)}${admin ? '' : '&admin=0'}`, { waitUntil: 'load' });   // '' = offline
  if (storage) {   // local storage the game reads once, at load: set it, then load again
    await page.evaluate((st) => { for (const [k, v] of Object.entries(st)) localStorage.setItem(k, JSON.stringify(v)); }, storage);
    await page.reload({ waitUntil: 'load' });
  }
  // (a module that fails to load says so at once: no point in waiting the whole time out)
  for (const t0 = Date.now(); !(await page.evaluate(() => !!(window.airblops && window.airblops.World))); await sleep(100)) {
    if (broken || Date.now() - t0 > 30000) { await browser.close(); throw new Error(`the game did not load: ${broken || 'nothing after 30 s'}`); }
  }
  await loaded(page);
  const threeUrl = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/deps/three.js')));
  await sleep(2000);
  if (start) {
    await page.evaluate((o) => {
      const A = window.airblops;
      Object.assign(A.Config.profile, { players: o.players, mode: o.mode, map: o.map });
      // (the settings' own button: setting the value alone changes nothing until something applies it)
      document.querySelector(`#set-quality [data-v="${o.quality}"]`).click();
      A.Match.start();
    }, { map, mode, players, quality });
    await sleep(1500);
  }
  return { browser, page, errors, threeUrl };
}

/** Put weapon id in slot 2 and switch to it, god mode on, looking along the bridge. */
export async function equip(page, id, wait = 900) {
  await page.evaluate(({ id, look }) => {
    const A = window.airblops, P = A.S.player;
    P.god = true;
    P.slots[1] = { id, mag: A.Config.WEAPONS[id].magSize };
    if (look) P.slots[1].look = look;
    P.activeSlot = 2; A.Player.switchSlot(1); P.drawTimer = 0;
    P.yaw = Math.PI / 2 + 0.6; P.pitch = 0.1;
  }, { id, look: process.env.LOOK ? JSON.parse(process.env.LOOK) : process.env.FOREGRIP === '1' ? { grip: 'foregrip' } : null });
  await sleep(wait);
}

/** Every weapon id the game has (Config.WEAPONS). */
export const weaponIds = (page) => page.evaluate(() => Object.keys(window.airblops.Config.WEAPONS));

/** Where a tool writes: its first argument, or tools/out/<name>. */
export function outDir(name, arg) {
  return arg || new URL(`../out/${name}`, import.meta.url).pathname;
}

/** On the primaries of a loadout: opens the tab of the class a gun is in, if it isn't open (a gun of another slot: nothing). */
export async function openGunClass(page, gun) {
  const i = PRIMARY_CLASSES.findIndex((c) => c.ids.includes(gun));
  if (i < 0 || await page.$(`#edit-list [data-choice="${gun}"]`)) return;
  await page.click(`#edit-tabs [data-group="${i}"]`);
  await sleep(250);
}

/** Under the gun of a loadout: opens what fits in one of its places ('sight', 'muzzle', 'mag', 'grip'), if it isn't open. */
export async function openPlace(page, place) {
  if (!await page.$(`#edit-parts [data-part="${place}"][aria-expanded="false"]`)) return;
  await page.click(`#edit-parts [data-part="${place}"]`);
  await sleep(250);
}
