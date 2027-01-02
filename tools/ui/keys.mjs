/**
 * The key editor (the Controls card) and what it changes: defaults still work; a new key or
 * mouse button does the action and the old one stops; a taken key leaves its old action; Esc,
 * Backspace, refused keys and Reset; prompts name the new key; a reload keeps it; bad saved
 * data falls back to the defaults. Also what Enter and Esc do on the results, and that Backspace goes back
 * like Esc (menus, pause menu, results) but never pauses. Exits 1 on a failure. Screenshots of the card in outdir.
 *
 *   node ui/keys.mjs [outdir]       default: tools/out/keys
 */
import fs from 'node:fs';
import { openGame, sleep, outDir } from '../lib/game.mjs';

const dir = outDir('keys', process.argv[2]);
fs.mkdirSync(dir, { recursive: true });
const { browser, page, errors } = await openGame({ start: false });
let failed = 0, n = 0;
const check = (name, ok, got = '') => { n++; if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`, ok ? '' : got); };
const box = (id, slot = 0) => `#keys-list [data-id="${id}"][data-slot="${slot}"]`;
const text = (sel) => page.$eval(sel, (e) => e.textContent);
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('airblops_settings_v3') || '{}').keys);
const hidden = (id) => page.evaluate((i) => document.getElementById(i).hidden, id);
const open = async () => { if (await hidden('keys-help')) await page.click('#btn-keys'); };
const set = async (id, key, slot = 0) => { await page.click(box(id, slot)); await page.keyboard.press(key); await sleep(60); };
const start = async (mode = 'FFA') => {
  await page.evaluate((m) => {
    const A = window.airblops;
    Object.assign(A.Config.profile, { players: 1, mode: m, map: 'ponte' });
    A.Match.start();
  }, mode);
  await sleep(2500);
  await page.evaluate(() => { window.airblops.S.player.god = true; });
};
const pos = () => page.evaluate(() => { const p = window.airblops.S.player.pos; return [p.x, p.z]; });
/** Metres walked while a key is held. */
const walk = async (key) => {
  const a = await pos();
  await page.keyboard.down(key); await sleep(500); await page.keyboard.up(key);
  const b = await pos(); await sleep(400);
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
};
const P = (f) => page.evaluate((k) => window.airblops.S.player[k], f);

await open();
await page.screenshot({ path: `${dir}/defaults.png` });
check('defaults shown', await text(box('forward')) === 'W' && await text(box('crouch')) === 'C' && await text(box('crouch', 1)) === '–' && await text(box('fire')) === 'Left mouse');

check('prone and last weapon defaults', await text(box('prone')) === 'Z' && await text(box('lastWeapon')) === 'B');
await set('forward', 'KeyI');
check('a key is bound', await text(box('forward')) === 'I', await text(box('forward')));
await page.click(box('jump')); await page.screenshot({ path: `${dir}/waiting.png` });
await page.keyboard.press('Escape'); await sleep(60);
check('Esc cancels and keeps the card open', await text(box('jump')) === 'Space' && !(await hidden('keys-help')));
check('Ctrl is on no default key', !(await page.$$eval('#keys-list button', (l) => l.some((b) => b.textContent === 'Ctrl'))));
await set('crouch', 'ControlLeft', 1);
check('Ctrl binds, with a warning', await text(box('crouch', 1)) === 'Ctrl' && (await text('#keys-note')).includes('Ctrl+W'), await text('#keys-note'));
await page.screenshot({ path: `${dir}/ctrl.png` });
await set('crouch', 'Backspace', 1);
check('Backspace clears', await text(box('crouch', 1)) === '–');
await set('jump', 'F5');
check('F5 is refused', (await text('#keys-note')).includes('F5') && await text(box('jump')) === 'Press a key…');
await page.keyboard.press(' '); await sleep(60);
check('Space binds without clicking the box again', await text(box('jump')) === 'Space');
await set('grenade', 'KeyR');
check('a taken key leaves its old action', await text(box('reload')) === '–' && (await text('#keys-note')).includes('Reload'), await text('#keys-note'));
await page.screenshot({ path: `${dir}/taken.png` });
await set('reload', 'KeyT');
await set('use', 'KeyH');
await page.click(box('lastWeapon')); await page.click(box('lastWeapon'), { button: 'middle' }); await sleep(120);
check('a mouse button is bound', await text(box('lastWeapon')) === 'Middle mouse', await text(box('lastWeapon')));
await page.click(box('inspect', 1)); await page.click(box('inspect', 1)); await sleep(120);
check('the left button binds on the box itself', await text(box('inspect', 1)) === 'Left mouse' && await text(box('fire')) === '–');
await set('fire', 'KeyK');
await page.click(box('slot1')); await page.click('#btn-keys-close'); await sleep(60);
check('Close works while waiting', await hidden('keys-help') && (await saved()).slot1 === undefined);

