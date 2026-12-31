/* ==========================================================================
 * Match — flow, scoring, spawns, killstreaks, explosions, airstrike
 * --------------------------------------------------------------------------
 * Phases (S.game.phase):
 *   menu     main menu, camera orbits the map
 *   playing  live match
 *   ending   score limit / time reached (or zombies game over): banner shown, world keeps running
 *   results  results screen over a frozen world
 *
 * Modes (S.game.mode): 'FFA' free-for-all against bots and the people on the
 * game server, or 'ZM' zombies (co-op, run by zombies/index.js; Match only
 * starts, ends and frames it), or 'GG' gun game (free-for-all up a list of guns; who is where on
 * it is gungame.js), or 'AR' arena 1v1 (rounds run by arena.js, in the office;
 * Match starts, ends and frames it too). Singleplayer takes the mode and bot settings
 * from the profile, a game server from its own settings (Net.server()); so does the map
 * (shared/protocol.js mapsFor has each mode's; zombies plays at night). The world
 * switches to the match's map at start and back to the menu's map on leaving (World.useMap).
 * (Team deathmatch was removed in round 22; an old profile's 'TDM' loads as free-for-all.)
 *
 * Kills between real players: the victim's killfeed names the killer's peer id
 * (killerId); the server counts it in both accounts' records, and the killer's
 * client counts it in the match (onPeerKill). Bots never count for the records.
 *
 * What the match pays (XP, credits, kills per gun) is counted by match/progress.js, told from here.
 *
 * Bots on a server are shared: one player runs them for everyone (bots/sync.js).
 * Grenades and the airstrike are shared too (`nade` messages): everyone sees the
 * grenade fly, the plane pass and the blast; the thrower decides the damage
 * (bots through BotSync.hit, other players with a `hit` that carries `blast`,
 * on which the victim's flak jacket applies). A flash grenade hurts nobody: each client
 * works out its own blinding, and that of the bots it runs (flash-rules.js).
 *
 * API
 *   start(), leave(), update(dt), finish({ headline, sub, win, delay })
 *   onPlayerKill(bot, weaponName, head), onPeerKill(victimName, weaponName, head)
 *   damagePlayer(amount, attacker, weaponName, fromPos, head)
 *   peerHit(dmg, peer, weaponName, head, blast)   another player's hit on us (blast: { x, y, z } | null)
 *   launchGrenade(pos, vel, fuse, kind)   the local player's throw (Player): 'frag' | 'flash'
 *   onNade(from, msg)                another player's grenade, blast or airstrike flyover
 *   callAirstrike()                  9-kill streak reward (key X; free-for-all only, as the bomb car: bomb-car.js)
 *   explosion(pos, opts)             a blast of ours: a grenade, an airstrike's bomb, the bomb car
 *   pickSpawn(team, who)             safest spawn for a team (furthest from enemies)
 *   scoreboard()                     data for UI.scoreboard
 * ========================================================================== */
import * as THREE from 'three';
import { ARENA_MAP, MSG, mapIn } from '@shared/protocol.js';
import { Main } from '../app/main.js';
import { Sfx } from '../audio/sfx.js';
import { Bots } from '../bots/bots.js';
import { BotSync } from '../bots/sync.js';
import { Config } from '../core/config.js';
import { Input } from '../core/input.js';
import { Keybinds } from '../core/keybinds.js';
import { S } from '../core/state.js';
import { U } from '../core/utils.js';
import { Effects } from '../effects/effects.js';
import { MENU_MAP } from '../maps/index.js';
import { Net } from '../net/net.js';
import { Player } from '../player/player.js';
import { Viewmodel } from '../player/viewmodel.js';
import { UI } from '../ui/index.js';
import { World } from '../world/index.js';
import { Zombies } from '../zombies/index.js';
import { Spectate } from '../zombies/spectate.js';
import { ARENA } from './arena-rules.js';
import { Arena } from './arena.js';
import { BombCar } from './bomb-car.js';
import { FLASH, strength } from './flash-rules.js';
import { STICKY } from './sticky-rules.js';
import { Sticky } from './sticky.js';
import { STUN, stunSeconds } from './stun-rules.js';
import { GUNGAME, START, compareStandings } from './gungame-rules.js';
import { GunGame } from './gungame.js';
import { Loadouts } from './my-loadouts.js';
import { Progress } from './progress.js';

const P = S.player;
const G = S.game;
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _look = new THREE.Vector3();
let endTimer = 0;
let pendingResult = null;   // { headline, sub, win } while the end banner is showing
const flights = [], planes = [];   // airstrike flyovers in progress (ours carries bombs) and their pooled planes
let nadeSeq = Math.floor(Math.random() * 9e6);


