/**
 * The loadout screen and what its cards change, as an offline guest: the default changed and put back, making a loadout,
 * its name and every part, three rewards of four, the limit of five, deleting, the keyboard, a reload, saved data that is
 * broken; then a match: the pause menu's picker, which only picks, and the screen while dead, both for the next spawn
 * only. What the cards open is looked at in ui/loadout-edit.mjs.
 *
 *   AIRBLOPS_URL=http://127.0.0.1:5180 node ui/loadouts.mjs [outdir] [width] [height]    defaults: tools/out/loadouts 1280 720
 *
 * Exits 1 on a failure or page error.
 */
import fs from 'node:fs';
import { loaded, openGame, openGunClass, outDir, sleep } from '../lib/game.mjs';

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
const screen = () => page.$eval('#lobby', (e) => e.dataset.screen);
const toCards = () => click('#btn-back', 700);
/** Press a card of the loadout, click one of the choices it opens, and go back. */
async function choose(slot, id) {
  await click(`#class-detail [data-slot-open="${slot}"]`, 700);
  await openGunClass(page, id);
  await click(`#edit-list [data-choice="${id}"]`);
  await toCards();
}
const title = () => page.$eval('#lo-name', (e) => e.value);
const removes = () => page.$eval('#lo-remove', (b) => !b.hidden);
/** How many of these stick out of the window, or (on the menu's screen) lie under the match bar. */
const hidden = (sel) => page.evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => {
  const r = e.getBoundingClientRect(), bar = e.closest('#scr-mp') ? document.querySelector('.match-bar').getBoundingClientRect().top : innerHeight;
  return r.bottom > bar + 1 || r.right > innerWidth + 1 || r.top < 0;
}).length, sel);
const scrolls = (sel) => page.$eval(sel, (e) => e.scrollHeight - e.clientHeight);
const toScreen = async () => { await click('#play-sp', 700); await click('#mode-mp', 1500); };

