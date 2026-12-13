/* ==========================================================================
 * Input — held keys and mouse buttons (filled by app/controls.js, read by Player)
 * --------------------------------------------------------------------------
 * `keys` is by physical key ('KeyW', 'ShiftLeft', 'Mouse0'); gameplay asks for an
 * action instead (held('forward')), which Keybinds turns into the player's keys.
 *
 * Held keys read as up while the game is paused: on a server the match keeps
 * running behind the pause menu, and the player must not walk off meanwhile.
 * ========================================================================== */
import { Keybinds } from './keybinds.js';
import { S } from './state.js';

const isDown = (code) => !!Input.keys[code] || !!Input.keys[`${code}Left`] || !!Input.keys[`${code}Right`];

export const Input = {
  keys: Object.create(null),
  held: (action) => !S.game.paused && Keybinds.keys(action).some(isDown),
  clear: () => { Object.keys(Input.keys).forEach((k) => { Input.keys[k] = false; }); }
};
