/**
 * Main menu and settings wiring, plus the menu backdrop (orbiting camera and
 * three idle operators by the bus).
 *
 * The room panel shows the multiplayer status from Net: online (through the
 * server) or local (tabs of this browser), depending on how the build was
 * configured (see net/server-url.js).
 */
import { Sfx } from '../audio/sfx.js';
import { Characters } from '../characters/characters.js';
import { Config } from '../core/config.js';
import { S } from '../core/state.js';
import { U } from '../core/utils.js';
import { Match } from '../match/match.js';
import { Net } from '../net/net.js';
import { Player } from '../player/player.js';
import { UI } from '../ui/index.js';
import { adminAvailable, inMatch, setAdmin, setLoadoutPicker, setPause, syncAdmin } from './controls.js';
import { applyQuality } from './renderer.js';

// ---------------------------------------------------------------------------
// Backdrop
// ---------------------------------------------------------------------------
const menuOperators = [];

/** Three idle operators south of the bus, shown behind the menu. */
export function placeMenuOperators(scene) {
  [['A', 'm4a1', -2.4, 12.6, 2.6], ['B', 'awp', 2.2, 12.2, -2.7], ['C', 'm249', 0.2, 13.6, 3.14]].forEach(([skin, w, x, z, yaw], i) => {
    const o = Characters.create(skin, w, i);
    o.position.set(x, 0, z); o.rotation.y = yaw;
    scene.add(o);
    Characters.animate(o.userData.rig, 0.016, { speed: 0, crouch: i === 2 ? 0.6 : 0, pitch: -0.1 });
    menuOperators.push(o);
  });
}

export function setOperatorsVisible(visible) {
  menuOperators.forEach((o) => { o.visible = visible; });
}

/** Slow orbit high above the map behind the menu and results screens. */
export function menuCamera(ms) {
  const camera = S.three.camera;
  const t = ms * 0.00011;
  camera.position.set(Math.cos(t) * 31, 17 + Math.sin(t * 1.7) * 1.2, Math.sin(t) * 23);
  camera.lookAt(0, 1.2, 0);
  if (camera.fov !== Config.settings.fov) { camera.fov = Config.settings.fov; camera.updateProjectionMatrix(); }
  menuOperators.forEach((o, i) => {
    if (!o.visible) return;
    const rig = o.userData.rig;
    rig.spine.rotation.x = Math.sin(ms * 0.0011 + i) * 0.03 - 0.06;
    rig.head.rotation.y = Math.sin(ms * 0.0005 + i * 2) * 0.4;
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
  root.querySelectorAll('button').forEach((b) => { b.onclick = () => { sync(b.dataset.v); onPick(b.dataset.v); }; });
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

/** Lobby Music on/off button (Main starts and stops the theme from the setting). */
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
// Main menu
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
    } else { prof.classId = c.id; Config.saveProfile(); }
    UI.renderClasses(pickClass);
  };
  UI.renderClasses(pickClass);
}

function wireMatchOptions() {
  const prof = Config.profile, save = Config.saveProfile;
  segmented('opt-mode', prof.mode, (v) => { prof.mode = v; save(); UI.lobbyMode(v); });
  UI.lobbyMode(prof.mode);
  const players = U.$('opt-players'), skill = U.$('opt-skill'), name = U.$('opt-name');
  players.value = String(prof.players); skill.value = String(prof.skill); name.value = prof.name;
  players.onchange = () => { prof.players = parseInt(players.value, 10); save(); };
  skill.onchange = () => { prof.skill = parseFloat(skill.value); save(); };
  name.oninput = () => { prof.name = (name.value.trim() || 'Airbus_01').slice(0, 16); save(); };
}

function wireButtons() {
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
}

// ---------------------------------------------------------------------------
// Squadron room panel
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

/** Refresh the room panel (called by Net whenever the room changes). */
export function showRoom() {
  const code = Net.code();
  U.$('room-leave').hidden = !code;
  U.$('room-status').textContent = roomStatusText();
  if (code) U.$('room-code').value = code;
}

function wireRooms() {
  U.$('room-mode').textContent = Net.mode() === 'online' ? 'play online with anyone who has the code' : 'play with other tabs in this browser';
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

/** Wire every menu control. Call once after UI.init() and Net.init(). */
export function wireMenus() {
  wireMusicToggle();
  wireLoadout();
  wireMatchOptions();
  wireButtons();
  wireSettings();
  wireRooms();
}
