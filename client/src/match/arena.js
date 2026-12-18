/* ==========================================================================
 * Arena — 1v1 duels in rounds (S.game.mode 'AR'), always in the office
 * --------------------------------------------------------------------------
 * Match starts, frames and ends the match (match.js); this runs its rounds:
 *   wait       online: no opponent yet, or they dropped out a moment ago
 *   countdown  both stand somewhere at their end with the round's gun, can look but not move or shoot
 *   live       one life each, until someone dies or the time runs out
 *   over       the round's result and the score; then the next one
 * The numbers and the pure rules (who wins a round, the gun draw) are in arena-rules.js.
 *
 * Singleplayer: the opponent is one bot, run here directly (not BotSync: nothing to share).
 * Online there is never a bot. Of the two players the lower peer id is the host: it draws the
 * gun and decides each round (`aevent`, shared/protocol.js); hits stay the shooter's, as everywhere.
 *   guest -> host  `ready` while it waits, with how far its match is (n, a, b)
 *   host -> guest  `round`: begin round n with this gun, at this end, with this score
 *   guest -> host  `down`: I died in round n
 *   host -> guest  `end`: who won round n, and the score
 * A round after a wait always follows the guest's `ready`: it is sent only while the guest sees the host
 * in the match, so someone still on the results screen isn't pulled into a rematch. A dropped player comes back with a new peer id: the roles are worked out
 * again from the ids, the score is carried over (the host's, or the guest's if it is further on),
 * and the round is played again. Gone for ARENA.gone seconds: the one who stayed wins.
 * Whatever names another round than the current one is late and ignored.
 *
 * API (Match, Net through Main)
 *   start(), stop(), update(dt, ctx), onNet(from, msg)
 *   active(), fighting() (hits count only then), note() (the HUD's line while waiting)
 *   score() -> { round, wins, foeWins, gun, foe }, scoreboard(), results()
 * ========================================================================== */
import { MSG } from '@shared/protocol.js';
import { Sfx } from '../audio/sfx.js';
import { Bots } from '../bots/bots.js';
import { Config } from '../core/config.js';
import { S } from '../core/state.js';
import { Effects } from '../effects/effects.js';
import { Net } from '../net/net.js';
import { Player } from '../player/player.js';
import { UI } from '../ui/index.js';
import { World } from '../world/index.js';
import { ARENA, makeBag, roundWinner } from './arena-rules.js';
import { Match } from './match.js';
import { Progress } from './progress.js';

const G = S.game, P = S.player;
/** The bot gets a hint of where the player is this often (seconds), so nobody waits a round out. */
const HUNT = 7;
const READY_EVERY = 0.5;

const A = {
  phase: 'off', online: false, n: 0, t: 0, side: 0, gun: 'm4a1', draw: null, wins: 0, foeWins: 0,
  foe: null, foeName: '',         // the opponent's peer id (online) and name
  meDown: false, foeDown: false, sentDown: false, trade: 0, tick: 0,
  held: false, gone: 0, dropped: false, readyT: 0, huntT: 0
};

const lastPlace = { me: -1, foe: -1 };

const active = () => A.phase !== 'off';
const fighting = () => A.phase === 'live';
const bot = () => Bots.list[0] || null;
const foePeer = () => Net.matchPeers().find((p) => p.id === A.foe) || null;
/** Online: do we run the rounds against this opponent? */
const hosts = (id) => (Net.selfId() || '') < id;
const send = (ev, fields) => Net.send({ type: MSG.AEVENT, ev, to: A.foe, n: A.n, a: A.wins, b: A.foeWins, ...fields });
const gunName = () => Config.WEAPONS[A.gun].name;

/**
 * A random place at one end of the office, facing the middle; never the one this player ('me' | 'foe') had last, seen
 * from their end. Online each draws their own: no place sees any at the other end, so nobody has to know the other's.
 */
function spawnAt(side, who = 'me') {
  const places = World.spawns.filter((s) => s.team === 'AB'[side]);
  let i;
  do i = Math.floor(Math.random() * places.length); while (i === lastPlace[who]);
  lastPlace[who] = i;
  const s = places[i];
  return { x: s.x, z: s.z, team: s.team, yaw: Math.atan2(s.x, s.z) };
}

// ---------------------------------------------------------------------------
// Match
// ---------------------------------------------------------------------------
function start() {
  Object.assign(A, {
    online: Net.inServer(), n: 0, t: 0, side: 0, wins: 0, foeWins: 0, draw: makeBag(), foe: null, foeName: '',
    held: false, gone: 0, dropped: false, readyT: 0
  });
  Bots.clear();
  Bots.setSkill(G.botSkill);
  if (!A.online) { A.foeName = Bots.randomName(); nextRound(); return; }
  // Until someone comes: walk about the office with a gun to try
  wait(false);
  A.gun = 'm4a1';
  Player.setupArena(A.gun);
  Player.spawnAt(spawnAt(0));
}

function stop() {
  A.phase = 'off';
  P.frozen = false; P.ceasefire = false;
}

