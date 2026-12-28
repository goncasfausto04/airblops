/**
 * Arena 1v1 against the bot (singleplayer), through the real menu.
 *
 *   node match/arena.mjs [outdir]          pictures in tools/out/arena
 *
 * The third mode tile and its picture, the briefing, and the rounds: during the countdown nobody moves, shoots or is
 * hurt; both have the same gun; the dead bot stays down; a kill scores, both dying in the trade window and an even
 * time-up don't, more health at time-up does; ends swap, glass, health and the frag come back, health doesn't grow in
 * a round; no streak reward, no "Kill and respawn", no class change; the bot comes looking for a player who hides, upstairs too;
 * the tenth round ends the match, and leaving or playing again starts clean. Exits 1 on a failure or page error.
 */
import fs from 'node:fs';
import { openGame, outDir, sleep } from '../lib/game.mjs';

const dir = outDir('arena', process.argv[2]);
fs.mkdirSync(dir, { recursive: true });
let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };

const { browser, page, errors } = await openGame({ start: false });
const shot = (name) => page.screenshot({ path: `${dir}/${name}.png` });
const get = (fn, arg) => page.evaluate(fn, arg);
const state = () => get(() => {
  const { S, Bots, Config } = window.airblops, P = S.player, b = Bots.list[0], t = (id) => document.getElementById(id).textContent;
  return {
    phase: S.game.phase, mode: S.game.mode, time: S.game.timeLeft, score: t('hud-score'), round: t('hud-class'), banner: document.getElementById('banner')?.textContent || '',
    hp: P.hp, dead: P.dead, frozen: P.frozen, ceasefire: P.ceasefire, gun: P.slots[1]?.id, second: P.slots[2], nades: P.grenades, x: P.pos.x, z: P.pos.z, strike: P.airstrikeReady,
    bots: Bots.list.length, bot: b && { gun: b.weaponId, dead: b.dead, hp: b.hp, x: b.pos.x, z: b.pos.z }, names: Object.keys(Config.WEAPONS).length
  };
});
/** Wait until fn(state) holds. */
async function until(fn, ms = 12000) {
  const end = Date.now() + ms; let s;
  do { s = await state(); if (fn(s)) return s; await sleep(60); } while (Date.now() < end);
  return s;
}
const live = () => until((s) => s.phase === 'playing' && !s.ceasefire && !s.frozen);
const nextRound = (n) => until((s) => s.round.startsWith(`Round ${n} `) && s.frozen);
const killBot = () => get(() => {
  const { Bots, BotSync, S } = window.airblops;
  BotSync.hit(Bots.list[0], 9999, S.player.pos.clone().set(0, 0, -1), 'body', 'Test', S.player.pos);
});
const killMe = () => get(() => window.airblops.Match.damagePlayer(9999, window.airblops.Bots.list[0], 'Test', window.airblops.Bots.list[0].pos));
const freeze = (on) => get((on) => { window.airblops.S.admin.freeze = on; }, on);

// --- the menu
await get(() => document.getElementById('play-sp').click());
await sleep(800);
// (the tiles' pictures are painted one by one after boot; this one is the last)
await page.waitForFunction(() => document.querySelector('#mode-ar .mt-art').style.backgroundImage.startsWith('url('), { timeout: 25000 }).catch(() => {});
check(await get(() => document.querySelector('#mode-ar .mt-art').style.backgroundImage.startsWith('url(')), 'the arena tile has its picture');
await shot('1-modes');
await page.keyboard.press('Digit3');
await sleep(2500);
const brief = await get(() => ({ ar: !document.getElementById('scr-ar').hidden, map: document.getElementById('map-name').textContent, info: document.getElementById('deploy-info').textContent }));
check(brief.ar && /Escrit/.test(brief.map) && /one bot/.test(brief.info), `key 3 opens the briefing on the office (${brief.map}; ${brief.info})`);
await shot('2-briefing');
await page.keyboard.press('Enter');