// ------------------------------------------------------------------
// Lifecycle
// ------------------------------------------------------------------
function start() {
  const prof = Config.profile;
  Sfx.unlock(); Sfx.setVolume(Config.settings.volume);
  if (Zombies.active()) Zombies.leave();
  GunGame.stop();   // (playing again: the last match's list)
  // On a game server its mode and bot settings rule (whoever ends up running the bots uses them)
  const server = Net.server();
  const mapId = server ? server.map || 'ponte' : prof.map;
  if ((server ? server.mode === 'zm' : prof.mode === 'ZM')) { startZombies(mapId); return; }
  if (server ? server.mode === 'ar' : prof.mode === 'AR') { startArena(server ? server.skill : prof.skill); return; }
  const gun = server ? server.mode === 'gg' : prof.mode === 'GG';
  World.useMap(mapId);
  World.setMood('day');
  G.mode = gun ? 'GG' : 'FFA';
  G.botSkill = server ? server.skill : prof.skill;
  G.players = server ? server.players : prof.players;
  G.scoreLimit = gun ? GUNGAME.killsToWin : Config.MATCH.limitFFA;
  G.timeLeft = gun ? GUNGAME.time : Config.MATCH.duration; G.paused = false;
  Input.clear();
  P.name = prof.name;
  Player.reset();
  if (gun) GunGame.start();
  else Player.loadout(Loadouts.current());
  clearFlights();
  Effects.clear();
  World.resetGlass();
  G.phase = 'playing';
  Progress.begin(G.mode);
  BotSync.start(botContext());   // our own bots, or (others are playing) wait for the room's
  Player.spawnAt(pickSpawn(P.team, P));
  UI.setScreen('hud');
  UI.death(null);
  if (gun) UI.banner('Gun game', `${World.map().NAME} · ${GUNGAME.count} weapons, the knife last`);
  else UI.banner('Free-for-all', `${World.map().NAME} · first to ${G.scoreLimit}`);
  UI.zombiesMode(false);
  Main.onMatchStart();
}

/** Zombies (on a map that has places for them, at night): no bots, no timer; Zombies runs the rounds. */
function startZombies(mapId) {
  World.useMap(mapIn('zm', mapId));
  World.setMood('night');
  G.mode = 'ZM'; G.paused = false; G.timeLeft = 0;
  Input.clear();
  P.name = Config.profile.name;
  Player.reset();
  Player.setupZombies();
  clearFlights();
  Effects.clear();
  World.resetGlass();
  BotSync.stop();
  Bots.clear();
  G.phase = 'playing';
  Progress.begin(G.mode);
  UI.setScreen('hud');
  UI.death(null);
  UI.zombiesMode(true);
  Zombies.start();
  Main.onMatchStart();
}

/** Arena 1v1 (the office, by day): Arena runs the rounds. */
function startArena(skill) {
  World.useMap(ARENA_MAP);
  World.setMood('day');
  Object.assign(G, { mode: 'AR', botSkill: skill, players: 2, scoreLimit: ARENA.wins, timeLeft: 0, paused: false });
  Input.clear();
  P.name = Config.profile.name;
  Player.reset();
  clearFlights();
  Effects.clear();
  World.resetGlass();
  BotSync.stop();
  G.phase = 'playing';
  Progress.begin(G.mode);
  UI.setScreen('hud');
  UI.death(null);
  UI.zombiesMode(false);
  Arena.start();
  Main.onMatchStart();
}

function leave() {
  Progress.end('left');   // (nothing if the match had already ended)
  Zombies.leave();
  Arena.stop();
  GunGame.stop();
  UI.zombiesMode(false);
  BotSync.stop();
  G.phase = 'menu'; G.paused = G.lobby = false;
  P.firing = false; P.ads = false;
  Player.blind(0);
  Player.stun(0);
  Input.clear();
  Bots.clear();
  Effects.clear();
  clearFlights();
  World.resetGlass();
  World.useMap(MENU_MAP);
  World.setMood('day');
  Net.flushState();   // the others hide our avatar now, not at our next snapshot
  UI.setScreen('menu');
  Main.onMatchEnd();
}

/** End the match when a score limit or the timer is reached. */
function checkEnd() {
  if (G.phase !== 'playing') return;
  if (G.mode === 'GG') {
    const end = GunGame.outcome(G.timeLeft <= 0);
    if (end) { finish(end); Sfx.play('streak'); Net.flushState(); }   // (the others hear who won even if we leave now)
    return;
  }
  if (G.mode !== 'FFA') return;   // zombies ends in Zombies (everyone down)
  let headline = null, sub = '', win = false, draw = false;
  // The leader among everyone else: our bots and the real players in this match
  const rivals = [...Bots.list, ...[...Net.peers.values()].filter((p) => p.inMatch && p.mode !== 'zm')];
  const top = rivals.reduce((best, b) => (!best || b.kills > best.kills ? b : best), null);
  if (P.kills >= G.scoreLimit) { headline = 'Victory'; sub = `First to ${G.scoreLimit} kills`; win = true; }
  else if (top && top.kills >= G.scoreLimit) { headline = 'Defeat'; sub = `${top.name} reached ${G.scoreLimit} kills`; }
  else if (G.timeLeft <= 0) {
    win = !top || P.kills > top.kills; draw = !!top && P.kills === top.kills;
    headline = win ? 'Victory' : draw ? 'Draw' : 'Defeat'; sub = 'Time limit reached';
  }
  if (!headline) return;
  finish({ headline, sub, win, draw });
  Sfx.play('streak');
}

