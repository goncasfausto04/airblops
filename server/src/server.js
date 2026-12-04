/**
 * Assemble the HTTP + WebSocket server without starting it (index.js starts it;
 * the tests create their own instances on random ports).
 *
 * Upgrade requests are accepted only on WS_PATH, from an allowed origin, and
 * while below MAX_CONNECTIONS. The game password is checked when a client
 * joins a room (connection.js) and by POST /auth (http.js), through one shared
 * check so wrong guesses count the same on both. A heartbeat pings every client and drops the
 * ones that did not answer the previous ping (e.g. a closed laptop lid).
 */
import http from 'node:http';
import { WebSocketServer } from 'ws';
import { MAX_MESSAGE_BYTES, WS_PATH } from '../../shared/protocol.js';
import { clientAddress, createPasswordCheck } from './auth.js';
import { handleConnection } from './connection.js';
import { createHttpHandler } from './http.js';
import { log } from './log.js';
import { createOriginCheck } from './origins.js';
import { Rooms } from './rooms.js';

export function createAirblopsServer(config) {
  const rooms = new Rooms(config);
  const originAllowed = createOriginCheck(config.allowedOrigins);
  const auth = createPasswordCheck(config.gamePassword, config.passwordAttempts);
  const httpServer = http.createServer(createHttpHandler({ rooms, auth, originAllowed }));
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
      const client = handleConnection(ws, { rooms, config, auth, address: clientAddress(req) });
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
