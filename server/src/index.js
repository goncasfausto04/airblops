/**
 * Airblops multiplayer server — entry point.
 *
 *   npm start          (from server/)   or   node server/src/index.js   (from the repo root)
 *
 * A small WebSocket relay with accounts: players log in, join 4-character
 * rooms, and the server forwards their (validated) game messages to the rest
 * of the room. README.md explains the deployment on Render + Supabase.
 *
 * Fails closed: without GAME_PASSWORD (needed to create accounts), or on Render
 * without DATABASE_URL (accounts would vanish whenever the server sleeps), it
 * refuses to start. A database that is merely unreachable does not stop it:
 * logged-in players keep playing and the account routes answer 503.
 */
import { loadConfig } from './config.js';
import { log } from './log.js';
import { createAirblopsServer } from './server.js';
import { createStore } from './store/index.js';

const config = loadConfig();
function refuse(problem, fix) {
  log.error('config', { problem, fix });
  process.exit(1);
}
if (!config.gamePassword) {
  refuse('GAME_PASSWORD is not set, and creating an account needs it, so the server will not start.',
    'Render: your service > Environment > add GAME_PASSWORD. Local: put GAME_PASSWORD=... in server/.env (see server/.env.example).');
}
if (config.onRender && !config.databaseUrl) {
  refuse('DATABASE_URL is not set. Accounts need a database: Render wipes its disk whenever the server sleeps.',
    'Create a Supabase project, copy its "Session pooler" connection string, and add it on Render as DATABASE_URL (see README.md).');
}

const store = createStore(config);
try {
  await store.init();
  log.info('accounts', { store: store.kind });
} catch (err) {
  log.error('accounts-unavailable', {
    store: store.kind, message: err.message,
    hint: 'Check DATABASE_URL (Session pooler URI, real password) and that the Supabase project is not paused.'
  });
}

const server = createAirblopsServer(config, { store });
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
  await store.close().catch(() => {});
  process.exit(0);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
