/**
 * Main menu: three screens over the live map, the 3D backdrop behind them, and
 * the settings controls of the pause menu.
 *
 *   home  two mode tiles (Multiplayer, Zombies; their pictures come from
 *         menu-art.js), the squad (room) panel and the records
 *   mp    class screen: the class list and match options on the left, the
 *         class's weapons on the right, and in the middle an operator carrying
 *         the class's primary, standing on the deck
 *   zm    zombies briefing; a few zombies sway in the middle, in the dark
 * Both mode screens end in the deploy bar (map, squad line, Deploy). Keys: 1 / 2
 * pick a mode, Esc goes back, Enter deploys. Leaving a match comes back to the
 * screen of the mode just played.
 *
 * The camera glides from shot to shot: a slow orbit high over the map (home and
 * results), a framing of the operator (mp) or of the zombies (zm).
 *
 * The squad panel shows the multiplayer status from Net: online (through the
 * server) or local (tabs of this browser), depending on how the build was
 * configured (see net/server-url.js).
 */
import * as THREE from 'three';
import { Sfx } from '../audio/sfx.js';
import { Characters } from '../characters/characters.js';
import { Config } from '../core/config.js';
import { S } from '../core/state.js';
import { U } from '../core/utils.js';
import { Match } from '../match/match.js';
import { Net } from '../net/net.js';
import { Player } from '../player/player.js';
import { UI } from '../ui/index.js';
import { Zombies } from '../zombies/index.js';
import { adminAvailable, inMatch, setAdmin, setLoadoutPicker, setPause, syncAdmin } from './controls.js';
import { renderModeArt } from './menu-art.js';
import { applyQuality } from './renderer.js';

// ---------------------------------------------------------------------------
// Backdrop: idle operators, the class screen's operator, the zombies, the camera
// ---------------------------------------------------------------------------
let screen = 'home';                 // 'home' | 'mp' | 'zm'
const menuOperators = [];
let model = null, modelGun = '';     // the class screen's operator and the gun it carries
let lastMs = 0, camReady = false, camFov = 0, wantFov = 0;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), _pos = new THREE.Vector3(), _look = new THREE.Vector3();

/** The class screen's operator stands in the wreck lane; the camera faces it with the bus and the mushroom cloud behind. */
const MODEL_SPOT = { x: -7.2, z: 16.4, yaw: Math.PI - 0.62 };
/** The zombies screen: a loose group in front of the Bravo post, swaying where they stand (right of the briefing). */
const ZM_SPOT = { cam: [6.4, 1.5, 21.6], look: [10.9, 1.25, 14.7] };
const ZM_POSES = [[11.2, 17.4, 0], [12.8, 16.9, 1], [13.1, 14.6, 0], [14.6, 16.0, 0], [10.6, 15.2, 2], [15.6, 14.2, 0]];
const ZM_EXPOSURE = 0.55;

/** Three idle operators south of the bus, shown behind the home screen. */
export function placeMenuOperators(scene) {
  [['A', 'm4a1', -2.4, 12.6, 2.6], ['B', 'awp', 2.2, 12.2, -2.7], ['C', 'm249', 0.2, 13.6, 3.14]].forEach(([skin, w, x, z, yaw], i) => {
    const o = Characters.create(skin, w, i);
    o.position.set(x, 0, z); o.rotation.y = yaw;
    scene.add(o);
    Characters.animate(o.userData.rig, 0.016, { speed: 0, crouch: i === 2 ? 0.6 : 0, pitch: -0.1 });
    menuOperators.push(o);
  });
}

/** The class screen's operator, carrying `gunId` (rebuilt when the gun changes). */
function showModel(gunId) {
  if (model && modelGun === gunId) return;
  if (model) Characters.dispose(model);
  model = Characters.create('A', gunId, 0);
  modelGun = gunId;
  model.position.set(MODEL_SPOT.x, 0, MODEL_SPOT.z);
  model.rotation.y = MODEL_SPOT.yaw;
  S.three.scene.add(model);
}

/** Show what the current screen needs (nothing of it in a match). */
export function syncBackdrop() {
  const menu = S.game.phase === 'menu';
  menuOperators.forEach((o) => { o.visible = menu && screen === 'home'; });
  if (menu && screen === 'mp') showModel(Config.classById(Config.profile.classId).primary);
  if (model) model.visible = menu && screen === 'mp';
  if (!(menu && screen === 'zm') && !Zombies.active()) Zombies.showcase(null);
  if (inMatch()) {
    // Straight to the match's exposure and field of view (the menu's lens is narrower)
    const camera = S.three.camera;
    S.three.renderer.toneMappingExposure = 1;
    camera.fov = Config.settings.fov; camera.updateProjectionMatrix();
  }
}