/** No opponent: free to walk, nothing to win. held: in the middle of a match (they dropped out). */
function wait(held) {
  A.phase = 'wait'; A.held = held; A.gone = 0; A.readyT = 0;
  A.dropped = false;
  P.frozen = false; P.ceasefire = held;
  G.timeLeft = 0;
}

// ---------------------------------------------------------------------------
// Rounds
// ---------------------------------------------------------------------------
/** The next round (singleplayer, or the host online): draw the gun, swap ends, tell the guest. */
function nextRound() {
  A.n++;
  const gun = A.draw(), side = A.n % 2;
  if (A.online) send('round', { gun, side: 1 - side });
  begin(gun, side);
}

function begin(gun, side) {
  Object.assign(A, { phase: 'countdown', t: ARENA.countdown, tick: ARENA.countdown, gun, side, meDown: false, foeDown: false, sentDown: false, trade: 0, held: false, gone: 0, huntT: HUNT });
  G.timeLeft = ARENA.time;
  Effects.clear();          // grenades in the air, marks, shells
  World.resetGlass();
  Player.setupArena(gun);
  Player.spawnAt(spawnAt(side));
  P.frozen = true; P.ceasefire = true;
  UI.death(null);
  if (!A.online) Bots.duel(S.three.scene, { pickSpawn: () => spawnAt(1 - side, 'foe') }, gun, A.foeName);
  countdownBanner();
}

const countdownBanner = () => UI.banner(`Round ${A.n} · ${gunName()}`, `${P.name} ${A.wins} – ${A.foeWins} ${A.foeName} · starts in ${A.tick}`);

/** A round is decided: 'me' | 'foe' | 'draw'. The score is already up to date. */
function over(winner, why) {
  A.phase = 'over'; A.t = ARENA.pause;
  P.ceasefire = true;
  if (winner === 'me') Progress.round();
  const score = `${A.wins} – ${A.foeWins}`;
  Sfx.play(winner === 'me' ? 'streak' : 'ui');
  if (Math.max(A.wins, A.foeWins) >= ARENA.wins) {
    const win = A.wins > A.foeWins;
    Match.finish({ headline: win ? 'Victory' : 'Defeat', sub: `${score} against ${A.foeName}`, win, delay: ARENA.pause });
    return;
  }
  UI.banner(winner === 'me' ? 'Round won' : winner === 'foe' ? 'Round lost' : 'Round drawn', why ? `${why} · ${score}` : score);
}

const reason = (winner, timeUp) => (!timeUp ? (winner === 'draw' ? 'Both down' : '') : winner === 'draw' ? 'Time up, same health' : 'Time up, more health wins');

/** Singleplayer or the host: has the round been decided? */
function judge(dt) {
  const foe = A.online ? foePeer() : bot();
  if (!A.online && foe) A.foeDown = foe.dead;
  if (A.meDown || A.foeDown) { A.trade += dt; if (A.trade < ARENA.trade) return; }   // the other one may have died too
  const timeUp = G.timeLeft <= 0;
  const winner = roundWinner({ meDown: A.meDown, foeDown: A.foeDown, meHp: P.hp, foeHp: foe ? foe.hp : 0, timeUp });
  if (!winner) return;
  if (winner === 'me') A.wins++; else if (winner === 'foe') A.foeWins++;
  const byTime = timeUp && !A.meDown && !A.foeDown;
  if (A.online) send('end', { win: winner === 'me' ? Net.selfId() : winner === 'foe' ? A.foe : '', side: byTime ? 1 : 0 });
  over(winner, reason(winner, byTime));
}

// ---------------------------------------------------------------------------
// Per frame
// ---------------------------------------------------------------------------
function update(dt, ctx) {
  if (!active()) return;
  if (!A.online) updateBot(dt, ctx);
  if (G.phase !== 'playing') return;          // the match is decided: the banner, then the results
  if (A.online && !present(dt)) return;
  if (A.phase === 'countdown') {
    A.t -= dt;
    const tick = Math.ceil(A.t);
    if (A.t <= 0) {
      A.phase = 'live';
      P.frozen = false; P.ceasefire = false;
      UI.banner('Fight', gunName());
      Sfx.play('streak');
    } else if (tick !== A.tick) { A.tick = tick; countdownBanner(); Sfx.play('ui'); }
  } else if (A.phase === 'live') {
    G.timeLeft = Math.max(0, G.timeLeft - dt);
    A.meDown = P.dead;
    if (!A.online || hosts(A.foe)) judge(dt);
    else if (A.meDown && !A.sentDown) { A.sentDown = true; send('down'); }
  } else if (A.phase === 'over') {
    A.t -= dt;
    if (A.t <= 0 && (!A.online || hosts(A.foe))) nextRound();
  }
}

function updateBot(dt, ctx) {
  const b = bot();
  if (!b) return;
  if (A.phase === 'live' || b.dead) {
    if (S.admin.freeze && !b.dead) return;
    Bots.update(dt, { ...ctx, noRespawn: true, climb: true });
  }
  if (A.phase === 'live' && !b.dead && !P.dead && (A.huntT -= dt) <= 0) {
    A.huntT = HUNT;
    if (!b.targetVisible) Bots.hearNoise(P.pos, 99);
  }
}

