/**
 * Small security helpers shared by the account routes.
 *
 *   createLimiter({ max, windowMs }, now?)   counts events per address: wrong logins,
 *                                            and new accounts (config.js has the numbers)
 *     .blocked(address) -> true once `max` events from that address were counted within `windowMs`
 *     .count(address)   -> count one
 *   clientAddress(req) -> the caller's IP (CF-Connecting-IP on Render, which a visitor can't forge)
 *
 * The limits are generous because a whole school or office can share one public
 * address; they only have to make guessing passwords and mass sign-ups impractical.
 */
/** Addresses tracked at once; expired entries are pruned past this size. */
const MAX_TRACKED = 10_000;

export function createLimiter({ max, windowMs }, now = Date.now) {
  /** @type {Map<string, { count: number, resetAt: number }>} */
  const entries = new Map();

  function current(address, t) {
    const entry = entries.get(address);
    if (entry && entry.resetAt <= t) { entries.delete(address); return null; }
    return entry ?? null;
  }

  return {
    blocked(address = 'unknown') {
      const entry = current(address, now());
      return Boolean(entry && entry.count >= max);
    },
    count(address = 'unknown') {
      const t = now();
      let entry = current(address, t);
      if (!entry) {
        if (entries.size >= MAX_TRACKED) for (const [a, e] of entries) if (e.resetAt <= t) entries.delete(a);
        entry = { count: 0, resetAt: t + windowMs };
        entries.set(address, entry);
      }
      entry.count++;
    }
  };
}

/**
 * The caller's address. Render sits behind Cloudflare, which writes CF-Connecting-IP itself and refuses
 * a request that arrives with one (403, tried 2026-12-28). X-Forwarded-For is not safe: its first entry
 * is whatever the visitor wrote. It is only the fallback, so that a missing header can't make every
 * player share the proxy's address, and one limit. Without a proxy (local development) it is the socket's peer.
 */
export function clientAddress(req) {
  const header = (name) => { const value = req.headers[name]; return typeof value === 'string' ? value.split(',')[0].trim() : ''; };
  return header('cf-connecting-ip') || header('x-forwarded-for') || req.socket?.remoteAddress || 'unknown';
}