/** Where the camera wants to be on the current screen at time t (seconds). */
function cameraTarget(t) {
  const menu = S.game.phase === 'menu';
  if (menu && screen === 'mp') {
    // In front of the operator, a little to its left, drifting slowly
    const s = Math.sin(t * 0.25);
    _pos.set(MODEL_SPOT.x - 0.6 + s * 0.2, 1.3 + Math.sin(t * 0.19) * 0.03, MODEL_SPOT.z + 4.8);
    _look.set(MODEL_SPOT.x - 0.1, 0.95, MODEL_SPOT.z - 0.4);
    wantFov = 38;
  } else if (menu && screen === 'zm') {
    _pos.set(ZM_SPOT.cam[0] + Math.sin(t * 0.2) * 0.3, ZM_SPOT.cam[1], ZM_SPOT.cam[2] + Math.sin(t * 0.2) * 0.3);
    _look.set(...ZM_SPOT.look);
    wantFov = 42;
  } else {
    // Slow orbit high above the map (home and results)
    const a = t * 0.11;
    _pos.set(Math.cos(a) * 31, 17 + Math.sin(a * 1.7) * 1.2, Math.sin(a) * 23);
    _look.set(0, 1.2, 0);
    wantFov = Config.settings.fov;
  }
}

/** Per frame on the menu and results screens: move the camera and animate the backdrop. */
export function menuCamera(ms) {
  const dt = Math.min(0.1, Math.max(0, (ms - lastMs) / 1000));
  lastMs = ms;
  const t = ms / 1000;
  const camera = S.three.camera, renderer = S.three.renderer;
  cameraTarget(t);
  if (!camReady) { camPos.copy(_pos); camLook.copy(_look); camFov = wantFov; camReady = true; }
  const k = 1 - Math.exp(-dt * 2.4);
  camPos.lerp(_pos, k); camLook.lerp(_look, k);
  camFov += (wantFov - camFov) * k;
  camera.position.copy(camPos);
  camera.lookAt(camLook);
  if (Math.abs(camera.fov - camFov) > 0.01) { camera.fov = camFov; camera.updateProjectionMatrix(); }

  const zm = S.game.phase === 'menu' && screen === 'zm';
  const exposure = zm ? ZM_EXPOSURE : 1;
  renderer.toneMappingExposure += (exposure - renderer.toneMappingExposure) * Math.min(1, dt * 2.5);

  menuOperators.forEach((o, i) => {
    if (!o.visible) return;
    const rig = o.userData.rig;
    rig.spine.rotation.x = Math.sin(t * 1.1 + i) * 0.03 - 0.06;
    rig.head.rotation.y = Math.sin(t * 0.5 + i * 2) * 0.4;
  });
  if (model && model.visible) {
    Characters.animate(model.userData.rig, dt, { speed: 0, pitch: -0.12 + Math.sin(t * 0.7) * 0.015 });
    model.userData.rig.head.rotation.y = Math.sin(t * 0.37) * 0.25;
    model.rotation.y = MODEL_SPOT.yaw + Math.sin(t * 0.21) * 0.06;
  }
  if (zm) {
    Zombies.showcase(ZM_POSES.map(([x, z, tier], i) => ({
      x, z, tier, speed: 0.15, phase: t * (1.3 + i * 0.17) + i * 1.7,
      yaw: Math.atan2(-(camPos.x - x), -(camPos.z - z)) + Math.sin(t * 0.3 + i) * 0.3
    })));
  }
}

// ---------------------------------------------------------------------------
// Screens
// ---------------------------------------------------------------------------
/** Switch the menu screen ('home' | 'mp' | 'zm'); the mode screens also set the match mode. */
function go(name, sound = true) {
  if (name !== 'home') {
    Config.profile.mode = name === 'zm' ? 'ZM' : 'FFA';
    Config.saveProfile();
  }
  screen = name;
  U.$('lobby').dataset.screen = name;
  ['home', 'mp', 'zm'].forEach((n) => { U.$(`scr-${n}`).hidden = n !== name; });
  U.$('btn-back').hidden = name === 'home';
  showRoom();
  syncBackdrop();
  if (sound) Sfx.play('ui');
}

