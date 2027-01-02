/**
 * Main menu: the screens over the live map, and the settings controls (in the
 * pause menu, and in the Settings panel the top bar opens, which borrows them).
 *
 *   start    the play screen: the modes as tiles (pictures from pictures.js), singleplayer's or multiplayer's, and multiplayer's records
 *   servers  multiplayer only: the open servers of that mode, or open one (servers.js)
 *   mp       free-for-all, the loadout screen (loadouts.js)
 *   zm       zombies briefing
 *   ar       arena 1v1 briefing; always in the office
 *   gg       gun game briefing
 *   edit     one part of the loadout picked (loadout-edit.js), from its card on the loadout screen, also while dead
 *   armoury  the guns and their skins (armoury.js), from its tab or a gun's Skin card on 'edit'
 * The tabs in the top bar (Singleplayer, Multiplayer, Armoury) lead to the play screen and the Armoury from anywhere. On a server the
 * Singleplayer tab is off, so that only "Leave server" leaves one.
 * The loadout screen and the briefings end in the match bar: the map, slots and bots to
 * pick in singleplayer, else the map and who is there, and Deploy. No screen waits for a map; Deploy does, behind the loading screen, when it isn't ready yet.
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
 * While dead in free-for-all a key (the `loadout` action) opens the loadout screen again, over the same
 * match (S.game.lobby): Match holds the respawn, and Deploy spawns with the loadout and attachments picked.
 *
 * Keys: Q / E step through the tabs (past Multiplayer without an account); on the play screen the arrows or 1 to 4 and Enter
 * pick a mode; Esc / Backspace go back (or close the Settings, Controls or Patch notes panel), Enter deploys. The 3D backdrop
 * behind each screen, and the name over the operator, are in backdrop.js.
 *
 * API
 *   wireMenus()        once after UI.init() and Net.init(), before placeMenuOperators
 *   startMenu()        show the menu (after boot): restores the saved login, checks it in the background
 *   showRoom()         Net's onRoomChange: the server, its players or the connection changed
 *   afterMatch()       a match was left (Main.onMatchEnd, back on the menu)
 *   onSessionExpired() the server refused our login
 *   setRespawnLobby(open)  dead in free-for-all: the loadout screen over the running match, and back into it (Deploy, Esc)
 *   mapOrder()         { first, last }: the maps ([id, mood]) Main gets ready on the menu, the likeliest to be played first
 *   refreshRecords(), syncSettings(), segmented(id, value, onPick), mapButtons(ids, mood), mapBackground(id, mood)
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
import { Net } from '../net/net.js';
import { UI } from '../ui/index.js';
import { cutCamera, setBackdrop, setBackdropMap, syncBackdrop } from './backdrop.js';
import { adminAvailable, wireAdmin } from './admin.js';
import { openArmoury, syncArmoury, wireArmoury } from './armoury.js';
import { dropInput, releaseLock, requestLock, setLoadoutPicker, setPause } from './controls.js';
import { canFullscreen, setFullscreen, wireFullscreen } from './fullscreen.js';
import { openKeys, wireKeys } from './keys.js';
import { World } from '../world/index.js';
import { closePart, openEdit, wireLoadoutEdit } from './loadout-edit.js';
import { showLoadouts, wireLoadouts } from './loadouts.js';
import { loadMap, mapLoading, serverWait } from './loading.js';
import { showLogin } from './login.js';
import { wirePatchNotes } from './patch-notes.js';
import { fetchPicture, loadingPicture, picture } from './pictures.js';
import { PRESETS, activeQuality, applyQuality } from './renderer.js';
import { closeServers, openServers, wireServers } from './servers.js';

const SCREENS = ['start', 'servers', 'mp', 'zm', 'ar', 'gg', 'edit', 'armoury'];
const BACKDROP = { start: 'home', servers: 'home', mp: 'mp', zm: 'zm', ar: 'ar', gg: 'gg', armoury: 'gun' };   // (edit: loadout-edit.js picks)
const PROFILE_MODE = { ffa: 'FFA', zm: 'ZM', ar: 'AR', gg: 'GG' };
const MODE_NAME = { ffa: 'Free-for-all', zm: 'Zombies', ar: 'Arena 1v1', gg: 'Gun game' };
const SKILL = { 0.75: 'Easy', 1: 'Normal', 1.3: 'Hard' };

let screen = 'start';
let play = 'sp';      // 'sp' | 'mp'
let armouryFrom = null, armouryGun = null;   // the screen the Armoury's Back returns to, and the gun to show (from a loadout's gun)
let mode = Object.keys(PROFILE_MODE).find((m) => PROFILE_MODE[m] === Config.profile.mode) || 'ffa';

const online = () => Net.mode() === 'online';
const modeScreen = () => (mode === 'ffa' ? 'mp' : mode);
/** On a mode's last screen, the one with Deploy? */
const MODE_SCREENS = ['mp', 'zm', 'ar', 'gg'];
const onModeScreen = () => MODE_SCREENS.includes(screen);

