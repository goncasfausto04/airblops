/**
 * Loading screen and the server's wake-up.
 *
 * The loading screen is the first thing on the page (markup and styles are
 * inline in index.html, so it shows before any script runs). It only covers the
 * world build: the menu comes straight after, and singleplayer never waits for
 * the server.
 *
 * Multiplayer does: a free Render instance sleeps after about 15 minutes without
 * players and takes up to a minute to wake. Net.wake() starts at boot, so it is
 * usually awake by the time someone opens the server browser; when it isn't,
 * the login screen and the server browser say so with serverWait(). If the
 * browser refuses to send the requests at all (an ad blocker, a company filter,
 * no connection), it says that instead.
 *
 * API
 *   serverWait() -> { text, hint } | null   null once the server has answered (or offline)
 */
import { Net } from '../net/net.js';

/** Typical cold start. */
const EXPECTED_S = 60;
/** After this, say it is taking longer than usual (it keeps trying). */
const LONG_S = 100;
/** Attempts in a row that the browser refused to send: something blocks the server. */
const BLOCKED_AFTER = 3;

const HINT = `The free server sleeps when nobody has played for 15 minutes. Waking it takes up to ${EXPECTED_S} s, and only the first player of the day waits.`;
const LONG_HINT = 'This is taking longer than usual. Still trying; if it never finishes, the server may be down.';
const BLOCKED_HINT = 'This browser is not letting the game reach its server. If you use an ad or tracker blocker (uBlock Origin, AdGuard, Brave Shields…), turn it off for this site. Otherwise check your internet connection, or ask IT whether onrender.com is blocked.';

export function serverWait() {
  if (Net.mode() !== 'online' || Net.awake()) return null;
  Net.wake();
  const s = Math.round((performance.now() - Net.wakeStarted()) / 1000);
  if (Net.wakeProgress().unreachable >= BLOCKED_AFTER) return { text: `Can't reach the game server… ${s} s`, hint: BLOCKED_HINT };
  return { text: s < 2 ? 'Connecting to the game server…' : `Waking up the game server… ${s} s`, hint: s < LONG_S ? HINT : LONG_HINT };
}