/** Online: is there an opponent to play? Finds one, waits for them, or ends the match when they're gone. */
function present(dt) {
  if (!Net.inServer()) { Match.finish({ headline: 'Match over', sub: 'The connection to the server was lost', draw: true }); return false; }
  if (A.phase !== 'wait') {
    if (foePeer()) return true;
    wait(true);
  }
  const foe = Net.matchPeers()[0];
  if (foe) {
    if (A.foe !== foe.id) { A.foe = foe.id; A.readyT = 0; }
    // The guest asks; the host answers with a round (onNet). Not before: the guest drops what comes from someone it can't see yet
    if (!hosts(foe.id) && (A.readyT -= dt) <= 0) { A.readyT = READY_EVERY; send('ready'); }
    if (!A.held || Net.status().state === 'online') { A.gone = 0; return false; }
  }
  if (!A.held) return false;
  if (Net.status().state !== 'online') A.dropped = true;      // it was us
  A.gone += dt;
  if (A.gone < ARENA.gone) return false;
  if (A.dropped) Match.finish({ headline: 'Match over', sub: 'Your connection dropped for too long', draw: true });
  else Match.finish({ headline: 'Victory', sub: `${A.foeName || 'Your opponent'} left the match`, win: true });
  return false;
}

/** The opponent for the rounds to come: someone new starts from nothing. */
function meet(peer) {
  if (A.foeName && peer.name !== A.foeName) { A.n = 0; A.wins = 0; A.foeWins = 0; }
  A.foe = peer.id; A.foeName = peer.name;
}

// ---------------------------------------------------------------------------
// Network
// ---------------------------------------------------------------------------
function onNet(from, msg) {
  if (!active() || !A.online || G.phase !== 'playing') return;
  const peer = Net.peers.get(from);
  if (!peer) return;
  if (hosts(from)) {
    if (msg.ev === 'ready') {
      // Waiting for them; or they lost sight of us in this very round and wait (an older round's `ready` is late)
      if (A.phase !== 'wait' && !(from === A.foe && msg.n === A.n)) return;
      meet(peer);
      if (msg.n > A.n) { A.n = msg.n; A.wins = msg.b; A.foeWins = msg.a; }
      nextRound();
    } else if (msg.ev === 'down' && from === A.foe && msg.n === A.n && A.phase === 'live') A.foeDown = true;
    return;
  }
  if (msg.ev === 'round') {
    meet(peer);
    A.n = msg.n; A.wins = msg.b; A.foeWins = msg.a;
    begin(ARENA.guns.includes(msg.gun) ? msg.gun : 'm4a1', msg.side);
  } else if (msg.ev === 'end' && from === A.foe && msg.n === A.n && (A.phase === 'live' || A.phase === 'countdown')) {
    A.wins = msg.b; A.foeWins = msg.a;
    const winner = msg.win === Net.selfId() ? 'me' : msg.win === from ? 'foe' : 'draw';
    over(winner, reason(winner, msg.side === 1));
  }
}

// ---------------------------------------------------------------------------
// What the HUD and the tables show
// ---------------------------------------------------------------------------
const note = () => (A.phase !== 'wait' ? '' : A.held ? (Net.status().state !== 'online' ? 'Connection lost, reconnecting…' : `${A.foeName} lost the connection…`) : 'Waiting for an opponent');
const score = () => ({ round: A.n, wins: A.wins, foeWins: A.foeWins, gun: A.gun, foe: A.foeName });

/** Both players, the leader first. */
function rows() {
  const foe = A.online ? Net.peers.get(A.foe) : null, weapon = gunName();
  const list = [{ name: P.name, level: Progress.shownLevel(), me: true, weapon, rounds: A.wins, kills: P.kills, deaths: P.deaths }];
  if (A.foeName) list.push({ name: A.foeName, level: foe?.level, weapon, rounds: A.foeWins, kills: foe ? foe.kills : P.deaths, deaths: foe ? foe.deaths : P.kills });
  return list.sort((a, b) => b.rounds - a.rounds);
}
const scoreboard = () => ({ title: `Arena 1v1 · round ${Math.max(1, A.n)}`, timeLeft: G.timeLeft, mode: 'AR', rows: rows() });

function results() {
  const acc = P.shotsFired ? Math.round(P.shotsHit / P.shotsFired * 100) : 0;
  return {
    mode: 'AR', modeLabel: `Arena 1v1 · ${World.map().NAME}`,
    stats: [['Rounds won', A.wins], ['Rounds lost', A.foeWins], ['Kills', P.kills], ['Deaths', P.deaths], ['Accuracy', `${acc}%`], ['Headshots', P.headshots]],
    rows: rows()
  };
}

export const Arena = { start, stop, update, onNet, active, fighting, note, score, scoreboard, results };
