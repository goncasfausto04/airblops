/**
 * Plain HTTP routes (everything that is not the WebSocket upgrade).
 *
 *   GET  /health  JSON status, used by Render's health check and by the game
 *                 client to wake a sleeping free-tier instance (CORS-enabled)
 *   POST /auth    check the game password (body: the password as plain text)
 *                 204 right · 401 wrong · 429 too many wrong guesses
 *                 403 page origin not in ALLOWED_ORIGINS · 413 body too large
 *   GET  /        short description
 */
import { AUTH_PATH, PASSWORD_MAX_LENGTH, PROTOCOL_VERSION } from '../../shared/protocol.js';
import { clientAddress } from './auth.js';
import { log } from './log.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};
/** Largest /auth body read (UTF-8 bytes); anything longer cannot be the password anyway. */
const MAX_AUTH_BYTES = PASSWORD_MAX_LENGTH * 4;

function send(res, status, body, type) {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...CORS });
  res.end(body);
}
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

async function handleAuth(req, res, { auth, originAllowed }) {
  if (!originAllowed(req.headers.origin)) { sendText(res, 403, 'This site is not allowed to use the server.'); return; }
  const body = await readBody(req, MAX_AUTH_BYTES).catch(() => null);
  if (body === null) { sendText(res, 413, 'Too long.'); return; }
  const address = clientAddress(req);
  const result = auth.check(body, address);
  if (result === 'ok') { res.writeHead(204, { 'Cache-Control': 'no-store', ...CORS }); res.end(); return; }
  log.warn('auth-failed', { address, blocked: result === 'blocked' });
  if (result === 'blocked') sendText(res, 429, 'Too many wrong passwords. Try again in a few minutes.');
  else sendText(res, 401, 'Wrong password.');
}

export function createHttpHandler({ rooms, auth, originAllowed, startedAt = Date.now() }) {
  return (req, res) => {
    const { pathname } = new URL(req.url ?? '/', 'http://localhost');
    if (req.method === 'OPTIONS') {
      res.writeHead(204, CORS);
      res.end();
    } else if (req.method === 'POST' && pathname === AUTH_PATH) {
      handleAuth(req, res, { auth, originAllowed });
    } else if (req.method === 'GET' && pathname === '/health') {
      const body = { ok: true, protocol: PROTOCOL_VERSION, uptimeSeconds: Math.round((Date.now() - startedAt) / 1000), ...rooms.stats() };
      send(res, 200, JSON.stringify(body), 'application/json');
    } else if (req.method === 'GET' && pathname === '/') {
      sendText(res, 200, 'Airblops multiplayer server. Game clients connect with a WebSocket to /ws.');
    } else {
      sendText(res, 404, 'Not found');
    }
  };
}
