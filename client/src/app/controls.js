/**
 * Player input: keyboard, mouse, pointer lock, and the in-match overlays they open
 * (pause menu, class picker, scoreboard). There is no key to change class: the
 * picker opens from the pause menu, and the class it picks is equipped at the
 * next spawn (Player.chooseClass).
 *
 * Q / E lean (held keys, read by Player). Z switches to the last weapon.
 * Ctrl is also crouch: while playing, Ctrl shortcuts are swallowed, and closing or
 * reloading the page mid-match (Ctrl+W can't be blocked) asks for confirmation.
 *
 * Cheats typed during a match: "ninja" gives the shuriken (Player.ninja);
 * "metallica1999" opens the admin panel (god mode, noclip, a gun spawner; for testing).
 * Once opened, the pause menu also has an Admin button for the rest of the session.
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
import { S, isLive } from '../core/state.js';
import { Match } from '../match/match.js';
import { Net } from '../net/net.js';
import { Player } from '../player/player.js';
import { UI } from '../ui/index.js';
import { Zombies } from '../zombies/index.js';
import { syncSettings } from './menu.js';
import { onResize } from './renderer.js';

let canvas = null;
let hadLock = false, lastUnlock = -1e9, lastMouse = null;
let typed = '';
const CHEATS = { ninja: () => Player.ninja(), metallica1999: () => { adminUnlocked = true; setAdmin(true); } };
const TYPED_MAX = Math.max(...Object.keys(CHEATS).map((c) => c.length));
let adminUnlocked = false;

export const inMatch = () => S.game.phase === 'playing' || S.game.phase === 'ending';
/** Gameplay input is accepted only while the match is live and no overlay is open. */
const canPlay = () => isLive() && !S.player.dead && !UI.isOpen('pause') && !UI.isOpen('loadout') && !UI.isOpen('admin');

export function requestLock() {
  try {
    const r = canvas.requestPointerLock && canvas.requestPointerLock();
    if (r && r.catch) r.catch(() => UI.pointerHint(true));
  } catch { UI.pointerHint(true); }
}

export function releaseLock() {
  try { if (document.pointerLockElement) document.exitPointerLock(); } catch { /* ignore */ }
}

/** Stop shooting/aiming and forget held keys (used whenever an overlay opens). */
function dropInput() {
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
  // the kill button: free-for-all only (in zombies a death is a down, and a solo run would end)
  document.getElementById('btn-kill').hidden = S.game.mode === 'ZM' || S.player.dead;
  if (open) { syncSettings(); releaseLock(); } else requestLock();
}

export function setLoadoutPicker(open) {
  if (!inMatch()) return;
  dropInput();
  UI.overlay('loadout', open);
  UI.overlay('pause', false);
  S.game.paused = open;
  if (open) releaseLock(); else requestLock();
}

/** Admin panel (testing): god mode and noclip switches, the gun spawner. Pauses input like the pause menu. */
export function setAdmin(open) {
  if (!inMatch()) return;
  dropInput();
  UI.overlay('admin', open);
  UI.overlay('pause', false);
  S.game.paused = open;
  if (open) { syncAdmin(); releaseLock(); } else requestLock();
}
export const adminAvailable = () => adminUnlocked;

/** Highlight the admin switches from the player's state. */
export function syncAdmin() {
  document.querySelectorAll('#admin [data-adm]').forEach((b) => {
    const on = !!S.player[b.dataset.adm];
    b.classList.toggle('on', on);
    b.textContent = `${b.dataset.label}: ${on ? 'on' : 'off'}`;
  });
  UI.adminTag(S.player.god, S.player.noclip);
  const mk2 = document.getElementById('adm-mk2');
  if (mk2) mk2.hidden = !Zombies.active();   // overhauling is a zombies thing
}

