/**
 * The Edit loadout screen, as an offline guest: opening it, previewing a gun, perk, body or reward against the one in
 * the loadout, putting it in, attachments, the Armoury and back, Back and Esc, on every map; then the same over a match
 * while dead, with the map left alone. What is saved, names and deleting are in ui/loadouts.mjs.
 *
 *   AIRBLOPS_URL=http://127.0.0.1:5180 node ui/loadout-edit.mjs [outdir] [width] [height]    defaults: tools/out/loadout-edit 1280 720
 *
 * Exits 1 on a failure or page error.
 */
import fs from 'node:fs';
import { changes } from '../../client/src/app/gun-stats.js';
import { Config } from '../../client/src/core/config.js';
import { PRIMARY_CLASSES } from '../../client/src/core/loadouts.js';
import { loaded, openGame, openGunClass, outDir, sleep } from '../lib/game.mjs';

const [dirArg, w = 1280, h = 720] = process.argv.slice(2);
const dir = outDir('loadout-edit', dirArg);
fs.mkdirSync(dir, { recursive: true });
let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };
const { browser, page, errors } = await openGame({ start: false, width: +w, height: +h, storage: { airblops_profile_v1: { mode: 'FFA', map: 'ponte' } } });
const shot = (name) => page.screenshot({ path: `${dir}/${name}.png` });
const click = async (sel, wait = 300) => { await page.click(sel); await sleep(wait); };
const openClass = (id) => openGunClass(page, id);
const now = () => page.evaluate(() => window.airblops.Loadouts.current());
const screen = () => page.$eval('#lobby', (e) => e.dataset.screen);
const text = (sel) => page.$eval(sel, (e) => e.textContent);
const map = () => page.evaluate(() => window.airblops.World.mapId());
const away = () => page.mouse.move(+w / 2, 90);
/** Anything out of the window, or that has to be scrolled to. */
const out = () => page.evaluate(() => [...document.querySelectorAll('#scr-edit .col-left, #scr-edit .col-right')].filter((e) => e.scrollHeight > e.clientHeight + 1).length
  + [...document.querySelectorAll('#scr-edit button, #edit-detail')].filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > innerHeight || r.right > innerWidth || r.top < 0; }).length);

