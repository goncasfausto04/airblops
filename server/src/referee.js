/**
 * The referee: checks what players say about each other against what the server has seen pass through a room.
 * The shooter's browser still decides its hits; the server refuses the ones that can't have happened.
 *
 *   createReferee({ now })
 *     .state(client, msg)      every `state`: remembers it, and who has been in a match with whom
 *     .hit(client, msg)        a `hit` to relay (its damage cut to the weapon's), or null to drop it: both have to be
 *                              playing the same match, the sender alive (or only just dead), the weapon known in that
 *                              mode and within its fire rate, a knife close by
 *     .kill(victim, msg)       the player a killfeed's `killerId` names, if a hit of theirs on this victim was
 *                              relayed in the last moments (each death uses its hits up); otherwise null
 *     .horde(client, msg)      every `zstate`: round 0 after a later one means a new game
 *     .run(key)                { seconds, players } of the zombies game this account is in or has just left, or null
 *     .metPlayer(key)          may this account's next match count as one against real players? Uses one match up
 *
 * What it can't see: a bot that aims, walls seen through, positions made up, two accounts that let each other win.
 * The limits lean towards the player: a refused honest hit is worse than a cheater at the very top of what is possible.
 * Everything is in memory. After a restart metPlayer() gives each account one match, since it may have been
 * playing before.
 */
import { HIT_LIMITS } from './hit-limits.js';
import { log } from './log.js';
import { TokenBucket } from './rate-limit.js';

/** Bullets may still arrive this long after the shooter died; a grenade or airstrike longer. */
const DEAD_SHOT_MS = 1000, DEAD_BLAST_MS = 10_000;
/** A knife reaches 2.6 m; the rest is how far both can have moved since their last states. */
const MELEE_RANGE = 8;
/** Overdrive fires in 0.86 of the time; a little more for clocks that differ. */
const FASTEST = 0.86 * 0.9;
/** Hits held up by the network may arrive together: this many seconds of fire. */
const BUNCHED_SECONDS = 1.5;
/** A killfeed answers its hit at once; this covers a slow connection. */
const KILL_MS = 5000;
/** A run is reported when it ends, over HTTP: what the room knew is kept this long after the player's last state. */
const RUN_KEPT_MS = 120_000;
/** Matches against real players held for reports still on their way, and the shortest time between two of them. */
const MET_MAX = 5, MET_GAP_MS = 20_000;
const LOG_GAP_MS = 60_000;
const FORGET_MS = 24 * 3600_000;

const ROOM_STATE_MODE = { ffa: 'mp', gg: 'gg', ar: 'ar', zm: 'zm' };

export function createReferee({ now = Date.now } = {}) {
  const infos = new WeakMap();   // client -> { room, last, diedAt, met, buckets, hurtBy, loggedAt }
  const met = new Map();         // account key -> { matches, at }
  const runs = new Map();        // account key -> { game, at }
  const games = new WeakMap();   // zombies room -> { startedAt, round, players }

  /** What is known about a client in the room it is in now (another room starts afresh). */
  function info(client) {
    let i = infos.get(client);
    if (!i || i.room !== client.room) {
      i = { room: client.room, last: null, diedAt: 0, met: false, buckets: new Map(), hurtBy: new Map(), loggedAt: i?.loggedAt ?? -Infinity };
      infos.set(client, i);
    }
    return i;
  }
  const playing = (client) => {
    const { last } = info(client);
    return !!last && last.inMatch && last.mode === ROOM_STATE_MODE[client.room.mode];
  };
  function prune(map, keep) {
    if (map.size < 500) return;
    const t = now();
    for (const [k, v] of map) if (t - v.at > keep) map.delete(k);
  }

  function state(client, msg) {
    const i = info(client), t = now(), { room } = client;
    if (msg.dead && !i.last?.dead) i.diedAt = t;
    i.last = msg;
    if (!msg.inMatch) { i.met = false; return; }
    if (!playing(client)) return;
    if (room.mode === 'zm') {
      runs.set(client.key, { game: gameOf(room), at: t });
      prune(runs, RUN_KEPT_MS);
    } else if (!i.met) {
      const m = met.get(client.key);
      if (m && t - m.at < MET_GAP_MS) return;
      if (![...room.members.values()].some((o) => o !== client && o.key !== client.key && playing(o))) return;
      i.met = true;
      met.set(client.key, { matches: Math.min(MET_MAX, (m?.matches ?? 1) + 1), at: t });
      prune(met, FORGET_MS);
    }
  }

  function refusal(client, target, msg) {
    if (!target || target === client) return 'target';
    if (client.room.mode === 'zm' || !playing(client) || !playing(target)) return 'match';
    const limit = Object.hasOwn(HIT_LIMITS, msg.weaponName) ? HIT_LIMITS[msg.weaponName] : null;
    if (!limit || (limit.modes && !limit.modes.includes(client.room.mode)) || !!limit.blast !== !!msg.blast) return 'weapon';
    const me = info(client), { last } = me, foe = info(target).last;
    if (last.dead && now() - me.diedAt > (limit.blast ? DEAD_BLAST_MS : DEAD_SHOT_MS)) return 'dead';
    if (limit.melee && Math.hypot(last.x - foe.x, last.y - foe.y, last.z - foe.z) > MELEE_RANGE) return 'range';
    const id = `${target.id} ${msg.weaponName}`;
    if (!me.buckets.has(id)) {
      me.buckets.set(id, new TokenBucket({
        perSecond: 1 / (limit.every * FASTEST), burst: limit.burst ?? Math.ceil(BUNCHED_SECONDS / limit.every) + 1
      }, now));
    }
    return me.buckets.get(id).take() ? null : 'rate';
  }

  function hit(client, msg) {
    const target = client.room.members.get(msg.to), why = refusal(client, target, msg), t = now();
    if (why) {
      const me = info(client);
      if (t - me.loggedAt > LOG_GAP_MS) { me.loggedAt = t; log.warn('hit-refused', { username: client.name, why, weapon: msg.weaponName, dmg: msg.dmg }); }
      return null;
    }
    info(target).hurtBy.set(client.id, t);
    const limit = HIT_LIMITS[msg.weaponName];
    return { ...msg, dmg: Math.min(msg.dmg, msg.head ? limit.head : limit.body) };
  }

  function kill(victim, msg) {
    const killer = victim.room.members.get(msg.killerId), { hurtBy } = info(victim);
    if (!killer || killer === victim || !(now() - hurtBy.get(killer.id) <= KILL_MS)) return null;
    hurtBy.clear();
    return killer;
  }

  /** The zombies game being played in a room, from the first player seen in it. */
  function gameOf(room) {
    let g = games.get(room);
    if (!g) { g = { startedAt: now(), round: 0, players: 1 }; games.set(room, g); }
    g.players = Math.max(g.players, room.members.size);
    return g;
  }
  function horde(client, msg) {
    if (client.room.mode !== 'zm') return;
    if (msg.round === 0 && gameOf(client.room).round > 0) games.delete(client.room);
    gameOf(client.room).round = msg.round;
  }
  function run(key) {
    const r = runs.get(key), t = now();
    return r && t - r.at <= RUN_KEPT_MS ? { seconds: (t - r.game.startedAt) / 1000, players: r.game.players } : null;
  }

  function metPlayer(key) {
    const m = met.get(key) ?? { matches: 1, at: -Infinity };
    if (m.matches < 1) return false;
    met.set(key, { ...m, matches: m.matches - 1 });
    return true;
  }

  return { state, hit, kill, horde, run, metPlayer };
}
