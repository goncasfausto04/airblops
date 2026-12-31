/**
 * Weapon attachments against a game server this harness starts itself (port 8799 by default, a scratch account): a guest sees
 * them all locked, kills with a gun open them on that gun one by one, they show on the Armoury's gun and in hand, the Edit loadout screen's chips
 * change them (and its Customize opens the Armoury on that gun, Back returning there), a free-for-all match
 * carries their numbers (the ACOG's zoom, the extended magazine, the suppressor), dying and pressing the
 * loadout key opens the loadout screen over the same match to change them, zombies leave them off, and
 * logging out takes them away. It also takes a picture of every gun with everything that fits on it.
 *
 *   node ui/attachments.mjs [outdir] [width] [height]       defaults: tools/out/attachments 1280 720
 *
 * The account's kills per gun are written into the scratch file while the server is down. Exits 1 on a failure or page error.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openGame, openGunClass, outDir, sleep } from '../lib/game.mjs';
import { FITS, applyAttachments, attachmentsOpened } from '../../shared/attachments.js';
import { gunKills } from '../../shared/progress.js';

const [dirArg, w = 1280, h = 720] = process.argv.slice(2);
const dir = outDir('attachments', dirArg);
fs.mkdirSync(dir, { recursive: true });
const PORT = Number(process.env.ATTACHMENTS_PORT || 8799), SERVER = `http://localhost:${PORT}`, PASS = 'harness-pass-1';
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'airblops-attach-')), file = path.join(scratch, 'accounts.json');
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
{
  // the rules alone: the AWP's other sights only lose the zoom, the muzzle devices
  const W = { id: 'awp', magSize: 5, isSniper: true, adsFov: 20, adsTime: 0.3, spreadAds: 0.0005, recoilKick: 0.05, recoilSide: 0.01, moveMult: 0.9 };
  const holo = applyAttachments(W, { sight: 'holo' }), comp = applyAttachments({ ...W, id: 'm4a1', isSniper: false }, { muzzle: 'compensator' });
  for (const id of ['m4a1', 'm249']) {
    const grip = applyAttachments({ ...W, id }, { grip: 'foregrip' });
    check(grip.recoilKick === W.recoilKick * 0.85 && grip.moveMult === W.moveMult * 0.97 && attachmentsOpened(id, 29, 30).includes('foregrip'), id + ' foregrip unlock and trade-off');
  }
  check(applyAttachments(W, { grip: 'foregrip' }) === W, 'no foregrip on the AWP');
  const fh = applyAttachments({ ...W, id: 'm4a1', isSniper: false }, { muzzle: 'flashhider' });
  check(!holo.isSniper && holo.sniperHip && holo.adsFov > 40 && holo.adsTime >= W.adsTime,
    `the AWP with a holo loses the scope's zoom, not its slow aim or wild hip fire (fov ${holo.adsFov}, ${holo.adsTime} s)`);
  check(comp.recoilKick < W.recoilKick && comp.adsTime > W.adsTime && comp.moveMult === W.moveMult, 'the compensator cuts kick and aims a little slower');
  check(['recoilKick', 'recoilSide', 'adsTime', 'moveMult', 'rangeEnd'].every((k) => fh[k] === W[k]), 'the flash hider changes no numbers (only the flash)');
}
check(attachmentsOpened('m4a1', 9, 10).join() === 'reddot' && attachmentsOpened('m4a1', 0, 200).length === 8 && attachmentsOpened('awp', 0, 15).includes('iron'),
  'kills with a gun open its attachments one by one (the AWP\'s iron sights too)');
for (const gun of ['usp', 'glock', 'fiveseven']) {
  check(attachmentsOpened(gun, 0, 200).sort().join() === 'compensator,extmag,flashhider,reddot,suppressor', `${gun} opens all pistol parts`);
  check(attachmentsOpened(gun, 24, 25).join() === 'suppressor', `${gun} earns its suppressor at 25 kills`);
}
check(gunKills({ guns: { m4a1: [12, 3, 25, 0] } }, 'm4a1') === 14 && gunKills({ guns: {} }, 'm4a1') === 0, 'ten zombies count as one kill');

const { browser, page, errors } = await openGame({ start: false, server: SERVER, width: +w, height: +h, admin: false });
let n = 0;
const shot = (name) => page.screenshot({ path: `${dir}/${String(++n).padStart(2, '0')}_${name}.png` });
const click = async (sel, wait = 400) => { await page.click(sel); await sleep(wait); };
const text = (id) => page.evaluate((id) => document.getElementById(id).innerText.replace(/\s+/g, ' ').trim(), id);
const pick = (gun) => click(`#arm-guns [data-v="${gun}"]`, 700);
const part = (slot, id) => click(`#arm-parts [data-slot="${slot}"][data-v="${id}"]`, 500);
const stateOf = (slot, id) => page.evaluate((s, v) => document.querySelector(`#arm-parts [data-slot="${s}"][data-v="${v}"]`)?.dataset.state ?? 'missing', slot, id);
const screen = () => page.evaluate(() => document.getElementById('lobby').dataset.screen);
const home = async () => { for (let i = 0; i < 6 && await screen() !== 'start'; i++) await click('#btn-back', 700); };
/** Triangles in the backdrop's gun (its meshes are merged by material, so count triangles), growing with each part. */
const gunMeshes = () => page.evaluate(() => {
  let c = 0, g = null;
  window.airblops.S.three.scene.traverseVisible((o) => { if (o.userData.frame?.length) g = o; });
  g?.traverseVisible((o) => { if (o.isMesh) c += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  return c;
});
async function grant(kills) {
  await stop();
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const guns = Object.fromEntries(Object.entries(kills).map(([gun, n]) => [gun, [n, 0, 0, 0]]));
  data.progress.ana_teste = { ...data.progress.ana_teste, guns };
  fs.writeFileSync(file, JSON.stringify(data));
  await serve();
  await page.evaluate(() => window.airblops.Progress.refresh()); await sleep(700);
}

// A guest: the tab is there, everything locked
await page.keyboard.press('3'); await sleep(2500);
await click('#arm-tabs [data-v="parts"]');
check(await page.evaluate(() => document.querySelector('.arm-panel').dataset.tab) === 'parts', 'the Attachments tab opens');
check(await stateOf('sight', '') === 'on' && await stateOf('sight', 'reddot') === 'guest' && await stateOf('muzzle', 'suppressor') === 'guest', 'a guest has the gun as it came');
await part('sight', 'acog');
check(/Log in/.test(await text('arm-part-desc')) && await stateOf('sight', '') === 'on', `clicking a locked one only describes it ("${await text('arm-part-desc')}")`);
await shot('guest');

// An account: no kills, then kills with the M4A1 open its parts (and only its)
await page.evaluate(() => document.getElementById('btn-login').click()); await sleep(400);
await page.evaluate(() => [...document.querySelectorAll('#login button')].find((b) => /create/i.test(b.textContent) && b.id !== 'login-submit')?.click());
await sleep(300);
await page.type('#acc-username', 'Ana_Teste');
for (const id of ['password', 'confirm']) await page.type(`#acc-${id}`, PASS);
await click('#login-submit', 2500);
check(await screen() === 'armoury' && await stateOf('sight', 'reddot') === 'locked', `no kills: locked (${await stateOf('sight', 'reddot')})`);
const plainCount = await gunMeshes();
await grant({ m4a1: 10 });
check(await stateOf('sight', 'reddot') === 'open' && await stateOf('muzzle', 'flashhider') === 'open' && await stateOf('muzzle', 'suppressor') === 'locked',
  '10 kills with the M4A1 open its flash hider and red dot');
await part('muzzle', 'suppressor');
check(/25 kills with the M4A1 \(10 so far\)/.test(await text('arm-part-desc')), `a locked one says how many kills it needs ("${await text('arm-part-desc')}")`);
await pick('mp5k');
check(await stateOf('sight', 'reddot') === 'locked', 'the MP5K\'s red dot stays locked');
await pick('m4a1');
await part('sight', 'reddot');
check(await stateOf('sight', 'reddot') === 'on' && /1 attachment/.test(await text('arm-guns')), 'it goes on, and the list says so');
await grant(Object.fromEntries(Object.keys(FITS).map((gun) => [gun, 110])));
await part('muzzle', 'suppressor'); await part('mag', 'extmag'); await part('sight', 'acog');
check(await stateOf('sight', 'acog') === 'on' && /3 attachments/.test(await text('arm-guns')), '110 kills: ACOG, suppressor and long magazine on');
check(await gunMeshes() > plainCount, `the Armoury's gun shows them (${plainCount} -> ${await gunMeshes()} triangles)`);
check(/magazine 30 → 45/i.test(await text('arm-part-desc')) || /zoom/i.test(await text('arm-part-desc')), `the description gives the numbers ("${await text('arm-part-desc')}")`);
await part('grip', 'foregrip');
check(await stateOf('grip', 'foregrip') === 'on' && /4 attachments/.test(await text('arm-guns')), 'the foregrip fits alongside all three parts');
await shot('m4a1_all');

// Every gun with all that fits (pictures), the pistols with their red dot
for (const [gun, f] of Object.entries(FITS)) {
  if (gun === 'm4a1') continue;
  await pick(gun);
  const sight = f.sight.includes('acog') ? 'acog' : f.sight.includes('reddot') ? 'reddot' : f.sight.includes('iron') ? 'iron' : null;
  if (sight) await part('sight', f.sight[0] === sight ? '' : sight);
  if (f.muzzle) await part('muzzle', 'suppressor');
  if (f.grip) await part('grip', 'foregrip');
  if (f.mag) await part('mag', 'extmag');
  await shot(`${gun}_all`);
  if (gun === 'm870' || gun === 'mp5k' || gun === 'awp') { await part('sight', 'holo'); await shot(`${gun}_holo`); }
  if (gun === 'mp5k' || gun === 'm249') {
    for (const m of ['flashhider', 'compensator']) { await part('muzzle', m); await shot(`${gun}_${m}`); }
  }
}
await pick('awp');
check(await stateOf('sight', 'holo') === 'on', 'the AWP takes a rifle\'s optic instead of its scope');
await part('sight', 'iron');
check(await stateOf('sight', 'iron') === 'on', 'the AWP takes iron sights instead of its scope');
await pick('m4a1');
check(await page.evaluate(() => document.querySelector('#arm-parts [data-slot="sight"][data-v=""]')?.textContent) === 'Iron sights', 'a rifle\'s own sight is iron sights');
await pick('m9'); await click('#arm-tabs [data-v="parts"]');
check(/Nothing fits/.test(await text('arm-parts')), 'the knife takes none');
check(!errors.length, 'every gun builds with its attachments');
await pick('m4a1');

// The Edit loadout screen: the same picks as chips under each gun, and Customize opens the Armoury on it
const chip = (slot, id, gun = 'm4a1') => `#edit-detail .cd-pick[data-gun="${gun}"][data-slot="${slot}"][data-v="${id}"]`;
const pressed = (slot, id, gun) => page.evaluate((sel) => document.querySelector(sel)?.getAttribute('aria-pressed') ?? 'missing', chip(slot, id, gun));
await home();
await click('#play-sp', 700); await click('#mode-mp', 2500);
/** The Edit loadout screen of the loadout picked, at one of its slots' choices. */
const row = async (slot) => {
  if (await screen() === 'mp') await click('#class-detail [data-act="edit"]', 900);
  if (!await page.$('[data-slot-open]')) await click('#btn-back', 300);
  await click(`[data-slot-open="${slot}"]`, 400);
};
/** Back to the loadout screen, from a slot's choices. */
const leaveEdit = async () => { while (await screen() === 'edit') await click('#btn-back', 400); };
await row('primary');
check(await screen() === 'edit' && await pressed('sight', 'acog') === 'true' && await pressed('mag', 'extmag') === 'true' && await pressed('grip', 'foregrip') === 'true', `the Edit loadout screen shows what is on the M4A1 (acog ${await pressed('sight', 'acog')})`);
await shot('loadout_card');
await click(chip('sight', ''), 600);
check(await pressed('sight', '') === 'true' && await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('airblops.attachments'))).every((a) => !a.m4a1?.sight)), 'a chip puts the gun\'s own sight back');
await click(chip('sight', 'acog'), 600);
check(await pressed('sight', 'acog') === 'true', 'and the ACOG on again');
await row('secondary'); await click('#edit-detail .cd-custom[data-gun="usp"]', 1500);
check(await screen() === 'armoury' && /\bUSP\b(?!-S)/.test(await text('arm-gun')), `Customize opens the Armoury on that gun (${await text('arm-gun')})`);
await click('#btn-back', 1500);
check(await screen() === 'edit' && await page.$('[data-choice="usp"]') !== null, `Back goes to the same slot again (${await screen()})`);
await leaveEdit();
check(/ACOG/i.test(await page.$eval('#class-detail', (e) => e.innerText)), 'the loadout card names what is on its guns');

