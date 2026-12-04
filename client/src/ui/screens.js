/**
 * Screen and overlay switching.
 *
 * setScreen('gate' | 'menu' | 'hud' | 'results'), overlay(id, visible), isOpen(id), pointerHint(visible)
 * ('gate' is the password screen shown before the menu; see app/gate.js)
 */
import { el, show, shown } from './dom.js';

export function setScreen(name) {
  show('gate', name === 'gate');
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
