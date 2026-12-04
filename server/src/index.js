/**
 * Airblops multiplayer server — entry point.
 *
 *   npm start          (from server/)   or   node server/src/index.js   (from the repo root)
 *
 * A small WebSocket relay: players join 4-character rooms and the server forwards
 * their (validated) game messages to the rest of the room. It keeps no game
 * state and needs no database. See README.md for the deployment on Render.
 */
import { loadConfig } from './config.js';
import { log } from './log.js';
import { createAirblopsServer } from './server.js';

const config = loadConfig();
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
