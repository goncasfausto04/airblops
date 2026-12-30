/**
 * Main menu: the screens over the live map, and the settings controls (in the
 * pause menu, and in the Settings panel the top bar opens, which borrows them).
 *
 *   start    Singleplayer or Multiplayer, plus the account (guest card or records)
 *   modes    Free-for-all, Zombies or Arena 1v1 (tile pictures from pictures.js)
 *   servers  multiplayer only: the open servers of that mode, or open one (servers.js)
 *   mp       free-for-all class screen (singleplayer: also the map, players and bot skill)
 *   zm       zombies briefing
 *   ar       arena 1v1 briefing (singleplayer: also the bot's skill); always in the office
 *   armoury  the player's guns and their skins (armoury.js), from the start screen or a class card's Customize
 * The class screen and the briefings end in the deploy bar (map, who you play
 * with, Deploy). No screen waits for a map; Deploy does, behind the loading screen, when it isn't ready yet.
 *
 * Singleplayer needs no account and never touches the network. Multiplayer
 * needs one: picking it while logged out opens the login screen first. Joining
 * or opening a server leads to its mode's screen; Back from there leaves the
 * server. On a server, Deploy waits until the server has welcomed us, and the
 * match uses the server's settings (Match.start reads Net.server()).
 *
 * After a match: singleplayer returns to the mode's screen; multiplayer leaves
 * the server and returns to the server list.
 *
 * While dead in free-for-all a key (the `loadout` action) opens the class screen again, over the same
 * match (S.game.lobby): Match holds the respawn, and Deploy spawns with the class and attachments picked.
 *
 * Keys: 1 / 2 / 3 pick on the start and mode screens, Esc / Backspace go back (or
 * close the Settings, Controls or Patch notes panel), Enter deploys. The 3D backdrop behind
 * each screen lives in backdrop.js.
 *
 * API
 *   wireMenus()        once after UI.init() and Net.init(), before placeMenuOperators
 *   startMenu()        show the menu (after boot): restores the saved login, checks it in the background
 *   showRoom()         Net's onRoomChange: the server, its players or the connection changed
 *   afterMatch()       a match was left (Main.onMatchEnd, back on the menu)
 *   onSessionExpired() the server refused our login
 *   setRespawnLobby(open)  dead in free-for-all: the class screen over the running match, and back into it (Deploy, Esc)
 *   mapOrder()         { first, last }: the maps ([id, mood]) Main gets ready on the menu, the likeliest to be played first
 *   (the level, its class locks and the progress card follow match/progress.js through Progress.onChange)
 *   refreshRecords(), syncSettings(), segmented(id, value, onPick)
 */
import * as THREE from 'three';
import { ARENA_MAP, ARENA_PLAYERS, ZOMBIES_MAPS, mapIn } from '@shared/protocol.js';
import { Sfx } from '../audio/sfx.js';
import { Announcer } from '../audio/announcer.js';
import { Config } from '../core/config.js';
import { Keybinds } from '../core/keybinds.js';
import { S } from '../core/state.js';
import { U } from '../core/utils.js';
import { DRAFTS, MAPS, MAP_IDS, mapFor } from '../maps/index.js';
import { placesFor } from '../zombies/places/index.js';
import { GUNGAME } from '../match/gungame-rules.js';
import { Match } from '../match/match.js';
import { Progress } from '../match/progress.js';
import { Net } from '../net/net.js';
import { Player } from '../player/player.js';
import { UI } from '../ui/index.js';
import { cutCamera, setBackdrop, setBackdropMap, syncBackdrop } from './backdrop.js';
import { adminAvailable, wireAdmin } from './admin.js';
import { loadoutParts, openArmoury, syncArmoury, wireArmoury, wireLoadout } from './armoury.js';
import { dropInput, inMatch, releaseLock, requestLock, setLoadoutPicker, setPause } from './controls.js';
import { canFullscreen, setFullscreen, wireFullscreen } from './fullscreen.js';
import { openKeys, wireKeys } from './keys.js';
import { World } from '../world/index.js';
import { loadMap, mapLoading, serverWait } from './loading.js';
import { showLogin } from './login.js';
import { closePatchNotes, wirePatchNotes } from './patch-notes.js';
import { fetchPicture, loadingPicture, picture } from './pictures.js';
import { PRESETS, activeQuality, applyQuality } from './renderer.js';
import { closeServers, openServers, wireServers } from './servers.js';

