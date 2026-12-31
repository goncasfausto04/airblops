/**
 * Gun game between real players: three browsers on a game server this harness starts itself (GG_PORT, default 8802,
 * scratch accounts).
 *
 *   node match/gungame-online.mjs [outdir]     pictures in tools/out/gungame-online
 *
 * The same list for everyone, from the first frame too; two kills move the shooter up on every screen; a knife kill
 * sends the victim back; someone late has the list and the places; bots (their host's and the others' copies) move,
 * change gun in place and are knifed; the bot host leaving; a knife win whose winner leaves at once; a new match
 * begun while the others are still at the end of the last; two begun at the same moment; a bot's win; time up with a
 * draw; a connection lost over the end of a match. Exits 1 on a failure or page error.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openGame, outDir, sleep } from '../lib/game.mjs';
import { GUNGAME } from '../../client/src/match/gungame-rules.js';

const LAST = GUNGAME.count - 1;   // the knife's place

const dir = outDir('gungame-online', process.argv[2]);
fs.mkdirSync(dir, { recursive: true });
const PORT = Number(process.env.GG_PORT || 8802), SERVER = `http://localhost:${PORT}`;
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'airblops-gg-'));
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
  const { page } = g, get = (fn, arg) => page.evaluate(fn, arg);
  const made = await get(async (name) => {
    document.querySelector('#set-quality [data-v="LOW"]').click();
    // keep the sockets, so the connection can be cut; `cut` also keeps new ones from connecting
    const Real = window.WebSocket; window.__ws = [];
    window.WebSocket = class extends Real { constructor(url) { super(window.__cut ? 'ws://localhost:1/ws' : url); window.__ws.push(this); } };
    return (await window.airblops.Net.signup({ username: name, password: 'harness-pass-1' }, false)).ok;
  }, name);
  check(made, `${name} has an account`);
  const state = () => get(() => {
    const { S, Bots, BotSync, Net } = window.airblops, P = S.player, gg = S.game.gg, t = (id) => document.getElementById(id).textContent;
    const at = (v) => (v ? `${v.place}/${v.kills}` : '');
    return {
      phase: S.game.phase, order: gg?.order.join(' ') ?? '', match: gg?.id.n, at: at(P.gg), held: P.slots[1]?.id ?? P.slots[2]?.id, down: P.dead, deaths: P.deaths, kills: P.kills,
      time: S.game.timeLeft, role: BotSync.role(), title: t('res-title'), sub: t('res-sub'), rows: t('res-body'),
      peers: Object.fromEntries(Net.matchPeers().map((p) => [p.name, `${at(p.gg)} ${p.weaponId}`])),
      bots: Bots.list.map((b) => `${b.id} ${at(b.gg)} ${b.weaponId}`).sort().join(', '), deadBots: Bots.list.filter((b) => b.dead).length
    };
  });
  const until = async (fn, ms = 12000) => { const end = Date.now() + ms; let s; do { s = await state(); if (fn(s)) return s; await sleep(40); } while (Date.now() < end); return s; };
  return {
    ...g, name, get, state, until,
    shot: (n) => page.screenshot({ path: `${dir}/${n}.png` }),
    /** Deploy; the gun and place of the very first frame. */
    start: () => get(() => {
      const { Match, S } = window.airblops, P = S.player;
      if (S.game.phase !== 'menu') Match.leave();
      Match.start(); P.god = true;
      return { order: S.game.gg.order.join(' '), gun: P.slots[1]?.id, match: S.game.gg.id.n, at: `${P.gg.place}/${P.gg.kills}` };
    }),
    cut: (on) => get((on) => { window.__cut = on; if (on) window.__ws.at(-1).close(); }, on),
    leave: () => get(() => window.airblops.Match.leave()),
    place: (place, kills = 0) => get((gg) => { window.airblops.S.player.gg = gg; }, { place, kills }),
    /** Kill `victim` as our client reports hits: with the gun of our place, or `weapon`. Resolves once they are dead. */
    kill: async (victim, weapon = null) => {
      const before = (await victim.state()).deaths;
      await victim.get(() => { const P = window.airblops.S.player; P.god = false; });
      for (let i = 0; i < 40 && (await victim.state()).deaths === before; i++) {
        await get(({ to, weapon }) => {
          const { Net, S, Config } = window.airblops, P = S.player, peer = Net.matchPeers().find((p) => p.name === to);
          if (!peer) return;
          const id = S.game.gg.order[P.gg.place];
          P.pos.set(peer.pos.x + 0.8, peer.pos.y, peer.pos.z);   // (the server wants a knife to be near)
          Net.send({ type: 'hit', to: peer.id, dmg: 200, weaponName: weapon ?? (id === 'm9' ? 'Knife (backstab)' : Config.WEAPONS[id].name), head: true });
        }, { to: victim.name, weapon });
        await sleep(250);
      }
      await victim.get(() => { window.airblops.S.player.god = true; });
      return (await victim.state()).deaths === before + 1;
    }
  };
}
const a = await player('Ana_Teste'), b = await player('Rui_Teste'), c = await player('Eva_Teste'), all = [a, b, c];
const alive = (p) => p.get(() => new Promise((done) => { const t = setInterval(() => { if (!window.airblops.S.player.dead) { clearInterval(t); done(); } }, 50); }));
const slots = (n) => Promise.all(all.map((p) => p.get((n) => { window.airblops.S.game.players = n; }, n)));   // (the "players" setting, whoever hosts)

