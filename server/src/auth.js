/**
 * Small security helpers shared by the account routes.
 *
 *   createAttemptLimiter({ maxFailures, windowMs }, now?)
 *     .blocked(address) -> true once `maxFailures` wrong guesses (team password
 *                          or login) came from that address within `windowMs`
 *     .fail(address)    -> count one wrong guess
 *   sameSecret(candidate, secret) -> constant-time comparison (both trimmed)
 *   clientAddress(req) -> the caller's IP (first X-Forwarded-For entry on Render)
 *
 * The limit is generous because a whole office can share one public address;
 * it only has to make guessing impractical.
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import { PASSWORD_MAX_LENGTH } from '../../shared/protocol.js';

/** Addresses tracked at once; expired entries are pruned past this size. */
const MAX_TRACKED = 10_000;

// Hashing both sides gives equal-length buffers, so the comparison takes the same time for any guess.
const digest = (s) => createHash('sha256').update(s, 'utf8').digest();

export function sameSecret(candidate, secret) {
  if (typeof candidate !== 'string' || candidate.length > PASSWORD_MAX_LENGTH) return false;
  return timingSafeEqual(digest(candidate.trim()), digest(String(secret).trim()));
}

export function createAttemptLimiter({ maxFailures, windowMs }, now = Date.now) {
  /** @type {Map<string, { count: number, resetAt: number }>} */
  const failures = new Map();

  function current(address, t) {
    const entry = failures.get(address);
    if (entry && entry.resetAt <= t) { failures.delete(address); return null; }
    return entry ?? null;
  }

  return {
    blocked(address = 'unknown') {
      const entry = current(address, now());
      return Boolean(entry && entry.count >= maxFailures);
    },
    fail(address = 'unknown') {
      const t = now();
      let entry = current(address, t);
      if (!entry) {
        if (failures.size >= MAX_TRACKED) for (const [a, e] of failures) if (e.resetAt <= t) failures.delete(a);
        entry = { count: 0, resetAt: t + windowMs };
        failures.set(address, entry);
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
