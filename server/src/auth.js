/**
 * Game password (GAME_PASSWORD): one check shared by the HTTP route POST /auth
 * and by every room join.
 *
 * Wrong guesses are counted per client address. After `maxFailures` wrong
 * guesses in `windowMs`, that address gets 'blocked' (even for the right
 * password, so guessing tells it nothing) until the window ends.
 *
 * API
 *   createPasswordCheck(password, { maxFailures, windowMs }, now?)
 *     .check(candidate, address) -> 'ok' | 'wrong' | 'blocked'
 *   clientAddress(req) -> the caller's IP (first X-Forwarded-For entry on Render)
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import { PASSWORD_MAX_LENGTH } from '../../shared/protocol.js';

/** Addresses tracked at once; expired entries are pruned past this size. */
const MAX_TRACKED = 10_000;

// Hashing both sides gives equal-length buffers, so the comparison takes the same time for any guess.
const digest = (s) => createHash('sha256').update(s, 'utf8').digest();

export function createPasswordCheck(password, { maxFailures, windowMs }, now = Date.now) {
  const expected = digest(String(password).trim());
  /** @type {Map<string, { count: number, resetAt: number }>} */
  const failures = new Map();

  function prune(t) {
    for (const [address, entry] of failures) if (entry.resetAt <= t) failures.delete(address);
  }

  function check(candidate, address = 'unknown') {
    const t = now();
    let entry = failures.get(address);
    if (entry && entry.resetAt <= t) { failures.delete(address); entry = null; }
    if (entry && entry.count >= maxFailures) return 'blocked';

    const valid = typeof candidate === 'string' && candidate.length <= PASSWORD_MAX_LENGTH;
    if (valid && timingSafeEqual(digest(candidate.trim()), expected)) return 'ok';

    if (!entry) {
      if (failures.size >= MAX_TRACKED) prune(t);
      entry = { count: 0, resetAt: t + windowMs };
      failures.set(address, entry);
    }
    entry.count++;
    return 'wrong';
  }

  return { check };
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
