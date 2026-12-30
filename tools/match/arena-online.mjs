/**
 * Arena 1v1 between two real players: two browsers on a game server this harness starts itself (port 8799, scratch
 * accounts).
 *
 *   node match/arena-online.mjs [outdir]     pictures in tools/out/arena-online
 *
 * Opening the server from the menu, waiting alone, a third person finding it full; rounds with the same gun at
 * opposite ends and never a bot; hits ignored in the countdown; a kill, a trade (both die: nobody scores) and a
 * time-up on either side, with both screens agreeing every time; the guest's and the host's connection dropping and
 * coming back (the score is kept, the round is played again); the match to ten and a rematch that waits for both;
 * leaving gives the other the win after 5 s; a long drop of our own ends without a winner. Exits 1 on a failure or page error.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openGame, outDir, sleep } from '../lib/game.mjs';

const dir = outDir('arena-online', process.argv[2]);
fs.mkdirSync(dir, { recursive: true });
const PORT = Number(process.env.ARENA_PORT || 8799), SERVER = `http://localhost:${PORT}`;
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'airblops-arena-'));
// (its own small environment: never the real database or password)
const server = spawn(process.execPath, [new URL('../../server/src/index.js', import.meta.url).pathname], {
  env: { PATH: process.env.PATH, PORT: String(PORT), ACCOUNTS_FILE: path.join(scratch, 'accounts.json') }, cwd: scratch, stdio: 'ignore'
});
process.on('exit', () => { server.kill(); fs.rmSync(scratch, { recursive: true, force: true }); });
for (let i = 0; i < 50; i++) { try { if ((await fetch(`${SERVER}/status`)).ok) break; } catch { await sleep(100); } }

let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };

async function player(name) {
  const g = await openGame({ start: false, server: SERVER, width: 1100, height: 620, quality: 'LOW' });
  const { page } = g;
  const get = (fn, arg) => page.evaluate(fn, arg);
  const account = await get(async ({ name }) => {
    document.querySelector('#set-quality [data-v="LOW"]').click();
    // keep the sockets, so the connection can be cut; `cut` also keeps new ones from connecting
    const Real = window.WebSocket; window.__ws = [];
    window.WebSocket = class extends Real { constructor(url) { super(window.__cut ? 'ws://localhost:1/ws' : url); window.__ws.push(this); } };
    return (await window.airblops.Net.signup({ username: name, password: 'harness-pass-1' }, false)).ok;
  }, { name });
  check(account, `${name} has an account`);
  const state = () => get(() => {
    const { S, Bots, Net } = window.airblops, P = S.player, t = (id) => document.getElementById(id).textContent;
    const foe = Net.matchPeers()[0];
    return {
      id: Net.selfId(), phase: S.game.phase, score: t('hud-score'), round: Number((t('hud-class').match(/^Round (\d+)/) || [0, 0])[1]), tags: t('hud-tags'),
      banner: t('banner'), res: t('res-title'), sub: t('res-sub'), hp: P.hp, dead: P.dead, frozen: P.frozen, ceasefire: P.ceasefire, gun: P.slots[1]?.id, x: P.pos.x, z: P.pos.z,
      bots: Bots.list.length, foe: foe && { id: foe.id, x: foe.pos.x, gun: foe.weaponId, hp: foe.hp, visible: foe.group.visible }, deaths: P.deaths, kills: P.kills
    };
  });
  const until = async (fn, ms = 15000) => { const end = Date.now() + ms; let s; do { s = await state(); if (fn(s)) return s; await sleep(50); } while (Date.now() < end); return s; };
  return {
    ...g, name, get, state, until,
    shot: (n) => page.screenshot({ path: `${dir}/${n}.png` }),
    /** Hit the opponent for `dmg`, as our client reports it (an AWP headshot: the server cuts a hit to what its gun can do). */
    hit: (dmg) => get((dmg) => { const { Net } = window.airblops; Net.send({ type: 'hit', to: Net.matchPeers()[0].id, dmg, weaponName: 'AWP', head: true }); }, dmg),
    cut: (on) => get((on) => { window.__cut = on; if (on) window.__ws.at(-1).close(); }, on),
    menu: async (fromServer) => {
      await get(() => document.getElementById('play-mp').click()); await sleep(300);
      await get(() => document.getElementById('mode-ar').click()); await sleep(1200);
      if (!fromServer) await get(() => document.getElementById('srv-create').click());
    }
  };
}
const a = await player('Ana_Teste'), b = await player('Rui_Teste'), both = [a, b];
const live = () => Promise.all(both.map((p) => p.until((s) => s.round && !s.ceasefire && !s.frozen && !s.dead)));
const over = async () => { await Promise.all(both.map((p) => p.until((s) => s.ceasefire && !s.frozen))); await sleep(200); return Promise.all(both.map((p) => p.state())); };   // (the HUD is a moment behind)
const countdown = (n) => Promise.all(both.map((p) => p.until((s) => s.round === n && s.frozen)));
const flip = (score) => score.split(' – ').reverse().join(' – ');
const agree = (sa, sb, score, what) => check(sa.score === score && sb.score === flip(score), `${what}: ${sa.score} and ${sb.score}`);