// A free-for-all match carries them
await home();
await click('#play-sp', 700); await click('#mode-mp', 2500);
await page.evaluate(() => { window.airblops.Config.profile.mode = 'FFA'; window.airblops.Match.start(); }); await sleep(2500);
await page.evaluate(() => window.airblops.Player.setGod?.(true));
const wep = () => page.evaluate(() => { const A = window.airblops, w = A.Player.currentWeapon(), s = A.Player.currentSlot(); return { id: w.id, mag: s.mag, size: w.magSize, sight: w.sight ?? null, fov: w.adsFov, sup: !!w.suppressed, sightY: w.sightY, base: A.Config.WEAPONS[w.id].sightY, plain: w === A.Config.WEAPONS[w.id] }; });
let wp = await wep();
check(wp.id === 'm4a1' && wp.mag === 45 && wp.sight === 'acog' && wp.fov === 22.5 && wp.sup && wp.sightY !== wp.base, `the M4A1 in hand has them (${JSON.stringify(wp)})`);
check(await page.evaluate(() => window.airblops.Config.WEAPONS.m4a1.magSize === 30 && window.airblops.Config.WEAPONS.m4a1.adsFov === 56), 'the shared numbers are untouched');
await shot('match_hip');
await page.evaluate(() => window.airblops.Player.setAds(true)); await sleep(900);
check(await page.evaluate(() => document.getElementById('scope').hidden), 'aiming through the ACOG keeps the surroundings in view (no scope overlay)');
await shot('match_acog');
await page.evaluate(() => window.airblops.Player.setAds(false)); await sleep(500);
await page.evaluate(() => window.airblops.Player.switchSlot(2)); await sleep(800);
wp = await wep();
check(wp.id === 'usp' && wp.sup && wp.mag === 18 && wp.sight === 'reddot' && wp.sightY !== wp.base, `the USP has its suppressor, slide red dot and long magazine (${JSON.stringify(wp)})`);
await page.evaluate(() => window.airblops.Player.setAds(true)); await sleep(700); await shot('match_pistol_ads');
await page.evaluate(() => window.airblops.Player.setAds(false));

