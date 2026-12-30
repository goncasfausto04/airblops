/* ==========================================================================
 * GunGame — everyone on the same list of guns (S.game.mode 'GG')
 * --------------------------------------------------------------------------
 * Match starts, frames and ends the match, on the free-for-all maps; this keeps the list
 * and who is where on it. The numbers and the pure rules are in gungame-rules.js.
 *
 *   S.game.gg = { order, id, over }   the match's guns, the knife last (null outside gun game); which match it
 *                             is on this server; who won, once that is known: { w: [ids], names, t: on time }
 *   who.gg = { place, kills } on S.player, every bot and every other player; place counts from 0
 *
 * kill() is the only place where a kill moves anyone, called by Match before it looks for a
 * winner. Each client moves only those it runs: its own player, and the bots if it is their host
 * (not mirrors). The other players' and the mirrors' places are whatever setPlace() was last told.
 *
 * Nobody's gun is changed inside a kill: update(), at the top of the next frame, gives everyone
 * the gun of the place they are on. So changing the order or a place is all it takes to re-arm them.
 *
 * announce(), once a frame from update(), says what changed: your own steps in the banner, the others in the toast.
 *
 * On a game server every `state` carries the match (its id and list), its sender's place and, once known, who
 * won (stateFields, onState), so nobody owns them: they outlive the bot host, and someone arriving has them
 * before starting.
 *   Which match   start() joins the one the others are in, else begins the next (n + 1). Two begun at the same
 *                 moment: the higher n, then the earlier, keeps its list and the other's players move to it.
 *                 People still at the end of the match before are not in ours (sameMatch: Net and BotSync ask it).
 *   Who won       the knife: said by whoever runs the winner. On time: by the bot host, whose clock it is
 *                 (the others wait LATE seconds for it). Everyone passes on what they heard; if two
 *                 answers cross, all keep the same one (settle).
 *
 * API
 *   start(order)              a match begins (the others' list, or its own, when none is given); before BotSync.start
 *   stop()                    leaving, or another mode starts
 *   update()                  every frame, before Player and the bots
 *   kill(killer, victim, weaponName)   victim: null if it isn't known here
 *   setOrder(order) -> bool   the list from outside; false if it isn't a list
 *   setPlace(who, place, kills)        someone's place from outside
 *   stateFields(), onState(peer, gg), sameMatch(peer)   for Net: ours to send, a peer's, is it in our match?
 *   standings()               [{ who, name, gg, kills, deaths, me }], the leader first
 *   others()                  the other players' avatars, for the scoreboard and the results
 *   info()                    for the HUD: { place, count, gun, next, kills, need, leader: { name, place, me } }
 *                             (gun and next are names; next is null on the knife)
 *   outcome(timeUp)           null, or { headline, sub, win, draw } once somebody has won or the time is up
 * ========================================================================== */
import { Sfx } from '../audio/sfx.js';
import { Bots } from '../bots/bots.js';
import { BotSync } from '../bots/sync.js';
import { Config } from '../core/config.js';
import { S } from '../core/state.js';
import { U } from '../core/utils.js';
import { Net } from '../net/net.js';
import { Player } from '../player/player.js';
import { UI } from '../ui/index.js';
import { GUNGAME, START, advance, compareStandings, demote, gunAt, hasWon, killsFor, makeOrder, validOrder } from './gungame-rules.js';

const G = S.game, P = S.player;
G.gg = null;

/** Killfeed names of the weapons on the list (a stab is a "Knife", or a "Knife (backstab)"). */
const idByName = new Map([
  ...[...GUNGAME.guns, GUNGAME.knife].map((id) => [Config.WEAPONS[id].name, id]),
  ['Knife', GUNGAME.knife], ['Knife (backstab)', GUNGAME.knife]
]);

const gunOf = (who) => gunAt(G.gg.order, (who.gg ?? START).place);
/** Do we decide this one's place? (see the top) */
const ours = (who) => who === P || (!!who && !who.mirror && Bots.list.includes(who));

const LAST = GUNGAME.count - 1;
/** Seconds to wait for the host's word when the time is up, and how old a state may be to join its match. */
const LATE = 1.5, FRESH = 3;
/** The last match we were in on this server, and the last one we saw the end of. */
const past = { server: null, n: 0, ended: '' };
/** A change of leader is said once it has held for `hold` seconds, and at most every `gap`; the others are looked at every `every`. */
const SAY = { hold: 1, gap: 6, every: 0.25 };
/** What was last said: my { place, kills }, who knifed me since, whether I led, and who is on the knife. */
const said = { gg: START, knifedBy: null, led: false, turned: null, quiet: 0, next: 0, knife: new Set() };