// --- open, wait alone
await a.menu(false);
await a.until(() => true); await sleep(1500);
check(/No opponent yet/.test(await a.get(() => document.getElementById('deploy-info').textContent)), 'the briefing says there is no opponent yet');
await a.get(() => document.getElementById('btn-play').click());
let sa = await a.until((s) => s.phase === 'playing' && /Waiting/.test(s.tags));
check(/Waiting for an opponent/.test(sa.tags) && !sa.frozen && !sa.ceasefire && sa.bots === 0 && !sa.round, `alone: waits in the office, free to move, no bot (${sa.tags})`);
await a.shot('1-waiting');

// --- the second joins from the list
await b.menu(true);
await b.until(() => true); await sleep(1500);
await b.shot('2-servers');
await b.get(() => document.querySelector('.srv-row').click()); await sleep(1200);
check(/opponent is here/.test(await b.get(() => document.getElementById('deploy-info').textContent)), 'the second sees an opponent');
sa = await a.state();
check(!sa.round, 'no round while the second is still on the briefing');
await b.get(() => document.getElementById('btn-play').click());
let [x, y] = await countdown(1);
check(x.frozen && y.frozen && x.gun === y.gun && x.x * y.x < 0 && x.bots + y.bots === 0, `round 1 for both: ${x.gun} and ${y.gun}, opposite ends, no bots`);
await a.hit(60); await b.hit(60); await sleep(400);
check((await a.state()).hp === 100 && (await b.state()).hp === 100, 'hits in the countdown do nothing');
const full = await a.get(async () => (await window.airblops.Net.listServers()).map((s) => `${s.mode} ${s.count}/${s.max}`));
check(full[0] === 'ar 2/2', `the server is full (${full})`);

// --- a kill, a trade, time up
await live();
const remoteHead = async (prone) => {
  await b.page.waitForFunction((wanted) => window.airblops.Net.matchPeers()[0]?.prone === wanted, { timeout: 5000 }, prone);
  const height = () => b.get(() => {
    const peer = window.airblops.Net.matchPeers()[0];
    const head = peer.hitMeshes.find((m) => m.userData.hitZone === 'head');
    return head.getWorldPosition(peer.pos.clone()).y - peer.pos.y;
  });
  // the flag arrives a frame before the soldier is posed by it: give the head up to 2 s to get there
  let y = await height();
  for (let i = 0; i < 20 && (prone ? y > 0.65 : y < 1.4); i++) { await sleep(100); y = await height(); }
  return y;
};
await a.page.keyboard.press('KeyZ');
const low = await remoteHead(true);
await a.page.keyboard.press('KeyZ');
const high = await remoteHead(false);
check(low > 0.3 && low < 0.65 && high > 1.4, `remote head follows prone and standing (${low.toFixed(2)} / ${high.toFixed(2)} m)`);
await a.hit(150);
[x, y] = await over(); agree(x, y, '1 – 0', 'Ana kills Rui');
await b.shot('3-lost');
[x, y] = await countdown(2);
check(x.gun === y.gun && x.hp === 100 && y.hp === 100 && !y.dead && x.foe?.visible, `round 2: both alive with ${x.gun}`);
await live(); await Promise.all([a.hit(150), b.hit(150)]);
[x, y] = await over(); agree(x, y, '1 – 0', 'both dead: nobody scores');
await countdown(3); await live(); await b.hit(150);
[x, y] = await over(); agree(x, y, '1 – 1', 'Rui kills Ana');
await countdown(4); await live(); await a.hit(30); await sleep(300);
await Promise.all(both.map((p) => p.get(() => { window.airblops.S.game.timeLeft = 0.05; })));
[x, y] = await over(); agree(x, y, '2 – 1', 'time up: Ana has more health');
await countdown(5); await live();
await Promise.all(both.map((p) => p.get(() => { window.airblops.S.game.timeLeft = 0.05; })));
[x, y] = await over(); agree(x, y, '2 – 1', 'time up, same health: nobody scores');