/** End the match: show the banner, then the results screen after `delay` seconds. */
function finish({ headline, sub = '', win = false, draw = false, delay = 1.8 }) {
  if (G.phase !== 'playing') return;
  G.phase = 'ending';
  Progress.end(win ? 'win' : draw ? 'draw' : 'loss');
  endTimer = delay;
  pendingResult = { headline, sub, win, draw };
  UI.banner(headline, sub);
}

const modeName = () => (G.mode === 'GG' ? 'Gun game' : 'Free-for-all');

function showResults() {
  const { headline, sub, win, draw } = pendingResult;
  UI.matchProgress(Progress.last(), Progress.current());
  G.phase = 'results'; G.lobby = false;
  P.firing = false; P.ads = false;
  Player.blind(0);
  Player.stun(0);
  BotSync.stop();
  BombCar.clear();
  Net.flushState();
  if (G.mode === 'ZM') {
    UI.results({ title: headline, sub, win, ...Zombies.results() });
    UI.setScreen('results');
    Main.onMatchEnd();
    return;
  }
  if (G.mode === 'AR') {
    UI.results({ title: headline, sub, win, draw, ...Arena.results() });
    Arena.stop();
    Bots.clear();
    UI.setScreen('results');
    Main.onMatchEnd();
    return;
  }
  const acc = P.shotsFired ? Math.round(P.shotsHit / P.shotsFired * 100) : 0;
  UI.results({
    title: headline, sub, win, draw, mode: G.mode,
    modeLabel: `${modeName()} · ${World.map().NAME}`,
    stats: [['Kills', P.kills], ['Deaths', P.deaths], ['K/D', (P.kills / Math.max(1, P.deaths)).toFixed(2)], ['Accuracy', `${acc}%`], ['Headshots', P.headshots], ['Best streak', P.bestStreak]],
    rows: rows().slice(0, 9)
  });
  UI.setScreen('results');
  Main.onMatchEnd();
}

// ------------------------------------------------------------------
// Spawns
// ------------------------------------------------------------------
/** Spawn furthest from living enemies (plus a little randomness), facing the map centre. */
function pickSpawn(team, who) {
  const points = World.spawns;
  const foes = [];
  if (who !== P && !P.dead) foes.push(P.pos);
  Bots.list.forEach((b) => { if (b !== who && !b.dead) foes.push(b.pos); });
  // The other real players in the match (the bots are shared, so they count for bot spawns too)
  if (G.mode !== 'ZM') Net.matchPeers().forEach((p) => { if (!p.dead) foes.push(p.pos); });
  let best = points[0], bestScore = -Infinity;
  points.forEach((sp) => {
    const nearest = foes.reduce((m, f) => Math.min(m, Math.hypot(f.x - sp.x, f.z - sp.z)), 80);
    const score = nearest + Math.random() * 6;
    if (score > bestScore) { bestScore = score; best = sp; }
  });
  return { x: best.x, z: best.z, team: best.team, yaw: Math.atan2(best.x, best.z) + U.rand(-0.25, 0.25) };
}

// ------------------------------------------------------------------
// Scoring
// ------------------------------------------------------------------
function onPlayerKill(bot, weaponName, head) {
  GunGame.kill(P, bot, weaponName);
  P.kills++; P.streak++; P.bestStreak = Math.max(P.bestStreak, P.streak);
  const points = head ? 150 : 100;
  P.score += points;
  if (head) P.headshots++;
  Progress.kill(weaponName, head, 'bot');
  UI.killfeed(P.name, bot.name, weaponName, head, true);
  Net.send({ type: 'killfeed', killer: P.name, victim: bot.name, weaponName, isHeadshot: head });
  UI.hitmarker(head, true, head ? `+${points} headshot` : `+${points}`);
  Sfx.play('kill');
  rewardStreak();
  checkEnd();
}

