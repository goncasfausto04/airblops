/**
 * Login sessions as signed tokens: base64url(JSON payload) + "." + HMAC-SHA256.
 * Stateless, so they survive server restarts and need no database lookup when a
 * player joins a room. Changing the secret logs everyone out.
 *
 *   createSessions(secret, { ttlSeconds, now })
 *     .issue({ id, username })  -> token
 *     .verify(token)            -> { id, username, expiresAt } | null
 *     .issueRun(key)            -> ticket: this account said now that a zombies run begins
 *     .runStart(ticket, key)    -> when that was (ms), or null if it isn't this account's ticket
 *
 * A run ticket is signed the same way, so it outlives a restart too, and can never pass for a login.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

const MAX_TOKEN_LENGTH = 1024;

export function createSessions(secret, { ttlSeconds = 30 * 24 * 3600, now = Date.now } = {}) {
  const sign = (payload) => createHmac('sha256', secret).update(payload).digest('base64url');

  function seal(body) {
    const payload = Buffer.from(JSON.stringify(body)).toString('base64url');
    return `${payload}.${sign(payload)}`;
  }

  function issue({ id, username }) {
    return seal({ i: String(id), u: username, e: Math.floor(now() / 1000) + ttlSeconds });
  }

  /** The JSON of a token signed here, or null. */
  function open(token) {
    if (typeof token !== 'string' || token.length > MAX_TOKEN_LENGTH) return null;
    const parts = token.split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
    const given = Buffer.from(parts[1]), expected = Buffer.from(sign(parts[0]));
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    try { return JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')); } catch { return null; }
  }

  function verify(token) {
    const body = open(token);
    if (!body || typeof body.u !== 'string' || typeof body.e !== 'number' || body.e * 1000 <= now()) return null;
    return { id: body.i, username: body.u, expiresAt: body.e };
  }

  const issueRun = (key) => seal({ run: key, t: now() });
  function runStart(ticket, key) {
    const body = open(ticket);
    return body && body.run === key && typeof body.t === 'number' ? body.t : null;
  }

  return { issue, verify, issueRun, runStart };
}