/** Keys that trigger an action once when pressed (held keys are read by Player through Input). */
const KEY_ACTIONS = {
  Digit1: () => Player.switchSlot(1),
  Digit2: () => Player.switchSlot(2),
  Digit3: () => Player.switchSlot(3),
  Digit4: () => Player.switchSlot(4),
  KeyZ: () => Player.switchSlot(S.player.lastSlot),
  KeyR: () => Player.startReload(),
  KeyG: () => Player.throwGrenade(),
  KeyX: () => Match.callAirstrike(),
  KeyV: () => Player.inspect(),
  KeyF: () => { if (!(Zombies.active() && Zombies.interact())) Player.quickKnife(); }
};

function onKeyDown(e) {
  if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
  Input.keys[e.code] = true;
  if (!inMatch()) return;
  if (e.code === 'Tab') {
    e.preventDefault();
    if (S.game.phase === 'playing') UI.scoreboard(true, Match.scoreboard());
    return;
  }
  if (e.code === 'Escape') {
    if (performance.now() - lastUnlock < 450) return;   // this Esc just released pointer lock (already paused)
    const keys = document.getElementById('keys-help');
    if (!keys.hidden) keys.hidden = true;   // the controls card, opened from the pause menu
    else if (UI.isOpen('loadout')) setLoadoutPicker(false);
    else if (UI.isOpen('admin')) setAdmin(false);
    else setPause(!UI.isOpen('pause'));
    return;
  }
  if (!canPlay()) return;
  // Ctrl is crouch: keep Ctrl+S / D / F / P ... from opening browser dialogs mid-fight
  // (browsers don't let a page block Ctrl+W, hence the beforeunload guard in bindInput)
  if (e.ctrlKey || e.metaKey) e.preventDefault();
  if (e.repeat) return;
  if (e.key && /^[a-z0-9]$/i.test(e.key)) {
    typed = (typed + e.key.toLowerCase()).slice(-TYPED_MAX);
    const hit = Object.keys(CHEATS).find((c) => typed.endsWith(c));
    if (hit) { typed = ''; CHEATS[hit](); return; }
  }
  KEY_ACTIONS[e.code]?.();
}

function onKeyUp(e) {
  Input.keys[e.code] = false;
  if (e.code === 'Tab') UI.scoreboard(false);
}

function onMouseMove(e) {
  let dx = 0, dy = 0;
  if (document.pointerLockElement === canvas) { dx = e.movementX || 0; dy = e.movementY || 0; }
  else if ((e.buttons & 3) && lastMouse) { dx = e.clientX - lastMouse.x; dy = e.clientY - lastMouse.y; }
  lastMouse = { x: e.clientX, y: e.clientY };
  if (!canPlay() || Math.abs(dx) > 400 || Math.abs(dy) > 400) return;   // ignore pointer-lock jump glitches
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
    if (!canPlay()) return;
    Sfx.unlock();
    if (document.pointerLockElement !== canvas) requestLock();
    if (e.button === 0) Player.setFiring(true);
    else if (e.button === 2) Player.setAds(true);
  });
  addEventListener('mouseup', (e) => {
    if (e.button === 0) Player.setFiring(false);
    if (e.button === 2) Player.setAds(false);
  });
  addEventListener('contextmenu', (e) => { if (inMatch()) e.preventDefault(); });
  // One weapon per wheel notch: trackpads and free-spinning wheels send bursts of events
  let lastWheel = 0;
  addEventListener('wheel', (e) => {
    if (!canPlay() || Math.abs(e.deltaY) < 1) return;
    const t = performance.now();
    if (t - lastWheel < 120) return;
    lastWheel = t;
    Player.cycleSlot(e.deltaY > 0 ? 1 : -1);
  }, { passive: true });
  // Crouch is also on Ctrl, and Ctrl+W (or a stray F5) would end the match without a word: ask first
  addEventListener('beforeunload', (e) => {
    if (S.game.phase !== 'playing') return;
    e.preventDefault();
    e.returnValue = '';
  });
  addEventListener('mousemove', onMouseMove);

  document.addEventListener('pointerlockchange', onPointerLockChange);
  document.addEventListener('pointerlockerror', () => { if (inMatch()) UI.pointerHint(true); });
  addEventListener('resize', onResize);
}