const menuOpen = () => S.game.phase === 'menu' && !U.$('lobby').hidden;

function onMenuKey(e) {
  if (!menuOpen() || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!U.$('keys-help').hidden) {
    if (e.code === 'Escape') { e.preventDefault(); U.$('keys-help').hidden = true; }
    return;
  }
  if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) {
    if (e.code === 'Escape') e.target.blur();
    return;
  }
  if (screen === 'home') {
    if (e.code === 'Digit1') go('mp');
    else if (e.code === 'Digit2') go('zm');
  } else if (e.code === 'Escape' || e.code === 'Backspace') {
    e.preventDefault(); go('home');
  } else if (e.code === 'Enter' || e.code === 'NumpadEnter') {
    e.preventDefault(); Match.start();
  }
}

/** Put the rendered pictures on the mode tiles (plain tiles if the GPU couldn't read them back). */
function paintTiles() {
  const art = renderModeArt();
  [['mode-mp', art.mp], ['mode-zm', art.zm]].forEach(([id, url]) => {
    if (url) U.$(id).querySelector('.mt-art').style.backgroundImage = `url(${url})`;
  });
}

// ---------------------------------------------------------------------------
// Settings (pause menu)
// ---------------------------------------------------------------------------
let syncQuality = null;

/** Wire a segmented control; returns a function that syncs the highlighted option. */
function segmented(id, value, onPick) {
  const root = U.$(id);
  const sync = (v) => root.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === String(v)));
  root.querySelectorAll('button').forEach((b) => { b.onclick = () => { sync(b.dataset.v); onPick(b.dataset.v); Sfx.play('ui'); }; });
  sync(value);
  return sync;
}

