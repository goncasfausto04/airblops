/* --------------------------------------------------------------------------
 * U — small helpers
 * ------------------------------------------------------------------------ */

export const U = {
  clamp: (v, a, b) => (v < a ? a : v > b ? b : v),
  lerp: (a, b, t) => a + (b - a) * t,
  /** Smoothstep on 0..1. */
  smooth: (x) => x * x * (3 - 2 * x),
  /** Normalised position of p inside [a, b], clamped to 0..1. */
  seg: (p, a, b) => U.clamp((p - a) / (b - a), 0, 1),
  /** Signed shortest difference between two angles (radians). */
  angDiff: (a, b) => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; },
  rand: (a, b) => a + Math.random() * (b - a),
  pick: (arr) => arr[Math.floor(Math.random() * arr.length)],
  now: () => performance.now() / 1000,
  $: (id) => document.getElementById(id),
  esc: (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
  fmtTime: (t) => { t = Math.max(0, Math.ceil(t)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; }
};