const SCREENS = ['start', 'modes', 'servers', 'mp', 'zm', 'ar', 'gg', 'armoury'];
const BACKDROP = { start: 'home', modes: 'home', servers: 'home', mp: 'mp', zm: 'zm', ar: 'ar', gg: 'gg', armoury: 'gun' };
const PROFILE_MODE = { ffa: 'FFA', zm: 'ZM', ar: 'AR', gg: 'GG' };
const MODE_NAME = { ffa: 'Free-for-all', zm: 'Zombies', ar: 'Arena 1v1', gg: 'Gun game' };
const SKILL = { 0.75: 'Easy', 1: 'Normal', 1.3: 'Hard' };

let screen = 'start';
let play = 'sp';      // 'sp' | 'mp'
let armouryFrom = null, armouryGun = null;   // the class card's Customize: the screen Back returns to, the gun to show
let mode = Object.keys(PROFILE_MODE).find((m) => PROFILE_MODE[m] === Config.profile.mode) || 'ffa';

const online = () => Net.mode() === 'online';
const modeScreen = () => (mode === 'ffa' ? 'mp' : mode);
/** On a mode's last screen, the one with Deploy? */
const MODE_SCREENS = ['mp', 'zm', 'ar', 'gg'];
const onModeScreen = () => MODE_SCREENS.includes(screen);

// ---------------------------------------------------------------------------
// Navigation
// ---------------------------------------------------------------------------
/** Switch the menu screen. */
function go(name, sound = true) {
  if (screen === 'servers' && name !== 'servers') closeServers();
  if (name !== 'armoury') armouryFrom = null;
  screen = name;
  const lobby = U.$('lobby');
  Object.assign(lobby.dataset, { screen: name, play, mode });
  SCREENS.forEach((n) => { U.$(`scr-${n}`).hidden = n !== name; });
  lobby.toggleAttribute('data-live', S.game.lobby);
  U.$('btn-back').hidden = name === 'start' || S.game.lobby;
  U.$('btn-back-label').textContent = play === 'mp' && onModeScreen() ? 'Leave server' : 'Back';
  syncCopy();
  if (name === 'servers') openServers(mode);
  if (name === 'armoury') { openArmoury(armouryGun ?? undefined); armouryGun = null; }   // (before the backdrop too: it says which gun hangs there)
  if (onModeScreen()) setBackdropMap(chosenMap());   // (before the backdrop: it must not show another map first)
  setBackdrop(BACKDROP[name]);
  if (viewedClass) { viewedClass = null; showClasses(); }
  showRoom();
  if (sound) Sfx.play('ui');
}

/** Open the login screen; `then` runs once logged in. */
function askLogin(note, then = null) {
  showLogin(note, { onDone: () => { accountChanged(); then?.(); } });
}

/** Start screen: Singleplayer or Multiplayer (which needs an account). */
function pickPlay(which) {
  if (which === 'mp') {
    if (!online()) { UI.toast('This copy of the game has no server, so only singleplayer works.'); return; }
    if (!Net.username()) { Sfx.play('ui'); askLogin('', () => pickPlay('mp')); return; }
  } else Net.leave();
  play = which;
  go('modes');
}

/** Mode screen: singleplayer goes straight to the mode's screen, multiplayer to its servers. */
function pickMode(which) {
  mode = which;
  Config.profile.mode = PROFILE_MODE[which];
  Config.saveProfile();
  go(play === 'mp' ? 'servers' : modeScreen());
}

function back() {
  if (screen === 'armoury') go(armouryFrom || 'start');
  else if (screen === 'modes') go('start');
  else if (screen === 'servers') go('modes');
  else if (onModeScreen()) {
    if (play === 'mp') {
      const name = Net.server()?.name;
      go('servers');
      Net.leave();
      if (name) UI.toast(`Left ${name}`);
    } else go('modes');
  }
}

const joined = () => !!Net.server() && Net.status().state === 'online';

