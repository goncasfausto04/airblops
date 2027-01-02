/**
 * The Full screen setting (Config.settings.fullscreen, off by default).
 *
 * Browsers only allow full screen right after a click or a key, so it can't start with the
 * page: with the setting on, the buttons that start or resume play go into full screen (PLAY;
 * their keys click them), and so does turning it on. No other button does, nor a click in the fight.
 *
 * In full screen, Chromium browsers also let the page keep keys the browser normally takes
 * (navigator.keyboard.lock): the letters and digits, so Ctrl+W with Ctrl on crouch doesn't
 * close the tab, and Esc, so it pauses without leaving full screen (holding it still leaves).
 * Alt+Tab and the system's own keys are left alone. Firefox and Safari have no such
 * lock, and Vivaldi has it but refuses it: the note under the setting says which it is, and
 * every Back names Backspace there instead of Esc (.back-key in index.html).
 *
 * API
 *   wireFullscreen()      once, with the menus
 *   setFullscreen(on)     the setting changed (the click that did it goes in; off leaves)
 *   canFullscreen()       false where the browser refuses it (some iframes and phones)
 */
import { Config } from '../core/config.js';
import { Keybinds } from '../core/keybinds.js';
import { U } from '../core/utils.js';

const LOCKED = ['Escape', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c) => (c.length > 1 ? c : `Key${c}`))
  .concat([...'0123456789'].map((d) => `Digit${d}`));

/** The buttons that go in: what starts or resumes play, and the setting. */
const PLAY = '#btn-play, #btn-again, #btn-resume, #btn-kill, #srv-create, .srv-row:enabled, #set-full button';

export const canFullscreen = () => !!document.fullscreenEnabled;
const hasLock = () => !!navigator.keyboard?.lock;

/** Under the setting: what it does for Ctrl+W in this browser. */
function note(locks) {
  U.$('full-note').textContent = locks ? 'Ctrl+W is safe in full screen. Hold Esc to leave.' : 'Ctrl+W still closes the tab in this browser.';
}

/** The key every Back shows: Esc, or Backspace while Esc would leave full screen instead. */
function nameBack(esc) {
  document.querySelectorAll('.back-key').forEach((k) => { k.textContent = Keybinds.label(Keybinds.BACK[esc ? 0 : 1]); });
  U.$('login-back').querySelector('kbd').hidden = !esc;   // (its fields have the keyboard: Backspace is for the text there)
}

function enter() {
  if (!Config.settings.fullscreen || document.fullscreenElement || !canFullscreen()) return;
  document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => { /* refused: the next one tries again */ });
}

export function setFullscreen(on) {
  Config.settings.fullscreen = on;
  Config.saveSettings();
  if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => { /* already out */ });
}

export function wireFullscreen() {
  note(hasLock());
  // (bubbling, so the button's own work comes first: Off must not go in, Resume asks for the mouse)
  addEventListener('click', (e) => { if (e.target.closest?.(PLAY)) enter(); });
  document.addEventListener('fullscreenchange', () => {
    nameBack(!document.fullscreenElement || hasLock());
    if (!hasLock()) return;
    if (document.fullscreenElement) navigator.keyboard.lock(LOCKED).then(() => note(true), () => { note(!document.fullscreenElement); nameBack(!document.fullscreenElement); });
    else navigator.keyboard.unlock();
  });
}