// ---------------------------------------------------------------------------
// Navigation
// ---------------------------------------------------------------------------
/** Switch the menu screen; edit: which part of the loadout 'edit' opens on (openEdit). */
function go(name, sound = true, edit = {}) {
  if (screen === 'servers' && name !== 'servers') closeServers();
  if (name !== 'armoury') armouryFrom = null;
  screen = name;
  const lobby = U.$('lobby');
  Object.assign(lobby.dataset, { screen: name, play, mode });
  SCREENS.forEach((n) => { U.$(`scr-${n}`).hidden = n !== name; });
  lobby.toggleAttribute('data-live', S.game.lobby);
  U.$('btn-back').hidden = name === 'start' || (S.game.lobby && name !== 'edit');
  U.$('btn-back-label').textContent = play === 'mp' && onModeScreen() ? 'Leave server' : 'Back';
  syncCopy();
  syncTabs();
  if (name === 'start') selectTile(mode);
  if (name === 'servers') openServers(mode);
  if (name === 'armoury') { openArmoury(armouryGun ?? undefined); armouryGun = null; }   // (before the backdrop too: it says which gun hangs there)
  if (name === 'edit') openEdit(edit);
  if (name === 'mp') showLoadouts();   // (the Armoury or a match may have changed what is on the guns)
  if (onModeScreen()) setBackdropMap(chosenMap());   // (before the backdrop: it must not show another map first)
  if (name !== 'edit') setBackdrop(BACKDROP[name]);   // ('edit' picks its own: a gun or the operator)
  if (!onModeScreen()) U.$('map-credit').textContent = SCENERY_CREDIT;
  showRoom();
  if (sound) Sfx.play('ui');
}

/** The tab we are in. */
const tabNow = () => (screen === 'armoury' ? 'armoury' : play);

function syncTabs() {
  for (const t of ['sp', 'mp', 'armoury']) {
    if (t === tabNow()) U.$(`play-${t}`).setAttribute('aria-current', 'page'); else U.$(`play-${t}`).removeAttribute('aria-current');
  }
  const held = play === 'mp' && Net.inServer(), sp = U.$('play-sp');
  sp.disabled = held;
  sp.title = held ? 'Leave the server first' : '';
}

/** Q / E: the next tab that way that opens without asking for anything (not Multiplayer without an account, nor Singleplayer on a server). */
function stepTab(by) {
  const open = { sp: !U.$('play-sp').disabled, mp: online() && !!Net.username(), armoury: true }, tabs = Object.keys(open);
  for (let i = tabs.indexOf(tabNow()) + by; tabs[i]; i += by) if (open[tabs[i]]) { pickTab(tabs[i]); return; }
}

function pickTab(tab) {
  if (tab !== 'armoury') { pickPlay(tab); return; }
  if (screen === 'armoury') return;
  const from = screen;
  Sfx.play('ui');
  setTimeout(() => {   // (the click first: building the gun that hangs there holds the page, and a sound only leaves once it is free)
    if (screen !== from) return;
    go('armoury', false);
    armouryFrom = from;
  });
}

/** The play screen's tiles: one is always picked out; the mouse, the focus and the arrows move it, Enter plays it. */
let tile = null;
function selectTile(m) {
  tile = m;
  Object.entries(TILES).forEach(([id, [el]]) => U.$(el).classList.toggle('sel', id === m));
}

/** The arrows: free-for-all lies over the row of the other three. */
function moveTile(code) {
  const all = Object.keys(TILES), at = all.indexOf(tile);
  const to = code === 'ArrowRight' ? at + 1 : code === 'ArrowLeft' ? at - 1 : code === 'ArrowUp' ? 0 : Math.max(at, 1);
  if (!all[to]) return;
  selectTile(all[to]);
  if (document.activeElement?.matches('.mode-tile')) U.$(TILES[all[to]][0]).focus();   // (Tab was used: its frame comes along)
  if (to !== at) Sfx.play('ui');
}