/** Copy the current settings into the pause-menu controls. */
export function syncSettings() {
  const st = Config.settings;
  U.$('btn-admin').hidden = !adminAvailable();
  U.$('set-sens').value = st.sensitivity; U.$('out-sens').textContent = `${st.sensitivity.toFixed(2)}×`;
  U.$('set-fov').value = st.fov; U.$('out-fov').textContent = `${st.fov}°`;
  U.$('set-vol').value = st.volume; U.$('out-vol').textContent = `${Math.round(st.volume * 100)}%`;
  if (syncQuality) syncQuality(st.quality);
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

function wireSettings() {
  const st = Config.settings;
  const slider = (id, out, apply, fmt) => U.$(id).addEventListener('input', (e) => {
    apply(parseFloat(e.target.value)); U.$(out).textContent = fmt(); Config.saveSettings();
  });
  slider('set-sens', 'out-sens', (v) => { st.sensitivity = v; }, () => `${st.sensitivity.toFixed(2)}×`);
  slider('set-fov', 'out-fov', (v) => { st.fov = v; }, () => `${st.fov}°`);
  slider('set-vol', 'out-vol', (v) => { st.volume = v; Sfx.setVolume(v); }, () => `${Math.round(st.volume * 100)}%`);
  syncQuality = segmented('set-quality', st.quality, (v) => { st.quality = v; applyQuality(); Config.saveSettings(); });
  syncSettings();
}

// ---------------------------------------------------------------------------
// Class screen and match options
// ---------------------------------------------------------------------------
function wireLoadout() {
  const prof = Config.profile;
  const pickClass = (c) => {
    Sfx.play('ui');
    if (inMatch()) {
      // Like the classic shooters: a new class only comes with the next spawn
      Player.chooseClass(c.id);
      setLoadoutPicker(false);
      UI.banner(c.name, S.player.nextClass ? 'Equipped on your next spawn' : 'Your current class');
    } else { prof.classId = c.id; Config.saveProfile(); syncBackdrop(); }
    UI.renderClasses(pickClass);
  };
  UI.renderClasses(pickClass);
}

function wireMatchOptions() {
  const prof = Config.profile, save = Config.saveProfile;
  segmented('opt-players', prof.players, (v) => { prof.players = parseInt(v, 10); save(); });
  segmented('opt-skill', prof.skill, (v) => { prof.skill = parseFloat(v); save(); });
  const name = U.$('opt-name');
  name.value = prof.name;
  name.oninput = () => { prof.name = (name.value.trim() || 'Airbus_01').slice(0, 16); save(); };
}

function wireButtons() {
  U.$('mode-mp').onclick = () => go('mp');
  U.$('mode-zm').onclick = () => go('zm');
  U.$('btn-back').onclick = () => go('home');
  U.$('btn-keys').onclick = () => { U.$('keys-help').hidden = false; };
  U.$('btn-keys-close').onclick = () => { U.$('keys-help').hidden = true; };
  U.$('btn-play').onclick = () => Match.start();
  U.$('btn-again').onclick = () => Match.start();
  U.$('btn-menu').onclick = () => Match.leave();
  U.$('btn-resume').onclick = () => setPause(false);
  U.$('btn-loadout').onclick = () => setLoadoutPicker(true);
  U.$('btn-loadout-close').onclick = () => setLoadoutPicker(false);
  U.$('btn-leave').onclick = () => Match.leave();
  // Admin panel (testing): the pause menu's Admin button appears once the code was typed
  U.$('btn-admin').onclick = () => setAdmin(true);
  U.$('btn-admin-close').onclick = () => setAdmin(false);
  document.querySelectorAll('#admin [data-adm]').forEach((b) => {
    b.onclick = () => {
      const on = !S.player[b.dataset.adm];
      if (b.dataset.adm === 'god') Player.setGod(on); else Player.setNoclip(on);
      Sfx.play('ui');
      syncAdmin();
    };
  });
  addEventListener('keydown', onMenuKey);
}

// ---------------------------------------------------------------------------
// Squad (room) panel
// ---------------------------------------------------------------------------
const plural = (n, word) => `${n} other ${word}${n === 1 ? '' : 's'}`;

/** Text for the room status line, from Net's state. */
function roomStatusText() {
  const code = Net.code(), { state, detail } = Net.status(), online = Net.mode() === 'online';
  if (state === 'error') return detail || 'Could not join the room.';
  if (!code) return 'Not in a room. Bots fill the empty slots.';
  if (state === 'connecting') return `Connecting to the server… A sleeping server can take up to a minute to wake up.`;
  if (state === 'reconnecting') return `Connection lost, reconnecting to room ${code}… ${detail}`;
  if (Net.count() === 0) {
    return online
      ? `In room ${code}. Waiting for others: share the code with your team.`
      : `In room ${code}. Open this page in another tab and join with this code.`;
  }
  return online
    ? `In room ${code} with ${plural(Net.count(), 'player')}. Share the code with your team.`
    : `In room ${code} with ${plural(Net.count(), 'tab')}. Open this page in another tab and join with this code.`;
}

/** The deploy bar's one-line squad summary. */
function squadLine() {
  const code = Net.code(), n = Net.count() + 1;
  if (!code) return screen === 'zm' ? '<b>Solo</b><span>Host or join a squad on the main screen to play together</span>'
    : '<b>Solo</b><span>Bots fill the empty slots</span>';
  const st = Net.status().state;
  const who = st === 'connecting' || st === 'reconnecting' ? 'Connecting…' : `${n} player${n === 1 ? '' : 's'} in the room`;
  return `<b>Squad ${U.esc(code)}</b><span>${who}</span>`;
}

/** Refresh the squad panel and the deploy bar's line (called by Net whenever the room changes). */
export function showRoom() {
  const code = Net.code();
  U.$('room-leave').hidden = !code;
  U.$('room-status').textContent = roomStatusText();
  U.$('squad-mini').innerHTML = squadLine();
  if (code) U.$('room-code').value = code;
}

function wireRooms() {
  U.$('room-mode').textContent = Net.mode() === 'online' ? 'Online: anyone with the code' : 'Tabs of this browser';
  U.$('room-host').onclick = () => { const c = Net.host(); UI.toast(`Hosting room ${c}`); };
  U.$('room-join').onclick = () => {
    const c = Net.join(U.$('room-code').value);
    if (!c) { UI.toast('Enter a 4-character room code'); return; }
    UI.toast(`Joining room ${c}`);
  };
  U.$('room-leave').onclick = () => { Net.leave(); UI.toast('Left the room'); };
  showRoom();
}

// ---------------------------------------------------------------------------
// Records (online, logged in)
// ---------------------------------------------------------------------------
/** Fetch the player's records and the leaderboards for the lobby (keeps the old ones if the request fails). */
export function refreshRecords() {
  if (!Net.username()) { UI.records(null); return; }
  Net.records().then((r) => { if (r && Net.username()) UI.records(r); });
}

/** Wire every menu control and paint the mode tiles. Call once after UI.init() and Net.init(), before placeMenuOperators. */
export function wireMenus() {
  paintTiles();
  wireMusicToggle();
  wireLoadout();
  wireMatchOptions();
  wireButtons();
  wireSettings();
  wireRooms();
  go('home', false);
}