let gunsReady = false;
/** Into the match: at once when its map is ready, else behind the loading screen while the rest of it is done. */
async function deploy() {
  if (mapLoading()) return;
  if (S.game.lobby) { setRespawnLobby(false); return; }
  if (play === 'mp' && !joined()) { UI.toast('Still joining the server…'); return; }
  const map = chosenMap(), mood = playMood();
  // Gun game puts every gun in everyone's hands: have them all ready, once, so that a new one never stutters
  const guns = mode === 'gg' && !gunsReady ? [...GUNGAME.guns, GUNGAME.knife] : null;
  if (guns || !World.built(map, mood)) {
    requestLock();   // (only a click or a key may ask for the mouse, so not after the wait)
    const label = `${MODE_NAME[mode]} · ${play === 'mp' ? Net.server().name : 'Singleplayer'}`;
    // (the server may be lost on the way)
    if (!await loadMap({ map, mood, mode, label, guns }, () => onModeScreen() && chosenMap() === map && (play === 'sp' || joined()))) {
      releaseLock();
      if (UI.isOpen('boot')) UI.setScreen('menu');
      showRoom();
      return;
    }
    gunsReady ||= !!guns;
  }
  Match.start();
}

const deathView = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };   // where the death camera was

/** The class screen while dead in free-for-all. The match behind it pauses in singleplayer and goes on on a server, as in the pause menu. */
export function setRespawnLobby(open) {
  const G = S.game, P = S.player, camera = S.three.camera;
  if (open === G.lobby || (open && !(G.phase === 'playing' && G.mode === 'FFA' && P.dead))) return;
  dropInput();
  G.lobby = G.paused = open;
  if (open) {
    deathView.pos.copy(camera.position); deathView.quat.copy(camera.quaternion);
    releaseLock();
    cutCamera();
    go('mp', false);
    UI.setScreen('menu');
    return;
  }
  camera.position.copy(deathView.pos); camera.quaternion.copy(deathView.quat);
  syncBackdrop();
  UI.setScreen('hud');
  UI.overlay('death', P.respawnTimer > 0);   // (too early: the rest of the countdown)
  requestLock();
}

/** A match was left and the menu is back. */
export function afterMatch() {
  if (play === 'mp') {
    go(Net.username() ? 'servers' : 'start', false);
    Net.leave();
  } else go(modeScreen(), false);
  refreshRecords();
  syncProgress();   // (a level gained, or a login that ended, during the match)
}

const menuOpen = () => (S.game.phase === 'menu' || S.game.lobby) && !U.$('lobby').hidden;

function onMenuKey(e) {
  if (!menuOpen() || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!U.$('keys-help').hidden || !U.$('settings').hidden || !U.$('patch-notes').hidden) {
    if (e.code === 'Escape') { e.preventDefault(); U.$('keys-help').hidden = true; closePatchNotes(); if (!U.$('settings').hidden) setSettings(false); }
    return;
  }
  if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) {
    if (e.code === 'Escape') e.target.blur();
    return;
  }
  if (S.game.lobby) {
    // (stopped here: back in the match, the same Esc would open the pause menu)
    if (['Escape', 'Enter', 'NumpadEnter'].includes(e.code) || Keybinds.actionFor(Keybinds.codeOf(e)) === 'loadout') { e.preventDefault(); e.stopImmediatePropagation(); setRespawnLobby(false); }
    return;
  }
  if (e.code === 'Escape' || e.code === 'Backspace') {
    if (screen !== 'start') { e.preventDefault(); back(); }
    return;
  }
  const one = e.code === 'Digit1' || e.code === 'Numpad1', two = e.code === 'Digit2' || e.code === 'Numpad2', three = e.code === 'Digit3' || e.code === 'Numpad3', four = e.code === 'Digit4' || e.code === 'Numpad4';
  // preventDefault: the key must not also type into the field the next screen focuses (the login)
  if (screen === 'start' && (one || two || three)) { e.preventDefault(); if (three) go('armoury'); else pickPlay(one ? 'sp' : 'mp'); }
  else if (screen === 'modes' && (one || two || three || four)) { e.preventDefault(); pickMode(one ? 'ffa' : two ? 'zm' : three ? 'ar' : 'gg'); }
  else if (onModeScreen() && (e.code === 'Enter' || e.code === 'NumpadEnter')) { e.preventDefault(); deploy(); }
}