// --- drops: each in turn (one of them hosts, whichever it is)
for (const p of both) {
  await Promise.all(both.map((q) => q.until((s) => s.round && s.frozen))); await live();
  const before = await p.state(), other = p === a ? b : a;
  await p.cut(true); await sleep(900);
  const held = await other.state();
  check(/lost the connection/.test(held.tags) && held.ceasefire, `${p.name} drops: the other one waits (${held.tags})`);
  if (p === a) await other.shot('4-held');
  await p.cut(false);
  [x, y] = await Promise.all(both.map((q) => q.until((s) => s.round === before.round + 1 && s.frozen && s.foe)));
  agree(x, y, '2 – 1', `${p.name} is back, round ${x.round}`);
  check(x.gun === y.gun && x.round === y.round && x.x * y.x < 0, `same round, gun and opposite ends (${x.round} ${x.gun} ${x.x.toFixed(1)}, ${y.round} ${y.gun} ${y.x.toFixed(1)})`);
}

// --- to ten
for (let i = 0; i < 9; i++) {      // (Rui has one already)
  await live(); await b.hit(150);
  [, y] = await over();
  if (i === 4) await b.shot('5-later');
  if (i < 8) await Promise.all(both.map((q) => q.until((s) => s.frozen)));
}
check(/^10 – 2$/.test(y.score), `the tenth round (${y.score})`);
[x, y] = await Promise.all(both.map((p) => p.until((s) => s.phase === 'results', 20000)));
check(x.phase === 'results' && y.phase === 'results' && /Defeat/i.test(x.res) && /Victory/i.test(y.res), `Rui gets to ten: "${x.res}" for Ana, "${y.res}" for Rui`);
await b.shot('6-results');

// --- a rematch waits for both
await b.get(() => document.getElementById('btn-again').click()); await sleep(2000);
y = await b.state();
check(/Waiting/.test(y.tags) && !y.round, 'a rematch waits while the other looks at the results');
await a.get(() => document.getElementById('btn-again').click());
[x, y] = await countdown(1); agree(x, y, '0 – 0', 'the rematch starts from nothing');

// --- our own long drop ends without a winner, the other one wins
await live();
await a.cut(true);
[y] = await Promise.all([b.until((s) => s.phase === 'results', 20000)]);
check(/Victory/i.test(y.res) && /left/.test(y.sub), `Ana gone for 5 s: "${y.res}", ${y.sub}`);
await sleep(1500); await a.cut(false);
x = await a.until((s) => s.phase === 'results', 25000);
check(x.phase === 'results' && !/Victory|Defeat/i.test(x.res), `and Ana's match ends without a winner ("${x.res}", ${x.sub})`);

const errors = both.flatMap((p) => p.errors.map((e) => `${p.name}: ${e}`)).filter((e) => !/localhost:1\/|can.t establish a connection/i.test(e));   // (the cut sockets' own)
errors.forEach((e) => console.log('page error:', e));
await Promise.all(both.map((p) => p.browser.close()));
console.log(bad || errors.length ? `${bad} failed, ${errors.length} page errors` : 'all good');
process.exit(bad || errors.length ? 1 : 0);