// Alive: the loadout key does nothing, the pause menu's picker changes the loadout, for the next spawn
const gunInHand = () => page.evaluate(() => { const s = window.airblops.S.player.slots[1]; return { id: s.id, sight: s.look?.sight ?? null, mag: s.mag }; });
const life = () => page.evaluate(() => { const { S, World } = window.airblops, hidden = (id) => document.getElementById(id).hidden; return { lobby: S.game.lobby, phase: S.game.phase, paused: S.game.paused, dead: S.player.dead, menu: !hidden('lobby'), hud: !hidden('hud'), card: !hidden('death'), pause: !hidden('pause'), map: World.mapId(), deaths: S.player.deaths, fov: S.three.camera.fov, wait: S.player.respawnTimer }; });
const die = async () => { await page.evaluate(() => window.airblops.Match.suicide()); await sleep(400); };
/** A loadout of one's own with that gun; the default again for its M4A1. */
const pickLoadoutOf = async (gun) => {
  await leaveEdit();
  if (gun === 'm4a1') { await click('#class-list [data-loadout="default"]', 200); return; }
  await click('#class-list [data-act="new"]', 400); await page.keyboard.press('Enter'); await row('primary'); await openGunClass(page, gun); await click(`[data-choice="${gun}"]`, 400);
};
await page.keyboard.press('m'); await sleep(300);
let at = await life();
check(!at.lobby && at.hud, 'alive, the loadout key does nothing');

