/**
 * The parts of a loadout, measured in a running match: six loadouts (the classes of before round 148) that between
 * them have every gun, perk and body; health, frags, every perk's effect and the speeds, compared with the numbers in
 * loadouts.before.json. Also the arena, gun game and zombies, where no perk, health or speed of a loadout may count.
 *
 *   AIRBLOPS_URL=http://localhost:5181 node match/loadouts.mjs [--save]     --save: write loadouts.before.json again
 *
 * Then: an edited copy of the loadout in use waits for the next spawn and comes with it, each part (perk, body,
 * rewards) works without the others, and kills in a row give only the rewards the loadout lists. The screen itself is
 * checked by ui/loadouts.mjs. The game's clock and keys are driven from here, so the numbers don't depend on the frame
 * rate. Exits 1 on a failure.
 */
import fs from 'node:fs';
import { openGame, sleep } from '../lib/game.mjs';

const FILE = new URL('./loadouts.before.json', import.meta.url);
const SIX = {
  soldier:  { primary: 'm4a1', secondary: 'usp',    perk: 'sleight',  body: 'regular' },   // (the default loadout)
  sniper:   { primary: 'awp',  secondary: 'glock',  perk: 'steady',   body: 'sturdy' },
  scout:    { primary: 'mp5k', secondary: 'glock',  perk: 'marathon', body: 'light' },
  heavy:    { primary: 'm249', secondary: 'deagle', perk: 'flak',     body: 'heavy' },
  breacher: { primary: 'm870', secondary: 'deagle', perk: 'danger',   body: 'sturdy' },
  specops:  { primary: 'aug',  secondary: 'usp',    perk: 'silence',  body: 'regular' }
};
const saving = process.argv.includes('--save');
let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };

const { browser, page, errors } = await openGame({ players: 4, quality: 'LOW' });
try {
  await page.evaluate((SIX) => {
    const A = window.airblops, { S, Player, Match, Loadouts, Sfx, Effects, BotSync } = A, P = S.player, G = S.game;
    const DT = 1 / 240;
    // Our own clock: the scope's sway reads it
    const realNow = performance.now.bind(performance);
    let clock = realNow();
    const steps = [], blasts = [], loud = [];
    const play = Sfx.play, boom = Effects.explosion, bots = BotSync.update;

    const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code, bubbles: true }));
    const release = () => ['KeyW', 'ShiftLeft', 'KeyC'].forEach((c) => key(c, false));
    let home = null;
    /** Player.update on the spot (he is put back every tick), `n` ticks or until `until()`; returns the seconds it took. */
    function run(n, until = null) {
      for (let i = 0; i < n; i++) {
        if (until?.()) return i * DT;
        P.pos.copy(home); P.smoothY = home.y; P.grounded = true; P.vel.y = 0;
        clock += DT * 1000;
        Player.update(DT);
      }
      return n * DT;
    }
    const round = (v) => Math.round(v * 1000) / 1000;
    const speed = () => round(Math.hypot(P.vel.x, P.vel.z));
    const still = () => { release(); Player.setAds(false); Player.setFiring(false); Player.stopActions(); P.vel.set(0, 0, 0); P.throwT = 0; P.sliding = false; P.prone = P.wantProne = false; run(480); };

    /** Everything a class or loadout touches, for the player as he is now. */
    function measure() {
      const out = { hp: P.hp, maxHp: P.maxHp, frags: P.grenades, maxFrags: P.maxGrenades, guns: [1, 2, 3].map((n) => P.slots[n]?.id ?? null) };
      still();
      // Speeds with the knife, the same for everyone
      P.activeSlot = 1; Player.switchSlot(3);
      out.draw = round(P.drawDur);
      run(240);
      key('KeyW', true); run(480); out.walk = speed();
      steps.length = 0;
      key('ShiftLeft', true); run(480); out.sprint = speed(); out.step = round(Math.max(0, ...steps));
      loud.length = 0; Match.update(DT); out.heard = loud.at(-1) ?? null;
      key('KeyC', true); run(1); out.slide = P.sliding ? round(P.slideTimer + DT) : 0;
      still();
      // An AWP for all: aim, sway, breath, bolt, reload
      P.slots[1] = { id: 'awp', mag: 3 }; P.activeSlot = 3; Player.switchSlot(1); run(480);
      Player.setAds(true); out.aim = round(run(960, () => P.adsProgress >= 1));
      P.breath = 0; P.breathOut = 0; run(4800); out.breath = round(P.breath);
      let sway = 0;
      clock = 1e7;   // (the same stretch of its wave every time)
      for (let i = 0; i < 4800; i++) { run(1); sway = Math.max(sway, Math.abs(S.three.camera.rotation.y - P.yaw)); }
      out.sway = round(sway * 1000);
      P.fireCooldown = 0; Player.setFiring(true); Player.setFiring(false); out.bolt = P.action === 'bolt' ? round(P.actionDur) : 0;
      still();
      P.slots[1].mag = 1; Player.startReload(); out.reload = round(P.reloadDuration);
      still();
      return out;
    }

    /** A frag's radius, and what a blast 3 m away does to us. */
    function blast() {
      P.god = false; P.dead = false; P.hp = P.maxHp = 100;
      const at = P.pos.clone(); at.x += 3; at.y += 1.2;
      blasts.length = 0;
      Match.explosion(at, { damage: 60, id: 0 });
      const radius = blasts.at(-1);
      P.hp = 100; P.dead = false;
      Match.explosion(at, { damage: 60, radius: 7, id: 0 });
      const hurt = 100 - P.hp;
      P.hp = 100; P.dead = false;
      return { radius, hurt };
    }

    /** fn() with our clock and ears in place, in a mode of our choosing. */
    function lab(fn, mode = 'FFA') {
      const was = G.mode, god = P.god;
      performance.now = () => clock;
      Sfx.play = (id, o) => { if (id === 'footstep') steps.push(o.volume); };
      Effects.explosion = (p, r) => { blasts.push(r); };
      BotSync.update = (dt, ctx) => { loud.push(ctx.playerLoud); };
      G.mode = mode; P.dead = false; P.streak = 0;
      home = P.pos.clone(); home.y = P.pos.y;
      try { return fn(); } finally {
        release();
        performance.now = realNow; Sfx.play = play; Effects.explosion = boom; BotSync.update = bots;
        G.mode = was; P.god = god; P.dead = false;
      }
    }
    const own = Loadouts.list()[0], take = (id) => Player.loadout({ ...own, ...SIX[id] });
    window.lab = { lab, measure, blast, take, own };
    Player.setGod(true); S.admin.freeze = true;
  }, SIX);

  const now = await page.evaluate(() => {
    const { S, Player } = window.airblops, { lab, measure, blast, take } = window.lab, P = S.player, out = {};
    for (const id of ['soldier', 'sniper', 'scout', 'heavy', 'breacher', 'specops']) {
      out[id] = lab(() => { take(id); return { ...measure(), ...blast() }; });
      // The same loadout picked, then a mode without any
      out[`${id} in the arena`] = lab(() => { take(id); Player.setupArena('m4a1'); return { ...measure(), ...blast() }; });
      out[`${id} in gun game`] = lab(() => { take(id); Player.setupGunGame('m4a1'); return { ...measure(), ...blast() }; });
      out[`${id} in zombies`] = lab(() => { take(id); Player.setupZombies(); return measure(); });
    }
    P.dead = false; take('soldier');
    return out;
  });

  if (saving) {   // (only for a change of the numbers that is meant)
    fs.writeFileSync(FILE, `${JSON.stringify(now, null, 1)}\n`); console.log(`saved ${Object.keys(now).length} cases`); }
  else {
    const before = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    for (const [name, was] of Object.entries(before)) {
      const wrong = Object.keys({ ...was, ...now[name] }).filter((k) => JSON.stringify(was[k]) !== JSON.stringify(now[name]?.[k]));
      check(!wrong.length, `${name}: as before${wrong.map((k) => `; ${k} was ${JSON.stringify(was[k])}, is ${JSON.stringify(now[name]?.[k])}`).join('')}`);
    }
  }

  // An edited copy of the loadout in use: a change like any other, from the next spawn on
  const edit = await page.evaluate(() => {
    const { S, Player } = window.airblops, P = S.player, { own } = window.lab;
    const next = () => (P.nextLoadout ? P.nextLoadout.perk : null);
    const copy = { ...own, streaks: [...own.streaks] }, r = {};
    Player.loadout(own);
    Player.chooseLoadout(copy); r.same = next();
    Player.chooseLoadout(Object.assign(copy, { perk: 'flak', body: 'heavy', primary: 'awp' })); r.edited = next();
    copy.perk = 'marathon'; r.kept = next();   // (editing goes on: what was chosen stays)
    r.before = [P.maxHp, P.slots[1].id, P.maxGrenades, Player.hasPerk('sleight')];
    Player.spawnAt({ x: P.pos.x, y: P.pos.y, z: P.pos.z });
    r.after = [P.maxHp, P.slots[1].id, P.maxGrenades, Player.hasPerk('flak'), Player.hasPerk('sleight')];
    r.waiting = next();
    r.template = own.perk;
    Player.chooseLoadout(own); Player.chooseLoadout({ ...P.loadout }); r.back = next();   // (changed his mind)
    return r;
  });
  check(edit.same === null, 'picking the loadout in use, unchanged, is no change');
  check(edit.edited === 'flak' && edit.kept === 'flak', 'the one in use, edited, waits for the next spawn');
  check(JSON.stringify(edit.before) === '[100,"m4a1",2,true]', `nothing changes before it (${edit.before})`);
  check(JSON.stringify(edit.after) === '[130,"awp",2,true,false]' && edit.waiting === null, `the spawn brings every part (${edit.after})`);
  check(edit.template === 'sleight', 'the original stays as it was');
  check(edit.back === null, 'back to the one in use: no change waiting');

  // Each part without the others: a perk or a body on the Striker changes only what is its own
  const parts = await page.evaluate(() => {
    const { Player } = window.airblops, { lab, measure, blast, own } = window.lab, out = {};
    const as = (change) => lab(() => { Player.loadout({ ...own, ...change }); return { ...measure(), ...blast() }; });
    for (const perk of ['sleight', 'steady', 'marathon', 'flak', 'danger', 'silence']) out[perk] = as({ perk });
    out.heavy = as({ body: 'heavy' });
    return out;
  });
  const before = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  const OWN = { steady: ['sniper', 'aim', 'breath', 'sway', 'bolt'], marathon: ['scout', 'draw', 'slide'], flak: ['heavy', 'hurt'], danger: ['breacher', 'radius', 'frags', 'maxFrags'], silence: ['specops', 'step', 'heard'] };
  for (const [perk, [cls, ...keys]] of Object.entries(OWN)) {
    // (sleight of hand gone: the reload of the others; marathon also sprints faster, at the Striker's own walk)
    const want = { ...before.soldier, reload: before.sniper.reload };
    keys.forEach((k) => { want[k] = before[cls][k]; });
    const got = parts[perk], wrong = Object.keys(want).filter((k) => !(perk === 'marathon' && k === 'sprint') && JSON.stringify(want[k]) !== JSON.stringify(got[k]));
    check(!wrong.length, `${perk} alone on the Striker: only its own effect ${wrong.map((k) => `${k} ${got[k]}, not ${want[k]}`).join('; ')}`);
  }
  check(Math.abs(parts.marathon.sprint / before.soldier.sprint - 1.46 / 1.42) < 0.001, `marathon's sprint without the Recon's body (${parts.marathon.sprint})`);
  const body = Object.keys(before.soldier).filter((k) => JSON.stringify(before.soldier[k]) !== JSON.stringify(parts.heavy[k])).sort().join();
  check(body === 'hp,maxHp,sprint,walk' && parts.heavy.walk === before.heavy.walk && parts.heavy.hp === 130, `the heavy body alone: health and speeds (${body})`);

  // Kills in a row: the default's at 3, 5 and 7; with another pick, only those
  const streak = (list) => page.evaluate((list) => {
    const { S, Player, Match } = window.airblops, P = S.player, { own } = window.lab, got = [];
    Player.loadout(list ? { ...own, streaks: list } : own);
    Object.assign(P, { streak: 0, uavUntil: 0, overdriveUntil: 0, carReady: false, airstrikeReady: false });
    const have = () => [P.uavUntil > 0 && 'uav', P.overdriveUntil > 0 && 'afterburner', P.carReady && 'bombcar', P.airstrikeReady && 'airstrike'].filter(Boolean);
    for (let n = 1; n <= 9; n++) { const was = have(); Match.onPlayerKill({ name: 'Dummy', team: 'B', pos: P.pos.clone() }, 'M4A1', false); have().filter((r) => !was.includes(r)).forEach((r) => got.push(`${r} ${n}`)); }
    return new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok({ got: got.join(), icons: document.querySelectorAll('#hud-streaks .sk').length, notches: document.querySelectorAll('#hud-streaks .sk-gauge i').length }))));
  }, list);
  const all = await streak(null), some = await streak(['uav', 'afterburner', 'airstrike']);
  check(all.got === 'uav 3,afterburner 5,bombcar 7' && all.icons === 3 && all.notches === 7, `the default's rewards (${JSON.stringify(all)})`);
  check(some.got === 'uav 3,afterburner 5,airstrike 9' && some.icons === 3 && some.notches === 9, `another three give only those (${JSON.stringify(some)})`);
  await sleep(200);
} finally { await browser.close(); }
check(!errors.length, `no page errors ${errors.slice(0, 3).join(' | ')}`);
process.exit(bad ? 1 : 0);