// --- the same list
const id = await a.get(async () => {
  const { Net } = window.airblops;
  Net.createServer({ name: 'Knife last', mode: 'gg', map: 'ponte', players: 2, skill: 0.75 });
  while (!Net.server()) await new Promise((r) => setTimeout(r, 50));
  return Net.code();
});
const join = async (p) => { await p.get(async (id) => { const { Net } = window.airblops; Net.joinServer(id); while (!Net.server()) await new Promise((r) => setTimeout(r, 50)); }, id); await sleep(500); };
await a.start(); await sleep(1500);
let sa = await a.state(), sb, sc;
check(sa.order.split(' ').length === GUNGAME.count && sa.order.endsWith('m9') && sa.role === 'host', `Ana alone has a list (${sa.order})`);
await join(b);
let first = await b.start();
check(first.order === sa.order && first.gun === sa.order.split(' ')[0], `Rui starts with it, the first gun in hand from the first frame (${first.gun})`);
sb = await b.until((s) => s.role === 'mirror'); sa = await a.until((s) => s.peers.Rui_Teste && s.bots === '');
check(sb.role === 'mirror' && sb.peers.Ana_Teste && sa.bots === '' && Math.abs(sa.time - sb.time) < 1, `one host, one clock (${sa.time.toFixed(1)} and ${sb.time.toFixed(1)}), no bots needed`);

// --- up a gun, back a gun
const guns = sa.order.split(' ');
check(await a.kill(b), 'Ana kills Rui'); await alive(b);
sa = await a.until((s) => s.at === '0/1');
check(sa.at === '0/1', `one kill: still on the first gun (${sa.at})`);
await a.kill(b, guns[0] === 'usp' ? 'Glock 17' : 'USP'); await alive(b); await sleep(300); sa = await a.state();
check(sa.at === '0/1', `a kill with another gun does not count (${sa.at}, ${sa.kills} kills)`);
await a.kill(b); await alive(b);
sa = await a.until((s) => s.at === '1/0' && s.held === guns[1]); sb = await b.until((s) => s.peers.Ana_Teste === `1/0 ${guns[1]}`);
check(sa.at === '1/0' && sa.held === guns[1] && sb.peers.Ana_Teste === `1/0 ${guns[1]}`, `two: the next gun, on both screens (${sa.held}; Rui sees ${sb.peers.Ana_Teste})`);
await b.place(3, 1); await sleep(300);
await a.kill(b, 'Knife (backstab)'); await alive(b);
sb = await b.until((s) => s.at === '2/0' && s.held === guns[2]); sa = await a.until((s) => s.peers.Rui_Teste === `2/0 ${guns[2]}`);
check(sb.at === '2/0' && sb.held === guns[2] && sa.peers.Rui_Teste === `2/0 ${guns[2]}` && sa.at === '1/0', `knifed: Rui is back a gun on both screens (${sb.at}, ${sa.peers.Rui_Teste}), Ana stays (${sa.at})`);
await a.shot('1-two');