function start(order = null) {
  Object.assign(said, { gg: START, knifedBy: null, led: false, turned: null, quiet: 0, next: 0, knife: new Set() });
  const live = liveMatch(), theirs = validOrder(order) ? null : live;
  const list = theirs?.order ?? (validOrder(order) ? [...order] : makeOrder());
  G.gg = { order: list, id: theirs ?? nextId(list), over: null, lateAt: null };
  past.n = G.gg.id.n;
  P.gg = START;
  Bots.setStartWeapon(gunAt(G.gg.order, 0));
  Player.setupGunGame(gunOf(P));
}

function stop() {
  if (!G.gg) return;
  G.gg = null; P.gg = null;
  Bots.setStartWeapon(null);
}

function update() {
  if (!G.gg) return;
  Player.setStepGun(gunOf(P));
  Bots.list.forEach((b) => {
    b.gg ??= START;
    if (!b.mirror && b.weaponId !== gunOf(b)) Bots.setWeapon(b, gunOf(b));
  });
  if (G.phase === 'playing') { announceMine(); announceOthers(); }
}

function announceMine() {
  const was = said.gg, by = said.knifedBy, gun = gunName(gunOf(P));
  if (P.gg === was) return;
  said.gg = P.gg; said.knifedBy = null;
  if (P.gg.place > was.place) {
    const knife = P.gg.place === LAST;
    UI.banner(gun, knife ? 'Last weapon: one kill wins the match' : `Weapon ${P.gg.place + 1} of ${GUNGAME.count}`);
    if (knife) Sfx.play('streak');   // (any other gun: the sound of taking it out is enough)
  } else if (P.gg.place < was.place) {
    UI.banner(`Back to the ${gun}`, by ? `${by} knifed you` : 'You were knifed');
    Sfx.play('deny');
  } else if (by && was.kills > P.gg.kills) {   // (on the first gun there is only the kill to lose)
    UI.banner(`${by} knifed you`, `Back to 0 kills with the ${gun}`);
    Sfx.play('deny');
  }
}

function announceOthers() {
  if (G.clock < said.next) return;
  said.next = G.clock + SAY.every;
  const all = standings(), top = all[0];
  for (const s of all) {
    if (s.me) continue;
    if (s.gg.place < LAST) said.knife.delete(s.who);
    else if (!said.knife.has(s.who)) { said.knife.add(s.who); tell(`${s.name} is on the knife: one kill wins`); }
  }
  const lead = top.me && top.gg.place > 0;
  if (lead === said.led) { said.turned = null; return; }
  said.turned ??= G.clock;
  if (G.clock - said.turned < SAY.hold || G.clock < said.quiet) return;
  said.led = lead; said.turned = null;
  if (!lead && top.me) return;   // (everyone back on the first gun: nobody leads)
  if (top.gg.place < LAST) tell(lead ? 'You took the lead' : `${top.name} took the lead`);   // (on the knife: already said)
}

function tell(message) {
  UI.toast(message);
  Sfx.play('ui');
  said.quiet = G.clock + SAY.gap;
}

function kill(killer, victim, weaponName) {
  if (!G.gg || G.gg.over || G.phase !== 'playing' || !killer || killer === victim) return;
  const weapon = idByName.get(weaponName);
  // (a late shot from the gun before, or a stab before the last step, is a kill but not a step)
  if (ours(killer) && weapon === gunOf(killer)) {
    killer.gg = advance(killer.gg ?? START);
    if (hasWon(killer.gg)) settle({ w: [idOf(killer)], names: [killer.name], t: false });
  }
  if (weapon === GUNGAME.knife && victim === P) said.knifedBy = killer.name;
  if (weapon === GUNGAME.knife && ours(victim)) victim.gg = demote(victim.gg ?? START);
}

function setOrder(order) {
  if (!G.gg || !validOrder(order)) return false;
  G.gg.order = [...order];
  Bots.setStartWeapon(gunAt(order, 0));
  return true;
}

function setPlace(who, place, kills) { who.gg = { place, kills }; }

// ---- On a game server (see the top) ----
/** The list in a message: each gun's number in GUNGAME.guns (the knife goes without saying). */
const packOrder = (order) => order.slice(0, LAST).map((gun) => GUNGAME.guns.indexOf(gun)).join('');
const unpackOrder = (o) => [...o].map((i) => GUNGAME.guns[i]).concat(GUNGAME.knife);
const keyOf = (id) => `${id.n} ${id.at} ${id.o}`;
/** Of two matches going on, does `a` keep its players? The later number, then the one begun first. */
const beats = (a, b) => (a.n - b.n || b.at - a.at || (a.o < b.o ? 1 : a.o > b.o ? -1 : 0)) > 0;

/** The match the others are playing now, if there is one we haven't seen the end of. */
function liveMatch() {
  if (past.server !== Net.code()) Object.assign(past, { server: Net.code(), n: 0, ended: '' });
  let best = null;
  Net.peers.forEach((p) => {
    if (p.mode !== 'gg' || !p.inMatch || !p.match || p.match.over || U.now() - p.lastSeen > FRESH || keyOf(p.match) === past.ended) return;
    if (!best || beats(p.match, best)) best = p.match;
  });
  return best;
}

