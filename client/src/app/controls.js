/**
 * Player input: keyboard, mouse, pointer lock, and the in-match overlays they open
 * (pause menu, loadout picker, scoreboard). What the pause menu opens (the loadout picker,
 * the controls, the admin panel) goes back to it when it closes. Alive, the loadout picker
 * opens from there, and what it changes is equipped at the next spawn
 * (Player.chooseLoadout). Dead in free-for-all, M opens the loadout screen itself, with
 * the attachments (setRespawnLobby in menu.js), which takes the keys while it is open.
 *
 * Which key does what is the player's choice (core/keybinds.js; changed in app/keys.js): this
 * file turns key and button presses into actions (ACTIONS), and Player reads the held ones
 * through Input.held. The keys named in comments are the defaults. Fixed: Esc, Backspace (Back,
 * like Esc, in the menus over the match), the mouse wheel, ` and the typed cheat.
 *
 * Ctrl is on no default key (Ctrl+W closes the tab, and only app/fullscreen.js can stop that), but a player can
 * bind it: while playing, the other Ctrl shortcuts are swallowed, and closing or reloading
 * the page mid-match asks for confirmation.
 *
 * A cheat typed during a free-for-all match: "ninja" gives the shuriken (Player.ninja).
 * Admin accounts (a flag on the account in the database; see app/admin.js) open the
 * admin panel with ` or the pause menu's Admin button.
 *
 * F is the quick melee (a stab, then back to the gun; Player.quickKnife), and V
 * inspects the knife in hand. In zombies, F at a station or next to a downed
 * teammate is the use key instead (Zombies.interact returns true): it buys,
 * clears debris and takes weapons, and held it revives (read through Input).
 *
 * On a multiplayer server, pausing doesn't stop the match, even with nobody else
 * on it (Main keeps it running; Input reads no keys while paused), and the pause
 * menu says so. Singleplayer pauses.
 *
 * Pointer lock is requested when a match starts or the canvas is clicked. If the
 * page runs somewhere that refuses it (e.g. a sandboxed iframe), holding a mouse
 * button and dragging also aims.
 */
import { Sfx } from '../audio/sfx.js';
import { Input } from '../core/input.js';
import { Keybinds } from '../core/keybinds.js';
import { S, isLive } from '../core/state.js';
import { BombCar } from '../match/bomb-car.js';
import { Match } from '../match/match.js';
import { Net } from '../net/net.js';
import { Player } from '../player/player.js';
import { UI } from '../ui/index.js';
import { Zombies } from '../zombies/index.js';
import { Spectate } from '../zombies/spectate.js';
import { adminAvailable, syncAdmin } from './admin.js';
import { pickerClosed, showLoadouts } from './loadouts.js';
import { setRespawnLobby, syncSettings } from './menu.js';

let canvas = null;
let hadLock = false, lastUnlock = -1e9, lastMouse = null;
let typed = '';
const CHEATS = { ninja: () => Player.ninja() };
const TYPED_MAX = Math.max(...Object.keys(CHEATS).map((c) => c.length));

export const inMatch = () => S.game.phase === 'playing' || S.game.phase === 'ending';
/** Gameplay input is accepted only while the match is live and no overlay is open. */
const canAct = () => isLive() && !UI.isOpen('pause') && !UI.isOpen('loadout') && !UI.isOpen('admin');
const canPlay = () => canAct() && !S.player.dead;
/** Dead in zombies and watching a teammate (zombies/spectate.js). */
const watching = () => canAct() && !!Spectate.target();

export function requestLock() {
  try {
    const r = canvas.requestPointerLock && canvas.requestPointerLock();
    if (r && r.catch) r.catch(() => UI.pointerHint(inMatch()));   // (Deploy asks before the map is ready: the match asks again)
  } catch { UI.pointerHint(inMatch()); }
}

export function releaseLock() {
  try { if (document.pointerLockElement) document.exitPointerLock(); } catch { /* ignore */ }
}

/** Stop shooting/aiming and forget held keys (used whenever an overlay opens). */
export function dropInput() {
  S.player.firing = false; S.player.ads = false;
  Input.clear();
}

export function setPause(open) {
  if (!inMatch()) return;
  S.game.paused = open;
  dropInput();
  UI.overlay('pause', open);
  if (!open) document.getElementById('keys-help').hidden = true;
  // On a server the match doesn't stop (Main keeps it running): say so
  document.getElementById('pause-live').hidden = !Net.inServer();
  // the kill button: free-for-all and gun game (not elsewhere: in zombies a death is a down, and a solo run would end; in the arena it's a round)
  document.getElementById('btn-kill').hidden = !['FFA', 'GG'].includes(S.game.mode) || S.player.dead;
  document.getElementById('btn-loadout').hidden = S.game.mode !== 'FFA';   // (loadouts are for free-for-all)
  if (open) { syncSettings(); releaseLock(); return; }
  requestLock();
  if (picked) { picked = false; pickerClosed(); }
}

