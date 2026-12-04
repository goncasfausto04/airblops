/**
 * Where the multiplayer server lives.
 *
 * Set at build time with the VITE_SERVER_URL environment variable (Vercel project
 * settings, or client/.env for local development), e.g.
 *   VITE_SERVER_URL=https://airblops-server.onrender.com
 *
 * For testing, `?server=<url>` in the page URL overrides it, and `?server=` (empty)
 * forces local mode.
 *
 * http(s) URLs are converted to ws(s). An empty value means "no server": rooms
 * then only connect tabs of the same browser (see transports/local.js).
 */

/** WebSocket base URL (no trailing slash), or '' for local mode. */
export function serverUrl() {
  const override = new URLSearchParams(location.search).get('server');
  const raw = (override ?? import.meta.env.VITE_SERVER_URL ?? '').trim().replace(/\/+$/, '');
  if (!raw) return '';
  return raw.replace(/^http(s?):\/\//i, 'ws$1://');
}

/** Same server as an http(s) URL (for the /health wake-up request). */
export const httpUrl = (wsUrl) => wsUrl.replace(/^ws(s?):\/\//i, 'http$1://');
