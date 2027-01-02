/**
 * What a loadout's cards open, as an offline guest: a gun, perk, body, grenade or reward looked at against the one in
 * the loadout and put in, the classes of guns, the attachments under the gun, its skin in the Armoury and back, Back and
 * Esc; then the same over a match while dead, with the map left alone. What is saved, names and deleting are in
 * ui/loadouts.mjs.
 *
 *   AIRBLOPS_URL=http://127.0.0.1:5180 node ui/loadout-edit.mjs [outdir] [width] [height]    defaults: tools/out/loadout-edit 1280 720
 *
 * Exits 1 on a failure or page error.
 */
import fs from 'node:fs';
import { changes } from '../../client/src/app/gun-stats.js';
import { Config } from '../../client/src/core/config.js';
import { PRIMARY_CLASSES } from '../../client/src/core/loadouts.js';
import { loaded, openGame, openGunClass, openPlace, outDir, sleep } from '../lib/game.mjs';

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
const title = () => text('#edit-title');
/** Anything out of the window or under the line at the bottom, or cards over each other. */
const out = () => page.evaluate(() => {
  const all = [...document.querySelectorAll('#scr-edit button, #edit-detail')].map((e) => e.getBoundingClientRect()).filter((r) => r.width), low = innerHeight - 50 * innerWidth / 1600;
  const over = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
  return all.filter((r) => r.bottom > low || r.right > innerWidth || r.top < 0).length + all.filter((a, i) => all.some((b, j) => j > i && over(a, b))).length;
});