let picked = false;   // the picker was open since the match was paused: back in it, say what the next spawn brings

/** The loadout picker, opened from the pause menu; closing it goes back there. */
export function setLoadoutPicker(open) {
  if (!inMatch()) return;
  UI.overlay('loadout', open);
  if (!open) { setPause(true); return; }
  picked = true;
  showLoadouts();
  UI.overlay('pause', false);
}

let adminFromPause = false;

/** The admin panel (testing; app/admin.js), for admin accounts only. Pauses input like the pause menu. */
export function setAdmin(open) {
  if (!inMatch() || (open && !adminAvailable())) return;
  dropInput();
  if (open) adminFromPause = UI.isOpen('pause');
  UI.overlay('admin', open);
  UI.overlay('pause', false);
  S.game.paused = open;
  if (open) { syncAdmin(); releaseLock(); } else requestLock();
}

/** Back from the admin panel: to the pause menu if it was opened there, else to the match. */
export function leaveAdmin() {
  if (!adminFromPause) { setAdmin(false); return; }
  UI.overlay('admin', false);
  setPause(true);
}

/** A number key: takes out that weapon, or with the zombies inventory open puts the one in hand there. */
const weaponKey = (n) => { if (!(Zombies.active() && Zombies.placeWeapon(n))) Player.pickSlot(n); };

/** Actions that happen once when pressed (held ones are read by Player through Input). */
const ACTIONS = {
  fire: () => Player.setFiring(true),
  aim: () => Player.setAds(true),
  slot1: () => weaponKey(1),
  slot2: () => weaponKey(2),
  slot3: () => weaponKey(3),
  slot4: () => weaponKey(4),
  prone: () => Player.toggleProne(),
  lastWeapon: () => Player.switchSlot(S.player.lastSlot),
  reload: () => Player.startReload(),
  grenade: () => Player.throwGrenade(),
  tactical: () => Player.throwTactical(),
  airstrike: () => Match.callAirstrike(),
  bombcar: () => BombCar.deploy(),
  inventory: () => { if (Zombies.active()) Zombies.toggleInventory(); },
  dropWeapon: () => { if (Zombies.active()) Zombies.dropWeapon(); },
  inspect: () => Player.inspect(),
  use: () => { if (!(Zombies.active() && Zombies.interact())) Player.quickKnife(); }
};

/** The same presses while watching a teammate. */
const WATCHING = { fire: () => Spectate.cycle(1), aim: () => Spectate.cycle(-1) };

/** And at the controls of the bomb car, which reads the held movement keys itself (a shot is never held over from here). */
const DRIVING = { fire: () => BombCar.detonate(), bombcar: () => BombCar.detonate() };
const actions = (watch) => (watch ? WATCHING : S.player.driving ? DRIVING : ACTIONS);

/** What stops when an action's key or button is let go (unless its other key is still held). */
function release(action) {
  if (!action || Input.held(action)) return;
  if (action === 'fire') Player.setFiring(false);
  else if (action === 'aim') Player.setAds(false);
  else if (action === 'scores') UI.scoreboard(false);
}

/** The scoreboard shows whenever the match runs, dead or paused included. True if the action was that. */
function showScores(action) {
  if (action !== 'scores') return false;
  if (S.game.phase === 'playing') UI.scoreboard(true, Match.scoreboard());
  return true;
}