// --- countdown
let s = await until((x) => x.phase === 'playing' && x.frozen);
check(s.mode === 'AR' && s.bots === 1 && s.bot.gun === s.gun && !s.second && s.nades === 1 && s.hp === 100, `round 1: one bot, the same gun (${s.gun}), one frag, 100 health`);
const at = [s.x, s.z], botAt = [s.bot.x, s.bot.z];
check(s.x * s.bot.x < 0 && Math.hypot(s.x - s.bot.x, s.z - s.bot.z) > 20, 'they start at opposite ends');
const starts = await get(() => {
  const { World, S } = window.airblops, V = S.player.pos.constructor, side = (t) => World.spawns.filter((p) => p.team === t);
  const body = (p) => [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].flatMap(([x, z]) => [0.9, 1.64].map((y) => new V(p.x + x, y, p.z + z)));
  let pairs = 0, seen = 0;
  side('A').forEach((a) => side('B').forEach((b) => { pairs++; if (body(a).some((p) => body(b).some((q) => World.lineClear(p, q)))) seen++; }));
  return { pairs, seen };
});
check(starts.pairs >= 64 && starts.seen === 0, `no start sees one at the other end (${starts.seen} of ${starts.pairs} pairs)`);
await page.keyboard.down('KeyW'); await page.keyboard.down(' ');
await get(() => { const A = window.airblops; A.Player.throwGrenade?.(); A.Match.damagePlayer(50, A.Bots.list[0], 'Test', A.Bots.list[0].pos); A.S.player.firing = true; });
await sleep(700); await shot('3-countdown');
s = await state();
const mag = await get(() => { const P = window.airblops.S.player; return P.slots[1].mag === window.airblops.Config.WEAPONS[P.slots[1].id].magSize; });
check(s.frozen && Math.hypot(s.x - at[0], s.z - at[1]) < 0.05 && Math.hypot(s.bot.x - botAt[0], s.bot.z - botAt[1]) < 0.05 && s.hp === 100 && s.nades === 1 && mag, 'countdown: nobody moves, shoots or is hurt');
await page.keyboard.up('KeyW'); await page.keyboard.up(' ');
await get(() => { window.airblops.S.player.firing = false; });

// --- a kill scores, the bot stays down, no heal within a round
s = await live();
check(!s.frozen, 'the round starts');
await freeze(true);
await get(() => { const A = window.airblops; A.Match.damagePlayer(30, A.Bots.list[0], 'Test', A.Bots.list[0].pos); });
s = await state();
const hurt = s.hp;
await get(() => { window.airblops.S.game.clock += 30; }); await sleep(1200);
s = await state();
check(hurt < 100 && s.hp === hurt, `health doesn't come back in a round (${hurt} -> ${s.hp})`);
await get(() => { window.airblops.S.player.streak = 9; });
await shot('4-live');
await killBot();
s = await until((x) => x.ceasefire);
check(/^1 – 0$/.test(s.score) && !s.strike, `killing the bot wins the round (${s.score}), no streak reward`);
await shot('5-round-won');
await sleep(1500);
s = await state();
check(s.bots === 1 && s.bot.dead, 'the dead bot stays down');

// --- round 2: ends swapped, everything back; both die -> drawn
s = await nextRound(2);
check(s.x * at[0] < 0 && s.bot.gun === s.gun && s.hp === 100 && !s.bot.dead, `round 2: ends swapped, full health, both with ${s.gun}`);
await live();
await killBot(); await killMe();
s = await until((x) => x.ceasefire);
check(/^1 – 0$/.test(s.score), `both dead is drawn (${s.score})`);
await sleep(400); await shot('6-drawn');

// --- round 3: I die -> the bot scores
s = await nextRound(3);
check(!s.dead && s.bot.gun === s.gun, 'alive again in round 3');
await live(); await killMe();
s = await until((x) => x.ceasefire);
check(/^1 – 1$/.test(s.score), `dying loses the round (${s.score})`);

// --- time up, even and not
await nextRound(4); await live();
await get(() => { window.airblops.S.game.timeLeft = 0.05; });
s = await until((x) => x.ceasefire);
check(/^1 – 1$/.test(s.score), `time up with the same health is drawn (${s.score})`);
await nextRound(5); await live();
await get(() => { window.airblops.Bots.list[0].hp = 40; window.airblops.S.game.timeLeft = 0.05; });
s = await until((x) => x.ceasefire);
check(/^2 – 1$/.test(s.score), `time up with more health wins (${s.score})`);

// --- the pause menu
await nextRound(6); await live();
await page.keyboard.press('Escape'); await sleep(400);
const pause = await get(() => ({ open: !document.getElementById('pause').hidden, kill: document.getElementById('btn-kill').hidden, cls: document.getElementById('btn-loadout').hidden }));
check(pause.open && pause.kill && pause.cls, 'pause menu: no "Kill and respawn", no "Change class"');
await sleep(500); await get(() => document.getElementById('btn-resume').click()); await sleep(300);

