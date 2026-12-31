/**
 * Zombies money: what kills pay and when each thing becomes affordable.
 *
 *   node match/money.mjs [map]          default ponte; the game must be served (see lib/game.mjs)
 *   node match/money.mjs --table        the sums only (no browser)
 *
 * The sums: an average player's run on each map, alone and with friends, with the real prices, hordes and damage. The
 * player (PLAY below: a guess, not measured) buys in the order of `plan` and pays for the ammo their gun uses. Alone,
 * each thing must come in the rounds of WANT, and no rack gun's ammo may cost more than its kills pay.
 *
 * Then real shots at live zombies with round 10's health: a hit that doesn't kill pays nothing, and a kill pays the
 * same with every gun (a weaker one earning more fails), a bloater more, all double under Double Points.
 * Exits 1 on a failure or page error.
 */
import fs from 'node:fs';
import { Config } from '../../client/src/core/config.js';
import { PERKS, TIERS, ZM, ammoPrice, bloatShare, killPoints, maxReserve, zombieDamage, zombieHealth, zombiesInRound } from '../../client/src/zombies/rules.js';
import { openGame, sleep } from '../lib/game.mjs';

let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };

// ---- the sums ----
/** How the average player plays: shots that hit, hits and kills to the head, kills with a knife or a blast, kills in 30 s of Double Points. */
const PLAY = { hit: 0.75, headHits: 0.2, headKills: 0.35, knife: 0.03, blast: 0.05, doubleKills: 12, rolls: 3 };
/** The rounds each thing should come in, alone. */
const WANT = { gun: [1, 2], door: [2, 4], perk: [5, 7], overhaul: [10, 12], everything: [18, 20] };
/** Read as text: the Ponte's file needs a browser to load. */
const prices = (map) => {
  const text = fs.readFileSync(new URL(`../../client/src/zombies/places/${map}.js`, import.meta.url), 'utf8');
  return {
    racks: [...text.matchAll(/\{ id: '(\w+)', price: (\d+)/g)].map(([, id, p]) => ({ id, price: +p })),
    doors: [...text.matchAll(/id: '\w+', name: '[^']+', price: (\d+)/g)].map((m) => +m[1]).sort((a, b) => a - b)
  };
};
/** Shots for one kill, and the part of a full load it uses. */
function shotsPerKill(id, round, up) {
  const w = Config.WEAPONS[id], shot = w.damage * (w.pellets || 1) * (w.pellets ? 0.7 : 1) * (up ? 2 : 1);   // (some pellets miss)
  const hit = shot * (PLAY.headHits * zombieDamage(w, 'head') + (1 - PLAY.headHits) * zombieDamage(w, 'body'));
  return Math.max(1, zombieHealth(round) / hit) / PLAY.hit;
}
const loadOf = (id, up) => Math.round(Config.WEAPONS[id].magSize * (up ? 1.5 : 1)) + maxReserve(Config.WEAPONS[id], up);
const killPays = (round) => (1 - PLAY.headKills - PLAY.knife - PLAY.blast) * killPoints('body') + PLAY.headKills * killPoints('head')
  + PLAY.knife * killPoints('knife') + PLAY.blast * killPoints('blast') + bloatShare(round) * (killPoints('body', true) - killPoints('body'));

function run(map, players) {
  const { racks, doors } = prices(map), rack = (id) => racks.find((r) => r.id === id);
  const share = (n) => n / players;   // doors are for everyone
  const plan = [
    ['gun', rack('mp5k').price, () => { gun = 'mp5k'; }], ['door', share(doors[0])], ['perk', PERKS.armour.price], ['wind', players > 1 ? PERKS.wind.coopPrice : PERKS.wind.price],
    ['second gun', rack('m4a1').price, () => { gun = 'm4a1'; }], ['overhaul', ZM.upgradePrice, () => { up = true; }], ...doors.slice(1).map((d) => ['doors', share(d)]),
    ['perks', PERKS.twin.price], ['perks', PERKS.hands.price], ['crate', PLAY.rolls * ZM.boxPrice], ['everything', ZM.upgradePrice]
  ];
  let gun = 'usp', up = false, points = ZM.startPoints;
  const when = {};
  for (let r = 1; r <= 40 && plan.length; r++) {
    const kills = zombiesInRound(r, players) / players, pay = killPays(r);
    const drops = Math.min(ZM.maxDrops, zombiesInRound(r, players) * ZM.dropChance) / 4;   // of each kind
    points += kills * pay + drops * (ZM.kaboomBonus + Math.min(kills, PLAY.doubleKills) * pay);
    if (rack(gun)) points -= kills * (1 - PLAY.knife - PLAY.blast) * shotsPerKill(gun, r, up) / loadOf(gun, up) * ammoPrice(rack(gun), up);
    while (plan.length && points >= plan[0][1]) { const [what, price, got] = plan.shift(); points -= price; got?.(); when[what] = r; }
  }
  return when;
}

const names = Object.keys(WANT);
console.log(`a run's money: affordable by the end of round\n  ${'map'.padEnd(10)} players  ${names.join('  ')}`);
for (const map of ['ponte', 'aeroporto', 'oriente']) {
  for (const n of [1, 2, 4]) {
    const when = run(map, n);
    console.log(`  ${map.padEnd(10)} ${String(n).padStart(7)}  ${names.map((k) => String(when[k] ?? '-').padStart(k.length)).join('  ')}`);
    if (n === 1) names.forEach((k) => { if (!(when[k] >= WANT[k][0] && when[k] <= WANT[k][1])) check(false, `${map}, alone: ${k} in round ${when[k]}, not ${WANT[k].join(' to ')}`); });
  }
}
console.log("\nammo, as a share of what its kills pay (rounds 5, 10, 15; Mk II rounds 10, 15, 20)");
for (const r of prices('ponte').racks) {
  const cost = (round, up) => shotsPerKill(r.id, round, up) / loadOf(r.id, up) * ammoPrice(r, up) / killPays(round);
  const row = [...[5, 10, 15].map((n) => cost(n, false)), ...[10, 15, 20].map((n) => cost(n, true))];
  console.log(`  ${r.id.padEnd(7)} ${String(ammoPrice(r)).padStart(4)}  ${row.map((c) => `${Math.round(100 * c)}%`.padStart(5)).join('')}`);
  if (Math.max(...row) >= 1) check(false, `${r.id}: its ammo costs more than its kills pay`);
}
if (process.argv.includes('--table')) { console.log(bad ? `${bad} failed` : 'all good'); process.exit(bad ? 1 : 0); }

// ---- live shots ----
const HP = zombieHealth(10), map = process.argv[2] || 'ponte';
const { browser, page, errors } = await openGame({ map, mode: 'ZM' });
await page.evaluate(() => {
  const A = window.airblops, orig = A.Zombies.damage;
  A.Player.setGod(true);
  window.__hits = [];
  A.Zombies.damage = (z, dmg, zone, gun) => { window.__hits.push({ id: z.id, zone }); return orig(z, dmg, zone, gun); };
});
const earned = () => page.evaluate(() => window.airblops.S.player.score);

/** One shot with the gun in hand at a zombie in the open: { zone, tier, dead, paid }, or null when none came. */
async function shoot(gun, zone, hp, tier = 0) {
  for (let tries = 0; tries < 300; tries++, await sleep(200)) {
    const id = await page.evaluate(([zone, hp, tier]) => {
      const A = window.airblops, P = A.S.player, cam = A.S.three.camera, THREE = cam.position.constructor;
      const z = A.Horde.list.find((z) => {
        if (z.dead || !['chase', 'attack'].includes(z.state) || !z.hb) return false;
        const d = z.pos.distanceTo(P.pos);
        return d > 1.5 && d < 14 && A.World.lineClear(cam.position, z.hb.head) && A.World.lineClear(cam.position, z.hb.body[1]);
      });
      if (!z) return null;
      z.hp = z.maxHp = hp; z.tier = tier;
      A.Horde.list.forEach((o) => { if (o !== z && !o.dead) { o.hp = o.maxHp = 1e6; if (o.tier === 3) o.tier = 0; } });   // only this one can die
      const aim = zone === 'head' ? z.hb.head : z.hb.body[1];
      cam.lookAt(new THREE(aim.x, aim.y, aim.z)); cam.updateMatrixWorld();
      Object.assign(P, { ads: true, adsProgress: 1, fireCooldown: 0, sprinting: false });
      const slot = A.Player.currentSlot(); slot.mag = Math.max(slot.mag, 1);
      window.__hits.length = 0; window.__before = P.score;
      A.Player.setFiring(true); A.Player.setFiring(false);
      return z.id;
    }, [zone, hp, tier]);
    if (id === null) continue;
    await sleep(gun === 'zephyr' ? 600 : 120);   // a Zephyr bolt's flight; the score follows a frame later
    const res = await page.evaluate((id) => {
      const A = window.airblops, z = A.Horde.byId(id), hits = window.__hits.filter((h) => h.id === id);
      return { zone: hits.at(-1)?.zone, dead: !z || z.dead, paid: A.S.player.score - window.__before };
    }, id);
    if (res.zone) return res;   // (a miss: again)
  }
  return null;
}

const paid = {};
console.log('');
for (const gun of ['usp', 'deagle', 'mp5k', 'ump45', 'bizon', 'm870', 'spas12', 'm4a1', 'aug', 'g3', 'scar', 'm249', 'negev', 'awp', 'kar98k', 'zephyr']) {
  await page.evaluate((gun) => window.airblops.Player.giveWeapon(gun), gun);
  await sleep(1300);   // the draw
  const hit = await shoot(gun, 'body', 1e5);
  check(hit && !hit.dead && hit.paid === 0, `${gun}: a hit that doesn't kill pays ${hit?.paid}`);
  for (const zone of ['body', 'head']) {
    const res = await shoot(gun, zone, 1);
    check(res?.dead && res.paid === killPoints(res.zone), `${gun}: a kill (${res?.zone}) pays ${res?.paid}`);
    if (res?.zone) (paid[res.zone] ??= new Set()).add(res.paid);
  }
}
for (const [zone, sums] of Object.entries(paid)) check(sums.size === 1, `${zone}: every gun is paid the same (${[...sums].join(', ')})`);

const fat = await shoot('zephyr', 'body', 1, TIERS.indexOf('bloater'));
check(fat?.dead && fat.paid === killPoints(fat.zone, true), `a bloater (${fat?.zone}) pays ${fat?.paid}`);
// Many bullets for one zombie with round 10's health: the weakest gun is paid for the kill, no more
await page.evaluate(() => window.airblops.Player.giveWeapon('mp5k')); await sleep(1300);
await page.waitForFunction(() => window.airblops.Horde.list.some((z) => !z.dead && z.tier !== 3), { timeout: 60000 });   // the last one may have ended the round
const from = await earned();
const many = await page.evaluate((hp) => {
  const A = window.airblops, z = A.Horde.list.find((z) => !z.dead && z.tier !== 3);
  if (!z) return null;
  z.hp = z.maxHp = hp;
  let n = 0;
  while (!z.dead && n < 200) { A.Zombies.damage(z, 25, 'body', 'mp5k'); n++; }
  return n;
}, HP);
await sleep(120);
check(many > 1 && await earned() - from === killPoints('body'), `the MP5K's ${many} bullets into ${HP} health pay ${await earned() - from}`);
await page.evaluate(() => {   // the power-up lands 2 m ahead: step onto it
  const A = window.airblops, P = A.S.player;
  A.Zombies.admin.drop('double');
  P.pos.x -= Math.sin(P.yaw) * 2; P.pos.z -= Math.cos(P.yaw) * 2;
});
await sleep(600);
const twice = await shoot('mp5k', 'body', 1);
check(twice?.dead && twice.paid === 2 * killPoints(twice.zone), `under Double Points a kill (${twice?.zone}) pays ${twice?.paid}`);
console.log(errors.length ? `page errors:\n${errors.join('\n')}` : 'no page errors');
await browser.close();
console.log(bad ? `${bad} failed` : 'all good');
process.exit(bad || errors.length ? 1 : 0);