/** A real player we shot died (their killfeed named us): it counts like a bot kill in the match. */
function onPeerKill(victimName, weaponName, head) {
  if (G.phase !== 'playing' || G.mode === 'ZM') return;
  GunGame.kill(P, null, weaponName);   // (if it was the knife, the victim's own client sends them back)
  P.kills++; P.streak++; P.bestStreak = Math.max(P.bestStreak, P.streak);
  const points = head ? 150 : 100;
  P.score += points;
  if (head) P.headshots++;
  Progress.kill(weaponName, head, 'real');
  UI.hitmarker(head, true, `+${points} ${victimName}`);
  Sfx.play('kill');
  rewardStreak();
  checkEnd();
}

function rewardStreak() {
  if (!P.loadout) return;   // (free-for-all only: elsewhere nothing but the gun)
  const now = G.clock, at = Config.MATCH.streaks, reward = P.loadout.streaks.find((id) => at[id] === P.streak);
  if (reward === 'uav') { P.uavUntil = now + 20; UI.banner('AWACS online', 'Enemies show on the minimap'); Sfx.play('streak'); }
  else if (reward === 'afterburner') { P.overdriveUntil = now + 15; UI.banner('Afterburner', 'Faster movement, handling and reloads'); Sfx.play('streak'); }
  else if (reward === 'bombcar') { P.carReady = true; UI.banner('Bomb car ready', `Press ${Keybinds.name('bombcar')} to drive it`); Sfx.play('streak'); }
  else if (reward === 'airstrike') { P.airstrikeReady = true; UI.banner('A400M airstrike ready', `Press ${Keybinds.name('airstrike')} to call it in`); Sfx.play('streak'); }
}

function onBotKill(killer, victim, weaponName, head) {
  GunGame.kill(killer, victim, weaponName);
  killer.kills++; killer.score += 100;
  UI.killfeed(killer.name, victim.name, weaponName, head);
  Net.send({ type: MSG.KILLFEED, killer: killer.name, victim: victim.name, weaponName, isHeadshot: head });   // the room shares these bots
  checkEnd();
}

/** Apply damage to the local player; handles hit feedback, death and the attacker's score. */
function damagePlayer(amount, attacker, weaponName, fromPos, head = false) {
  if (P.god) return;   // admin panel (testing)
  if (G.mode === 'ZM') { Zombies.hurt(amount, fromPos); return; }
  if (P.dead || G.phase !== 'playing' || (G.mode === 'AR' && !Arena.fighting())) return;
  P.hp = Math.max(0, P.hp - amount);
  P.lastDamageAt = G.clock;
  P.punchPitch += 0.018 + Math.random() * 0.02;
  P.punchYaw += (Math.random() - 0.5) * 0.03;
  let rel = 0;
  if (fromPos) {
    const dx = fromPos.x - P.pos.x, dz = fromPos.z - P.pos.z, yaw = BombCar.view()?.yaw ?? P.yaw;
    const fwd = -dx * Math.sin(yaw) - dz * Math.cos(yaw);
    const right = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    rel = Math.atan2(right, fwd);
  }
  UI.damage(rel, amount / 40);
  Sfx.play('hurt');
  if (P.hp > 0) return;

  // Death
  const self = attacker === P;
  const killerName = self ? P.name : attacker ? attacker.name : 'Unknown';
  P.dead = true; P.deaths++; P.streak = 0; P.respawnTimer = Config.MATCH.respawnPlayer;
  P.firing = false; P.ads = false;
  BombCar.end();   // (nobody drives it now)
  Player.stopActions();
  GunGame.kill(attacker, P, weaponName);
  if (attacker && !self && Bots.list.includes(attacker)) {
    BotSync.botKill(attacker, weaponName);
  } else if (self) P.score = Math.max(0, P.score - 50);
  P.killer = attacker && !self && attacker.pos ? attacker : null;
  UI.killfeed(killerName, P.name, weaponName, head);
  // A real player's kill carries their id: the server counts it in both accounts' records
  const peerKiller = attacker && !self && attacker.id && Net.peers.get(attacker.id) === attacker ? attacker.id : null;
  Net.send({ type: 'killfeed', killer: killerName, victim: P.name, weaponName, isHeadshot: head, ...(peerKiller ? { killerId: peerKiller } : {}) });
  UI.death({ killer: self ? 'Yourself' : killerName, detail: `${weaponName}${head ? ' · headshot' : ''}` });
  UI.scope(false); UI.crosshair(false); UI.progress(null); UI.hint(null);
  Viewmodel.setVisible(false);
  checkEnd();
}

/** The pause menu's kill button (free-for-all and gun game): die now and respawn as after any death, even in god mode. */
function suicide() {
  if ((G.mode !== 'FFA' && G.mode !== 'GG') || P.dead || G.phase !== 'playing') return;
  const god = P.god;
  P.god = false;
  damagePlayer(P.hp + 1, P, 'Suicide');
  P.god = god;
}

