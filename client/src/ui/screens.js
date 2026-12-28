/**
 * Screen and overlay switching.
 *
 * setScreen('loading' | 'login' | 'menu' | 'hud' | 'results'), overlay(id, visible), isOpen(id), pointerHint(visible),
 * adminTag(labels)
 * ('loading' and 'login' come before the menu; see app/loading.js and app/login.js)
 */
import { el, show, shown, text } from './dom.js';

export function setScreen(name) {
  show('boot', name === 'loading');
  show('login', name === 'login');
  show('lobby', name === 'menu');
  show('hud', name === 'hud');
  show('results', name === 'results');
  if (name !== 'hud') {
    ['scope', 'death', 'spectate', 'scoreboard', 'pause', 'loadout', 'admin', 'pointer-hint'].forEach((id) => show(id, false));
    el.hud.classList.remove('watching');
    el['fx-death'].style.opacity = '0';
    el['fx-lowhp'].style.opacity = '0';
    shown.lowHp = false;
  }
}
export const overlay = (name, visible) => show(name, visible);
export const isOpen = (name) => !el[name].hidden;
/** HUD line naming the admin switches in use (testing), e.g. ['GOD MODE', 'NOCLIP']. */
export function adminTag(labels) {
  text('admin-tag', labels.join(' · '));
  show('admin-tag', labels.length > 0);
}

export const pointerHint = (visible) => show('pointer-hint', visible);
