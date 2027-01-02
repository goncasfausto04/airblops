/**
 * node match/pistols.mjs [outdir] — check a pistol of a loadout beside its primary, migrated USP picks,
 * Glock attachments, firing and the arena's stock pistols. Uses an offline profile.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ARENA } from '../../client/src/match/arena-rules.js';
import { sanitizeGameMessage } from '../../shared/protocol.js';
import { openGame, outDir, sleep } from '../lib/game.mjs';

const dir = outDir('pistol-loadouts', process.argv[2]);
fs.mkdirSync(dir, { recursive: true });
const storage = {
  'airblops.armoury': { '': { usps: 'woodland', glock: 'gold' } },
  'airblops.attachments': { '': { usps: { mag: 'extmag' }, glock: { mag: 'extmag', sight: 'reddot', muzzle: 'suppressor' } } }
};
const { browser, page, errors } = await openGame({ storage, players: 8, quality: 'LOW' });
try {
  const pairs = await page.evaluate(() => {
    const { Bots, Loadouts, Player } = window.airblops, own = Loadouts.list()[0];
    Player.setGod(true);
    return {
      bots: Bots.list.map((b) => b.weaponId),
      owned: [['m4a1', 'usp'], ['awp', 'glock'], ['m249', 'deagle']].map(([primary, secondary]) => {
        Player.loadout({ ...own, primary, secondary });
        return Player.ownedWeapons().join();
      })
    };
  });
  assert.ok(pairs.bots.length === 7 && new Set(pairs.bots).size === 7, `seven bots, seven different guns (${pairs.bots})`);
  assert.deepEqual(pairs.owned, ['m4a1,usp', 'awp,glock', 'm249,deagle']);
  for (const [gun, skin, rounds, stock] of [['usp', 'woodland', 18, 12], ['glock', 'gold', 33, 17]]) {
    await page.evaluate((id) => {
      const { Loadouts, Player } = window.airblops;
      Player.loadout({ ...Loadouts.list()[0], secondary: id });
      Player.switchSlot(2);
    }, gun);
    await page.waitForFunction(() => window.airblops.S.player.drawTimer <= 0);
    const before = await page.evaluate(() => {
      const { Player } = window.airblops, w = Player.currentWeapon(), s = Player.currentSlot();
      Player.setAds(true);
      return [w.id, s.look?.skin, s.mag, !!w.suppressed, s.look?.sight, w.audio];
    });
    assert.deepEqual(before, [gun, skin, rounds, gun === 'glock', gun === 'glock' ? 'reddot' : null, gun === 'glock' ? 'glock' : 'pistol']);
    const shot = sanitizeGameMessage({ type: 'shoot', kind: before[5], sup: before[3] });
    assert.equal(shot.kind, before[5]);
    assert.equal(!!shot.sup, before[3]);
    await sleep(900);
    await page.screenshot({ path: `${dir}/${gun}.png` });
    assert.equal(await page.evaluate(() => {
      const { Player } = window.airblops;
      Player.setFiring(true);
      Player.setFiring(false);
      Player.setAds(false);
      return Player.currentSlot().mag;
    }), rounds - 1);
    assert.ok(ARENA.guns.includes(gun));
    assert.deepEqual(await page.evaluate((id) => {
      const { Player } = window.airblops;
      Player.setupArena(id);
      return [Player.currentWeapon().id, Player.currentSlot().mag, !!Player.currentWeapon().suppressed];
    }, gun), [gun, stock, false]);
    console.log(gun, 'FFA and arena ok');
  }
  // The longest configurations must fit between the Armoury's two panels.
  await page.evaluate(() => window.airblops.Match.leave());
  await sleep(1200);
  for (let i = 0; i < 3 && await page.evaluate(() => document.getElementById('lobby').dataset.screen !== 'start'); i++) {
    await page.click('#btn-back');
    await sleep(700);
  }
  await sleep(1200);
  await page.click('#play-armoury');
  await sleep(2000);
  await page.click('#arm-tabs [data-v="parts"]');
  for (const id of ['usp', 'glock']) {
    await page.click(`#arm-guns [data-v="${id}"]`);
    await sleep(700);
    if (id === 'usp') await page.click('#arm-parts [data-slot="muzzle"][data-v="suppressor"]');
    await sleep(700);
    await page.screenshot({ path: `${dir}/${id}-armoury.png` });
  }
  assert.deepEqual(errors, []);
} finally {
  if (errors.length) console.error(errors);
  await browser.close();
}