/** A new match's: its number follows every one heard of here. */
function nextId(order) {
  return { n: 1 + Math.max(past.n, ...[...Net.peers.values()].map((p) => p.match?.n ?? 0)), at: Date.now(), o: packOrder(order) };
}

const sameMatch = (p) => !!G.gg && !!p.match && keyOf(p.match) === keyOf(G.gg.id);

/** Ids in `over.w`: 'me' here, our peer id in messages; a bot is 'bot-<id>' everywhere. */
const idOf = (who) => (who === P ? 'me' : Net.peers.get(who.id) === who ? who.id : `bot-${who.id}`);
const wire = (w) => w.map((id) => (id === 'me' ? Net.selfId() || 'me' : id)).sort();

/** Who won, from here or from someone else: the knife goes before the time, then the lower id, so all agree. */
function settle(over) {
  const had = G.gg.over;
  if (had && (had.t !== over.t ? over.t : wire(had.w).join() <= wire(over.w).join())) return;
  G.gg.over = over;
  past.ended = keyOf(G.gg.id);
}

function stateFields() {
  if (!G.gg) return {};
  const { id, over } = G.gg;
  return { gg: { n: id.n, at: id.at, o: id.o, p: P.gg.place, k: P.gg.kills, ...(over ? { w: wire(over.w), t: over.t } : {}) } };
}

function onState(p, m) {
  const order = unpackOrder(m.o);
  if (!validOrder(order)) { p.match = null; return; }
  p.match = { n: m.n, at: m.at, o: m.o, order, over: !!m.w };
  setPlace(p, m.p, m.k);
  if (!G.gg) return;
  if (sameMatch(p)) {
    if (m.w && (G.phase === 'playing' || G.phase === 'ending')) {
      const w = m.w.map((id) => (id === Net.selfId() ? 'me' : id));
      settle({ w, names: w.map(nameOf), t: m.t });
    }
  } else if (G.phase === 'playing' && !G.gg.over && p.inMatch && !m.w && beats(p.match, G.gg.id)) moveTo(p.match);
}

const nameOf = (id) => (id === 'me' ? P.name : Net.peers.get(id)?.name ?? Bots.list.find((b) => `bot-${b.id}` === id)?.name ?? 'Another player');

/** Our match gives way to theirs: their list from its first gun, and their bots and clock. */
function moveTo(match) {
  BotSync.stop();   // (while those we leave behind are still in our match: they take our bots over)
  Object.assign(G.gg, { id: match, lateAt: null });
  past.n = match.n;
  setOrder(match.order);
  P.gg = said.gg = START;
  G.timeLeft = GUNGAME.time;   // (until their host says)
  BotSync.start(null);   // (someone is in it, so it waits for their host: no context needed)
}

function standings() {
  const entry = (who) => ({ who, name: who.name, gg: who.gg ?? START, kills: who.kills, deaths: who.deaths, me: who === P });
  return [P, ...Bots.list, ...Net.matchPeers()].map(entry).sort(compareStandings);
}

const gunName = (id) => (id ? Config.WEAPONS[id].name : null);

/** The other players for the scoreboard; on the results also those who got there, or left, moments before us (the winner is the first). */
function others() {
  if (G.phase !== 'results') return Net.matchPeers();
  return [...Net.peers.values()].filter((p) => sameMatch(p) && U.now() - p.lastSeen < 2 * FRESH);
}

function info() {
  const { place, kills } = P.gg, { order } = G.gg, top = standings()[0];
  return {
    place, count: GUNGAME.count, gun: gunName(gunAt(order, place)), next: gunName(gunAt(order, place + 1)),
    kills, need: killsFor(place), leader: { name: top.name, place: top.gg.place, me: top.me }
  };
}

function outcome(timeUp) {
  if (!G.gg) return null;
  if (!G.gg.over && timeUp) {
    G.gg.lateAt ??= G.clock + LATE;
    if (BotSync.role() === 'host' || G.clock >= G.gg.lateAt) {
      const all = standings(), first = all.filter((s) => compareStandings(s, all[0]) === 0);
      settle({ w: first.map((s) => idOf(s.who)), names: first.map((s) => s.name), t: true });
    }
  }
  if (!G.gg.over) return null;
  const { w, names, t } = G.gg.over, mine = w.includes('me');
  if (!t) return mine ? { headline: 'Victory', sub: 'You finished the list with the knife', win: true, draw: false }
    : { headline: 'Defeat', sub: `${names[0]} finished the list`, win: false, draw: false };
  const win = mine && w.length === 1, draw = mine && !win;
  return { headline: win ? 'Victory' : draw ? 'Draw' : 'Defeat', sub: 'Time limit reached', win, draw };
}

export const GunGame = { start, stop, update, kill, setOrder, setPlace, stateFields, onState, sameMatch, standings, others, info, outcome };