// ---------------------------------------------------------------------------
// Copy that depends on singleplayer / multiplayer and the server
// ---------------------------------------------------------------------------
const MODE_COPY = {
  sp: {
    eyebrow: 'Singleplayer',
    ffa: ['Against bots', 'Everyone for themselves, against bots, on the bridge, at the airport or in the Oriente station. First to 25 kills wins.'],
    zm: ['Solo', 'Hold out alone against the horde, round after round. Earn points, buy guns, perks and a better gun.'],
    ar: ['One bot', 'You against one bot in an office in Lisbon. The same random gun for both, a new one every round. First to 10.'],
    gg: ['Against bots', 'Two kills with a gun give you the next one, in a new order every match. First to get a kill with the knife at the end wins.']
  },
  mp: {
    eyebrow: 'Multiplayer',
    ffa: ['Online', 'Everyone for themselves with your friends. First to 25 kills wins; bots fill the empty slots.'],
    zm: ['Online co-op', 'Hold out together against the horde. Revive each other; the run ends when everyone is down.'],
    ar: ['Two players', 'You against one friend, no bots, in an office in Lisbon. The same random gun for both, a new one every round. First to 10.'],
    gg: ['Online', 'With your friends: two kills with a gun give the next one, and the knife is last. Bots fill the empty slots.']
  }
};