// --- late
await join(c);
first = await c.start(); sc = await c.until((s) => Object.keys(s.peers).length === 2);
check(first.order === sa.order && first.gun === guns[0] && first.at === '0/0', `Eva, late: the same list, its first gun (${first.gun})`);
check(sc.peers.Ana_Teste?.startsWith('1/0') && sc.peers.Rui_Teste?.startsWith('2/0'), `and everyone's place (${JSON.stringify(sc.peers)})`);
await c.until((s) => s.role === 'mirror');

// --- bots: frozen, so that only the harness moves them
await Promise.all(all.map((p) => p.get(() => { window.airblops.S.admin.freeze = true; })));
await slots(5);
const roles = async () => { const s = await Promise.all(all.map((p) => p.state())); return { host: all[s.findIndex((v) => v.role === 'host')], hosts: s.filter((v) => v.role === 'host').length }; };
let { host } = await roles(); let guest = host === b ? c : b;
await host.until((s) => s.bots.split(', ').length === 2);
await guest.until((s) => s.bots.split(', ').length === 2);
await guest.get(() => { const { Bots } = window.airblops; window.__mirrors = [...Bots.list]; });
await host.get(() => { const { Bots } = window.airblops; Bots.list[0].gg = { place: 4, kills: 1 }; Bots.setWeapon(Bots.list[0], window.airblops.S.game.gg.order[4]); });
let botId = await host.get(() => window.airblops.Bots.list[0].id);
const sees = (at, gun) => (s) => s.bots.includes(`${botId} ${at} ${gun}`);
const t0 = Date.now(); let g = await guest.until(sees('4/1', guns[4]));
check(sees('4/1', guns[4])(g), `a bot's place and gun reach the others in ${Date.now() - t0} ms (${g.bots})`);
check(await guest.get(() => window.__mirrors.every((m) => window.airblops.Bots.list.includes(m))), 'and it is the same soldier, not a new one');
await guest.get((id) => { const { Bots, BotSync, S } = window.airblops, bot = Bots.byId(id); BotSync.hit(bot, 200, bot.pos.clone().sub(S.player.pos).normalize(), 'body', 'Knife (backstab)'); }, botId);
g = await guest.until((s) => s.bots.includes(`${botId} 3/0`)); const at = g.at; let h = await host.state();
check(g.bots.includes(`${botId} 3/0`) && h.bots.includes(`${botId} 3/0`), `a guest knifes it: back a gun on both screens (${g.bots})`);
check(at === (guest === b ? '2/0' : '0/0') && g.kills >= 1, `the kill counts, the guest's place does not change (${at})`);
await host.get(() => { window.airblops.S.admin.freeze = false; });
await host.until((s) => !s.deadBots); await host.get(() => { window.airblops.S.admin.freeze = true; });
// a bot kills the guest: with its gun it moves up; the kill is one, not two
await host.get((id) => { window.airblops.Bots.byId(id).gg = { place: 3, kills: 0 }; }, botId);
await guest.place(5);
const botHits = (weapon) => host.get(({ id, to, weapon }) => {
  const { Bots, BotSync, Net, S, Config } = window.airblops, bot = Bots.byId(id), peer = Net.matchPeers().find((p) => p.name === to);
  BotSync.hitPeer(peer, 200, bot, weapon ?? Config.WEAPONS[S.game.gg.order[bot.gg.place]].name, bot.pos, false);
}, { id: botId, to: guest.name, weapon });
await guest.get(() => { window.airblops.S.player.god = false; });
await botHits(null); await host.until((s) => s.bots.includes(`${botId} 3/1`)); await sleep(300); h = await host.state();
check(h.bots.includes(`${botId} 3/1`), `a bot kills a guest: one kill on its gun (${h.bots})`);
await alive(guest); await botHits('Knife (backstab)');
g = await guest.until((s) => s.at === '4/0'); h = await host.until((s) => s.peers[guest.name]?.startsWith('4/0'));
check(g.at === '4/0' && h.peers[guest.name].startsWith('4/0') && h.bots.includes(`${botId} 3/1`), `a bot's backstab: the guest is back a gun (${g.at}), the bot stays`);
await guest.get(() => { window.airblops.S.player.god = true; }); await alive(guest);