/** Open the login screen; `then` runs once logged in. */
function askLogin(note, then = null) {
  showLogin(note, { onDone: () => { accountChanged(); then?.(); } });
}

/** Singleplayer's or Multiplayer's play screen (the second needs an account); from the Armoury on a server, back to its mode's screen. */
function pickPlay(which) {
  if (which === 'mp') {
    if (!online()) { UI.toast('This copy of the game has no server, so only singleplayer works.'); return; }
    if (!Net.username()) { Sfx.play('ui'); askLogin('', () => pickPlay('mp')); return; }
    if (play === 'mp' && Net.inServer()) { if (!onModeScreen()) go(modeScreen()); return; }
  }
  play = which;
  go('start');
  if (which === 'sp') Net.leave();
}

/** A mode: singleplayer goes straight to the mode's screen, multiplayer to its servers. */
function pickMode(which) {
  mode = which;
  Config.profile.mode = PROFILE_MODE[which];
  Config.saveProfile();
  go(play === 'mp' ? 'servers' : modeScreen());
}

function back() {
  if (screen === 'edit') { if (closePart()) Sfx.play('ui'); else go('mp'); }
  else if (screen === 'armoury') go(armouryFrom || 'start', true, { keep: true });
  else if (screen === 'servers') go('start');
  else if (onModeScreen()) {
    if (play === 'mp') {
      const name = Net.server()?.name;
      go('servers');
      Net.leave();
      if (name) UI.toast(`Left ${name}`);
    } else go('start');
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

/** The loadout screen while dead in free-for-all. The match behind it pauses in singleplayer and goes on on a server, as in the pause menu. */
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
}

const TAB_KEYS = ['KeyQ', 'KeyE'];
const PANELS = ['keys-help', 'settings', 'patch-notes'];   // (over the menu, each with its Back)
const menuOpen = () => (S.game.phase === 'menu' || S.game.lobby) && !U.$('lobby').hidden;

/** The keyboard is on a button of the loadout screen: Enter presses it, and doesn't deploy. */
const onCard = () => !!document.activeElement?.matches('#scr-mp button:focus-visible');

/** The results: Enter plays again, Esc or Backspace leaves (a button the keyboard is on is pressed as usual). */
function onResultsKey(e) {
  const enter = e.code === 'Enter' || e.code === 'NumpadEnter';
  if (e.repeat || (!enter && !Keybinds.isBack(e)) || (enter && document.activeElement?.matches('#results button:focus-visible'))) return;
  e.preventDefault();
  U.$(enter ? 'btn-again' : 'btn-menu').click();
}

function onMenuKey(e) {
  if (S.game.phase === 'results') { onResultsKey(e); return; }
  if (!menuOpen() || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const isBack = Keybinds.isBack(e), enter = e.code === 'Enter' || e.code === 'NumpadEnter';
  const panel = PANELS.map((id) => U.$(id)).find((p) => !p.hidden);
  if (panel) { if (isBack) { e.preventDefault(); panel.querySelector('.panel-back').click(); } return; }
  if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) {
    if (e.code === 'Escape') e.target.blur();
    return;
  }
  if (S.game.lobby) {
    if (screen === 'edit') { if (isBack) { e.preventDefault(); e.stopImmediatePropagation(); back(); } return; }
    // (stopped here: back in the match, the same Esc would open the pause menu)
    if (enter ? onCard() : !isBack && Keybinds.actionFor(Keybinds.codeOf(e)) !== 'loadout') return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (enter) U.$('btn-play').click(); else setRespawnLobby(false);
    return;
  }
  if (isBack) {
    if (screen !== 'start') { e.preventDefault(); back(); }
    return;
  }
  // preventDefault: the key must not also type into the field the next screen focuses (the login)
  if (e.code === TAB_KEYS[0] || e.code === TAB_KEYS[1]) { e.preventDefault(); stepTab(e.code === TAB_KEYS[0] ? -1 : 1); return; }
  if (screen === 'start') {
    const digit = Object.keys(TILES)[['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code.replace('Numpad', 'Digit'))];
    if (digit) { e.preventDefault(); pickMode(digit); }
    else if (e.code.startsWith('Arrow')) { e.preventDefault(); moveTile(e.code); }
    else if (enter && !document.activeElement?.matches('button:focus-visible:not(.mode-tile)')) { e.preventDefault(); pickMode(tile); }
  }
  else if (onModeScreen() && enter && !onCard()) { e.preventDefault(); U.$('btn-play').click(); }   // (a click: it may go into full screen)
}

// ---------------------------------------------------------------------------
// Copy that depends on singleplayer / multiplayer and the server
// ---------------------------------------------------------------------------
const MODE_COPY = {
  sp: {
    ffa: 'Everyone for themselves, against bots, on the bridge, at the airport or in the Oriente station. First to 25 kills wins.',
    zm: 'Solo', ar: 'One bot', gg: 'Against bots'
  },
  mp: {
    ffa: 'Everyone for themselves with your friends. First to 25 kills wins; bots fill the empty slots.',
    zm: 'Online co-op', ar: 'Two players', gg: 'Online'
  }
};

function syncCopy() {
  Object.entries(MODE_COPY[play]).forEach(([m, text]) => { U.$(`${TILES[m][0]}-desc`).textContent = text; });
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The map the match bar is about: the one being played (it must never change mid-match), the arena's own, the server's, or (singleplayer) the profile's. */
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

/** What the tiles and thumbnails show is drawn from it, whatever the screen. */
const SCENERY_CREDIT = 'Scenery from map data © OpenStreetMap contributors';

let cardMap, cardPicture = null, picker = '', syncPicker = null;   // what the map card and the map buttons show
/** The match bar's maps: the buttons (singleplayer), the card (the map is settled), and the backdrop behind them. */
function syncMapCard() {
  if (!onModeScreen()) return;
  const id = chosenMap(), mood = playMood(), url = id && loadingPicture(id, mood);
  setBackdropMap(id);
  if (url !== cardPicture) {
    cardPicture = url;
    U.$('map-card').style.backgroundImage = url ? `url(${url})` : '';
    fetchPicture(url);   // (the loading screen's too)
  }
  if (id !== cardMap) { cardMap = id; describeMap(id); }
  U.$('map-credit').textContent = (id && mapFor(id).CREDIT) || '';
  if (play === 'sp' && mode !== 'ar' && !S.game.lobby) syncMapButtons(id, mood);
}

/** One button a map of the mode, with its picture by day or, for zombies, by night. */
function syncMapButtons(id, mood) {
  if (picker !== mood) {
    picker = mood;
    U.$('opt-map').innerHTML = mapButtons(mode === 'zm' ? ZOMBIES_MAPS : [...MAP_IDS, ...DRAFTS], mood);
    syncPicker = segmented('opt-map', id, (v) => { Config.profile.map = v; Config.saveProfile(); showRoom(); });
  }
  syncPicker(id);
}

function describeMap(id) {
  U.$('map-name').textContent = id ? mapFor(id).SHORT : '';   // (none: still joining)
  if (!id) return;
  const brief = placesFor(id).brief;   // the zombies briefing's lines that depend on the map
  U.$('zm-bench').textContent = brief.bench;
  U.$('zm-climb').textContent = brief.climb;
}

/** The match bar's line: who you play with. */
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
  U.$('btn-menu-label').textContent = inServer ? 'Leave server' : 'Main menu';
  if (S.game.phase !== 'menu' && !S.game.lobby) return;
  syncTabs();

  // Dropped off the server (it refused us, or the connection gave up): back to the list
  if (play === 'mp' && onModeScreen() && !inServer && !S.game.lobby) {
    const { state, detail } = Net.status();
    if (state === 'error') UI.toast(detail || 'Could not join that server.');
    go(Net.username() ? 'servers' : 'start', false);
    return;
  }
  U.$('opt-skill-label').textContent = mode === 'ar' ? 'Bot' : 'Bots';
  U.$('deploy-info').innerHTML = deployInfo();
  syncMapCard();
  const wait = play === 'mp' && !joined() && !S.game.lobby;
  U.$('btn-play').disabled = wait;
  U.$('btn-play-label').textContent = wait ? 'Joining…' : 'Deploy';
}

/** The mode tiles and their pictures. */
const TILES = { ffa: ['mode-mp', 'tile-ffa'], zm: ['mode-zm', 'tile-zm'], ar: ['mode-ar', 'tile-ar'], gg: ['mode-gg', 'tile-gg'] };

// ---------------------------------------------------------------------------
// Account: your name, log in / out, records
// ---------------------------------------------------------------------------
/** Reflect who is logged in (or not) everywhere on the menu. */
function accountChanged() {
  const user = Net.username(), input = U.$('opt-name');
  if (user && Config.profile.name !== user) { Config.profile.name = user; Config.saveProfile(); }
  input.value = Config.profile.name;
  input.readOnly = !!user;
  input.title = user ? 'Your username is the name others see' : 'Your name: click to change it';
  showName();
  U.$('btn-login').hidden = !online() || !!user;
  U.$('btn-logout').hidden = !user;
  const lock = U.$('mp-lock');
  lock.hidden = !!user;
  lock.title = online() ? 'Needs an account' : 'Not available';
  refreshRecords();
  syncGuns();
}

/** Your name in the top bar (its box is as wide as the name) and over the operator (backdrop.js moves it). */
function showName() {
  const input = U.$('opt-name');
  input.parentElement.dataset.name = input.value;
  U.$('nameplate').textContent = input.value.trim() || Config.profile.name;
}

/** Another account (or none): what is on the guns and the loadouts are its own, so draw again whatever shows them. */
function syncGuns() {
  if (screen === 'armoury') syncArmoury();
  if (screen === 'edit') openEdit({ keep: true });
  else if (S.game.phase === 'menu') setBackdrop(BACKDROP[screen]);   // (the loadout screen's operator: its gun, and the skin on it)
  showLoadouts();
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

/** The buttons of a map picker: each map's name over its picture, by day or by night. */
export const mapButtons = (ids, mood) => ids.map((id) =>
  `<button class="mb-map" data-v="${id}" title="${U.esc(mapFor(id).DESC)}" style="${mapBackground(id, mood)}"><strong>${U.esc(mapFor(id).SHORT)}</strong></button>`).join('');

/** A map's picture, as the background of an element (nothing for a map without one). */
export const mapBackground = (id, mood) => { const url = loadingPicture(id, mood); return url ? `background-image:url(${url})` : ''; };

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
  btn.onclick = () => { Config.settings.music = !Config.settings.music; Config.saveSettings(); sync(); Sfx.play('ui'); };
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
  Sfx.play('ui');
}

// ---------------------------------------------------------------------------
// Singleplayer match options
// ---------------------------------------------------------------------------
/** The skin of a loadout's gun: the Armoury on that gun, and Back returns to it. */
function customize(gun) {
  armouryGun = gun;
  go('armoury', false);
  armouryFrom = 'edit';
}

function wireMatchOptions() {
  const prof = Config.profile, save = Config.saveProfile;
  // (the maps: syncMapButtons, as they depend on the mode)
  segmented('opt-players', prof.players, (v) => { prof.players = parseInt(v, 10); save(); showRoom(); });
  segmented('opt-skill', prof.skill, (v) => { prof.skill = parseFloat(v); save(); showRoom(); });
  const name = U.$('opt-name');
  name.value = prof.name;
  showName();
  name.oninput = () => { if (name.readOnly) return; prof.name = (name.value.trim() || 'Player_01').slice(0, 16); save(); showName(); };
}

function wireButtons() {
  ['sp', 'mp', 'armoury'].forEach((t) => { U.$(`play-${t}`).onclick = () => pickTab(t); });
  U.$('tab-prev').textContent = Keybinds.label(TAB_KEYS[0]);
  U.$('tab-next').textContent = Keybinds.label(TAB_KEYS[1]);
  wireLoadouts((slot) => go('edit', false, { slot }));
  wireLoadoutEdit({ customize });
  wireArmoury();
  Object.entries(TILES).forEach(([m, [el]]) => {
    U.$(el).onclick = () => pickMode(m);
    U.$(el).onpointerenter = U.$(el).onfocus = () => selectTile(m);
  });
  U.$('btn-back').onclick = back;
  U.$('btn-login').onclick = () => askLogin('');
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
  wireMatchOptions();
  wireServers(() => go(modeScreen()), pickMode);
  wireButtons();
  wireSettings();
  // (fetched now: a background on a screen that doesn't show yet isn't loaded)
  Object.values(TILES).forEach(([el, art]) => { const url = picture(art); if (url) { fetchPicture(url); U.$(el).querySelector('.mt-art').style.backgroundImage = `url(${url})`; } });
  // Every second: the match bar's wake-up count while a server is being joined
  setInterval(() => { if (onModeScreen()) showRoom(); }, 1000);
  go('start', false);
}