for (const [button, card] of [['#btn-keys', 'keys-help'], ['#btn-settings', 'settings'], ['#btn-patch-notes', 'patch-notes']]) {
  await page.click(button); await sleep(100);
  const shown = !(await hidden(card));
  await page.keyboard.press('Backspace'); await sleep(100);
  check(`Backspace closes ${card}`, shown && await hidden(card));
}

await page.reload({ waitUntil: 'load' });
await page.waitForFunction(() => window.airblops?.World, { timeout: 30000 });
await sleep(2000);
await open();
check('kept after a reload', await text(box('forward')) === 'I' && await text(box('reload')) === 'T' && await text(box('lastWeapon')) === 'Middle mouse');
await page.click('#btn-keys-close');

await start();
check('the old key no longer moves', await walk('KeyW') < 0.2);
check('the new key moves', await walk('KeyI') > 1);
const mag = () => page.evaluate(() => window.airblops.Player.currentSlot().mag);
const full = await mag();
await page.keyboard.down('KeyK'); await sleep(400); await page.keyboard.up('KeyK'); await sleep(100);
const after = await mag();
await sleep(400);
check('a key fires, and stops when let go', after < full && await mag() === after && !(await P('firing')), [full, after, await mag()]);
await page.evaluate(() => { window.airblops.Player.currentSlot().mag = 0; }); await sleep(150);
check('the hint names the new key', await text('#hint') === 'Press T to reload', await text('#hint'));
await page.keyboard.press('KeyT'); await sleep(100);
check('the new key reloads', await P('reloading'));
await sleep(2600);
await page.keyboard.press('Digit2'); await sleep(700);
await page.mouse.move(640, 360);
await page.mouse.down({ button: 'middle' }); await page.mouse.up({ button: 'middle' }); await sleep(200);
check('a mouse button switches weapon', await P('activeSlot') === 1, await P('activeSlot'));
await page.mouse.down({ button: 'right' }); await sleep(100);
const aimed = await P('ads');
await page.mouse.up({ button: 'right' }); await sleep(100);
check('the right button still aims, and lets go', aimed && !(await P('ads')));
await page.keyboard.down('Tab'); await sleep(150);
const shown = !(await hidden('scoreboard'));
await page.keyboard.up('Tab'); await sleep(150);
check('Tab shows and hides the scores', shown && await hidden('scoreboard'));
for (const c of 'ninja') { await page.keyboard.press(c); await sleep(40); }
await sleep(200);
check('typing ninja still works in free-for-all', await page.evaluate(() => !!window.airblops.S.player.slots[4]));
const paused = () => page.evaluate(() => window.airblops.S.game.paused);
await page.keyboard.press('Backspace'); await sleep(300);
check('Backspace does not pause', !(await paused()));
await page.keyboard.press('Escape'); await sleep(700);
await page.click('#btn-loadout'); await sleep(200);
const picker = !(await hidden('loadout'));
await page.keyboard.press('Backspace'); await sleep(500);
check('Backspace goes back from the loadouts to the pause menu', picker && await hidden('loadout') && !(await hidden('pause')));
await page.focus('#pause input[type=range]');
await page.keyboard.press('Backspace'); await sleep(700);
check('and from there to the match, from a slider too', !(await paused()) && await walk('KeyS') > 1);   // (back: the walk before may have ended at a wall)
await page.keyboard.press('Escape'); await sleep(700);
await page.click('#btn-pause-keys'); await sleep(200);
await page.screenshot({ path: `${dir}/pause.png` });
check('the card opens from the pause menu', !(await hidden('keys-help')) && !(await hidden('pause')));
await page.click('#btn-keys-reset'); await sleep(60);
check('Reset brings the defaults back', await text(box('forward')) === 'W' && await text(box('fire')) === 'Left mouse' && Object.keys(await saved()).length === 0);
await set('use', 'KeyH');
await page.keyboard.press('Escape'); await sleep(500);
await page.click('#btn-resume'); await sleep(500);
await page.mouse.down(); await sleep(150); const firing = await P('firing'); await page.mouse.up(); await sleep(100);
check('the left button fires after the reset', firing && !(await P('firing')));
await page.evaluate(() => window.airblops.Match.leave()); await sleep(1500);