try {
  await click('#play-sp', 700);
  await click('#mode-mp', 1500);
  await click('#class-list [data-act="new"]', 1800);
  await page.keyboard.press('Enter');
  await click('[data-slot-open="primary"]', 1500);
  check(await screen() === 'edit' && await title() === 'Primary' && await text('#edit-of') === 'Loadout 1', 'the primary card opens the primaries of that loadout');
  check(await map() === 'hangar' && !await out(), `the hangar stays behind it, everything in reach at ${w}×${h}`);
  const shown = () => page.$$eval('#edit-list [data-choice]', (all) => all.map((b) => b.dataset.choice).join());
  check((await page.$$('#edit-tabs [data-group]')).length === PRIMARY_CLASSES.length && await shown() === PRIMARY_CLASSES[0].ids.join(), 'a tab a class, open on the one of its gun');
  await away();
  await shot('2_classes');
  await openClass('awp');
  check(await shown() === PRIMARY_CLASSES.find((c) => c.ids.includes('awp')).ids.join(), 'a click on another shows its guns');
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

  // The attachments under the gun: one place open at a time, what it would change, then on
  const picks = () => page.evaluate(() => localStorage.getItem('airblops.attachments') ?? '');
  const places = () => page.$$eval('#edit-parts [data-part]', (all) => all.map((b) => `${b.dataset.part}${b.getAttribute('aria-expanded') === 'true' ? '*' : ''}`).join());
  check(await places() === 'sight,muzzle,mag,grip', `the M4A1's places (${await places()})`);
  await openPlace(page, 'sight');
  const plain = await picks();
  await page.hover('#edit-parts [data-slot="sight"][data-v="acog"]'); await sleep(900);
  check(await picks() === plain && (await page.$$('#edit-detail .stat u')).length >= 2 && !await out(), 'resting on a sight shows what it would change, and changes nothing');
  await shot('3_sight');
  await click('#edit-parts [data-slot="sight"][data-v="acog"]', 500);
  check(await page.$eval('#edit-parts [data-slot="sight"][data-v="acog"]', (b) => b.getAttribute('aria-pressed')) === 'true' && /acog/.test(await picks()) && /ACOG/i.test(await text('[data-part="sight"]')), 'a click puts it on, and the place says so');
  // (the mouse often crosses another gun on its way down: the part is still for the loadout's own)
  await page.hover('[data-choice="scar"]'); await sleep(400);
  await click('[data-part="muzzle"]');
  await click('#edit-parts [data-slot="muzzle"][data-v="suppressor"]', 500);
  check(/^m4a1$/i.test(await text('#edit-detail h3')) && /Suppressor/.test(await text('[data-part="muzzle"]')) && !/scar/.test(await picks()), `after passing over the SCAR-H, a muzzle goes on the M4A1 (${await picks()})`);
  await click('[data-part="grip"]');
  check(await places() === 'sight,muzzle,mag,grip*', 'another place closes the one before');
  await shot('3_grip');
  await page.keyboard.press('Escape'); await sleep(300);
  check(await screen() === 'edit' && await places() === 'sight,muzzle,mag,grip', 'Esc closes the place first');
  await away();
  await sleep(700);
  await shot('3_equipped');

  await page.keyboard.press('Escape');
  await sleep(500);
  check(await screen() === 'mp', 'then goes back to the loadout');
  await click('[data-slot-open="secondary"]', 700);
  await click('[data-choice="deagle"]');
  await away();
  await sleep(800);
  check((await now()).secondary === 'deagle' && !await out(), 'the secondary too');
  await shot('4_secondary');
  await click('#edit-parts [data-act="skin"]', 1200);
  check(await screen() === 'armoury' && /desert eagle/i.test(await text('#arm-gun')), 'Skin opens the Armoury on that gun');
  await click('#arm-tabs [data-v="parts"]');
  await click('#btn-back', 900);
  check(await screen() === 'edit' && await title() === 'Secondary', 'and Back comes to the same place');
  await click('#edit-parts [data-act="skin"]', 1200);
  check(await page.$eval('#arm-tabs [data-v="skins"]', (b) => b.getAttribute('aria-selected')) === 'true', 'Skin opens the skins, whichever tab was open last');
  await click('#btn-back', 900);
  await click('#btn-back', 700);

  // The parts that aren't guns
  const marked = () => page.$$eval('#edit-list .on', (all) => all.map((b) => b.dataset.choice).join());
  const looked = async (id) => await text('#edit-detail h3') === await text(`[data-choice="${id}"] .ci-name`);
  for (const [slot, was, id] of [['lethal', 'frag', 'sticky'], ['tactical', 'flash', 'stun']]) {
    await click(`[data-slot-open="${slot}"]`, 700);
    await page.hover(`[data-choice="${id}"]`); await sleep(400);
    check(await looked(id) && (await now())[slot] === was && !await out(), `${slot}: resting on ${id} shows its numbers, ${was} stays`);
    await shot(`g_${id}`);
    await click(`[data-choice="${id}"]`);
    check((await now())[slot] === id && await marked() === id, `${id} goes in`);
    await click('#btn-back', 700);
  }
  await click('[data-slot-open="perk"]', 700);
  for (const id of ['sleight', 'steady', 'marathon', 'flak', 'danger', 'silence']) {
    await page.hover(`[data-choice="${id}"]`); await sleep(400);
    check(await looked(id) && (await page.$$('#edit-detail .pg-row s')).length >= 1 && (await now()).perk === 'sleight' && !await out(), `${id}: its numbers, without and with it`);
    await shot(`p_${id}`);
  }
  await click('[data-choice="danger"]');
  check((await now()).perk === 'danger' && await marked() === 'danger', 'a click puts a perk in');
  await click('#btn-back', 700); await click('[data-slot-open="body"]', 1500);
  check(/regular/i.test(await text('#edit-detail h3')), 'a card opens on what is in it, not on what landed under the mouse');
  await away();
  await page.hover('[data-choice="heavy"]'); await sleep(1500);
  check(/\+30/.test(await text('#edit-detail')) && /−11/.test(await text('#edit-detail')) && !await out(), 'the body: more health, less speed');
  await shot('p_body');
  await click('[data-choice="heavy"]');
  await click('#btn-back', 700);
  await click('[data-slot-open="streaks"]', 700);
  await away(); await sleep(400);
  check(await marked() === 'uav,afterburner,bombcar' && !await out(), 'the four rewards, the three in the loadout marked');
  await shot('p_rewards');
  await click('[data-choice="airstrike"]');
  check((await now()).streaks.join() === 'uav,afterburner,bombcar', 'a fourth is refused');
  await click('[data-choice="uav"]');
  check((await now()).streaks.join() === 'afterburner,bombcar,airstrike' && await marked() === 'afterburner,bombcar,airstrike' && !await out(), 'the one clicked goes, the fourth comes in');
  await shot('p_reward');
  await click('#btn-back', 900);
  check(await screen() === 'mp', 'Back: the loadout screen');
  await shot('5_cards');

  await click('#opt-map [data-v="oriente"]', 2500);
  check(await map() === 'hangar', 'another map picked: the screen stays in the hangar');

  // Dead in a match: the same screen over it
  await page.evaluate(() => { const A = window.airblops; Object.assign(A.Config.profile, { players: 1, mode: 'FFA' }); A.Match.start(); });
  await loaded(page);
  await sleep(1500);
  const matchMap = await map();
  await page.evaluate(() => { const A = window.airblops; A.Player.setGod(false); A.S.player.spawnProtected = 0; A.Match.suicide(); });
  await sleep(400);
  await page.keyboard.press('m');
  await sleep(900);
  await click('[data-slot-open="primary"]', 2200);
  check(await screen() === 'edit' && await map() === matchMap, `dead, a card opens over the match (${await map()})`);
  await openClass('mp5k');
  await click('[data-choice="mp5k"]');
  await away();
  await sleep(900);
  check(!await out(), 'everything in reach there');
  await shot('7_dead');
  await page.keyboard.press('Escape');
  await sleep(500);
  const st = await page.evaluate(() => ({ lobby: window.airblops.S.game.lobby, dead: window.airblops.S.player.dead }));
  check(await screen() === 'mp' && st.lobby && st.dead, 'Esc: the loadout screen, still dead');
  await page.evaluate(() => document.activeElement.blur());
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
