/**
 * Server configuration from environment variables (all optional).
 *
 *   GAME_PASSWORD     password every player must enter (required: index.js
 *                     refuses to start without it; tests pass it directly)
 *   PORT              port to listen on (Render sets this automatically)    default 8080
 *   HOST              interface to bind                                      default 0.0.0.0
 *   ALLOWED_ORIGINS   comma-separated browser origins allowed to connect,    default: any origin
 *                     e.g. "https://airblops.vercel.app,https://airblops-*.vercel.app"
 *                     A `*` matches one host-name label (letters, digits, dashes),
 *                     which covers Vercel preview URLs.
 *   MAX_ROOMS         rooms open at the same time                            default 200
 *   MAX_CONNECTIONS   simultaneous WebSocket connections                     default 400
 */
import { MAX_PLAYERS_PER_ROOM } from '../../shared/protocol.js';

const int = (value, fallback) => {
  const n = Number.parseInt(value ?? '', 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};
const list = (value) => String(value ?? '').split(',').map((s) => s.trim()).filter(Boolean);

/** Build the configuration from an environment object (defaults to process.env). */
export function loadConfig(env = process.env) {
  return {
    gamePassword: String(env.GAME_PASSWORD ?? '').trim(),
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
    /**
     * Wrong-password budget per client address. Generous because a whole office
     * can share one public address; it only has to make guessing impractical.
     */
    passwordAttempts: { maxFailures: 20, windowMs: 10 * 60_000 },
    /** Per-connection message budget (token bucket). A shotgun blast sends ~10 messages at once. */
    rate: { perSecond: 60, burst: 120 }
  };
}