// Zombies: the use prompt names the key, and the key buys
await start('ZM');
const buy = await page.evaluate(async () => {
  const A = window.airblops, p = A.S.player, pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const { placesFor } = await import('/src/zombies/places/index.js');   // (pure data)
  const prompt = () => (document.getElementById('zm-prompt').hidden ? '' : document.getElementById('zm-prompt-text').textContent);
  A.Zombies.admin.points?.(20000);
  for (const w of placesFor('ponte').wallBuys) {
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      p.pos.set(w.x + Math.sin(a), w.y || 0, w.z + Math.cos(a)); p.yaw = a; p.pitch = 0;
      await pause(120);
      if (/Buy/.test(prompt())) return { text: prompt(), id: w.id };
    }
  }
  return { text: prompt(), id: null };
});
check('the zombies prompt names the new key', buy.text.startsWith('H · Buy'), buy);
const owns = () => page.evaluate((id) => !!window.airblops.Player.findWeapon(id), buy.id);
await page.keyboard.press('KeyF'); await sleep(200);
const early = await owns();
await page.keyboard.press('KeyH'); await sleep(200);
check('the new key buys, the old one does not', !early && await owns());
for (const c of 'ninja') { await page.keyboard.press(c); await sleep(40); }
await sleep(200);
check('typing ninja does nothing in zombies', await page.evaluate(() => window.airblops.S.game.mode === 'ZM' && !window.airblops.S.player.slots[4]));

// The results: Enter plays again, Esc leaves for the menu
await page.evaluate(() => window.airblops.Match.leave()); await sleep(1000);
await start();
const phase = () => page.evaluate(() => window.airblops.S.game.phase);
const finish = async () => { await page.evaluate(() => window.airblops.Match.finish({ headline: 'Victory', sub: 'Score limit reached', win: true, delay: 0.1 })); await sleep(1500); };
await finish();
const over = await phase();
await page.keyboard.press('Enter'); await sleep(2500);
check('Enter on the results plays again', over === 'results' && await phase() === 'playing', [over, await phase()]);
await finish();
await page.keyboard.press('Escape'); await sleep(1500);   // (and a reload mid-match would ask first)
check('Esc on the results leaves for the menu', await phase() === 'menu' && await hidden('results'), await phase());
await start(); await finish();
await page.keyboard.press('Backspace'); await sleep(1500);
check('so does Backspace', await phase() === 'menu' && await hidden('results'), await phase());

// Damaged or hostile saved keys: nothing breaks, the rest keep their defaults
await page.evaluate(() => {
  const k = 'airblops_settings_v3', s = JSON.parse(localStorage.getItem(k));
  s.keys = { forward: 'KeyW', back: [7, null, 'Escape', 'KeyW'], left: ['KeyW', 'KeyJ'], nope: ['KeyS'], __proto__x: 1 };
  s.keyNames = { KeyJ: '<b>x</b>' };
  localStorage.setItem(k, JSON.stringify(s));
});
await page.reload({ waitUntil: 'load' });
await page.waitForFunction(() => window.airblops?.World, { timeout: 30000 });
await sleep(1500);
await open();
check('bad saved keys are dropped', await text(box('back')) === 'W' && await text(box('left')) === 'J' && await text(box('right')) === 'D' && await text(box('forward')) === '–');

check('no page errors', errors.length === 0, errors.slice(0, 5));
console.log(`${n - failed} of ${n} ok; pictures in ${dir}`);
await browser.close();
process.exit(failed ? 1 : 0);
