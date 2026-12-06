/* ==========================================================================
 * Match — flow, scoring, spawns, killstreaks, explosions, airstrike
 * --------------------------------------------------------------------------
 * Phases (S.game.phase):
 *   menu     main menu, camera orbits the map
 *   playing  live match
 *   ending   score limit / time reached (or zombies game over): banner shown, world keeps running
 *   results  results screen over a frozen world
 *
 * Modes (S.game.mode): 'FFA' free-for-all against bots and the people in the
 * room, or 'ZM' zombies (co-op, run by zombies/index.js; Match only starts,
 * ends and frames it). Team deathmatch is switched off for now: the code below
 * still handles 'TDM', but the lobby no longer offers it.
 *
 * Kills between real players: the victim's killfeed names the killer's peer id
 * (killerId); the server counts it in both accounts' records, and the killer's
 * client counts it in the match (onPeerKill). Bots never count for the records.
 *
 * API
 *   start(), leave(), update(dt), finish({ headline, sub, win, delay })
 *   onPlayerKill(bot, weaponName, head), onPeerKill(victimName, weaponName, head)
 *   damagePlayer(amount, attacker, weaponName, fromPos, head)
 *   callAirstrike()                  7-kill streak reward (key X; not in zombies)
 *   pickSpawn(team, who)             safest spawn for a team (furthest from enemies)
 *   scoreboard()                     data for UI.scoreboard
 * ========================================================================== */
import * as THREE from 'three';
import { Main } from '../app/main.js';
import { Sfx } from '../audio/sfx.js';
import { Bots } from '../bots/bots.js';
import { Config } from '../core/config.js';
import { Input } from '../core/input.js';
import { S } from '../core/state.js';
import { U } from '../core/utils.js';
import { Effects } from '../effects/effects.js';
import { MapPonte } from '../maps/ponte/index.js';
import { Net } from '../net/net.js';
import { Player } from '../player/player.js';
import { Viewmodel } from '../player/viewmodel.js';
import { UI } from '../ui/index.js';
import { World } from '../world/index.js';
import { Zombies } from '../zombies/index.js';

const P = S.player;
const G = S.game;
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
let airstrike = null, plane = null, endTimer = 0;
let pendingResult = null;   // { headline, sub, win } while the end banner is showing

const isEnemy = (teamA, teamB) => Bots.isEnemy(G.mode, teamA, teamB);

// ------------------------------------------------------------------
// Lifecycle
// ------------------------------------------------------------------
function start() {
  const prof = Config.profile;
  Sfx.unlock(); Sfx.setVolume(Config.settings.volume);
  if (Zombies.active()) Zombies.leave();
  if (prof.mode === 'ZM') { startZombies(); return; }
  G.mode = 'FFA'; G.botSkill = prof.skill; G.players = prof.players;
  G.scoreLimit = G.mode === 'FFA' ? Config.MATCH.limitFFA : Config.MATCH.limitTDM;
  G.timeLeft = Config.MATCH.duration; G.teamScores = { A: 0, B: 0 }; G.paused = false;
  Input.clear();
  P.name = prof.name;
  Player.reset();
  Player.loadout(prof.classId);
  airstrike = null; if (plane) plane.visible = false;
  Effects.clear();
  World.resetGlass();
  G.phase = 'playing';
  const bots = Math.max(1, G.players - 1 - Net.count());
  Bots.spawn(S.three.scene, bots, G.mode, botContext(), G.botSkill);
  Player.spawnAt(pickSpawn(P.team, P));
  UI.setScreen('hud');
  UI.death(null);
  UI.banner(G.mode === 'FFA' ? 'Free-for-all' : 'Team deathmatch', `${MapPonte.NAME} · first to ${G.scoreLimit}`);
  UI.zombiesMode(false);
  Main.onMatchStart();
}

/** Zombies: no bots, no timer; Zombies runs the rounds. */
function startZombies() {
  G.mode = 'ZM'; G.paused = false; G.timeLeft = 0;
  Input.clear();
  P.name = Config.profile.name;
  Player.reset();
  Player.setupZombies();
  airstrike = null; if (plane) plane.visible = false;
  Effects.clear();
  World.resetGlass();
  Bots.clear(S.three.scene);
  G.phase = 'playing';
  UI.setScreen('hud');
  UI.death(null);
  UI.zombiesMode(true);
  Zombies.start();
  Main.onMatchStart();
}