try {
  await click('#play-sp', 700);
  await click('#mode-mp', 500);
  await page.waitForFunction(() => window.airblops.World.mapId() === 'ponte', { timeout: 60000 });
  await click('#class-list [data-act="new"]', 1800);
  await page.keyboard.press('Enter');
  check(await screen() === 'edit' && await page.$eval('#edit-name', (e) => e.value) === 'Loadout 1', 'New loadout opens the screen on it');
  check(await map() === 'ponte', 'the map stays behind it');
  check(!await out(), `the slots in reach at ${w}×${h}`);
  await shot('1_slots');

  await click('[data-slot-open="primary"]');
  const shown = () => page.$$eval('#edit-list [data-choice]', (all) => all.map((b) => b.dataset.choice).join());
  check((await page.$$('#edit-list [data-group]')).length === PRIMARY_CLASSES.length && await shown() === PRIMARY_CLASSES[0].ids.join(), 'the primary slot lists the classes, open on the one of its gun');
  await away();
  await shot('2_classes');
  await openClass('awp');
  check(await shown() === PRIMARY_CLASSES.find((c) => c.ids.includes('awp')).ids.join(), 'a click on a class opens it and closes the one before');
  await page.hover('[data-choice="awp"]');
  await sleep(900);
  check(await text('#edit-detail h3') === await text('[data-choice="awp"] .ci-name') && (await now()).primary === 'm4a1', 'resting on a gun shows it and changes nothing');
  const compared = await text('#edit-detail');
  const differs = changes(Config.WEAPONS.awp, Config.WEAPONS.m4a1).filter((c) => !c.text.startsWith('Magazine')).map((c) => c.text.match(/[+−]\d+$/)?.[0]).filter(Boolean);
  check(differs.length >= 6 && differs.every((d) => compared.includes(d)), `with its numbers against the one in the loadout (${differs.join(' ')})`);
  await shot('2_compare');
  await away();
  await sleep(400);
  check(/^m4a1$/i.test(await text('#edit-detail h3')), 'leaving the list goes back to it');
  for (const id of [...PRIMARY_CLASSES.flatMap((c) => c.ids).filter((g) => g !== 'm4a1'), 'm4a1']) {
    await openClass(id);
    await click(`[data-choice="${id}"]`);
    await away();
    await sleep(250);
    check((await now()).primary === id && !await out(), `${id} goes in, everything in reach`);
  }
  await click('#edit-detail [data-slot="sight"]:last-child', 500);
  check(await page.$eval('#edit-detail [data-slot="sight"]:last-child', (b) => b.getAttribute('aria-pressed')) === 'true', 'an attachment goes on');
  await away();
  await sleep(700);
  await shot('3_equipped');

  await page.keyboard.press('Escape');
  await sleep(300);
  check(await screen() === 'edit' && !!await page.$('[data-slot-open]'), 'Esc: back to the slots');
  await click('[data-slot-open="secondary"]');
  await click('[data-choice="deagle"]');
  await away();
  await sleep(800);
  check((await now()).secondary === 'deagle' && !await out(), 'the secondary too');
  await shot('4_secondary');
  await click('#edit-detail .cd-custom', 1200);
  check(await screen() === 'armoury', 'Customize opens the Armoury');
  await click('#btn-back', 900);
  check(await screen() === 'edit' && await text('#edit-title') === 'Secondary', 'and Back comes to the same slot');
  await click('#btn-back');

  // The parts that aren't guns
  const middleOf = () => page.evaluate(() => document.getElementById('edit-big').querySelectorAll('svg').length);
  for (const [slot, was, id] of [['lethal', 'frag', 'sticky'], ['tactical', 'flash', 'stun']]) {
    await click(`[data-slot-open="${slot}"]`);
    await page.hover(`[data-choice="${id}"]`); await sleep(400);
    check(await middleOf() === 1 && (await now())[slot] === was && !await out(), `${slot}: resting on ${id} shows it, ${was} stays`);
    await shot(`g_${id}`);
    await click(`[data-choice="${id}"]`);
    check((await now())[slot] === id, `${id} goes in`);
    await click('#btn-back');
  }
  const middle = () => page.evaluate(() => { const e = document.getElementById('edit-big'); return e.querySelectorAll('svg').length; });
  await click('[data-slot-open="perk"]');
  for (const id of ['sleight', 'steady', 'marathon', 'flak', 'danger', 'silence']) {
    await page.hover(`[data-choice="${id}"]`); await sleep(400);
    check(await middle() === 1 && (await page.$$('#edit-detail .pg-row s')).length >= 1 && (await now()).perk === 'sleight' && !await out(), `${id}: its icon and its numbers, without and with it`);
    await shot(`p_${id}`);
  }
  await click('[data-choice="danger"]');
  check((await now()).perk === 'danger', 'a click puts a perk in');
  await click('#btn-back'); await click('[data-slot-open="body"]', 1500);
  check(/regular/i.test(await text('#edit-detail h3')), 'a slot opens on what is in it, not on what landed under the mouse');
  await away();
  await page.hover('[data-choice="heavy"]'); await sleep(1500);
  check(await middle() === 0 && /\+30/.test(await text('#edit-detail')) && /−11/.test(await text('#edit-detail')) && !await out(), 'the body: more health, less speed, and nothing over the operator');
  await shot('p_body');
  await click('[data-choice="heavy"]');
  await click('#btn-back');
  await page.hover('[data-slot-open="streaks"]'); await sleep(500);
  check(await middle() === 3 && !await out(), 'the three rewards together');
  await shot('p_rewards');
  await click('[data-slot-open="streaks"]');
  await click('[data-choice="airstrike"]');
  check((await now()).streaks.join() === 'uav,afterburner,bombcar', 'a fourth is refused');
  await click('[data-choice="uav"]');
  check((await now()).streaks.join() === 'afterburner,bombcar,airstrike' && await middle() === 1 && !await out(), 'the one clicked goes, the fourth comes in');
  await shot('p_reward');
  await click('#btn-back');
  await click('#btn-back', 900);
  check(await screen() === 'mp', 'Back twice: the loadout screen');
  await shot('5_card');

  for (const id of ['aeroporto', 'oriente']) {
    await click(`#opt-map [data-v="${id}"]`);
    await page.waitForFunction((want) => window.airblops.World.mapId() === want, { timeout: 90000 }, id);
    await click('#class-detail [data-act="edit"]', 2200);
    check(await map() === id, `on ${id}`);
    await shot(`6_${id}`);
    await click('#btn-back', 600);
  }

  // Dead in a match: the same screen over it
  await page.evaluate(() => { const A = window.airblops; Object.assign(A.Config.profile, { players: 1, mode: 'FFA' }); A.Match.start(); });
  await loaded(page);
  await sleep(1500);
  const matchMap = await map();
  await page.evaluate(() => { const A = window.airblops; A.Player.setGod(false); A.S.player.spawnProtected = 0; A.Match.suicide(); });
  await sleep(400);
  await page.keyboard.press('m');
  await sleep(900);
  await click('#class-detail [data-act="edit"]', 2200);
  check(await screen() === 'edit' && await map() === matchMap, `dead, it opens over the match (${await map()})`);
  await click('[data-slot-open="primary"]');
  await openClass('mp5k');
  await click('[data-choice="mp5k"]');
  await away();
  await sleep(900);
  await shot('7_dead');
  await page.keyboard.press('Escape');
  await sleep(200);
  await page.keyboard.press('Escape');
  await sleep(500);
  const st = await page.evaluate(() => ({ lobby: window.airblops.S.game.lobby, dead: window.airblops.S.player.dead }));
  check(await screen() === 'mp' && st.lobby && st.dead, 'Esc twice: the loadout screen, still dead');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !window.airblops.S.player.dead, { timeout: 15000 });
  await sleep(600);
  const held = await page.evaluate(() => { const { S, Config } = window.airblops, P = S.player; return { guns: `${P.slots[1].id},${P.slots[2].id}`, fov: S.three.camera.fov, want: Config.settings.fov }; });
  check(held.guns === 'mp5k,deagle', `the spawn brings it (${held.guns})`);
  check(Math.abs(held.fov - held.want) < 8, `the match has its own field of view back (${held.fov.toFixed(1)})`);
  await shot('8_spawned');
} catch (e) {
  check(false, `stopped: ${e.message}`);
  await shot('stopped');
} finally {
  check(!errors.length, `no page errors ${errors.slice(0, 3).join(' | ')}`);
  console.log(`shots in ${dir}`);
  await browser.close();
}
process.exit(bad ? 1 : 0);