// Dead: the key opens the loadout screen over the same match, and Deploy spawns with what was picked
const before = await life();
await die();
check(/^M\s*Change loadout$/i.test((await text('death-loadout')).trim()), `the death card names the key ("${await text('death-loadout')}")`);
await shot('death_card');
await page.keyboard.press('m'); await sleep(1200);
at = await life();
check(at.lobby && at.menu && !at.hud && at.phase === 'playing' && at.dead && at.map === before.map, `the key opens the loadout screen, in the same match (${JSON.stringify(at)})`);
check(await page.evaluate(() => ['.match-opts', '.tb-right', '#btn-back'].every((q) => [...document.querySelectorAll(`#scr-mp ${q}, .topbar ${q}`)].every((e) => !e.getClientRects().length))), 'no map or bots choice, no account buttons');
await shot('respawn_lobby');
await sleep(3500);
check((await life()).dead, 'the respawn waits while it is open');
await row('primary');
check(await page.$eval('#edit-detail .cd-custom', (e) => !e.getClientRects().length), 'no link to the Armoury');
await click(chip('sight', 'holo')); await click(chip('mag', '')); await leaveEdit(); await shot('respawn_lobby_changed');
await click('#btn-play', 900);
at = await life();
let held = await gunInHand();
check(!at.lobby && !at.menu && at.hud && !at.card && !at.dead && !at.paused && at.fov === 80 && at.deaths === before.deaths + 1, `Deploy goes back into the match (${JSON.stringify(at)})`);
check(held.sight === 'holo' && held.mag === 30, `with the new attachments (${JSON.stringify(held)})`);
await shot('respawned');
await die(); await page.keyboard.press('m'); await sleep(400); await pickLoadoutOf('mp5k'); await sleep(700);
await click(chip('sight', 'reddot', 'mp5k')); await shot('respawn_lobby_loadout'); await leaveEdit();
await page.keyboard.press('Escape'); await sleep(200);
at = await life();
check(!at.lobby && at.hud && !at.pause && at.dead === at.card, `Esc goes back to the match, not to the pause menu (${JSON.stringify(at)})`);
await sleep(3500);
held = await gunInHand();
check(!(await life()).dead && held.id === 'mp5k' && held.sight === 'reddot', `the new loadout spawns with its attachments (${JSON.stringify(held)})`);
await die(); await page.keyboard.press('m'); await sleep(300); await page.keyboard.press('m'); await sleep(150);
at = await life();
check(!at.lobby && at.card && at.dead && at.wait > 0, `back too early: the death card counts the rest down (${JSON.stringify(at)})`);
await sleep(3500);
check(!(await life()).dead, 'and then the spawn');
await die(); await page.keyboard.press('m'); await sleep(300); await pickLoadoutOf('m4a1'); await sleep(300);   // the default again, for the checks below
await page.evaluate(() => window.airblops.Match.leave()); await sleep(1200);

