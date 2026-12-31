/**
 * The loadout screen, as an offline guest: the default that can't be edited, making a loadout, its name and every
 * part, three rewards of four, the limit of five, deleting, a reload, saved data that is broken; then a match: the
 * pause menu's picker and the screen while dead, both for the next spawn only.
 *
 *   AIRBLOPS_URL=http://127.0.0.1:5180 node ui/loadouts.mjs [outdir] [width] [height]    defaults: tools/out/loadouts 1280 720
 *
 * Exits 1 on a failure or page error.
 */
import fs from 'node:fs';
import { loaded, openGame, outDir, sleep } from '../lib/game.mjs';

const [dirArg, w = 1280, h = 720] = process.argv.slice(2);
const dir = outDir('loadouts', dirArg);
fs.mkdirSync(dir, { recursive: true });
let bad = 0, n = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };
// (an old profile, from when there were classes)
const { browser, page, errors } = await openGame({ start: false, width: +w, height: +h, storage: { airblops_profile_v1: { classId: 'sniper', mode: 'FFA' } } });
const shot = (name) => page.screenshot({ path: `${dir}/${String(++n).padStart(2, '0')}_${name}.png` });
const click = async (sel, wait = 250) => { await page.click(sel); await sleep(wait); };
const now = () => page.evaluate(() => window.airblops.Loadouts.current());
const names = (list = 'class-list') => page.evaluate((id) => [...document.querySelectorAll(`#${id} [data-loadout] .ci-name`)].map((e) => e.textContent).join(','), list);
/** Open a row unless it is, then click one of its choices. */
async function choose(row, id, card = '#class-detail') {
  if (await page.$eval(`${card} [data-row="${row}"]`, (b) => b.getAttribute('aria-expanded')) !== 'true') await click(`${card} [data-row="${row}"]`);
  await click(`${card} [data-pick="${row}"][data-id="${id}"]`);
}
/** How many of these stick out of the window, or have to be scrolled to in the card. */
const hidden = (sel) => page.evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => {
  const r = e.getBoundingClientRect(), box = e.closest('.class-detail')?.getBoundingClientRect();
  return r.bottom > Math.min(innerHeight, box?.bottom ?? innerHeight) + 1 || r.right > Math.min(innerWidth, box?.right ?? innerWidth) + 1 || r.top < 0;
}).length, sel);
const scrolls = (sel) => page.$eval(sel, (e) => e.scrollHeight - e.clientHeight);
const toScreen = async () => { await click('#play-sp', 700); await click('#mode-mp', 1500); };