try {
  await toScreen();
  check((await now()).id === 'default' && await names() === 'A320 Striker', 'a player with an old saved class has the default');
  const cut = await hidden('#class-detail > *');
  check(!cut, `the default's cards in reach at ${w}×${h} (${cut} out)`);
  check((await page.$$('#class-detail button[data-slot-open]')).length === 7 && await title() === 'A320 Striker' && !await removes(), 'every card is a button, with nothing to reset or delete');
  await shot('default');

  // The default comes as it is, can be changed, and put back
  await choose('primary', 'aug');
  const base = await now();
  check(base.id === 'default' && base.primary === 'aug', 'and it can be changed');
  check(/AUG/i.test(await page.$eval('#class-detail', (e) => e.innerText)) && await names() === 'A320 Striker', 'the card shows it, still the one default');
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.airblops?.World, { timeout: 30000 });
  await loaded(page); await sleep(1500);
  check((await now()).primary === 'aug', 'a reload keeps the change');
  await toScreen();
  await click('#lo-remove');
  check((await now()).primary === 'aug', 'one click on Reset changes nothing');
  await click('#lo-remove');
  check((await now()).primary === 'm4a1' && await screen() === 'mp' && !await removes()
    && await page.evaluate(() => !JSON.parse(localStorage.getItem('airblops.loadouts'))[''].base), 'the second puts it back as it came');

  await click('#class-list [data-act="new"]', 700);
  check((await now()).name === 'Loadout 1' && (await now()).primary === 'm4a1' && await screen() === 'mp', 'a new loadout copies the one selected, its name ready to be typed');
  await page.keyboard.type('Ponte <b>& me</b>, far too long');   // (the name is selected)
  await page.keyboard.press('Enter'); await sleep(200);
  check((await now()).name === 'Ponte <b>& me</b>,', `the name: cut to 18 (${(await now()).name})`);
  await page.click('#lo-name', { count: 3 }); await page.keyboard.press('Backspace'); await page.keyboard.press('Escape'); await sleep(200);
  check((await now()).name.startsWith('Ponte') && (await title()).startsWith('Ponte') && await screen() === 'mp', 'left empty it keeps its name, and Esc stays on the screen');
  check((await names()).endsWith('Ponte <b>& me</b>,'), 'never markup');
  await page.click('#lo-name', { count: 3 }); await page.keyboard.type('Night shift'); await page.keyboard.press('Enter'); await sleep(200);

  for (const [slot, id] of [['primary', 'awp'], ['secondary', 'deagle'], ['perk', 'danger'], ['body', 'light']]) {
    await choose(slot, id);
    check((await now())[slot] === id, `${slot}: ${id}`);
  }
  await choose('streaks', 'airstrike');
  check((await now()).streaks.join() === 'uav,afterburner,bombcar', 'a fourth reward is refused');
  await choose('streaks', 'uav');
  check((await now()).streaks.join() === 'afterburner,bombcar,airstrike', 'leaving one out brings the other in');
  check(await page.$eval('#class-detail', (e) => /Frag ×3/i.test(e.innerText)), 'the cards: Danger close brings the third frag');
  const out = await hidden('#class-detail > *, #class-detail button, #class-list .lo-item, #class-list .lo-new');
  check(!out && await scrolls('#class-detail') <= 0, `the cards in reach at ${w}×${h} (${out} out, ${await scrolls('#class-detail')} px over)`);
  await shot('cards');

  // With the keyboard: Enter presses the card it is on (Deploy's key otherwise), and Back returns to it
  await page.focus('#class-list .lo-new'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
  const on = () => page.evaluate(() => document.activeElement.dataset.slotOpen ?? document.activeElement.id);
  check(await on() === 'primary', `Tab goes from the name to the cards (${await on()})`);
  await page.keyboard.press('Enter'); await sleep(700);
  check(await screen() === 'edit' && await page.evaluate(() => window.airblops.S.game.phase === 'menu'), 'Enter on a card opens it, and deploys nothing');
  await page.keyboard.press('Escape'); await sleep(500);
  check(await screen() === 'mp' && await on() === 'primary', `Esc comes back to that card (${await on()})`);

  for (let i = 0; i < 9 && await page.$eval('#class-list [data-act="new"]', (b) => !b.disabled); i++) { await click('#class-list [data-act="new"]', 600); await page.keyboard.press('Enter'); await sleep(200); }
  check((await names()).split(',').length === 6, `five of one's own, no more (${await names()})`);
  const full = await hidden('#class-detail > *, #class-list .lo-item, #class-list .lo-new');
  const over = await page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('#scr-mp > *, #scr-mp .lo-card')].map((e) => e.scrollHeight - e.clientHeight)));
  check(!full && !over, `the full list and the match options in reach (${full} out, ${over} px over)`);
  await shot('full');
  await click('#lo-remove');
  check((await page.evaluate(() => window.airblops.Loadouts.list().length)) === 6, 'one click on Delete deletes nothing');
  await click('#lo-remove', 700);
  check((await names()).split(',').length === 5 && (await now()).id === 'default' && await screen() === 'mp', 'the second does, and the default is picked');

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
  await page.keyboard.press('Escape'); await sleep(600);   // (paused first: the match holds the mouse)
  await click('#btn-loadout', 400);
  check(await page.evaluate(() => !document.querySelector('#loadout :is([data-act], [data-slot-open])')), 'the pause menu only picks: no card opens, no New loadout');
  await click('#loadout-list [data-loadout="default"]');
  check(await held() === 'awp,deagle,90,3', 'picking another changes nothing yet');
  const picker = await hidden('#loadout .panel, #loadout-list .lo-item, #loadout-detail > *');
  check(!picker, `the picker fits (${picker} out)`);
  await shot('picker');
  await spawn();
  check(await held() === 'm4a1,usp,100,2', `the next spawn brings it (${await held()})`);
  await page.click('#btn-loadout-close'); await sleep(300);
  check(!await page.$eval('#pause', (e) => e.hidden) && await page.$eval('#loadout', (e) => e.hidden), 'Back goes to the pause menu, not into the match');
  await click('#btn-resume');
  await page.evaluate(() => { const A = window.airblops; A.Player.setGod(false); A.S.player.spawnProtected = 0; A.Match.suicide(); }); await sleep(400);
  await page.keyboard.press('m'); await sleep(700);
  const live = await page.evaluate(() => ({ dead: window.airblops.S.player.dead, lobby: !!window.airblops.S.game.lobby }));
  check(live.dead && live.lobby, `dead, the key opens the screen (${JSON.stringify(live)})`);
  if (live.lobby) {
    await choose('primary', 'mp5k'); await choose('body', 'heavy'); await shot('dead');
    check((await now()).primary === 'mp5k' && (await now()).id === 'default', 'and its cards work there, the default\'s too');
    await page.click('#lo-name', { count: 3 }); await page.keyboard.type('Mammoth'); await page.keyboard.press('Enter'); await sleep(200);
    check((await now()).name === 'Mammoth' && await page.evaluate(() => !!window.airblops.S.game.lobby), 'a name with the key\'s own letter in it is only typed');
    await spawn();
    check(await held() === 'mp5k,usp,130,2', `the spawn brings it (${await held()})`);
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
    for (const v of ['{"":[]}', '{"":{"on":7,"own":[null,3,{"id":"default"},{"id":"own-1","name":5,"primary":"nuke","streaks":["uav"]},{"id":"own-1"}]}}', '{"":{"base":[1]}}', '{"":{"base":{"primary":"awp","body":"x"}}}']) {
      localStorage.setItem(key, v); out.push(`${Loadouts.current().id}:${Loadouts.list().map((l) => l.primary).join('+')}`);
    }
    return out.join(' ');
  });
  check(broken === 'default:m4a1 default:m4a1+m4a1 default:m4a1 default:awp', `broken saved data falls back to the default (${broken})`);
} finally {
  check(!errors.length, `no page errors ${errors.slice(0, 3).join(' | ')}`);
  console.log(`${n} shots in ${dir}`);
  await browser.close();
}
process.exit(bad ? 1 : 0);
