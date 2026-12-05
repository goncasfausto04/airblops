/**
 * Where the multiplayer server lives.
 *
 * Set at build time with the VITE_SERVER_URL environment variable (Vercel project
 * settings, or client/.env for local development), e.g.
 *   VITE_SERVER_URL=https://airblops-server.onrender.com
 *
 * The value is forgiving: a missing scheme means https, any path is dropped, and
 * http becomes https when the page itself is https (browsers block ws:// there).
 *
 * In development builds only, `?server=<url>` in the page URL overrides it and
 * `?server=` (empty) forces local mode. Production builds always use
 * VITE_SERVER_URL, so the password screen cannot be skipped from the address bar.
 *
 * An empty value means "no server": rooms then only connect tabs of the same
 * browser (see transports/local.js), and a production build stays locked
 * because nothing can check the password (see app/gate.js).
 */

/** Turn a configured URL into a WebSocket origin (ws(s)://host[:port]), or '' if unusable. */
function normalize(value) {
  let raw = String(value ?? '').trim();
  if (!raw) return '';
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) raw = 'https://' + raw;
  let url;
  try { url = new URL(raw); } catch { return ''; }
  if (!/^(https?|wss?):$/.test(url.protocol)) return '';
  const secure = url.protocol === 'https:' || url.protocol === 'wss:' || location.protocol === 'https:';
  return `${secure ? 'wss' : 'ws'}://${url.host}`;
}

/** WebSocket base URL (no trailing slash), or '' for local mode. */
export function serverUrl() {
  const override = import.meta.env.DEV ? new URLSearchParams(location.search).get('server') : null;
  return normalize(override ?? import.meta.env.VITE_SERVER_URL);
}

/** Same server as an http(s) URL (for /status and the account routes). */
export const httpUrl = (wsUrl) => wsUrl.replace(/^ws(s?):\/\//i, 'http$1://');
