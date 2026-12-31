/**
 * The killstreak column (free-for-all): a gauge with one notch per kill in a row and, level with the
 * kill that earns it, the icon of each reward the loadout has with the kills left, the seconds it still runs, or its key
 * once it is ready.
 *
 * streaks(player, game)   call every frame; it writes only what changed
 *
 * A new reward: its kills in Config.MATCH.streaks, a line in REWARDS, and its id in STREAKS
 * (core/loadouts.js), which the loadout screen offers. Each box covers two notches,
 * so two rewards need at least two kills between them, and the first at least two kills.
 */
import { Config } from '../core/config.js';
import { Keybinds } from '../core/keybinds.js';
import { U } from '../core/utils.js';
import { html, show } from './dom.js';

/*
 * Each reward: its id in Config.MATCH.streaks, its name and what it does (the loadout screens'), its icon (24 × 24, drawn in the text's colour), and
 * `until` (runs until that time), `ready` with the action that uses it, or both.
 */
export const REWARDS = [
  { id: 'uav', name: 'AWACS', desc: 'Every enemy shows on your minimap for 20 seconds.', until: (p) => p.uavUntil,   // a radar plane from above, the dish on its back
    icon: '<path d="M12 1.5c1 0 1.6 1.4 1.6 3v3.3L22.5 13v2l-8.9-2.2v5.4l3.4 2.3V22l-5-1.2L7 22v-1.5l3.4-2.3v-5.4L1.5 15v-2l8.9-5.2V4.5c0-1.6.6-3 1.6-3z"/><circle cx="12" cy="13.4" r="4.3" stroke="#0a0c0f" stroke-width="1.4"/><path d="M8.6 13.4h6.8" stroke="#0a0c0f" stroke-width="1.2"/>' },
  { id: 'afterburner', name: 'Afterburner', desc: 'You move, aim and reload faster for 15 seconds.', until: (p) => p.overdriveUntil,   // an engine's nozzle and its flame
    icon: '<path d="M6 2h12l-1.2 4H7.2zM7 7.2h10l1 2.6H6z"/><path fill-rule="evenodd" d="M7 11h10c.6 4.6-2.2 8-5 11.5C9.2 19 6.4 15.6 7 11zm2.8 1.6c.1 2.2 1.1 3.9 2.2 5.5 1.1-1.6 2.1-3.3 2.2-5.5z"/>' },
  { id: 'bombcar', name: 'Bomb car', desc: 'Drive a small car up to an enemy and blow it up. You stand still meanwhile.', until: (p) => p.carUntil, ready: (p) => p.carReady, action: 'bombcar',   // the car from the side, its aerial up and the charge on its back
    icon: '<path d="M18.4 2.5h1.2V11h-1.2zM8.5 5h6v4h-6zM10.6 2.5h1.8V4h-1.8zM2 11.5L6 10h14.5l1.5 2v4.5H2z"/><circle cx="6.8" cy="17.3" r="3.9" stroke="#0a0c0f" stroke-width="1.2"/><circle cx="17.2" cy="17.3" r="3.9" stroke="#0a0c0f" stroke-width="1.2"/>' },
  { id: 'airstrike', name: 'Airstrike', desc: 'An A400M flies over and drops six bombs on the enemies.', ready: (p) => p.airstrikeReady, action: 'airstrike',   // the A400M head on, bombs falling
    icon: '<path d="M7.5 1.5h9v1.5h-3.7v3h-1.6V3H7.5zM1 6.5h22V8H1z"/><circle cx="12" cy="9.4" r="3.4"/><circle cx="4.5" cy="8.2" r="1.7"/><circle cx="19.5" cy="8.2" r="1.7"/><path d="M6 14l1.3 1.8v3.4L6 21l-1.3-1.8v-3.4zM12 16l1.3 1.8v3.4L12 23l-1.3-1.8v-3.4zM18 14l1.3 1.8v3.4L18 21l-1.3-1.8v-3.4z"/>' }
];

/** What a reward shows now: [class, text]. */
function status(r, player, now) {
  if (r.ready?.(player)) return ['ready', Keybinds.name(r.action)];
  const left = r.until ? r.until(player) - now : 0;
  if (left > 0) return ['on', `${Math.ceil(left)}s`];
  const kills = Config.MATCH.streaks[r.id] - player.streak;
  return kills > 0 ? ['', String(kills)] : ['used', ''];
}

export function streaks(player, game) {
  const on = game.mode === 'FFA';
  show('hud-streaks', on);
  if (!on) return;
  const own = REWARDS.filter((r) => player.loadout?.streaks.includes(r.id));
  const top = Math.max(0, ...own.map((r) => Config.MATCH.streaks[r.id]));
  let notches = '';
  for (let i = 0; i < top; i++) notches += i < player.streak ? '<i class="on"></i>' : '<i></i>';
  html('hud-streaks', `<div class="sk-gauge">${notches}</div>` + own.map((r) => {
    const [state, label] = status(r, player, game.clock);
    return `<div class="sk ${state}" style="--at:${Config.MATCH.streaks[r.id]}"><svg viewBox="0 0 24 24" fill="currentColor">${r.icon}</svg>${label ? `<b>${U.esc(label)}</b>` : ''}</div>`;
  }).join(''));
}
