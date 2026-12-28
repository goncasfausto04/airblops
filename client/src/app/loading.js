/**
 * Loading screen and the server's wake-up.
 *
 * The loading screen is the first thing on the page (markup and styles are
 * inline in index.html, so it shows before any script runs). It covers the boot
 * up to the menu, and later a map that is chosen before the menu has got it
 * ready. Singleplayer never waits for the server.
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
 *   mapReady(id, name, then) -> bool        whether a map can show at once; false: the rest is done behind the loading
 *                                           screen (which says `name`), then `then` runs, back on the menu
 *   await breathe()                         let the page draw and answer between two pieces of work
 *   await drawn()                           wait until what was just put on the page is on the screen
 */
import { Net } from '../net/net.js';
import { UI } from '../ui/index.js';
import { World } from '../world/index.js';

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

/** Let the page draw and answer before the next piece of work (a message, not a timer: hidden tabs slow those down). */
const channel = new MessageChannel(), queue = [];
channel.port1.onmessage = () => queue.shift()();
export const breathe = () => new Promise((go) => { queue.push(go); channel.port2.postMessage(0); });
/** Wait until the page has drawn what was just put on it (a hidden tab never does: not for long). */
export const drawn = () => new Promise((go) => { requestAnimationFrame(() => requestAnimationFrame(go)); setTimeout(go, 150); });

let loading = false;
/** Whether a map can show at once; if not, the loading screen covers what is left to do of it, and `then` runs after. */
export function mapReady(id, name, then) {
  if (!loading && World.built(id)) return true;
  if (!loading) loadMap(id, name, then);
  return false;
}
async function loadMap(id, name, then) {
  loading = true;
  document.getElementById('boot-status').textContent = `Loading ${name}…`;
  UI.setScreen('loading');
  await drawn();
  while (!World.prepare(id, World.mood(), 40)) await breathe();
  loading = false;
  UI.setScreen('menu');
  then();
}
