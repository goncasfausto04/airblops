/**
 * Small security helpers shared by the account routes.
 *
 *   createLimiter({ max, windowMs }, now?)   counts events per address: wrong logins,
 *                                            and new accounts (config.js has the numbers)
 *     .blocked(address) -> true once `max` events from that address were counted within `windowMs`
 *     .count(address)   -> count one
 *   clientAddress(req) -> the caller's IP (first X-Forwarded-For entry on Render)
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
 * The caller's address. Render's proxy puts the real client first in
 * X-Forwarded-For; without a proxy (local development) it is the socket's peer.
 */
export function clientAddress(req) {
  const forwarded = req.headers['x-forwarded-for'];
  const first = typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '';
  return first || req.socket?.remoteAddress || 'unknown';
}