// ------------------------------------------------------------------
// Explosions & airstrike
// ------------------------------------------------------------------
/** Fireball, smoke, broken glass, sound, shake and flash of a blast (ours or another player's). */
function blastEffects(pos, radius) {
  Effects.explosion(pos, radius);
  Effects.shatterNear(pos, radius * 0.8);
  Sfx.play('explosion', { pos, important: true });
  const camDist = S.three.camera.position.distanceTo(pos);
  Effects.addShake(U.clamp(1.3 - camDist / 22, 0, 1.2));
  if (camDist < 9) UI.flash(0.35 * (1 - camDist / 9));
  Bots.hearNoise(pos, 50);
}

const flakJacket = () => Player.perkOf('blast');

/**
 * The local player's grenade or airstrike bomb went off: effects for everyone
 * (a `nade` boom), damage decided here. opts: { radius, damage, weaponName,
 * friendly (spares us), id (our grenade's id), kind ('frag' | 'sticky' | 'air'),
 * on (whoever wears the charge: all of the damage, nothing shields them), out (away from what it is stuck to) }.
 */
function explosion(pos, opts = {}) {
  const radius = opts.radius || Player.perkOf('blastRadius');
  const damage = opts.damage || 160;
  const weaponName = opts.weaponName || 'Frag grenade';
  blastEffects(pos, radius);
  Net.send({ type: MSG.NADE, ev: 'boom', id: opts.id || 0, x: pos.x, y: pos.y, z: pos.z, r: radius, kind: opts.kind || 'frag' });
  if (G.mode === 'ZM') Zombies.blast(pos, radius, damage, null, opts.kind === 'air' ? 'airstrike' : 'frag');

  if (opts.out) _v1.copy(pos).addScaledVector(opts.out, 0.3);
  else _v1.copy(pos).y += 0.35;   // blast origin slightly above ground for line-of-sight tests
  const reach = (o) => {     // distance to o's chest if the blast reaches it, else -1
    if (o === opts.on) return 0;
    _v2.set(o.pos.x, o.pos.y + (o.prone ? Config.PHYS.chestProne : 1), o.pos.z);
    const d = _v2.distanceTo(pos);
    return d <= radius && World.lineClear(_v1, _v2) ? d : -1;
  };
  [...Bots.list].forEach((b) => {
    if (b.dead) return;
    const d = reach(b);
    if (d < 0) return;
    const dir = _v3.subVectors(_v2, pos).normalize().clone();
    if (BotSync.hit(b, damage * Math.pow(1 - d / radius, 0.7), dir, 'body', weaponName, pos)) onPlayerKill(b, weaponName, false);
    else UI.hitmarker(false, false);
  });
  // The other players in the match (free-for-all: everyone is an enemy); their flak jacket applies on their side
  if (G.mode !== 'ZM') {
    Net.matchPeers().forEach((p) => {
      if (p.dead) return;
      const d = reach(p);
      if (d < 0) return;
      const dmg = Math.round(damage * 0.72 * Math.pow(1 - d / radius, 0.8));
      if (dmg < 1) return;
      Net.send({ type: MSG.HIT, to: p.id, dmg: Math.min(300, dmg), weaponName, head: false, blast: true, x: pos.x, y: pos.y, z: pos.z });
      UI.hitmarker(false, false);
    });
  }
  BombCar.blast(pos, radius, damage, opts.friendly);
  if (P.dead || opts.friendly) return;
  const d = reach(P);
  if (d >= 0) damagePlayer(Math.round(damage * 0.72 * Math.pow(1 - d / radius, 0.8) * flakJacket()), P, weaponName, pos);
}

/**
 * A flash grenade goes off, ours or another player's: everyone with a clear line to it is blinded, us too.
 * Our own sight and the bots we run are decided here; for the rest it only tells the thrower (a hitmarker).
 */
function flashBurst(pos, own) {
  Effects.flashBurst(pos);
  Sfx.play('flash_bang', { pos, important: true });
  Bots.hearNoise(pos, FLASH.noise);
  _v1.copy(pos).y += 0.2;
  const seconds = (eye, look) => {
    _v3.subVectors(_v1, eye);
    const d = _v3.length();
    const s = strength(d, d > 0.01 ? _v3.dot(look) / d : 1);
    return s && World.lineClear(_v1, eye) ? s * FLASH.time : 0;
  };
  const theirs = (o, eyeY) => seconds(_v2.set(o.pos.x, o.pos.y + eyeY, o.pos.z), _look.set(-Math.sin(o.yaw), 0, -Math.cos(o.yaw)));
  let caught = false;
  for (const b of Bots.list) {
    const t = b.dead ? 0 : theirs(b, b.crouch > 0.5 ? 1.08 : 1.58);
    if (!t) continue;
    caught = true;
    if (!b.mirror) Bots.blind(b, t);
  }
  if (own) {
    Net.matchPeers().forEach((p) => { if (!p.dead && theirs(p, p.prone ? Config.PHYS.eyeProne : p.crouch > 0.5 ? 1.15 : 1.6)) caught = true; });
    if (caught) UI.hitmarker(false, false);
  }
  if (P.dead || G.phase !== 'playing') return;
  const cam = S.three.camera;   // (the bomb car's while we drive it)
  const t = seconds(_v2.copy(cam.position), cam.getWorldDirection(_look));
  if (t) Player.blind(t);
}

