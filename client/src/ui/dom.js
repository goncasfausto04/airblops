/**
 * DOM access for the UI modules: element cache and dirty-checked writers.
 *
 * el[id]            cached element (filled by initDom from IDS)
 * text/html(id, v)  write only when the value changed (cheap to call per frame)
 * show(id, visible) toggle `hidden` only when it changed
 */
import { U } from '../core/utils.js';

export const el = {};
export const shown = {};          // dirty-check cache for text / visibility

const IDS = [
  'hud', 'minimap', 'hud-fps', 'hud-score', 'hud-time', 'hud-tags', 'hud-streaks', 'killfeed', 'banner', 'hud-hp', 'hud-hp-bar', 'hud-class',
  'hud-ammo', 'hud-mag', 'hud-mag-size', 'hud-weapon', 'hud-next', 'hud-slots', 'hud-nades', 'crosshair', 'hitmarker', 'kill-pop',
  'progress', 'progress-label', 'progress-bar', 'hint', 'dmg-arcs', 'scope', 'scope-breath', 'death', 'death-killer',
  'death-detail', 'death-timer', 'death-next', 'death-loadout', 'death-key', 'pointer-hint', 'scoreboard', 'sb-title', 'sb-time', 'sb-body', 'pause', 'loadout',
  'loadout-list', 'results', 'res-sub', 'res-title', 'res-mode', 'res-stats', 'res-body', 'lobby', 'class-list',
  'class-detail', 'map-preview', 'toast', 'fx-damage', 'fx-lowhp', 'fx-flash', 'fx-death', 'boot', 'login',
  'sb-head', 'res-head', 'res-note',
  'zm', 'zm-round', 'zm-left', 'zm-team', 'zm-pops', 'zm-perks', 'zm-powers', 'zm-prompt', 'zm-prompt-text',
  'admin', 'admin-tag', 'zm-prompt-bar', 'zm-prompt-fill', 'zm-down', 'zm-down-text', 'records', 'rec-me', 'rec-zm', 'rec-mp',
  'progress-card', 'progress-body', 'res-progress',
  'zm-inv', 'zm-inv-list', 'zm-inv-note',
  'spectate', 'spectate-name', 'spectate-state', 'spectate-keys',
  'drive', 'drive-left', 'drive-hp', 'drive-keys'
];

/** Cache every element listed in IDS (call once after the DOM is ready). */
export function initDom() {
  IDS.forEach((id) => { el[id] = U.$(id); });
}

/** Write text only when it changed. */
export function text(id, value) {
  if (shown[id] === value) return;
  shown[id] = value;
  el[id].textContent = value;
}
export function html(id, value) {
  if (shown[id] === value) return;
  shown[id] = value;
  el[id].innerHTML = value;
}
export function show(id, visible) {
  const key = id + ':visible';
  if (shown[key] === visible) return;
  shown[key] = visible;
  el[id].hidden = !visible;
}