try {
  await toScreen();
  check((await now()).id === 'default' && await names() === 'A320 Striker', 'a player with an old saved class has the default');
  check(await page.$eval('#class-detail', (e) => !e.querySelector('.lo-name, .lo-del') && [...e.querySelectorAll('[data-pick]')].every((b) => b.disabled)), 'the default can\'t be edited or deleted');
  const cut = await hidden('#class-detail > *');
  check(!cut, `the default's card in reach at ${w}×${h} (${cut} out)`);
  await shot('default');

  await click('#class-detail [data-act="new"]');
  check((await now()).name === 'Loadout 1' && (await now()).primary === 'm4a1', 'a new loadout copies the one selected');
  await page.keyboard.type('Ponte <b>& me</b>, far too long');   // (the name is selected)
  await page.keyboard.press('Enter'); await sleep(200);
  check((await now()).name === 'Ponte <b>& me</b>,' && (await names()).endsWith('Ponte <b>& me</b>,'), `the name: cut to 18, never markup (${(await now()).name})`);
  await page.click('#class-detail .lo-name', { count: 3 }); await page.keyboard.press('Backspace'); await page.keyboard.press('Escape'); await sleep(200);
  check((await now()).name.startsWith('Ponte') && await page.$eval('#class-detail .lo-name', (e) => e.value.startsWith('Ponte')) && await page.$eval('#lobby', (e) => e.dataset.screen) === 'mp', 'left empty it keeps its name, and Esc stays on the screen');
  await page.click('#class-detail .lo-name', { count: 3 }); await page.keyboard.type('Night shift'); await page.keyboard.press('Enter'); await sleep(200);

  for (const [row, id] of [['primary', 'awp'], ['secondary', 'deagle'], ['perk', 'danger'], ['body', 'light']]) {
    await choose(row, id);
    check((await now())[row] === id, `${row}: ${id}`);
    const out = await hidden('#class-detail > *, #class-detail button, #class-list .class-item');
    check(!out && await scrolls('#class-detail') <= 0, `everything in reach at ${w}×${h} with ${row} open (${out} out, ${await scrolls('#class-detail')} px over)`);
    await shot(row);
  }
  check(await page.$eval('#class-detail', (e) => /Frags\s*3/i.test(e.innerText)), 'Danger close brings the third frag');
  await choose('streaks', 'airstrike');
  check((await now()).streaks.join() === 'uav,afterburner,bombcar', 'a fourth reward is refused');
  await choose('streaks', 'uav');
  check((await now()).streaks.join() === 'afterburner,bombcar,airstrike', 'leaving one out brings the other in');
  await shot('rewards');

  while (await page.$eval('#class-list [data-act="new"]', (b) => !b.disabled)) await click('#class-list [data-act="new"]');
  check((await names()).split(',').length === 6, `five of one's own, no more (${await names()})`);
  const full = await hidden('#class-detail > *, #class-list .class-item');
  const over = await page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('#scr-mp > *')].map((e) => e.scrollHeight - e.clientHeight)));
  check(!full && !over, `the full list and the match options in reach (${full} out, ${over} px over)`);
  await shot('full');
  await click('#class-detail [data-act="delete"]');
  check((await names()).split(',').length === 6, 'one click on Delete deletes nothing');
  await click('#class-detail [data-act="delete"]');
  check((await names()).split(',').length === 5 && (await now()).id === 'default', 'the second does, and the default is picked');

  await click('#class-list [data-loadout="own-1"]');
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.airblops?.World, { timeout: 30000 });
  await loaded(page); await sleep(2000);
  check((await now()).name === 'Night shift' && (await now()).primary === 'awp', 'a reload keeps them');

  // A match: it starts with the loadout, and changes wait for the next spawn
  await page.evaluate(() => { const A = window.airblops; Object.assign(A.Config.profile, { players: 1, mode: 'FFA' }); A.Match.start(); });
  await sleep(1500);
  const held = () => page.evaluate(() => { const P = window.airblops.S.player; return [P.slots[1].id, P.slots[2].id, P.maxHp, P.maxGrenades].join(); });
  const spawn = () => page.evaluate(() => { const { S, Player } = window.airblops, P = S.player; Player.spawnAt({ x: P.pos.x, y: P.pos.y, z: P.pos.z }); });
  check(await held() === 'awp,deagle,90,3', `the match starts with it (${await held()})`);
  await page.evaluate(() => document.getElementById('btn-loadout').click()); await sleep(400);
  await choose('primary', 'm870', '#loadout-detail');
  await choose('body', 'heavy', '#loadout-detail');
  check(await held() === 'awp,deagle,90,3', 'editing the one in use changes nothing yet');
  const picker = await hidden('#loadout .panel, #loadout-list .class-item');
  check(!picker, `the picker fits (${picker} out)`);
  await shot('picker');
  await spawn();
  check(await held() === 'm870,deagle,130,3', `the next spawn brings it (${await held()})`);
  await page.evaluate(() => { for (const id of ['btn-loadout-close', 'loadout-close']) document.getElementById(id)?.click(); }); await sleep(300);
  await page.evaluate(() => { const A = window.airblops; A.Player.setGod(false); A.S.player.spawnProtected = 0; A.Match.suicide(); }); await sleep(400);
  await page.keyboard.press('m'); await sleep(700);
  const live = await page.evaluate(() => ({ dead: window.airblops.S.player.dead, lobby: !!window.airblops.S.game.lobby }));
  check(live.dead && live.lobby, `dead, the key opens the screen (${JSON.stringify(live)})`);
  if (live.lobby) {
    await choose('primary', 'mp5k'); await shot('dead');
    check((await now()).primary === 'mp5k', 'and it can be edited there');
    await spawn();
    check((await held()).startsWith('mp5k'), `the spawn brings it (${await held()})`);
  }
  await page.evaluate(() => window.airblops.Match.leave()); await sleep(800);

  // Saved data that is broken or made up
  await page.evaluate(() => localStorage.setItem('airblops.loadouts', '{'));
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.airblops?.World, { timeout: 30000 });
  await loaded(page);
  check((await now()).id === 'default', 'storage that can\'t be read: the default');
  const broken = await page.evaluate(() => {
    const { Loadouts } = window.airblops, key = 'airblops.loadouts', out = [];
    for (const v of ['{"":[]}', '{"":{"on":7,"own":[null,3,{"id":"default"},{"id":"own-1","name":5,"primary":"nuke","streaks":["uav"]},{"id":"own-1"}]}}']) {
      localStorage.setItem(key, v); out.push(`${Loadouts.current().id}:${Loadouts.list().map((l) => l.primary).join('+')}`);
    }
    return out.join(' ');
  });
  check(broken === 'default:m4a1 default:m4a1+m4a1', `broken saved data falls back to the default (${broken})`);
} finally {
  check(!errors.length, `no page errors ${errors.slice(0, 3).join(' | ')}`);
  console.log(`${n} shots in ${dir}`);
  await browser.close();
}
process.exit(bad ? 1 : 0);