// Zombies leaves them off
await page.evaluate(() => { window.airblops.Config.profile.mode = 'ZM'; window.airblops.Match.start(); }); await sleep(3000);
check(await page.evaluate(() => window.airblops.S.game.mode === 'ZM' && [1, 2].every((n) => !window.airblops.S.player?.slots?.[n]?.wep)), 'zombies: guns as they came');
await page.evaluate(() => window.airblops.Match.leave()); await sleep(1200);
await page.evaluate(() => { window.airblops.Config.profile.mode = 'FFA'; });

// Logging out takes them away
await home(); await page.keyboard.press('3'); await sleep(2000);
await click('#btn-logout', 1200);
await click('#arm-tabs [data-v="parts"]');
check(!/attachment/.test(await text('arm-guns')) && await stateOf('sight', '') === 'on', 'logged out: no attachments');
await home(); await click('#play-sp', 700); await click('#mode-mp', 2500); await row('primary');
check(await page.evaluate((sel) => document.querySelector(sel)?.dataset.state, chip('sight', 'acog')) === 'guest' && await pressed('sight', '') === 'true', 'the Edit loadout screen: a guest sees them locked');
await click(chip('sight', 'acog'), 500);
check(await pressed('sight', '') === 'true', 'and clicking one changes nothing');
await shot('loadout_card_guest');

const real = errors.filter((e) => !e.includes(String(PORT)) && !/NetworkError|Cross-Origin/.test(e));
check(!real.length, `no page errors ${real.slice(0, 5).join(' | ')}`);
console.log(`${n} shots in ${dir}`);
await browser.close();
process.exit(bad ? 1 : 0);
