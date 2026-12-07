/* ==========================================================================
 * Input — raw keyboard state (filled by app/controls.js, read by Player)
 * --------------------------------------------------------------------------
 * Held keys read as up while the game is paused: on a server the match keeps
 * running behind the pause menu, and the player must not walk off meanwhile.
 * ========================================================================== */
import { S } from './state.js';

export const Input = {
  keys: Object.create(null),
  down: (code) => !S.game.paused && !!Input.keys[code],
  clear: () => { Object.keys(Input.keys).forEach((k) => { Input.keys[k] = false; }); }
};