// --- the bot host leaves
const before = await guest.state();
await host.leave();
const rest = all.filter((p) => p !== host);
await rest[0].until((s) => Object.keys(s.peers).length === 1); await sleep(1500);
const left = await Promise.all(rest.map((p) => p.state()));
const placeOf = (bots) => bots.split(', ').find((v) => v.startsWith(`${botId} `));
check(left.filter((s) => s.role === 'host').length === 1, `the host leaves: another takes the bots (${left.map((s) => s.role)})`);
check(left.every((s) => s.order === sa.order && placeOf(s.bots) === placeOf(before.bots)) && left[rest.indexOf(guest)].at === before.at, `the list and the places stay (${left.map((s) => placeOf(s.bots))}, ${left[rest.indexOf(guest)].at})`);
first = await host.start();
check(first.order === sa.order && first.at === '0/0', 'coming back: the same list, from its first gun');
await host.until((s) => s.role === 'mirror');
check((await roles()).hosts === 1, 'and still one host');

// --- the knife wins, and the winner leaves at once
await slots(2); await a.until((s) => s.bots === '');
await a.place(LAST); await sleep(300);
await b.get(() => { window.airblops.S.player.god = false; });
await a.get(() => { const { S, Match } = window.airblops; const t = setInterval(() => { if (S.game.phase === 'ending') { clearInterval(t); window.__won = S.player.gg.kills; Match.leave(); } }, 1); });
await a.kill(b);
[sb, sc] = await Promise.all([b, c].map((p) => p.until((s) => s.phase !== 'playing', 6000)));
check(sb.phase === 'ending' && sc.phase === 'ending', `Ana wins with the knife and leaves at once: the others end too (${sb.phase}, ${sc.phase})`);

// --- she starts the next while they are still at the end of this one
const next = await a.start();
sb = await b.state();
check(sb.phase === 'ending' && next.match === sa.match + 1 && next.at === '0/0', `Ana begins match ${next.match} while Rui is at the end of ${sa.match} (${sb.phase})`);
await sleep(700); sa = await a.state();
check(sa.order === next.order && Object.keys(sa.peers).length === 0 && sa.time > 470, `none of the old match gets into it (${sa.time.toFixed(0)} s, ${Object.keys(sa.peers).length} others)`);
[sb, sc] = await Promise.all([b, c].map((p) => p.until((s) => s.phase === 'results', 6000)));
check([sb, sc].every((s) => /Defeat/i.test(s.title) && /Ana_Teste/.test(s.sub)), `both lost to Ana ("${sb.title}", ${sb.sub}; "${sc.title}", ${sc.sub})`);
check(sb.rows.includes('Eva_Teste') && sc.rows.includes('Rui_Teste') && !/Ana_Teste/.test(sb.rows + sc.rows), 'their results list each other (Ana is in the next match already)');
await b.shot('2-results');
first = await b.start();
check(first.order === next.order && first.match === next.match, 'Rui plays again: into her match');
await c.start(); await sleep(1500);