function syncCopy() {
  const c = MODE_COPY[play];
  U.$('modes-eyebrow').textContent = c.eyebrow;
  U.$('mode-mp-eyebrow').textContent = c.ffa[0]; U.$('mode-mp-desc').textContent = c.ffa[1];
  U.$('mode-zm-eyebrow').textContent = c.zm[0]; U.$('mode-zm-desc').textContent = c.zm[1];
  U.$('mode-ar-eyebrow').textContent = c.ar[0]; U.$('mode-ar-desc').textContent = c.ar[1];
  U.$('mode-gg-eyebrow').textContent = c.gg[0]; U.$('mode-gg-desc').textContent = c.gg[1];
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The map the deploy bar is about: the one being played (it must never change mid-match), the arena's own, the server's, or (singleplayer) the profile's. */
const chosenMap = () => (S.game.lobby ? World.mapId() : mode === 'ar' ? ARENA_MAP : play === 'mp' ? Net.server()?.map || null : ownMap());
/** The map the player picked last, or the mode's first when it isn't played there. */
const ownMap = () => (mode === 'zm' ? mapIn('zm', Config.profile.map) : Config.profile.map);
const playMood = () => (mode === 'zm' ? 'night' : 'day');

/**
 * What Main gets ready on the menu, a turn at a time: the map Deploy would start on (at night too, for zombies), the
 * player's own, the arena's and the others; `last`, once the textures are painted too, the nights.
 */
export function mapOrder() {
  const next = chosenMap() || ownMap(), days = [Config.profile.map, ARENA_MAP, ...Object.keys(MAPS)];
  return { first: [[next, 'day'], [next, playMood()], ...days.map((id) => [id, 'day'])], last: ZOMBIES_MAPS.map((id) => [id, 'night']) };
}

let cardMap, cardPicture = null, planned = false;   // what the map card shows, and whether its plan is drawn
/** The deploy bar's map card: plan (its picture until the map stands), name, description and credit of the chosen map. */
function syncMapCard() {
  if (!onModeScreen()) return;
  const id = chosenMap(), url = id && loadingPicture(id, playMood());
  setBackdropMap(id);
  if (url !== cardPicture) {
    cardPicture = url;
    U.$('map-preview').style.backgroundImage = url ? `url(${url})` : '';
    fetchPicture(url);   // (the loading screen's too)
  }
  if (id !== cardMap) { cardMap = id; planned = false; describeMap(id); }
  planned ||= UI.drawMapPreview(id);
}

function describeMap(id) {
  if (!id) { ['map-name', 'map-desc', 'map-credit'].forEach((el) => { U.$(el).textContent = ''; }); return; }   // (still joining)
  const map = mapFor(id);
  U.$('map-name').textContent = map.NAME;
  U.$('map-desc').textContent = map.DESC;
  U.$('map-credit').textContent = map.CREDIT || '';
  const brief = placesFor(id).brief;   // the zombies briefing's lines that depend on the map
  U.$('zm-bench').textContent = brief.bench;
  U.$('zm-climb').textContent = brief.climb;
}

/** The deploy bar's line: who you play with. */
function deployInfo() {
  const prof = Config.profile;
  if (S.game.lobby) {
    const left = Math.ceil(S.game.timeLeft), kills = S.player.kills;
    return `<b>Match in progress</b><span>${plural(kills, 'kill')} of ${S.game.scoreLimit} · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left</span>`;
  }
  if (play === 'sp') {
    return mode === 'zm' ? '<b>Singleplayer</b><span>Just you and the horde</span>'
      : mode === 'ar' ? `<b>Singleplayer</b><span>You against one bot · ${SKILL[prof.skill] || 'Normal'}</span>`
      : `<b>Singleplayer</b><span>${prof.players} players · ${SKILL[prof.skill] || 'Normal'} bots</span>`;
  }
  const info = Net.server(), st = Net.status().state;
  if (!info || st !== 'online') {
    const wait = serverWait();
    return `<b>${info ? U.esc(info.name) : 'Joining…'}</b><span>${U.esc(wait ? wait.text : st === 'reconnecting' ? 'Connection lost, reconnecting…' : 'Joining the server…')}</span>`;
  }
  const n = Net.count() + 1;
  if (info.mode === 'ar') return `<b>${U.esc(info.name)}</b><span>${n < ARENA_PLAYERS ? 'No opponent yet: deploy and wait in the office' : 'Your opponent is here'} · ID ${U.esc(info.id)}</span>`;
  const bots = info.mode === 'ffa' || info.mode === 'gg' ? ` · bots fill to ${info.players}` : '';
  return `<b>${U.esc(info.name)}</b><span>${plural(n, 'player')} on the server${bots} · ID ${U.esc(info.id)}</span>`;
}

/** Refresh everything that shows the server (Net calls this whenever it changes). */
export function showRoom() {
  const inServer = Net.inServer();
  U.$('btn-leave').textContent = inServer ? 'Leave server' : 'Leave match';
  U.$('btn-menu').textContent = inServer ? 'Leave server' : 'Main menu';
  if (S.game.phase !== 'menu' && !S.game.lobby) return;

  // Dropped off the server (it refused us, or the connection gave up): back to the list
  if (play === 'mp' && onModeScreen() && !inServer && !S.game.lobby) {
    const { state, detail } = Net.status();
    if (state === 'error') UI.toast(detail || 'Could not join that server.');
    go(Net.username() ? 'servers' : 'start', false);
    return;
  }
  const info = Net.server();
  const where = play === 'mp' ? (info ? info.name : 'Joining…') : 'Singleplayer';
  U.$('mp-eyebrow').textContent = `${where} · ${MODE_NAME.ffa}`;
  U.$('zm-eyebrow').textContent = `${where} · ${MODE_NAME.zm}`;
  U.$('ar-eyebrow').textContent = `${where} · ${MODE_NAME.ar}`;
  U.$('gg-eyebrow').textContent = `${where} · ${MODE_NAME.gg}`;
  U.$('deploy-info').innerHTML = deployInfo();
  syncMapCard();
  const wait = play === 'mp' && !joined() && !S.game.lobby;
  U.$('btn-play').disabled = wait;
  U.$('btn-play-label').textContent = wait ? 'Joining…' : 'Deploy';
}

/** The mode tiles and their pictures. */
const TILES = { ffa: ['mode-mp', 'tile-ffa'], zm: ['mode-zm', 'tile-zm'], ar: ['mode-ar', 'tile-ar'], gg: ['mode-gg', 'tile-gg'] };

// ---------------------------------------------------------------------------
// Account: callsign, log in / out, the guest card, records
// ---------------------------------------------------------------------------
/** Reflect who is logged in (or not) everywhere on the menu. */
function accountChanged() {
  const user = Net.username(), input = U.$('opt-name');
  if (user && Config.profile.name !== user) { Config.profile.name = user; Config.saveProfile(); }
  input.value = Config.profile.name;
  input.readOnly = !!user;
  input.title = user ? 'Your username is your callsign' : '';
  U.$('callsign-label').textContent = user ? 'Logged in' : 'Callsign';
  U.$('btn-login').hidden = !online() || !!user;
  U.$('btn-logout').hidden = !user;
  U.$('guest-card').hidden = !online() || !!user;
  const lock = U.$('mp-lock');
  lock.hidden = !!user;
  lock.textContent = online() ? 'Account needed' : 'Not available';
  U.$('play-mp').classList.toggle('locked', !user);
  refreshRecords();
  syncProgress();
  Progress.refresh();
}

/** Show the account's level everywhere on the menu, and the classes it opens. */
function syncProgress() {
  const user = !!Net.username(), prof = Config.profile;
  UI.progressCard(Progress.current(), user);
  UI.matchProgress(Progress.last(), Progress.current());
  // The saved class may be locked for this player (not while the account's level, or its admin flag, is still unknown)
  if (S.game.phase === 'menu' && (!user || (Progress.current() && Net.sessionChecked())) && !Progress.unlocked(prof.classId)) {
    Player.loadout(Config.loadoutById(Progress.classFor(prof.classId)));
  }
  if (screen === 'armoury') syncArmoury();
  if (S.game.phase === 'menu') setBackdrop(BACKDROP[screen]);   // (the class screen's operator: its gun, and the skin on it)
  if (viewedClass && Progress.unlocked(viewedClass)) viewedClass = null;
  showClasses();
}

/** The server refused our login (Net.onSessionExpired, or the check at startup). */
export function onSessionExpired() {
  accountChanged();
  if (S.game.phase !== 'menu' || play !== 'mp') return;   // a match carries on; afterMatch sends them to the start
  play = 'sp';
  go('start', false);
  askLogin('Your login has expired. Log in again.', () => pickPlay('mp'));
}

function logout() {
  Net.logout();
  if (play === 'mp') { play = 'sp'; go('start', false); }
  accountChanged();
  UI.toast('Logged out. Singleplayer still works without an account.');
}

/** Fetch the player's records and the leaderboards (keeps the old ones if the request fails). */
export function refreshRecords() {
  if (!Net.username()) { UI.records(null); return; }
  Net.records().then((r) => { if (r && Net.username()) UI.records(r); });
}

/** Show the menu after boot: the saved login counts at once, and is checked with the server in the background. */
export function startMenu() {
  Net.restore();
  accountChanged();
  UI.setScreen('menu');
  Object.values(TILES).forEach(([, art]) => fetchPicture(picture(art)));
  if (!online()) return;
  Net.wake().then(() => Net.resume()).then((r) => {
    if (r === 'expired') { UI.toast('Your login has expired. Log in again to play multiplayer.'); onSessionExpired(); } else accountChanged();
  });
}

// ---------------------------------------------------------------------------
// Settings (pause menu)
// ---------------------------------------------------------------------------
let syncQuality = null, syncInvert = null, syncFps = null, syncFull = null;

/** Wire a segmented control; returns a function that syncs the highlighted option. */
export function segmented(id, value, onPick) {
  const root = U.$(id);
  const sync = (v) => root.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === String(v)));
  root.querySelectorAll('button').forEach((b) => { b.onclick = () => { sync(b.dataset.v); onPick(b.dataset.v); Sfx.play('ui'); }; });
  sync(value);
  return sync;
}