/**
 * A stun grenade goes off, ours or another player's: everyone near with a clear line to it is dazed, us too.
 * As with the flash, each client decides for its own player and the bots it runs (stun-rules.js).
 */
function stunBurst(pos, own) {
  Effects.stunBurst(pos);
  Effects.addShake(0.7 * Math.max(0, 1 - S.three.camera.position.distanceTo(pos) / 14));
  Sfx.play('stun_bang', { pos, important: true });
  Bots.hearNoise(pos, STUN.noise);
  _v1.copy(pos).y += 0.35;
  const seconds = (o) => {   // to the chest: a low wall covers whoever is down behind it
    _v2.set(o.pos.x, o.pos.y + (o.prone ? Config.PHYS.chestProne : o.crouching || o.crouch > 0.5 ? 0.8 : 1.2), o.pos.z);
    const s = stunSeconds(_v2.distanceTo(_v1));
    return s && World.lineClear(_v1, _v2) ? s : 0;
  };
  let caught = false;
  for (const b of Bots.list) {
    const t = b.dead ? 0 : seconds(b);
    if (!t) continue;
    caught = true;
    if (!b.mirror) Bots.stun(b, t);
  }
  if (own) {
    Net.matchPeers().forEach((p) => { if (!p.dead && seconds(p)) caught = true; });
    if (caught) UI.hitmarker(false, false);
  }
  if (P.dead || G.phase !== 'playing') return;
  const t = seconds(P);
  if (t) Player.stun(t);
}

/** Another player's hit on us (gunfire, knife, shuriken, or their blast). */
function peerHit(dmg, peer, weaponName, head, blast) {
  if (blast) damagePlayer(Math.max(1, Math.round(dmg * flakJacket())), peer, weaponName, blast, false);
  else damagePlayer(dmg, peer, weaponName, peer.pos, head);
}

/** The local player's grenade leaves the hand: it flies on everyone's screen. */
function launchGrenade(pos, vel, fuse, kind = 'frag') {
  nadeSeq = (nadeSeq + 1) % 9999999;
  if (kind === 'sticky') fuse = STICKY.flight;
  const g = Effects.spawnGrenade(pos, vel, 'player', fuse, nadeSeq, kind);
  if (kind === 'sticky') Sticky.arm(g, S.three.camera.position);
  Net.send({ type: MSG.NADE, ev: 'throw', id: nadeSeq, x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z, fuse, kind });
}

/** Effects.update: one of our grenades went off. */
function onGrenade(pos, owner, id, kind, grenade) {
  if (kind === 'sticky') {
    const { name: weaponName, damage, radius } = STICKY;
    explosion(pos, { id, kind, weaponName, damage, radius: radius[Player.hasPerk('danger') ? 1 : 0], on: Sticky.victim(grenade), out: Sticky.normal(grenade) });
    return;
  }
  if (kind === 'stun') {
    Net.send({ type: MSG.NADE, ev: 'boom', id, x: pos.x, y: pos.y, z: pos.z, kind });
    stunBurst(pos, true);
    return;
  }
  if (kind !== 'flash') { explosion(pos, { id }); return; }
  Net.send({ type: MSG.NADE, ev: 'boom', id, x: pos.x, y: pos.y, z: pos.z, kind });
  flashBurst(pos, true);
}
function onBounce(pos, surface, speed) {
  Sfx.play('nade_bounce', { pos, surface, volume: Math.min(0.34, 0.11 + 0.026 * speed) });
}

/** Another player's grenade, blast or airstrike flyover (the damage reaches us as a `hit`). */
function onNade(from, msg) {
  if (!isLiveMatch()) return;
  const key = `${from}:${msg.id}`;
  if (msg.ev === 'throw') {
    Sfx.play('nade_throw', { pos: msg });
    const g = Effects.spawnGrenade(_v1.set(msg.x, msg.y, msg.z), _v2.set(msg.vx, msg.vy, msg.vz), 'remote', msg.fuse, key, msg.kind);
    if (msg.kind === 'sticky') Sticky.arm(g);
  } else if (msg.ev === 'stick') {
    const g = Effects.grenades.find((n) => n.id === key && n.kind === 'sticky');
    if (g) Sticky.onStick(g, msg);
  } else if (msg.ev === 'boom') {
    if (msg.kind !== 'air') Effects.removeGrenade(key);
    const at = new THREE.Vector3(msg.x, msg.y, msg.z);
    if (msg.kind === 'flash') flashBurst(at, false);
    else if (msg.kind === 'stun') stunBurst(at, false);
    else blastEffects(at, msg.r);
  } else if (msg.ev === 'jet') {
    flyover(msg.z, null);
  }
}
const isLiveMatch = () => G.phase === 'playing' || G.phase === 'ending';

