/**
 * Screen and overlay switching.
 *
 * setScreen('loading' | 'login' | 'menu' | 'hud' | 'results'), overlay(id, visible), isOpen(id), pointerHint(visible)
 * ('loading' and 'login' come before the menu; see app/loading.js and app/login.js)
 */
import { el, show, shown } from './dom.js';

export function setScreen(name) {
  show('boot', name === 'loading');
  show('login', name === 'login');
  show('lobby', name === 'menu');
  show('hud', name === 'hud');
  show('results', name === 'results');
  if (name !== 'hud') {
    ['scope', 'death', 'scoreboard', 'pause', 'loadout', 'pointer-hint'].forEach((id) => show(id, false));
    el['fx-death'].style.opacity = '0';
    el['fx-lowhp'].style.opacity = '0';
    shown.lowHp = false;
  }
}
export const overlay = (name, visible) => show(name, visible);
export const isOpen = (name) => !el[name].hidden;

export const pointerHint = (visible) => show('pointer-hint', visible);