// --- the bot comes for someone who hides at their spawn
await freeze(false);
await get(() => { window.airblops.S.player.god = true; });
const start = await state();
let near = 99, found = false;
for (let i = 0; i < 130 && !found; i++) { found = await get(() => window.airblops.Bots.list[0].targetVisible); s = await state(); near = Math.min(near, Math.hypot(s.x - s.bot.x, s.z - s.bot.z)); await sleep(300); }
check(found && Math.abs(start.x - s.x) < 1, `the bot comes looking and finds them (${near.toFixed(1)} m, from ${Math.hypot(start.x - start.bot.x, start.z - start.bot.z).toFixed(1)} m)`);
await shot('7-bot');
// ... and up the stairs, for someone in the far corner of a gallery (behind the office's wall)
await freeze(true);
await get(() => { const A = window.airblops, b = A.Bots.list[0]; A.S.game.timeLeft = 90; A.S.player.pos.set(-22.8, 3.25, -11.6); b.pos.set(16, 0, -12); b.path = null; b.route = null; b.pendingRoute = null; b.holdT = 0; b.hasLastSeen = false; b.investigate = null; });
await freeze(false);
let up = 99;
for (let i = 0; i < 170 && up > 9; i++) { up = await get(() => { const A = window.airblops, b = A.Bots.list[0], P = A.S.player; return b.pos.y > 2.5 ? b.pos.distanceTo(P.pos) : 99; }); await sleep(250); }
check(up <= 9, `the bot comes up the stairs after a player on the gallery (${up.toFixed(1)} m)`);
await get(() => { window.airblops.S.player.god = false; });
await freeze(true);
await page.keyboard.down('Tab'); await sleep(300); await shot('8-scoreboard'); await page.keyboard.up('Tab');

// --- to ten
const guns = new Set(), mine = [], theirs = [], at2 = (p) => `${Math.abs(p.x).toFixed(1)},${Math.abs(p.z).toFixed(1)}`;   // (both ends have the same places, turned round)
let apart = true;
for (let i = 0; i < 12; i++) {
  s = await live();
  if (s.phase !== 'playing') break;
  guns.add(s.gun);
  if (i) { mine.push(at2(s)); theirs.push(at2(s.bot)); apart &&= s.x * s.bot.x < 0; }   // (the first is the round of the stairs, where both were moved)
  await killBot();
  s = await until((x) => x.ceasefire);
  if (/^10/.test(s.score)) break;
  await until((x) => x.frozen);
}
const varied = (l) => new Set(l).size >= 3 && l.every((p, n) => p !== l[n + 1]);
check(apart && varied(mine) && varied(theirs), `each starts somewhere else at their own end every round (${new Set(mine).size} and ${new Set(theirs).size} places in ${mine.length} rounds)`);
check(/^10 – 1$/.test(s.score), `ten rounds (${s.score}); guns seen: ${[...guns].join(', ')}`);
s = await until((x) => x.phase === 'results', 8000);
await sleep(500); await shot('9-results');
check(s.phase === 'results' && s.bots === 0, 'the results screen follows');
await get(() => document.getElementById('btn-again').click());
s = await until((x) => x.phase === 'playing' && x.frozen && /^Round 1 /.test(x.round));   // (the HUD's text follows a frame later)
check(/^0 – 0$/.test(s.score) && /^Round 1 /.test(s.round), 'play again starts from 0');
await get(() => window.airblops.Match.leave());
await sleep(600);
const back = await get(() => ({ ar: !document.getElementById('scr-ar').hidden, frozen: window.airblops.S.player.frozen, bots: window.airblops.Bots.list.length }));
check(back.ar && !back.frozen && back.bots === 0, 'leaving goes back to the briefing, nothing left over');

// --- and the other modes are untouched by it
await get(() => { const A = window.airblops; A.Config.profile.mode = 'FFA'; A.Config.profile.map = 'ponte'; A.Match.start(); });
await sleep(1200);
s = await state();
const ffa = await get(() => { const P = window.airblops.S.player; return { map: window.airblops.World.map().ID, perk: document.getElementById('hud-class').textContent, can: !P.frozen && !P.ceasefire }; });
check(s.mode === 'FFA' && ffa.can && !!s.second && s.bots > 0, `free-for-all afterwards is as before (${ffa.map}, ${ffa.perk})`);

errors.forEach((e) => console.log('page error:', e));
await browser.close();
console.log(bad || errors.length ? `${bad} failed, ${errors.length} page errors` : 'all good');
process.exit(bad || errors.length ? 1 : 0);