// --- a bot wins
await slots(5); ({ host } = await roles());
await host.until((s) => s.bots.split(', ').length === 2); await sleep(500);
guest = host === b ? c : b;
await host.get((n) => { const { Bots } = window.airblops; Bots.list[0].gg = { place: n, kills: 0 }; Bots.setWeapon(Bots.list[0], 'm9'); }, LAST);
botId = await host.get(() => window.airblops.Bots.list[0].id);
const botName = await host.get(() => window.airblops.Bots.list[0].name);
await guest.get(() => { window.airblops.S.player.god = false; }); await alive(guest);
await botHits('Knife');
let ends = await Promise.all(all.map((p) => p.until((s) => s.phase === 'results', 8000)));
check(ends.every((s) => /Defeat/i.test(s.title) && s.sub.includes(botName)), `a bot's knife ends it for all three (${ends.map((s) => s.sub)})`);

// --- all three begin at the same moment
await Promise.all(all.map((p) => p.start())); await sleep(4000);
ends = await Promise.all(all.map((p) => p.state()));
check(new Set(ends.map((s) => s.order)).size === 1 && ends.every((s) => Object.keys(s.peers).length === 2), `begun together: one match, one list (${ends.map((s) => s.match)})`);
check(ends.filter((s) => s.role === 'host').length === 1 && ends.every((s) => s.held === s.order.split(' ')[0]), `one host, the first gun for all (${ends.map((s) => `${s.role} ${s.held}`)})`);

// --- Rui's connection is down while a match ends and the next begins
const old = ends[1].match;
await b.place(4); await b.cut(true); await sleep(500);
await a.place(LAST); await sleep(300); await a.kill(c);
[sa, sc] = await Promise.all([a, c].map((p) => p.until((s) => s.phase === 'results', 8000)));
check(/Victory/i.test(sa.title) && sa.rows.includes('Eva_Teste') && /Ana_Teste.*Finished/.test(sc.rows), `a winner who stays is in the others' results ("${sa.title}", "${sc.title}")`);
sb = await b.state();
check(sb.phase === 'playing' && sb.match === old, `Rui plays on alone (match ${sb.match})`);
await a.start(); await c.start(); await sleep(1500); await a.place(2, 1);
await b.cut(false);
sb = await b.until((s) => Object.keys(s.peers).length === 2 && s.role === 'mirror', 30000); sa = await a.state(); sc = await c.state();
check(sb.match === old + 1 && sb.order === sa.order && sb.at === '0/0' && sa.at === '2/1' && sc.match === sa.match, `back, he is moved to theirs (match ${sb.match}, ${sb.at}); nobody else moves (${sa.at})`);

// --- time up: two in front, level
await Promise.all([[a, 5], [b, 3], [c, 5]].map(([p, n]) => p.get((n) => { Object.assign(window.airblops.S.player, { gg: { place: n, kills: 1 }, kills: 11, deaths: 2 }); }, n)));
await sleep(500);
({ host } = await roles());
await host.get(() => { window.airblops.S.game.timeLeft = 0.6; });
ends = await Promise.all(all.map((p) => p.until((s) => s.phase === 'results', 10000)));
check(/Draw/i.test(ends[0].title) && /Defeat/i.test(ends[1].title) && /Draw/i.test(ends[2].title), `time up: a draw in front, a defeat behind (${ends.map((s) => s.title)})`);
await a.shot('3-draw');

const errors = all.flatMap((p) => p.errors.map((e) => `${p.name}: ${e}`)).filter((e) => !/localhost:1\/|can.t establish a connection/i.test(e));   // (the cut sockets' own)
errors.forEach((e) => console.log('page error:', e));
await Promise.all(all.map((p) => p.browser.close()));
console.log(bad || errors.length ? `${bad} failed, ${errors.length} page errors` : 'all good');
process.exit(bad || errors.length ? 1 : 0);
