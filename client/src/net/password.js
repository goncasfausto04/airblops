/**
 * Game password: checked by the server (POST /auth), remembered in this browser
 * once it worked, and sent with every room join (transports/socket.js).
 *
 * The password itself is never part of the client build: only the server knows
 * it (GAME_PASSWORD on Render).
 *
 * API
 *   verifyPassword(httpBase, password) -> Promise<'ok' | 'wrong' | 'blocked' | 'forbidden' | 'unreachable'>
 *   savedPassword(), rememberPassword(password), forgetPassword()
 */
import { AUTH_PATH } from '@shared/protocol.js';

const STORAGE_KEY = 'airblops.password';
/** How long to keep trying: a sleeping free Render instance takes about a minute to start. */
const WAKE_TIMEOUT_MS = 90_000;

const STATUS = { 204: 'ok', 401: 'wrong', 413: 'wrong', 429: 'blocked', 403: 'forbidden' };
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Ask the server whether `password` is right. Network errors and 5xx answers
 * (an instance still waking up) are retried with backoff until WAKE_TIMEOUT_MS;
 * any other answer (e.g. 404: the URL is not an Airblops server) ends at once.
 */
export async function verifyPassword(httpBase, password) {
  const deadline = Date.now() + WAKE_TIMEOUT_MS;
  for (let attempt = 0; ; attempt++) {
    const left = deadline - Date.now();
    if (left < 1000) return 'unreachable';
    try {
      // A plain-text body keeps this a "simple" CORS request (no preflight round trip).
      const res = await fetch(httpBase + AUTH_PATH, {
        method: 'POST', body: password, cache: 'no-store', signal: AbortSignal.timeout(left)
      });
      if (STATUS[res.status]) return STATUS[res.status];
      if (res.status < 500) return 'unreachable';
    } catch { /* offline, DNS, timeout or the instance is still starting: try again */ }
    await pause(Math.min(5000, 1000 * 2 ** attempt, Math.max(0, deadline - Date.now())));
  }
}

export function savedPassword() {
  try { return localStorage.getItem(STORAGE_KEY) || ''; } catch { return ''; }
}

export function rememberPassword(password) {
  try { localStorage.setItem(STORAGE_KEY, password); } catch { /* storage disabled: ask again next time */ }
}

export function forgetPassword() {
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* nothing stored */ }
}
