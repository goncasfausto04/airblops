/* ==========================================================================
 * Input — raw keyboard state (filled by app/controls.js, read by Player)
 * ========================================================================== */

export const Input = {
  keys: Object.create(null),
  down: (code) => !!Input.keys[code],
  clear: () => { Object.keys(Input.keys).forEach((k) => { Input.keys[k] = false; }); }
};
