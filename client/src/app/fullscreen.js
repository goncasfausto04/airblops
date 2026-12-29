/**
 * The Full screen setting (Config.settings.fullscreen, off by default).
 *
 * Browsers only allow full screen right after a click or a key, so it can't start with the
 * page: with the setting on, the next click on a button (or Enter) goes into full screen,
 * and so does Resume after the browser left it. Clicks in the fight itself never do.
 *
 * In full screen, Chromium browsers also let the page keep keys the browser normally takes
 * (navigator.keyboard.lock): the letters and digits, so Ctrl+W with Ctrl on crouch doesn't
 * close the tab, and Esc, so it pauses without leaving full screen (holding it still leaves).
 * Alt+Tab and the system's own keys are left alone. Firefox and Safari have no such
 * lock, and Vivaldi has it but refuses it: the note under the setting says which it is.
 *
 * API
 *   wireFullscreen()      once, with the menus
 *   setFullscreen(on)     the setting changed (the click that did it goes in; off leaves)
 *   canFullscreen()       false where the browser refuses it (some iframes and phones)
 */
import { Config } from '../core/config.js';
import { U } from '../core/utils.js';

const LOCKED = ['Escape', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c) => (c.length > 1 ? c : `Key${c}`))
  .concat([...'0123456789'].map((d) => `Digit${d}`));

export const canFullscreen = () => !!document.fullscreenEnabled;
const hasLock = () => !!navigator.keyboard?.lock;

/** Under the setting: what it does for Ctrl+W in this browser. */
function note(locks) {
  U.$('full-note').textContent = locks ? 'Ctrl+W is safe in full screen. Hold Esc to leave.' : 'Ctrl+W still closes the tab in this browser.';
}

function enter() {
  if (!Config.settings.fullscreen || document.fullscreenElement || !canFullscreen()) return;
  document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => { /* refused: the next click tries again */ });
}

export function setFullscreen(on) {
  Config.settings.fullscreen = on;
  Config.saveSettings();
  if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => { /* already out */ });
}

export function wireFullscreen() {
  note(hasLock());
  // (bubbling, so the button's own work comes first: Off must not go in, Resume asks for the mouse)
  addEventListener('click', (e) => { if (e.target.closest?.('button')) enter(); });
  addEventListener('keydown', (e) => { if (e.code === 'Enter' && !e.repeat) enter(); });
  document.addEventListener('fullscreenchange', () => {
    if (!hasLock()) return;
    if (document.fullscreenElement) navigator.keyboard.lock(LOCKED).then(() => note(true), () => note(!document.fullscreenElement));
    else navigator.keyboard.unlock();
  });
}
