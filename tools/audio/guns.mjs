/**
 * AIRBLOPS_URL=http://127.0.0.1:5180 node audio/guns.mjs
 * Check the live player's handling cues, delayed ion impact and the actual
 * buffers selected during sustained fire in an offline match.
 */
import assert from 'node:assert/strict';
import { openGame, loaded, sleep } from '../lib/game.mjs';

const { browser, page, errors } = await openGame();
try {
  await loaded(page);
  await page.evaluate(() => {
    const { Sfx } = window.airblops;
    Sfx.unlock();
    Sfx.setVolume(0);
  });
  await sleep(3500);   // allow the background takes to warm
  const result = await page.evaluate(() => {
    const { Sfx, World, Effects, Config, S, Player } = window.airblops;
    const p = S.player;
    p.god = true;
    const real = Sfx.play, sounds = [];
    const check = (v, msg) => { if (!v) throw Error(msg); };
    Sfx.play = (type, opts = {}) => sounds.push({ type, ...opts });
    const equip = (id, mag) => {
      p.slots[1] = { id, mag, wep: Config.WEAPONS[id] };
      p.activeSlot = 2;
      Player.switchSlot(1);
      p.drawTimer = p.fireCooldown = 0;
      sounds.length = 0;
    };
    const finish = () => {
      for (let i = 0; i < 600 && (p.reloading || p.action); i++) Player.update(1 / 60);
      check(!p.reloading && !p.action, 'action stuck');
    };
    let reloads = 0;
    for (const w of Object.values(Config.WEAPONS)) {
      if (w.isMelee || w.thrown) continue;
      for (const empty of [true, false]) {
        equip(w.id, empty ? 0 : w.magSize - 1);
        Player.startReload();
        finish();
        const expected = w.clipReload ? ['bolt_up', 'bolt_back', 'clip_in', 'bolt_fwd'] : w.shellReload ? Array(empty ? w.magSize : 1).fill('shell_in') : ['mag_out', 'mag_in'];
        if (w.id === 'm249' || w.id === 'negev') { expected.unshift('cover_up'); expected.push('cover_down'); }
        if (empty && !w.energy && !w.clipReload) {
          if (w.boltAction) expected.push('bolt_up', 'bolt_back', 'bolt_fwd');
          else expected.push(w.shellReload ? (w.id === 'spas12' ? 'bolt_fwd' : 'pump') : w.pistol ? 'slide_rel' : 'charge');
        }
        const cues = sounds.filter(({ type }) => type !== 'footstep' && type !== 'land');
        check(cues.map((s) => s.type).join() === expected.join(), w.id + ' reload ' + JSON.stringify(cues));
        if (!w.shellReload) check(cues.every((s) => s.kind === w.audio), w.id + ' reload profile');
        reloads++;
      }
    }
    for (const [id, kind] of [['awp', 'sniper'], ['kar98k', 'sniper'], ['m870', 'shell'], ['usp', 'pistol'], ['zephyr', null]]) {
      equip(id, 3);
      const surface = World.floorSurface(p.pos);
      Player.setFiring(true); Player.setFiring(false);
      finish();
      const drops = sounds.filter((s) => s.type === 'shell_drop');
      check(sounds.some((s) => s.type === 'shot'), id + ' did not fire');
      check(kind ? drops.length === 1 && drops[0].kind === kind && drops[0].surface === surface && drops[0].delay > 0
        : !drops.length, id + ' casing ' + JSON.stringify(drops));
    }
    // Clear the player's test dart first. A 9 m test bolt lands after 150 ms.
    Effects.clear();
    sounds.length = 0;
    const from = p.pos.clone(), to = from.clone(); to.x += 9;
    let landed = 0;
    Effects.ionBolt(from, to, { onLand: () => landed++ });
    Effects.update(0.14);
    check(!landed && !sounds.length, 'premature discharge');
    Effects.update(0.02);
    check(landed === 1 && sounds.filter((s) => s.type === 'ion_burst').length === 1, 'impact and burst out of sync');
    Sfx.play = real;

    // Check what enters Web Audio, including the two-shot history across a burst.
    const { ctx } = Sfx.bus(), create = ctx.createBufferSource;
    const fired = [];
    ctx.createBufferSource = function () { const src = create.call(this); fired.push(src); return src; };
    const banks = {};
    for (const kind of ['rifle', 'smg', 'lmg', 'negev', 'ion']) {
      fired.length = 0;
      for (let i = 0; i < 32; i++) Sfx.play('shot', { kind, important: true });
      const takes = fired.map((src) => src.buffer);
      banks[kind] = new Set(takes).size;
      check(takes.length === 32 && banks[kind] === 4, kind + ' incomplete bank');
      check(takes.every((buf, i) => buf && buf !== takes[i - 1] && buf !== takes[i - 2]), kind + ' repeated take');
    }
    ctx.createBufferSource = create;
    return { reloads, banks, landed };
  });
  assert.deepEqual(errors, []);
  console.log('Gun audio OK', result);
} finally {
  await browser.close();
  if (errors.length) { console.error(errors); process.exitCode = 1; }
}
