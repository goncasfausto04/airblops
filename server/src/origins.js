/**
 * Browser-origin allow-list for WebSocket upgrades.
 *
 * This stops other websites from using the server through their visitors'
 * browsers. It is not authentication: non-browser clients can send any Origin.
 */

/** Turn "https://airblops-*.vercel.app" into a RegExp; `*` matches one host-name label. */
function toPattern(origin) {
  const escaped = origin.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[A-Za-z0-9-]+');
  return new RegExp(`^${escaped}$`, 'i');
}

/**
 * Build an origin checker. With an empty list every origin is allowed
 * (convenient for local development); otherwise the Origin header must match.
 */
export function createOriginCheck(allowedOrigins) {
  if (!allowedOrigins.length) return () => true;
  const patterns = allowedOrigins.map((o) => toPattern(o.replace(/\/+$/, '')));
  return (origin) => typeof origin === 'string' && patterns.some((p) => p.test(origin));
}
