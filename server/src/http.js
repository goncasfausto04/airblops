/**
 * Plain HTTP routes (everything that is not the WebSocket upgrade).
 *
 *   GET  /status            JSON status, polled by the game's loading screen to wake a
 *                           sleeping free instance. `accounts` is 'ok' or 'unavailable'
 *                           (database reachable?)
 *   GET  /health            the same, for Render's health check. Browsers can't rely on
 *                           it: EasyPrivacy (uBlock Origin) blocks ||onrender.com/health
 *   POST /account/signup    { username, password }               -> 201 { token, username, admin }
 *   POST /account/login     { username, password }               -> 200 { token, username, admin }
 *   POST /account/session   { token }                            -> 200 { username, admin }
 *                           (admin: the account's flag in the database, for the admin panel)
 *   POST /account/records   { token } -> 200 { username, me, zombies, players }   (stats.js)
 *   POST /account/run       { token } -> 200 { ticket }   a zombies run begins (the signed time of it)
 *   POST /account/zombies   { token, round, score, kills, ticket } -> 200 { best, improved }; 422 if there
 *                           wasn't time for that round
 *   POST /account/progress  { token, report? } -> 200 { progress, paid, duplicate }   (progress.js)
 *   POST /account/skin      { token, gun, skin } -> 200 { progress, bought }; 409 { error: 'level' | 'credits',
 *                           message, progress }   buys a weapon skin (progress.js)
 *   POST /account/servers   { token } -> 200 { servers }   the server browser (rooms.js list())
 *                           errors: { error, message } with 400 / 401 / 409 / 429 / 503
 *                           (see accounts.js, stats.js and progress.js), 403 if the page origin is
 *                           not in ALLOWED_ORIGINS, 413 if the body is too large
 *   GET  /                  short description
 */
import { ACCOUNT_PATHS, PROTOCOL_VERSION, STATUS_PATH } from '../../shared/protocol.js';
import { clientAddress } from './auth.js';
import { log } from './log.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '600'
};
/** Largest account request body; real ones are well under 1 kB. */
const MAX_BODY_BYTES = 4096;
/** How often /status and /health may check the database (they are called every few seconds). */
const DB_CHECK_MS = 30_000;
/** A database check slower than this counts as unavailable. */
const DB_CHECK_TIMEOUT_MS = 3000;

function send(res, status, body, type) {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...CORS });
  res.end(body);
}
const sendJson = (res, status, obj) => send(res, status, JSON.stringify(obj), 'application/json');
const sendText = (res, status, body) => send(res, status, body + '\n', 'text/plain; charset=utf-8');

/** Read a small request body. Resolves with the text, or null if it is larger than `limit` bytes. */
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) { resolve(null); req.resume(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => { if (size <= limit) resolve(Buffer.concat(chunks).toString('utf8')); });
    req.on('error', reject);
  });
}

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((resolve, reject) => { timer = setTimeout(() => reject(new Error(`no answer in ${ms} ms`)), ms); });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Database reachability for /health: 'ok' | 'unavailable'. The first call waits
 * for a real check (the loading screen asks once); later calls answer from the
 * last check and refresh it in the background at most every DB_CHECK_MS.
 */
function createDbStatus(store) {
  let state = null, checkedAt = 0, pending = null;
  const check = () => (pending ??= withTimeout(store.ping(), DB_CHECK_TIMEOUT_MS)
    .then(() => 'ok', (err) => {
      if (state !== 'unavailable') log.warn('accounts-unavailable', { message: err.message });
      return 'unavailable';
    })
    .then((result) => { state = result; checkedAt = Date.now(); pending = null; return result; }));
  return async () => {
    if (state === null) return check();
    if (Date.now() - checkedAt > DB_CHECK_MS) check();
    return state;
  };
}

/** The open game servers, for logged-in players only (multiplayer needs an account). */
function serverList(rooms, sessions) {
  return ({ token }) => (sessions && sessions.verify(token)
    ? { status: 200, body: { servers: rooms.list() } }
    : { status: 401, body: { error: 'session', message: 'Log in to see the servers.' } });
}

/** POST routes: path -> (input, address) => Promise<{ status, body }>. */
function postRoutes(accounts, stats, progress, rooms, sessions) {
  return {
    [ACCOUNT_PATHS.signup]: accounts.signup,
    [ACCOUNT_PATHS.login]: accounts.login,
    [ACCOUNT_PATHS.session]: accounts.session,
    [ACCOUNT_PATHS.servers]: serverList(rooms, sessions),
    ...(stats ? { [ACCOUNT_PATHS.records]: stats.records, [ACCOUNT_PATHS.run]: stats.startRun, [ACCOUNT_PATHS.zombies]: stats.zombies } : {}),
    ...(progress ? { [ACCOUNT_PATHS.progress]: progress.progress, [ACCOUNT_PATHS.skin]: progress.skin } : {})
  };
}

async function handlePost(req, res, handler, originAllowed) {
  if (!originAllowed(req.headers.origin)) {
    sendJson(res, 403, { error: 'origin', message: 'This site is not allowed to use the game server.' });
    return;
  }
  const text = await readBody(req, MAX_BODY_BYTES).catch(() => null);
  if (text === null) { sendJson(res, 413, { error: 'too-large', message: 'Request too large.' }); return; }
  let input;
  try { input = JSON.parse(text); } catch { input = null; }
  if (!input || typeof input !== 'object') { sendJson(res, 400, { error: 'bad-request', message: 'Expected a JSON object.' }); return; }
  const { status, body } = await handler(input, clientAddress(req));
  sendJson(res, status, body);
}

export function createHttpHandler({ rooms, accounts, stats, progress, sessions, store, originAllowed, startedAt = Date.now() }) {
  const dbStatus = createDbStatus(store);
  const routes = postRoutes(accounts, stats, progress, rooms, sessions);
  return (req, res) => {
    const { pathname } = new URL(req.url ?? '/', 'http://localhost');
    if (req.method === 'OPTIONS') {
      res.writeHead(204, CORS);
      res.end();
    } else if (req.method === 'POST' && Object.hasOwn(routes, pathname)) {
      handlePost(req, res, routes[pathname], originAllowed).catch((err) => {
        log.error('account-route', { message: err.message });
        if (!res.headersSent) sendJson(res, 500, { error: 'server', message: 'Something went wrong. Try again.' });
      });
    } else if (req.method === 'GET' && (pathname === STATUS_PATH || pathname === '/health')) {
      dbStatus().then((accounts) => sendJson(res, 200, {
        ok: true, protocol: PROTOCOL_VERSION, uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
        accounts, ...rooms.stats()
      }));
    } else if (req.method === 'GET' && pathname === '/') {
      sendText(res, 200, 'Airblops multiplayer server. Game clients connect with a WebSocket to /ws.');
    } else {
      sendText(res, 404, 'Not found');
    }
  };
}