function leave() {
  Zombies.leave();
  UI.zombiesMode(false);
  G.phase = 'menu'; G.paused = false;
  P.firing = false; P.ads = false;
  Input.clear();
  Bots.clear(S.three.scene);
  Effects.clear();
  airstrike = null; if (plane) plane.visible = false;
  World.resetGlass();
  UI.setScreen('menu');
  Main.onMatchEnd();
}

/** End the match when a score limit or the timer is reached. */
function checkEnd() {
  if (G.phase !== 'playing') return;
  let headline = null, sub = '', win = false;
  if (G.mode === 'FFA') {
    const top = Bots.list.reduce((best, b) => (!best || b.kills > best.kills ? b : best), null);
    if (P.kills >= G.scoreLimit) { headline = 'Victory'; sub = `First to ${G.scoreLimit} kills`; win = true; }
    else if (top && top.kills >= G.scoreLimit) { headline = 'Defeat'; sub = `${top.name} reached ${G.scoreLimit} kills`; }
    else if (G.timeLeft <= 0) { win = !top || P.kills >= top.kills; headline = win ? 'Victory' : 'Defeat'; sub = 'Time limit reached'; }
  } else {
    const { A, B } = G.teamScores;
    if (A >= G.scoreLimit) { headline = 'Victory'; sub = 'Alpha wins'; win = true; }
    else if (B >= G.scoreLimit) { headline = 'Defeat'; sub = 'Bravo wins'; }
    else if (G.timeLeft <= 0) { win = A >= B; headline = A === B ? 'Draw' : win ? 'Victory' : 'Defeat'; sub = 'Time limit reached'; }
  }
  if (!headline) return;
  finish({ headline, sub, win });
  Sfx.play('streak');
}

/** End the match: show the banner, then the results screen after `delay` seconds. */
function finish({ headline, sub = '', win = false, delay = 1.8 }) {
  if (G.phase !== 'playing') return;
  G.phase = 'ending';
  endTimer = delay;
  pendingResult = { headline, sub, win };
  UI.banner(headline, sub);
}

