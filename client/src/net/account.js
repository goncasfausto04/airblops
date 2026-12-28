/**
 * Accounts and server wake-up, client side (the server routes are in
 * server/src/http.js; the protocol in shared/protocol.js).
 *
 * The session is a signed token from the server. It is kept in browser
 * storage rather than a cookie: the server (Render) and the game (Vercel)
 * live on different sites, and browsers block or partition cookies set
 * across sites, especially inside embedded apps. "Stay logged in" keeps it in
 * localStorage (30 days); otherwise sessionStorage (until the tab closes).
 *
 * API
 *   wakeServer(httpBase) -> Promise<status>   polls GET /status until the server
 *                          answers (a sleeping free Render instance takes ~1 min);
 *                          never gives up, so the loading screen decides what to say.
 *                          Not /health: uBlock Origin's default lists block it on onrender.com
 *   wakeProgress() -> { attempts, unreachable }   unreachable counts attempts in a row
 *                          that the browser refused to send at all (an ad blocker, a
 *                          company filter, or no connection)
 *   signup(httpBase, { username, password })               -> Promise<result>
 *   login(httpBase, { username, password })                -> Promise<result>
 *        result: { ok: true, username, token, admin } | { ok: false, error, message }
 *   checkSession(httpBase, token) -> Promise<{ state: 'ok' | 'expired' | 'unreachable', admin }>
 *        admin: the server says this account may open the admin panel (never stored in the browser)
 *   records(httpBase, token) -> Promise<{ username, me, zombies, players } | null>
 *   reportZombies(httpBase, token, { round, score, kills }) -> Promise<{ best, improved } | null>
 *   progress(httpBase, token, report?) -> Promise<{ ok, status, data }>   XP, level, credits, kills per gun; with a
 *        report (shared/progress.js), pay it first. status 0: no answer
 *   buySkin(httpBase, token, gun, skin) -> Promise<{ ok, status, data }>   data: { progress, bought }, or when the
 *        account can't have it (409) { error, message, progress }
 *   servers(httpBase, token) -> Promise<{ ok: true, servers } | { ok: false, expired }>   the server browser
 *   savedSession() -> { token, username } | null
 *   saveSession({ token, username }, remember), clearSession()
 */
import { ACCOUNT_PATHS, STATUS_PATH } from '@shared/protocol.js';

const STORAGE_KEY = 'airblops.session';
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** A request that fails faster than this may never have left the browser (a held request takes longer). */
const QUICK_FAILURE_MS = 1500;
const wakeLog = { attempts: 0, unreachable: 0 };
export const wakeProgress = () => ({ ...wakeLog });

/**
 * Did anything answer at `url`? A no-cors request resolves with an unreadable
 * response even when CORS headers are missing (Render's own "waking up" page
 * while the server starts), and fails only when the browser refuses to send it.
 */
const answers = (url) => fetch(url, { mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(10_000) }).then(() => true, () => false);

export async function wakeServer(httpBase) {
  const url = httpBase + STATUS_PATH;
  for (let attempt = 0; ; attempt++) {
    const started = performance.now();
    try {
      const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(70_000) });
      if (res.ok) return await res.json();
      wakeLog.unreachable = 0;                    // an HTTP error: the server is there, just not ready
    } catch {
      // Starting up (held, then timed out), a page we can't read, or never sent at all.
      const quick = performance.now() - started < QUICK_FAILURE_MS;
      wakeLog.unreachable = quick && !(await answers(url)) ? wakeLog.unreachable + 1 : 0;
    }
    wakeLog.attempts++;
    await pause(Math.min(5000, 1000 * 2 ** attempt));
  }
}

const NETWORK_ERROR = { ok: false, error: 'network', message: 'Could not reach the game server. Check your connection and try again.' };