/** Simple A400M silhouette (high wing, four props, T-tail) for the airstrike flyover. */
function buildPlane() {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: 0x5b6470, roughness: 0.6, metalness: 0.2 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.7 });
  const add = (geo, mat, x, y, z, rz = 0, sx = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.z = rz; m.scale.x = sx; m.castShadow = true; g.add(m); };
  add(new THREE.CylinderGeometry(2.4, 2.4, 34, 16), body, 0, 0, 0, Math.PI / 2);
  add(new THREE.SphereGeometry(2.4, 16, 10), body, 17, 0, 0, 0, 2.2);
  add(new THREE.CylinderGeometry(0.8, 2.4, 10, 14), body, -22, 1, 0, Math.PI / 2);
  add(new THREE.BoxGeometry(5.5, 0.5, 42), body, 2, 2.4, 0);
  add(new THREE.BoxGeometry(6, 9, 0.5), body, -25, 6, 0);
  add(new THREE.BoxGeometry(4.5, 0.4, 18), body, -26, 10.2, 0);
  [-14, -7, 7, 14].forEach((z) => {
    add(new THREE.CylinderGeometry(0.9, 0.9, 5, 10), dark, 4.5, 1.8, z, Math.PI / 2);
    const prop = new THREE.Mesh(new THREE.CircleGeometry(2.6, 20), new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
    prop.rotation.y = Math.PI / 2; prop.position.set(7.1, 1.8, z); g.add(prop);
  });
  return g;
}

function callAirstrike() {
  if (!P.airstrikeReady || P.dead || flights.some((f) => f.bombs) || G.phase !== 'playing' || G.mode !== 'FFA') return;
  P.airstrikeReady = false;
  UI.banner('A400M inbound', 'Carpet run on enemy positions');
  const foes = [...Bots.list.filter((b) => !b.dead), ...Net.matchPeers().filter((p) => !p.dead)];
  const z = foes.length ? foes.reduce((s, b) => s + b.pos.z, 0) / foes.length : 0;
  const bombs = foes.slice(0, 5).map((b) => ({ x: b.pos.x + U.rand(-1, 1), z: b.pos.z + U.rand(-1, 1) }));
  while (bombs.length < 6) bombs.push({ x: U.rand(-24, 24), z: z + U.rand(-8, 8) });
  bombs.sort((a, b) => a.x - b.x).forEach((b, i) => { b.t = 1.5 + i * 0.22; b.done = false; });
  flyover(z, bombs);
  Net.send({ type: MSG.NADE, ev: 'jet', z });
}

/** An A400M crosses the map along z; ours drops `bombs`, another player's (bombs null) only flies. */
function flyover(z, bombs) {
  let plane = planes.find((p) => !p.visible);
  if (!plane) { plane = buildPlane(); S.three.scene.add(plane); planes.push(plane); }
  plane.visible = true;
  plane.position.set(-170, 48, z);
  flights.push({ t: 0, z, plane, bombs });
  Sfx.play('jet');
}

function updateFlights(dt) {
  for (let i = flights.length - 1; i >= 0; i--) {
    const f = flights[i];
    f.t += dt;
    f.plane.position.set(-170 + f.t * 95, 48, f.z);
    if (f.bombs) {
      f.bombs.forEach((b) => {
        if (b.done || f.t < b.t) return;
        b.done = true;
        const hit = World.raycast(_v1.set(b.x, 30, b.z), _v2.set(0, -1, 0), 40, true);
        const p = hit ? hit.point.clone().setY(hit.point.y + 0.2) : new THREE.Vector3(b.x, 0.3, b.z);
        explosion(p, { radius: 7.5, damage: 240, weaponName: 'A400M airstrike', friendly: true, kind: 'air' });
      });
    }
    if (f.t > 4.2) { f.plane.visible = false; flights.splice(i, 1); }
  }
}

/** No plane in the air and no bomb car on the ground: a match starts or is left. */
function clearFlights() {
  BombCar.clear();
  flights.length = 0;
  planes.forEach((p) => { p.visible = false; });
}