/** The buttons of a map picker. */
export const mapButtons = (ids) => ids.map((id) => `<button data-v="${id}">${U.esc(mapFor(id).SHORT)}</button>`).join('');

/** Copy the current settings into the pause-menu controls. */
export function syncSettings() {
  const st = Config.settings;
  U.$('btn-admin').hidden = !adminAvailable();
  U.$('set-sens').value = st.sensitivity; U.$('out-sens').textContent = `${st.sensitivity.toFixed(2)}×`;
  U.$('set-fov').value = st.fov; U.$('out-fov').textContent = `${st.fov}°`;
  for (const [id, key] of Object.entries(VOLUMES)) {
    U.$('set-' + id).value = st[key]; U.$('out-' + id).textContent = percent(st[key]);
  }
  if (syncQuality) { syncQuality(st.quality); syncInvert(String(st.invertY)); syncFps(String(st.showFps)); syncFull(String(st.fullscreen)); }
  syncQualityNote();
}

/** Under the Graphics buttons: what Auto chose here, and when anti-aliasing will follow a change. */
function syncQualityNote() {
  const names = { HIGH: 'High', MEDIUM: 'Medium', LOW: 'Low' }, q = activeQuality();
  const parts = [];
  if (Config.settings.quality === 'AUTO') parts.push(`Auto chose ${names[q]} for this computer.`);
  if (PRESETS[q].aa !== S.three.renderer.getContextAttributes().antialias) parts.push('Anti-aliasing changes after a reload.');
  U.$('quality-note').textContent = parts.join(' ');
}

