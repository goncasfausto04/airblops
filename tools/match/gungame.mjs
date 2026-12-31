/**
 * Gun game against bots, from the menu: everyone on the same gun, up a gun after two kills, back one after a knife
 * kill, late shots that don't count, bots changing gun and fighting with the knife, and the win. Also reports the
 * longest frame while guns change.
 *
 *   node match/gungame.mjs [outdir] [map] [seconds of free play]     defaults: out/gungame ponte 30
 */
import { mkdirSync } from 'node:fs';
import { openGame, loaded, sleep } from '../lib/game.mjs';
import { GUNGAME } from '../../client/src/match/gungame-rules.js';

const LAST = GUNGAME.count - 1;   // the knife's place

const [out = 'out/gungame', map = 'ponte', secs = 30] = process.argv.slice(2).map((v, i) => (i === 2 ? +v : v));
mkdirSync(out, { recursive: true });
let failed = 0;
const check = (name, ok, info = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`, info); };
const { browser, page, errors } = await openGame({ start: false });
const run = (fn, arg) => page.evaluate(fn, arg);
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
const resume = () => run(() => { if (window.airblops.S.game.paused) document.getElementById('btn-resume').click(); });

for (const sel of ['#play-sp', '#mode-gg']) { await page.click(sel); await sleep(900); }
await run((m) => document.querySelector(`#opt-map button[data-v="${m}"]`)?.click(), map);
await sleep(2500); await shot('0_briefing');
const t0 = Date.now();
await run(() => document.getElementById('btn-play').click());
await page.waitForFunction(() => window.airblops.S.game.phase === 'playing', { timeout: 90000 });
await loaded(page);
console.log(`loaded in ${Date.now() - t0} ms`);
await sleep(1200); await resume(); await sleep(700);

const state = () => run(() => {
  const { S, Bots, World } = window.airblops, P = S.player;
  return {
    mode: S.game.mode, map: World.mapId(), order: S.game.gg?.order, gg: { ...P.gg }, slot: P.activeSlot, held: P.slots[P.activeSlot]?.id, mag: P.slots[P.activeSlot]?.mag,
    grenades: P.grenades, maxHp: P.maxHp, phase: S.game.phase, paused: S.game.paused, kills: P.kills,
    bots: Bots.list.map((b) => ({ gun: b.weaponId, gg: { ...b.gg }, kills: b.kills, dead: b.dead }))
  };
});
/** A kill of ours, through the same door as a shot. */
const kill = (weapon) => run((w) => {
  const { S, Bots, Match, Config } = window.airblops, id = S.game.gg.order[S.player.gg.place];
  const bot = Bots.list.find((b) => !b.dead) ?? Bots.list[0];
  if (!bot.dead) Bots.damage(bot, 999, S.player, null, 'body');
  Match.onPlayerKill(bot, w ?? (id === 'm9' ? 'Knife' : Config.WEAPONS[id].name), false);
  return Bots.list.indexOf(bot);
}, weapon ?? null);
await run(() => { window.airblops.S.player.god = true; });

let s = await state();
check('the mode and the map', s.mode === 'GG' && s.map === map, `${s.mode} ${s.map}`);
check(`${GUNGAME.count} different weapons, the knife last`, new Set(s.order).size === GUNGAME.count && s.order[LAST] === 'm9', s.order?.join(' '));
check('everyone has the first gun', s.held === s.order[0] && s.bots.length > 0 && s.bots.every((b) => b.gun === s.order[0]));
check('no grenades, 100 health', s.grenades === 0 && s.maxHp === 100, `${s.grenades} ${s.maxHp}`);
await shot('1_start');

await run(() => { window.__long = 0; let last = performance.now(); const tick = (t) => { window.__long = Math.max(window.__long, t - last); last = t; requestAnimationFrame(tick); }; requestAnimationFrame((t) => { last = t; tick(t); }); });
const longest = () => run(() => { const v = Math.round(window.__long); window.__long = 0; return v; });
await sleep(4000); console.log(`longest frame before any change: ${await longest()} ms`);

await kill(); await sleep(300); s = await state();
check('one kill: same gun', s.gg.place === 0 && s.gg.kills === 1 && s.held === s.order[0]);
await kill(s.order[1] === 'usp' ? 'Glock 17' : 'USP'); await sleep(200);
const late = await state();
check('a kill with another gun does not count', late.order[0] === 'usp' || late.order[0] === 'glock' || late.gg.kills === 1);
if (late.gg.place === 0) await kill();
await sleep(400); s = await state();
check('two kills: the next gun, full', s.gg.place === 1 && s.gg.kills === 0 && s.held === s.order[1] && s.mag > 0, `${s.held} ${s.mag}`);
await shot('2_new_gun');

// a knife kill sends a bot back, and leaves us where we are
await run(() => { const b = window.airblops.Bots.list.find((v) => !v.dead); window.__b = b; b.gg = { place: 3, kills: 1 }; });
await sleep(700);
const before = await run(() => window.__b.weaponId);
await run(() => { const { Bots, Match, S } = window.airblops; Bots.damage(window.__b, 999, S.player, null, 'body'); Match.onPlayerKill(window.__b, 'Knife (backstab)', false); });
await sleep(4500);
const back = await run(() => ({ gg: { ...window.__b.gg }, gun: window.__b.weaponId })); s = await state();
check('a bot changes gun with its place', before === s.order[3], before);
check('stabbed: back one gun, held after the respawn', back.gg.place === 2 && back.gun === s.order[2], JSON.stringify(back));
check('the stab did not move us', s.gg.place === 1 && s.gg.kills === 0);
// and one that kills us sends us back
await run(() => { const { S, Bots, Match } = window.airblops, P = S.player, b = Bots.list.find((v) => !v.dead); P.god = false; P.hp = 100; Match.damagePlayer(500, b, 'Knife', b.pos, false); });
await sleep(400); await shot('3_stabbed'); await sleep(4200); await resume(); s = await state();
check('stabbed ourselves: back one gun', s.gg.place === 0 && s.held === s.order[0], JSON.stringify(s.gg));
await run(() => { window.airblops.S.player.god = true; }); await longest();

// all the bots through all the guns
for (let i = 1; i < LAST; i++) {
  await run((n) => window.airblops.Bots.list.forEach((b) => { b.gg = { place: n, kills: 0 }; }), i);
  await sleep(450);
}
console.log(`longest frame, ${s.bots.length} bots changing gun at once, ${LAST - 1} times: ${await longest()} ms`);
// knives only, with nobody getting anywhere on the list, so that the fight goes on: do they move, and kill?
const fight = await run(async (ms) => {
  const { Bots, S } = window.airblops, order = [...S.game.gg.order];
  S.game.gg.order = order.map(() => 'm9');
  const at = Bots.list.map((b) => b.pos.clone()), walked = at.map(() => 0), still = at.map(() => 0), worst = at.map(() => 0);
  const deaths = () => Bots.list.reduce((n, b) => n + b.deaths, 0), d0 = deaths(), end = performance.now() + ms;
  let last = performance.now();
  while (performance.now() < end) {
    await new Promise((r) => setTimeout(r, 100));
    const now = performance.now(), dt = (now - last) / 1000; last = now;
    Bots.list.forEach((b, i) => {
      b.gg = { place: 0, kills: 0 };
      const d = b.pos.distanceTo(at[i]); if (d < 5) walked[i] += d;   // (more is a respawn)
      still[i] = b.dead || d > 0.05 ? 0 : still[i] + dt; worst[i] = Math.max(worst[i], still[i]); at[i].copy(b.pos);
    });
  }
  const guns = Bots.list.map((b) => b.weaponId).join(' ');
  S.game.gg.order = order;
  return { guns, deaths: deaths() - d0, metresPerSecond: walked.map((w) => +(w / ms * 1000).toFixed(1)), longestStill: +Math.max(...worst).toFixed(1) };
}, secs * 1000);
check('every bot has the knife', /^(m9 ?)+$/.test(fight.guns), fight.guns);
check('knife bots keep moving and kill', fight.deaths > 0 && fight.longestStill < 3, JSON.stringify(fight));
// the last step
await shot('4_scene');
// (we can die here: bots that gather round someone who can't would never get their kill)
await run((n) => { window.airblops.S.player.god = false; window.airblops.Bots.list.forEach((b) => { b.gg = { place: n, kills: 0 }; }); }, LAST);
const won = await page.waitForFunction(() => window.airblops.S.game.phase !== 'playing', { timeout: 60000 }).then(() => true, () => false);
check('a bot wins with the knife', won);
await sleep(600); await shot('5_bot_won'); await sleep(4000); await shot('5_results');

// again, all the way up ourselves
await run(() => window.airblops.Match.leave()); await sleep(1200);
await run(() => window.airblops.Match.start()); await sleep(1500); await resume();
await run(() => { window.airblops.S.player.god = true; }); await sleep(500); await longest();
let wrong = '', kills = 0;
for (; kills < 40; kills++) {
  s = await state();
  if (s.phase !== 'playing') break;
  if (s.held !== s.order[s.gg.place]) wrong ||= `${s.held} at ${s.gg.place} of ${s.order}`;
  if (kills === 9) { await shot('6_halfway'); await page.keyboard.down('Tab'); await sleep(300); await shot('6_scoreboard'); await page.keyboard.up('Tab'); }
  if (s.gg.place === LAST) { await sleep(500); await shot('7_knife'); }
  await kill(); await sleep(350);
}
check('our gun is always the one of our place', !wrong, wrong);
check(`${GUNGAME.killsToWin} kills win`, s.phase !== 'playing' && kills === GUNGAME.killsToWin, `${kills} ${s.phase}`);
console.log(`longest frame while we climbed: ${await longest()} ms`);
await sleep(300); await shot('8_won'); await sleep(4000); await shot('9_results');
// free play
await run(() => window.airblops.Match.leave()); await sleep(1200);
await run(() => window.airblops.Match.start()); await sleep(1500); await resume();
await run(() => { window.airblops.S.player.god = true; }); await longest(); await sleep(secs * 1000); s = await state();
check('bots climb by themselves', s.bots.some((b) => b.gg.place > 0), s.bots.map((b) => `${b.gg.place + 1}:${b.gun}(${b.kills})`).join(' '));
console.log(`longest frame in free play: ${await longest()} ms`);
await run(() => window.airblops.Match.leave()); await sleep(1000);
await run(() => { window.airblops.Config.profile.mode = 'FFA'; window.airblops.Match.start(); }); await sleep(1500);
const ffa = await run(() => ({ gg: window.airblops.S.game.gg, guns: new Set(window.airblops.Bots.list.map((b) => b.weaponId)).size, grenades: window.airblops.S.player.grenades }));
check('free-for-all afterwards is itself', ffa.gg === null && ffa.guns > 1 && ffa.grenades > 0, JSON.stringify(ffa));
check('no page errors', !errors.length, errors.slice(0, 5).join('\n'));
console.log(failed ? `${failed} failed` : 'all passed');
await browser.close();
process.exitCode = failed ? 1 : 0;