async function post(httpBase, path, body) {
  let res;
  try {
    res = await fetch(httpBase + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      cache: 'no-store', signal: AbortSignal.timeout(30_000)
    });
  } catch {
    return NETWORK_ERROR;
  }
  let data = null;
  try { data = await res.json(); } catch { /* not JSON: not an Airblops server */ }
  if (res.ok && data && data.token) return { ok: true, username: data.username, token: data.token, admin: data.admin === true };
  if (res.ok && data && data.username) return { ok: true, username: data.username, admin: data.admin === true };
  if (data && data.message) return { ok: false, error: data.error, message: data.message, status: res.status };
  return { ok: false, error: 'server', status: res.status, message: `The game server answered with an error (${res.status}).` };
}

export const signup = (httpBase, fields) => post(httpBase, ACCOUNT_PATHS.signup, fields);
export const login = (httpBase, fields) => post(httpBase, ACCOUNT_PATHS.login, fields);

/** POST that only cares about a successful JSON answer (records): the data, or null. */
async function postData(httpBase, path, body) {
  try {
    const res = await fetch(httpBase + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      cache: 'no-store', signal: AbortSignal.timeout(20_000)
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

export const records = (httpBase, token) => postData(httpBase, ACCOUNT_PATHS.records, { token });
export const startRun = (httpBase, token) => postData(httpBase, ACCOUNT_PATHS.run, { token });

/** { best, improved }, { refused: why } when the server doesn't accept the run, or null. */
export async function reportZombies(httpBase, token, run) {
  try {
    const res = await fetch(httpBase + ACCOUNT_PATHS.zombies, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, ...run }),
      cache: 'no-store', signal: AbortSignal.timeout(20_000)
    });
    const data = await res.json();
    if (res.ok) return data;
    return res.status === 422 && data.message ? { refused: data.message } : null;
  } catch {
    return null;
  }
}

/** A request whose answer is the account's progress, also when the server says no and why. */
async function progressPost(httpBase, path, body) {
  try {
    const res = await fetch(httpBase + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      cache: 'no-store', signal: AbortSignal.timeout(20_000)
    });
    const data = await res.json().catch(() => null);
    return { ok: res.ok && !!data?.progress, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

export const progress = (httpBase, token, report) => progressPost(httpBase, ACCOUNT_PATHS.progress, { token, report });
export const buySkin = (httpBase, token, gun, skin) => progressPost(httpBase, ACCOUNT_PATHS.skin, { token, gun, skin });

/** The open game servers. `expired` when the server no longer accepts the login. */
export async function servers(httpBase, token) {
  try {
    const res = await fetch(httpBase + ACCOUNT_PATHS.servers, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }),
      cache: 'no-store', signal: AbortSignal.timeout(20_000)
    });
    const data = res.ok ? await res.json() : null;
    if (data && Array.isArray(data.servers)) return { ok: true, servers: data.servers };
    return { ok: false, expired: res.status === 401 };
  } catch {
    return { ok: false, expired: false };
  }
}

export async function checkSession(httpBase, token) {
  const result = await post(httpBase, ACCOUNT_PATHS.session, { token });
  if (result.ok) return { state: 'ok', admin: result.admin };
  return { state: result.status === 401 ? 'expired' : 'unreachable', admin: false };
}

/** Read the session from localStorage or sessionStorage (merely touching either can throw when storage is blocked). */
function read(name) {
  try {
    const s = JSON.parse(window[name].getItem(STORAGE_KEY) || 'null');
    return s && typeof s.token === 'string' && typeof s.username === 'string' ? s : null;
  } catch { return null; }
}

export function savedSession() {
  return read('localStorage') || read('sessionStorage');
}

export function saveSession(session, remember) {
  clearSession();
  try { (remember ? localStorage : sessionStorage).setItem(STORAGE_KEY, JSON.stringify({ token: session.token, username: session.username })); } catch { /* storage disabled: log in again next time */ }
}

export function clearSession() {
  try { localStorage.removeItem(STORAGE_KEY); sessionStorage.removeItem(STORAGE_KEY); } catch { /* nothing stored */ }
  try { localStorage.removeItem('airblops.password'); } catch { /* left over from the password-only version */ }
}