/** Top bar Music on/off button (Main starts and stops the theme from the setting). */
function wireMusicToggle() {
  const btn = U.$('btn-music');
  const sync = () => {
    btn.textContent = Config.settings.music ? 'Music on' : 'Music off';
    btn.setAttribute('aria-pressed', String(Config.settings.music));
  };
  btn.onclick = () => { Config.settings.music = !Config.settings.music; Config.saveSettings(); sync(); };
  sync();
}

const VOLUMES = { vol: 'volume', ambience: 'ambience', announcer: 'announcer' };
const percent = (v) => `${Math.round(v * 100)}%`;

function wireSettings() {
  const st = Config.settings;
  const slider = (id, out, apply, fmt) => U.$(id).addEventListener('input', (e) => {
    apply(parseFloat(e.target.value)); U.$(out).textContent = fmt(); Config.saveSettings();
  });
  slider('set-sens', 'out-sens', (v) => { st.sensitivity = v; }, () => `${st.sensitivity.toFixed(2)}×`);
  slider('set-fov', 'out-fov', (v) => { st.fov = v; }, () => `${st.fov}°`);
  for (const [id, key] of Object.entries(VOLUMES)) {
    slider('set-' + id, 'out-' + id, (v) => {
      st[key] = v;
      if (key === 'volume') Sfx.setVolume(v);
      if (key === 'ambience') Sfx.setAmbience(v);
      if (key !== 'ambience' && v === 0) Announcer.stop();
    }, () => percent(st[key]));
  }
  syncQuality = segmented('set-quality', st.quality, (v) => { st.quality = v; applyQuality(); Config.saveSettings(); syncQualityNote(); });
  syncInvert = segmented('set-invert', String(st.invertY), (v) => { st.invertY = v === 'true'; Config.saveSettings(); });
  syncFps = segmented('set-fps', String(st.showFps), (v) => { st.showFps = v === 'true'; Config.saveSettings(); });
  syncFull = segmented('set-full', String(st.fullscreen), (v) => setFullscreen(v === 'true'));
  U.$('field-full').hidden = U.$('full-note').hidden = !canFullscreen();
  wireFullscreen();
  syncSettings();
}

/**
 * The Settings panel, opened from the menu's top bar: the pause menu's fields are moved into it while
 * it is open (one set of controls, so the two never disagree), and back when it closes.
 */
function setSettings(open) {
  const fields = U.$('settings-fields');
  if (open) { U.$('settings-home').append(fields); syncSettings(); } else U.$('pause').querySelector('.panel > .stack').prepend(fields);
  U.$('settings').hidden = !open;
}

// ---------------------------------------------------------------------------
// Class screen and singleplayer match options
// ---------------------------------------------------------------------------
let viewedClass = null;   // a locked class being looked at on the class screen


const showClasses = () => UI.renderClasses(pickClass, { unlocked: Progress.unlocked, viewed: viewedClass, guest: online() && !Net.username(), parts: loadoutParts });

/** The class card's Customize link: the Armoury on that gun, and Back comes here again. */
function customize(gun) {
  armouryGun = gun;
  go('armoury', false);
  armouryFrom = 'mp';
}

function pickClass(c) {
  Sfx.play('ui');
  const locked = !Progress.unlocked(c.id);
  if (locked && inMatch() && !S.game.lobby) return;
  viewedClass = locked ? c.id : null;
  if (S.game.lobby) {
    if (!locked) Player.chooseLoadout(c);
    setBackdrop('mp');
  } else if (inMatch()) {
    // Like the classic shooters: a new class only comes with the next spawn
    Player.chooseLoadout(c);
    setLoadoutPicker(false);
    UI.banner(c.name, S.player.nextLoadout ? 'Equipped on your next spawn' : 'Your current class');
  } else if (!locked) { Config.profile.classId = c.id; Config.saveProfile(); setBackdrop('mp'); }
  showClasses();
}

