/**
 * Login sessions as signed tokens: base64url(JSON payload) + "." + HMAC-SHA256.
 * Stateless, so they survive server restarts and need no database lookup when a
 * player joins a room. Changing the secret logs everyone out.
 *
 *   createSessions(secret, { ttlSeconds, now })
 *     .issue({ id, username })  -> token
 *     .verify(token)            -> { id, username, expiresAt } | null
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

const MAX_TOKEN_LENGTH = 1024;

export function createSessions(secret, { ttlSeconds = 30 * 24 * 3600, now = Date.now } = {}) {
  const sign = (payload) => createHmac('sha256', secret).update(payload).digest('base64url');

  function issue({ id, username }) {
    const body = { i: String(id), u: username, e: Math.floor(now() / 1000) + ttlSeconds };
    const payload = Buffer.from(JSON.stringify(body)).toString('base64url');
    return `${payload}.${sign(payload)}`;
  }

  function verify(token) {
    if (typeof token !== 'string' || token.length > MAX_TOKEN_LENGTH) return null;
    const parts = token.split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
    const given = Buffer.from(parts[1]), expected = Buffer.from(sign(parts[0]));
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    let body;
    try { body = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')); } catch { return null; }
    if (!body || typeof body.u !== 'string' || typeof body.e !== 'number' || body.e * 1000 <= now()) return null;
    return { id: body.i, username: body.u, expiresAt: body.e };
  }

  return { issue, verify };
}