// ------------------------------------------------------------------
// Per-frame
// ------------------------------------------------------------------
function botContext() {
  return {
    player: P, peers: G.mode === 'ZM' ? [] : Net.matchPeers(), mode: G.mode,
    damagePlayer, hitPeer: BotSync.hitPeer, onBotKill, onShot: BotSync.onShot, pickSpawn,
    cameraPos: S.three.camera.position, playerLoud: P.sprinting && !Player.hasPerk('silence')
  };
}

function update(dt) {
  G.clock += dt;
  if (G.phase === 'playing') Progress.tick(dt);
  if (G.phase === 'ending' && G.mode === 'GG') {   // (two won in the same instant: everyone settles on the same one)
    const end = GunGame.outcome(false);
    if (end && (end.headline !== pendingResult.headline || end.sub !== pendingResult.sub)) { pendingResult = end; UI.banner(end.headline, end.sub); }
  }
  if (G.phase === 'ending' && (endTimer -= dt) <= 0) { showResults(); return; }
  if (G.mode === 'ZM') { updateZombies(dt); return; }
  if (G.mode === 'AR') { updateArena(dt); return; }
  if (G.phase === 'playing') G.timeLeft = Math.max(0, G.timeLeft - dt);
  GunGame.update();   // (first: a kill's new gun comes now, not in the middle of the shot)
  Player.update(dt);
  if (P.dead && P.respawnTimer <= 0 && !G.lobby && G.phase === 'playing') { Player.spawnAt(pickSpawn(P.team, P)); UI.death(null); }
  BotSync.update(dt, botContext());
  Effects.update(dt, onGrenade, onBounce);
  updateFlights(dt);
  Net.update(dt);
  BombCar.update(dt);   // (after Player: the camera is the car's while we drive it)
  UI.hud(P, G, Player.currentWeapon(), Player.currentSlot(), null, G.mode === 'GG' ? GunGame.info() : null);
  UI.minimap(BombCar.view() || P, G, Bots.list, Net.peers, G.clock < P.uavUntil, BombCar.dots());
  if (UI.isOpen('scoreboard')) UI.scoreboard(true, scoreboard());
  // A real player may reach the score limit too (their kills arrive with their state)
  if (G.timeLeft <= 0 || Net.peers.size || G.mode === 'GG') checkEnd();
}

function updateZombies(dt) {
  Player.update(dt);
  Zombies.update(dt);
  Effects.update(dt, onGrenade, onBounce);
  Net.update(dt);
  Spectate.update(dt);
  UI.hud(P, G, Player.currentWeapon(), Player.currentSlot());
  UI.minimap(Spectate.view() || P, G, Bots.list, Net.peers, false, Zombies.minimapDots());
  if (UI.isOpen('scoreboard')) UI.scoreboard(true, scoreboard());
}

function updateArena(dt) {
  Player.update(dt);
  Arena.update(dt, botContext());
  Effects.update(dt, onGrenade, onBounce);
  Net.update(dt);
  UI.hud(P, G, Player.currentWeapon(), Player.currentSlot(), { ...Arena.score(), note: Arena.note() });
  UI.minimap(P, G, Bots.list, Net.peers, false);
  if (UI.isOpen('scoreboard')) UI.scoreboard(true, scoreboard());
}

/** All participants, the leader first. In gun game each has its `gg` and `place` (from 0). */
function rows() {
  const list = [{ name: P.name, level: Progress.shownLevel(), weapon: Player.currentWeapon().name, kills: P.kills, deaths: P.deaths, score: P.score, team: P.team, gg: P.gg, me: true }];
  Bots.list.forEach((b) => list.push({ name: b.name, weapon: Config.WEAPONS[b.weaponId].name, kills: b.kills, deaths: b.deaths, score: b.score, team: b.team, gg: b.gg ?? START }));
  (G.mode === 'GG' ? GunGame.others() : [...Net.peers.values()].filter((p) => p.inMatch && p.mode !== 'zm')).forEach((p) => { list.push({ name: p.name, level: p.level, weapon: Config.WEAPONS[p.weaponId]?.name || '', kills: p.kills, deaths: p.deaths, score: p.score, team: p.team, gg: p.gg ?? START }); });
  if (G.mode === 'GG') return list.map((r) => ({ ...r, place: r.gg.place })).sort(compareStandings);
  // by kills, as the match is won (points break a tie: headshots are worth more)
  return list.sort((a, b) => b.kills - a.kills || b.score - a.score);
}

function scoreboard() {
  if (G.mode === 'ZM') return Zombies.scoreboard();
  if (G.mode === 'AR') return Arena.scoreboard();
  return {
    title: modeName(),
    timeLeft: G.timeLeft, mode: G.mode, rows: rows()
  };
}

export const Match = {
  start, leave, update, finish, onPlayerKill, onPeerKill, damagePlayer, suicide, peerHit, explosion, launchGrenade, onNade, callAirstrike, pickSpawn, scoreboard
};