function wireMatchOptions() {
  const prof = Config.profile, save = Config.saveProfile;
  // One map choice for every mode (the class screen's and the briefings' pickers stay in step)
  ['opt-map', 'opt-gg-map'].forEach((id) => { U.$(id).innerHTML = mapButtons([...MAP_IDS, ...DRAFTS]); });
  U.$('opt-zmap').innerHTML = mapButtons(ZOMBIES_MAPS);
  const syncs = [];
  const pickMap = (v) => { prof.map = v; save(); syncs.forEach((f) => f(v)); showRoom(); };
  const syncZm = segmented('opt-zmap', mapIn('zm', prof.map), pickMap);
  syncs.push(segmented('opt-map', prof.map, pickMap), segmented('opt-gg-map', prof.map, pickMap), (v) => syncZm(mapIn('zm', v)));
  // so are the number of players (the class screen's and gun game's) and the bots' skill (the arena's too)
  const counts = [];
  const pickPlayers = (v) => { prof.players = parseInt(v, 10); save(); counts.forEach((f) => f(v)); showRoom(); };
  counts.push(segmented('opt-players', prof.players, pickPlayers), segmented('opt-gg-players', prof.players, pickPlayers));
  const skills = [];
  const pickSkill = (v) => { prof.skill = parseFloat(v); save(); skills.forEach((f) => f(v)); showRoom(); };
  skills.push(segmented('opt-skill', prof.skill, pickSkill), segmented('opt-ar-skill', prof.skill, pickSkill), segmented('opt-gg-skill', prof.skill, pickSkill));
  const name = U.$('opt-name');
  name.value = prof.name;
  name.oninput = () => { if (name.readOnly) return; prof.name = (name.value.trim() || 'Player_01').slice(0, 16); save(); };
}

function wireButtons() {
  U.$('play-sp').onclick = () => pickPlay('sp');
  U.$('play-mp').onclick = () => pickPlay('mp');
  U.$('play-armoury').onclick = () => go('armoury');
  wireLoadout(U.$('class-detail'), { changed: () => { showClasses(); syncBackdrop(); }, open: customize });
  wireArmoury(() => askLogin(''));
  U.$('mode-mp').onclick = () => pickMode('ffa');
  U.$('mode-zm').onclick = () => pickMode('zm');
  U.$('mode-ar').onclick = () => pickMode('ar');
  U.$('mode-gg').onclick = () => pickMode('gg');
  U.$('btn-back').onclick = back;
  U.$('btn-login').onclick = () => askLogin('');
  U.$('guest-login').onclick = () => askLogin('');
  U.$('btn-logout').onclick = logout;
  wireKeys();
  wirePatchNotes();
  U.$('btn-keys').onclick = openKeys;
  U.$('btn-pause-keys').onclick = openKeys;
  U.$('btn-settings').onclick = () => setSettings(true);
  U.$('btn-settings-close').onclick = () => setSettings(false);
  U.$('btn-play').onclick = deploy;
  // Play again stays on the server; if the server was lost meanwhile, leave instead
  U.$('btn-again').onclick = () => (play === 'mp' && !Net.inServer() ? Match.leave() : Match.start());
  U.$('btn-menu').onclick = () => Match.leave();
  U.$('btn-resume').onclick = () => setPause(false);
  U.$('btn-loadout').onclick = () => setLoadoutPicker(true);
  U.$('btn-loadout-close').onclick = () => setLoadoutPicker(false);
  U.$('btn-leave').onclick = () => Match.leave();
  U.$('btn-kill').onclick = () => { setPause(false); Match.suicide(); };
  // the admin panel (admin accounts; the pause menu's Admin button shows for them)
  wireAdmin();
  addEventListener('keydown', onMenuKey);
}

/** Wire every menu control and put the pictures on the mode tiles. Call once after UI.init() and Net.init(), before placeMenuOperators. */
export function wireMenus() {
  wireMusicToggle();
  Progress.onChange(syncProgress);
  showClasses();
  wireMatchOptions();
  wireServers(() => go(modeScreen()), pickMode);
  wireButtons();
  wireSettings();
  Object.values(TILES).forEach(([tile, art]) => { if (picture(art)) U.$(tile).querySelector('.mt-art').style.backgroundImage = `url(${picture(art)})`; });
  // Every second: the deploy bar's wake-up count while a server is being joined
  setInterval(() => { if (onModeScreen()) showRoom(); }, 1000);
  go('start', false);
}
