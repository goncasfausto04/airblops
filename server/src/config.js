/**
 * Server configuration from environment variables.
 *
 *   GAME_PASSWORD     team password, needed to create an account (required:
 *                     index.js refuses to start without it)
 *   DATABASE_URL      PostgreSQL connection string for accounts (Supabase
 *                     "Session pooler" URI). Required on Render, whose disk is
 *                     wiped whenever the server sleeps. Without it (local
 *                     development) accounts go to ACCOUNTS_FILE.
 *   DATABASE_CA_CERT  optional: the database's root certificate (PEM) to verify TLS
 *   SESSION_SECRET    optional: key that signs login sessions. By default it is
 *                     derived from GAME_PASSWORD + DATABASE_URL, so changing the
 *                     team password also logs everyone out.
 *   ACCOUNTS_FILE     local account file                     default server/.data/accounts.json
 *   PORT              port to listen on (Render sets this)    default 8080
 *   HOST              interface to bind                       default 0.0.0.0
 *   ALLOWED_ORIGINS   comma-separated browser origins allowed to connect,    default: any origin
 *                     e.g. "https://airblops.vercel.app,https://airblops-*.vercel.app"
 *                     A `*` matches one host-name label (letters, digits, dashes),
 *                     which covers Vercel preview URLs.
 *   MAX_ROOMS         rooms open at the same time             default 200
 *   MAX_CONNECTIONS   simultaneous WebSocket connections      default 400
 *   RENDER            set by Render itself; makes DATABASE_URL required
 */
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { MAX_PLAYERS_PER_ROOM } from '../../shared/protocol.js';

const int = (value, fallback) => {
  const n = Number.parseInt(value ?? '', 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};
const list = (value) => String(value ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const str = (value) => String(value ?? '').trim();

/** Build the configuration from an environment object (defaults to process.env). */
export function loadConfig(env = process.env) {
  const gamePassword = str(env.GAME_PASSWORD), databaseUrl = str(env.DATABASE_URL);
  return {
    gamePassword,
    databaseUrl,
    databaseCaCert: str(env.DATABASE_CA_CERT),
    accountsFile: str(env.ACCOUNTS_FILE) || fileURLToPath(new URL('../.data/accounts.json', import.meta.url)),
    sessionSecret: str(env.SESSION_SECRET) ||
      createHash('sha256').update(`airblops-session-v1|${gamePassword}|${databaseUrl}`).digest('hex'),
    sessionTtlSeconds: 30 * 24 * 3600,
    onRender: Boolean(env.RENDER),
    port: int(env.PORT, 8080),
    host: env.HOST || '0.0.0.0',
    allowedOrigins: list(env.ALLOWED_ORIGINS),
    maxRooms: int(env.MAX_ROOMS, 200),
    maxConnections: int(env.MAX_CONNECTIONS, 400),
    maxPlayersPerRoom: MAX_PLAYERS_PER_ROOM,
    /** Ping interval; a client that misses one ping is disconnected. */
    heartbeatMs: 15_000,
    /** A connection must join a room within this time or it is closed. */
    joinTimeoutMs: 20_000,
    /** Wrong team passwords + wrong logins allowed per client address (see auth.js). */
    passwordAttempts: { maxFailures: 20, windowMs: 10 * 60_000 },
    /** Per-connection message budget (token bucket). A shotgun blast sends ~10 messages at once; a
     *  zombies host also sends the horde (10 Hz) and its events, a bot host the bots (12 Hz) and their hits. */
    rate: { perSecond: 120, burst: 240 }
  };
}
