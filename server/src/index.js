/**
 * Airblops multiplayer server — entry point.
 *
 *   npm start          (from server/)   or   node server/src/index.js   (from the repo root)
 *
 * A small WebSocket relay: players join 4-character rooms and the server forwards
 * their (validated) game messages to the rest of the room. It keeps no game
 * state and needs no database. See DEPLOY.md for the deployment on Render.
 *
 * GAME_PASSWORD is required: every player must enter it, so the server will not
 * start without one (fail closed rather than run an open server by mistake).
 */
import { loadConfig } from './config.js';
import { log } from './log.js';
import { createAirblopsServer } from './server.js';

const config = loadConfig();
if (!config.gamePassword) {
  log.error('config', {
    problem: 'GAME_PASSWORD is not set, and every player must enter it, so the server will not start.',
    fix: 'Render: your service > Environment > add GAME_PASSWORD. Local: put GAME_PASSWORD=... in server/.env (see server/.env.example).'
  });
  process.exit(1);
}
const server = createAirblopsServer(config);
const port = await server.listen();
log.info('listening', {
  port,
  allowedOrigins: config.allowedOrigins.length ? config.allowedOrigins : 'any',
  maxRooms: config.maxRooms,
  maxConnections: config.maxConnections
});

// Render sends SIGTERM before replacing an instance during a deploy.
let stopping = false;
async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  log.info('shutdown', { signal });
  await server.close();
  process.exit(0);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