function showResults() {
  const { headline, sub, win } = pendingResult;
  G.phase = 'results';
  P.firing = false; P.ads = false;
  if (G.mode === 'ZM') {
    UI.results({ title: headline, sub, win, ...Zombies.results() });
    UI.setScreen('results');
    Main.onMatchEnd();
    return;
  }
  const acc = P.shotsFired ? Math.round(P.shotsHit / P.shotsFired * 100) : 0;
  UI.results({
    title: headline, sub, win, mode: G.mode,
    modeLabel: G.mode === 'FFA' ? `Free-for-all · ${MapPonte.NAME}` : `Team deathmatch · ${G.teamScores.A}–${G.teamScores.B}`,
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
  const points = G.mode === 'TDM' ? World.spawns.filter((s) => s.team === team) : World.spawns;
  const foes = [];
  if (who !== P && !P.dead && isEnemy(team, P.team)) foes.push(P.pos);
  Bots.list.forEach((b) => { if (b !== who && !b.dead && isEnemy(team, b.team)) foes.push(b.pos); });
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
  P.kills++; P.streak++; P.bestStreak = Math.max(P.bestStreak, P.streak);
  const points = head ? 150 : 100;
  P.score += points;
  if (head) P.headshots++;
  if (G.mode === 'TDM') G.teamScores[P.team]++;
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
  P.kills++; P.streak++; P.bestStreak = Math.max(P.bestStreak, P.streak);
  const points = head ? 150 : 100;
  P.score += points;
  if (head) P.headshots++;
  UI.hitmarker(head, true, `+${points} ${victimName}`);
  Sfx.play('kill');
  rewardStreak();
  checkEnd();
}

function rewardStreak() {
  const now = U.now(), ks = Config.MATCH.streaks;
  if (P.streak === ks.uav) { P.uavUntil = now + 20; UI.banner('AWACS online', 'Enemies show on the minimap'); Sfx.play('streak'); }
  else if (P.streak === ks.afterburner) { P.overdriveUntil = now + 15; UI.banner('Afterburner', 'Faster movement, handling and reloads'); Sfx.play('streak'); }
  else if (P.streak === ks.airstrike) { P.airstrikeReady = true; UI.banner('A400M airstrike ready', 'Press X to call it in'); Sfx.play('streak'); }
}

function onBotKill(killer, victim, weaponName, head) {
  killer.kills++; killer.score += 100;
  if (G.mode === 'TDM') G.teamScores[killer.team]++;
  UI.killfeed(killer.name, victim.name, weaponName, head);
  checkEnd();
}

/** Apply damage to the local player; handles hit feedback, death and the attacker's score. */
function damagePlayer(amount, attacker, weaponName, fromPos, head = false) {
  if (P.god) return;   // admin panel (testing)
  if (G.mode === 'ZM') { Zombies.hurt(amount, fromPos); return; }
  if (P.dead || G.phase !== 'playing') return;
  P.hp = Math.max(0, P.hp - amount);
  P.lastDamageAt = U.now();
  P.punchPitch += 0.018 + Math.random() * 0.02;
  P.punchYaw += (Math.random() - 0.5) * 0.03;
  let rel = 0;
  if (fromPos) {
    const dx = fromPos.x - P.pos.x, dz = fromPos.z - P.pos.z;
    const fwd = -dx * Math.sin(P.yaw) - dz * Math.cos(P.yaw);
    const right = dx * Math.cos(P.yaw) - dz * Math.sin(P.yaw);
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
  Player.stopActions();
  if (attacker && !self && Bots.list.includes(attacker)) {
    attacker.kills++; attacker.score += 100;
    if (G.mode === 'TDM') G.teamScores[attacker.team]++;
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

// ------------------------------------------------------------------
// Explosions & airstrike
// ------------------------------------------------------------------
function explosion(pos, owner, opts = {}) {
  const radius = opts.radius || (P.classId === 'breacher' && owner === 'player' ? 8.5 : 7);
  const damage = opts.damage || 160;
  const weaponName = opts.weaponName || 'Frag grenade';
  Effects.explosion(pos, radius);
  Effects.shatterNear(pos, radius * 0.8);
  Sfx.play('explosion', { pos, important: true });
  const camDist = S.three.camera.position.distanceTo(pos);
  Effects.addShake(U.clamp(1.3 - camDist / 22, 0, 1.2));
  if (camDist < 9) UI.flash(0.35 * (1 - camDist / 9));
  Bots.hearNoise(pos, 50, null, G.mode);
  if (G.mode === 'ZM' && owner === 'player') Zombies.blast(pos, radius, damage);

  _v1.copy(pos).y += 0.35;   // blast origin slightly above ground for line-of-sight tests
  Bots.list.forEach((b) => {
    if (b.dead || (owner === 'player' && G.mode === 'TDM' && b.team === P.team)) return;
    _v2.set(b.pos.x, b.pos.y + 1.0, b.pos.z);
    const d = _v2.distanceTo(pos);
    if (d > radius || !World.lineClear(_v1, _v2)) return;
    const killed = Bots.damage(b, damage * Math.pow(1 - d / radius, 0.7), owner === 'player' ? P : null, _v3.subVectors(_v2, pos).normalize(), 'body');
    if (owner !== 'player') return;
    if (killed) onPlayerKill(b, weaponName, false); else UI.hitmarker(false, false);
  });
  if (P.dead || (opts.friendly && owner === 'player')) return;
  _v2.set(P.pos.x, P.pos.y + 1.0, P.pos.z);
  const d = _v2.distanceTo(pos);
  if (d < radius && World.lineClear(_v1, _v2)) {
    const flak = P.classId === 'heavy' ? 0.5 : 1;
    damagePlayer(Math.round(damage * 0.72 * Math.pow(1 - d / radius, 0.8) * flak), owner === 'player' ? P : { name: 'Explosion' }, weaponName, pos);
  }
}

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
  if (!P.airstrikeReady || P.dead || airstrike || G.phase !== 'playing' || G.mode === 'ZM') return;
  P.airstrikeReady = false;
  UI.banner('A400M inbound', 'Carpet run on enemy positions');
  Sfx.play('jet');
  if (!plane) { plane = buildPlane(); S.three.scene.add(plane); }
  const foes = Bots.list.filter((b) => !b.dead && isEnemy(P.team, b.team));
  const z = foes.length ? foes.reduce((s, b) => s + b.pos.z, 0) / foes.length : 0;
  const bombs = foes.slice(0, 5).map((b) => ({ x: b.pos.x + U.rand(-1, 1), z: b.pos.z + U.rand(-1, 1) }));
  while (bombs.length < 6) bombs.push({ x: U.rand(-24, 24), z: z + U.rand(-8, 8) });
  bombs.sort((a, b) => a.x - b.x).forEach((b, i) => { b.t = 1.5 + i * 0.22; b.done = false; });
  airstrike = { t: 0, z, bombs };
  plane.visible = true;
}

function updateAirstrike(dt) {
  if (!airstrike) return;
  airstrike.t += dt;
  plane.position.set(-170 + airstrike.t * 95, 48, airstrike.z);
  airstrike.bombs.forEach((b) => {
    if (b.done || airstrike.t < b.t) return;
    b.done = true;
    const hit = World.raycast(_v1.set(b.x, 30, b.z), _v2.set(0, -1, 0), 40, true);
    const p = hit ? hit.point.clone().setY(hit.point.y + 0.2) : new THREE.Vector3(b.x, 0.3, b.z);
    explosion(p, 'player', { radius: 7.5, damage: 240, weaponName: 'A400M airstrike', friendly: true });
  });
  if (airstrike.t > 4.2) { airstrike = null; plane.visible = false; }
}

// ------------------------------------------------------------------
// Per-frame
// ------------------------------------------------------------------
function botContext() {
  return {
    player: P, mode: G.mode, damagePlayer, onBotKill, pickSpawn,
    cameraPos: S.three.camera.position, playerLoud: P.sprinting && P.classId !== 'specops'
  };
}

function update(dt) {
  if (G.phase === 'ending' && (endTimer -= dt) <= 0) { showResults(); return; }
  if (G.mode === 'ZM') { updateZombies(dt); return; }
  if (G.phase === 'playing') G.timeLeft = Math.max(0, G.timeLeft - dt);
  Player.update(dt);
  if (P.dead && P.respawnTimer <= 0 && G.phase === 'playing') { Player.spawnAt(pickSpawn(P.team, P)); UI.death(null); }
  Bots.update(dt, botContext());
  Effects.update(dt, explosion, (p) => Sfx.play('nade_bounce', { pos: p }));
  updateAirstrike(dt);
  Net.update(dt);
  UI.hud(P, G, Player.currentClass(), Player.currentWeapon(), Player.currentSlot());
  UI.minimap(P, G, Bots.list, Net.peers, U.now() < P.uavUntil);
  if (UI.isOpen('scoreboard')) UI.scoreboard(true, scoreboard());
  if (G.timeLeft <= 0) checkEnd();
}

function updateZombies(dt) {
  Player.update(dt);
  Zombies.update(dt);
  Effects.update(dt, explosion, (p) => Sfx.play('nade_bounce', { pos: p }));
  Net.update(dt);
  UI.hud(P, G, Player.currentClass(), Player.currentWeapon(), Player.currentSlot());
  UI.minimap(P, G, Bots.list, Net.peers, false, Zombies.minimapDots());
  if (UI.isOpen('scoreboard')) UI.scoreboard(true, scoreboard());
}

/** All participants sorted by score. */
function rows() {
  const list = [{ name: P.name, weapon: Player.currentClass().name, kills: P.kills, deaths: P.deaths, score: P.score, team: P.team, me: true }];
  Bots.list.forEach((b) => list.push({ name: b.name, weapon: Config.WEAPONS[b.weaponId].name, kills: b.kills, deaths: b.deaths, score: b.score, team: b.team }));
  Net.peers.forEach((p) => { if (p.inMatch && p.mode !== 'zm') list.push({ name: p.name, weapon: 'Squadron', kills: p.kills, deaths: p.deaths, score: p.kills * 100, team: p.team }); });
  return list.sort((a, b) => b.score - a.score || b.kills - a.kills);
}

function scoreboard() {
  if (G.mode === 'ZM') return Zombies.scoreboard();
  return {
    title: G.mode === 'FFA' ? 'Free-for-all' : `Alpha ${G.teamScores.A} – ${G.teamScores.B} Bravo`,
    timeLeft: G.timeLeft, mode: G.mode, rows: rows()
  };
}

export const Match = { start, leave, update, finish, onPlayerKill, onPeerKill, damagePlayer, callAirstrike, pickSpawn, scoreboard };