function onKeyDown(e) {
  const back = Keybinds.isBack(e) && (e.code === 'Escape' || S.game.paused);   // (Backspace only goes back: it never pauses)
  if (!back && e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
  Input.keys[e.code] = true;
  if (!inMatch() || S.game.lobby) return;
  const action = Keybinds.actionFor(Keybinds.codeOf(e));
  if (e.code === 'Tab') e.preventDefault();   // it would move the focus out of the game
  if (showScores(action)) { e.preventDefault(); return; }
  if (back) {
    e.preventDefault();
    if (e.repeat) return;   // held to leave full screen (app/fullscreen.js)
    if (performance.now() - lastUnlock < 450) return;   // this Esc just released pointer lock (already paused)
    if (!document.getElementById('keys-help').hidden) document.getElementById('btn-keys-close').click();   // the controls card, opened from the pause menu
    else if (UI.isOpen('loadout')) setLoadoutPicker(false);
    else if (UI.isOpen('admin')) leaveAdmin();
    else setPause(!UI.isOpen('pause'));
    return;
  }
  if (e.code === 'Backquote' && adminAvailable() && !e.repeat) { setAdmin(!UI.isOpen('admin')); return; }
  if (action === 'loadout' && canAct() && S.player.dead && !e.repeat) { e.preventDefault(); setRespawnLobby(true); return; }
  const watch = watching();
  if (!watch && !canPlay()) return;
  // Ctrl may be a bound key: keep Ctrl+S / D / F / P ... from opening browser dialogs mid-fight
  // (outside full screen browsers don't let a page block Ctrl+W, hence the beforeunload guard in bindInput)
  // and a bound key from its browser use (Firefox's quick find on / and ', Alt's menu bar, F1)
  if (e.ctrlKey || e.metaKey || action) e.preventDefault();
  if (e.repeat) return;
  if (watch || S.player.driving) { actions(watch)[action]?.(); return; }
  if (e.key && /^[a-z0-9]$/i.test(e.key)) {
    typed = (typed + e.key.toLowerCase()).slice(-TYPED_MAX);
    const hit = Object.keys(CHEATS).find((c) => typed.endsWith(c));
    if (hit) { typed = ''; CHEATS[hit](); return; }
  }
  ACTIONS[action]?.();
}

function onKeyUp(e) {
  Input.keys[e.code] = false;
  release(Keybinds.actionFor(Keybinds.codeOf(e)));
}

function onMouseMove(e) {
  let dx = 0, dy = 0;
  if (document.pointerLockElement === canvas) { dx = e.movementX || 0; dy = e.movementY || 0; }
  else if ((e.buttons & 3) && lastMouse) { dx = e.clientX - lastMouse.x; dy = e.clientY - lastMouse.y; }
  lastMouse = { x: e.clientX, y: e.clientY };
  if (Math.abs(dx) > 400 || Math.abs(dy) > 400) return;   // ignore pointer-lock jump glitches
  if (watching()) { Spectate.look(dx, dy); return; }
  if (!canPlay()) return;
  if (S.player.driving) { BombCar.look(dx, dy); return; }
  Player.look(dx, dy);
}

function onPointerLockChange() {
  if (document.pointerLockElement === canvas) { hadLock = true; UI.pointerHint(false); return; }
  lastUnlock = performance.now();
  // Browsers release the lock on Esc without always sending the key: treat it as "pause"
  if (hadLock && S.game.phase === 'playing' && !S.game.paused) setPause(true);
}

/** Attach every input listener. `target` is the game canvas. */
export function bindInput(target) {
  canvas = target;
  addEventListener('keydown', onKeyDown);
  addEventListener('keyup', onKeyUp);
  // (Alt+Tab with Tab held: the key's release never arrives, so close the scoreboard too)
  addEventListener('blur', () => { dropInput(); UI.scoreboard(false); });

  canvas.addEventListener('mousedown', (e) => {
    if (!inMatch()) return;
    if (e.button) e.preventDefault();   // middle: autoscroll; side buttons: back and forward
    const code = Keybinds.codeOf(e), action = Keybinds.actionFor(code);
    Input.keys[code] = true;
    const watch = watching();
    if (showScores(action) || (!watch && !canPlay())) return;
    Sfx.unlock();
    if (document.pointerLockElement !== canvas) requestLock();
    actions(watch)[action]?.();
  });
  addEventListener('mouseup', (e) => {
    if (inMatch() && e.button > 2) e.preventDefault();
    const code = Keybinds.codeOf(e);
    Input.keys[code] = false;
    release(Keybinds.actionFor(code));
  });
  addEventListener('contextmenu', (e) => { if (inMatch()) e.preventDefault(); });
  // One weapon per wheel notch: trackpads and free-spinning wheels send bursts of events
  let lastWheel = 0;
  addEventListener('wheel', (e) => {
    const watch = watching();
    if ((!watch && !canPlay()) || Math.abs(e.deltaY) < 1) return;
    const t = performance.now();
    if (t - lastWheel < 120) return;
    lastWheel = t;
    if (watch) Spectate.cycle(e.deltaY > 0 ? 1 : -1);
    else if (!S.player.driving) Player.cycleSlot(e.deltaY > 0 ? 1 : -1);
  }, { passive: true });
  // Ctrl+W (for whoever bound Ctrl) or a stray F5 would end the match without a word: ask first
  addEventListener('beforeunload', (e) => {
    if (S.game.phase !== 'playing') return;
    e.preventDefault();
    e.returnValue = '';
  });
  addEventListener('mousemove', onMouseMove);

  document.addEventListener('pointerlockchange', onPointerLockChange);
  document.addEventListener('pointerlockerror', () => { if (inMatch()) UI.pointerHint(true); });
}
