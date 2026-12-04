/**
 * Plain HTTP routes (everything that is not the WebSocket upgrade).
 *
 *   GET /health   JSON status, used by Render's health check and by the game
 *                 client to wake a sleeping free-tier instance (CORS-enabled)
 *   GET /         short description
 */
import { PROTOCOL_VERSION } from '../../shared/protocol.js';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS' };

function send(res, status, body, type) {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...CORS });
  res.end(body);
}

export function createHttpHandler({ rooms, startedAt = Date.now() }) {
  return (req, res) => {
    const { pathname } = new URL(req.url ?? '/', 'http://localhost');
    if (req.method === 'OPTIONS') {
      res.writeHead(204, CORS);
      res.end();
    } else if (req.method === 'GET' && pathname === '/health') {
      const body = { ok: true, protocol: PROTOCOL_VERSION, uptimeSeconds: Math.round((Date.now() - startedAt) / 1000), ...rooms.stats() };
      send(res, 200, JSON.stringify(body), 'application/json');
    } else if (req.method === 'GET' && pathname === '/') {
      send(res, 200, 'Airblops multiplayer server. Game clients connect with a WebSocket to /ws.\n', 'text/plain; charset=utf-8');
    } else {
      send(res, 404, 'Not found\n', 'text/plain; charset=utf-8');
    }
  };
}
