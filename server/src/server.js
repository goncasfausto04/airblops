/**
 * Assemble the HTTP + WebSocket server without starting it (index.js starts it;
 * the tests create their own instances on random ports).
 *
 * Upgrade requests are accepted only on WS_PATH, from an allowed origin, and
 * while below MAX_CONNECTIONS. Accounts (sign up / log in) are HTTP routes
 * (http.js + accounts.js); a join must carry a valid session token
 * (connection.js), and the player's name comes from that session. Records
 * (kills between real players, zombies runs, leaderboards) are in
 * stats.js; XP, levels and credits in progress.js; what players say about each
 * other is checked by referee.js.
 *
 * createAirblopsServer(config, { store, now }) — store: an account store from
 * store/ (index.js passes the configured one; tests pass a memory store), now: the
 * clock (tests move it). A heartbeat pings every client and drops the
 * ones that did not answer the previous ping (e.g. a closed laptop lid).
 */
import http from 'node:http';
import { WebSocketServer } from 'ws';
import { MAX_MESSAGE_BYTES, WS_PATH } from '../../shared/protocol.js';
import { createAccounts } from './accounts.js';
import { createLimiter } from './auth.js';
import { handleConnection } from './connection.js';
import { createHttpHandler } from './http.js';
import { log } from './log.js';
import { createOriginCheck } from './origins.js';
import { createProgress } from './progress.js';
import { createReferee } from './referee.js';
import { Rooms } from './rooms.js';
import { createSessions } from './sessions.js';
import { createStats } from './stats.js';
import { createLocalStore } from './store/local.js';

export function createAirblopsServer(config, { store = createLocalStore(), now = Date.now } = {}) {
  const rooms = new Rooms(config);
  const originAllowed = createOriginCheck(config.allowedOrigins);
  const sessions = createSessions(config.sessionSecret, { ttlSeconds: config.sessionTtlSeconds, now });
  const accounts = createAccounts({
    store, sessions, loginLimiter: createLimiter(config.loginLimit), signupLimiter: createLimiter(config.signupLimit)
  });
  const referee = createReferee({ now });
  const stats = createStats({ store, sessions, referee, now });
  const progress = createProgress({ store, sessions, now, settled: stats.settled, metPlayer: referee.metPlayer });
  const httpServer = http.createServer(createHttpHandler({ rooms, accounts, stats, progress, sessions, store, originAllowed }));
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES });
  /** @type {Map<import('ws').WebSocket, ReturnType<typeof handleConnection>>} */
  const clients = new Map();

  httpServer.on('upgrade', (req, socket, head) => {
    const reject = (status, reason) => {
      socket.write(`HTTP/1.1 ${status} ${reason}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
      socket.destroy();
    };
    const { pathname } = new URL(req.url ?? '/', 'http://localhost');
    if (pathname !== WS_PATH) return reject(404, 'Not Found');
    if (!originAllowed(req.headers.origin)) {
      log.warn('origin-rejected', { origin: req.headers.origin ?? null });
      return reject(403, 'Forbidden');
    }
    if (clients.size >= config.maxConnections) return reject(503, 'Service Unavailable');
    wss.handleUpgrade(req, socket, head, (ws) => {
      const client = handleConnection(ws, { rooms, config, sessions, referee, stats });
      clients.set(ws, client);
      ws.on('close', () => clients.delete(ws));
    });
  });

  const heartbeat = setInterval(() => {
    for (const [ws, client] of clients) {
      if (!client.alive) { ws.terminate(); continue; }
      client.alive = false;
      ws.ping();
    }
  }, config.heartbeatMs);
  heartbeat.unref();

  /** Start listening. Resolves with the bound port. */
  function listen(port = config.port, host = config.host) {
    return new Promise((resolve, reject) => {
      httpServer.once('error', reject);
      httpServer.listen(port, host, () => resolve(httpServer.address().port));
    });
  }

  /** Close every socket and stop listening. */
  async function close() {
    clearInterval(heartbeat);
    for (const ws of clients.keys()) ws.close(1001, 'server shutting down');
    wss.close();
    await new Promise((resolve) => {
      httpServer.close(() => resolve());
      httpServer.closeAllConnections?.();
    });
  }

  return { httpServer, rooms, listen, close };
}
