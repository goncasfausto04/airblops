/**
 * Loading screen: the first thing on the page (markup and styles are inline in
 * index.html, so it shows before any script runs). It covers the world build
 * and then, online, waits for the server: a free Render instance sleeps after
 * about 15 minutes without players and takes up to a minute to wake, so the
 * screen says so, counts the seconds and fills a bar against that minute. If the
 * browser refuses to send the requests at all (an ad blocker, a company filter,
 * no connection), it says that instead.
 *
 * API
 *   waitForServer() -> Promise<status>   resolves once the server answers
 *                                        (Net.wake() was started at boot)
 *   showLocked(message)                  permanent error, e.g. no server configured
 */
import { U } from '../core/utils.js';
import { Net } from '../net/net.js';
import { UI } from '../ui/index.js';

/** Before this, a quiet "connecting"; after it, the cold-start explanation. */
const SLOW_S = 1.5;
/** Typical cold start, for the progress bar. */
const EXPECTED_S = 60;
/** After this, say it is taking longer than usual (it keeps trying). */
const LONG_S = 100;

const HINT = 'The free server sleeps when nobody has played for 15 minutes. Waking it takes up to a minute, and only the first player of the day waits.';
const LONG_HINT = 'This is taking longer than usual. Still trying; if it never finishes, the server may be down.';
/** Attempts in a row that the browser refused to send: something blocks the server. */
const BLOCKED_AFTER = 3;
const BLOCKED_HINT = 'This browser is not letting the game reach its server. If you use an ad or tracker blocker (uBlock Origin, AdGuard, Brave Shields…), turn it off for this site. Otherwise check your internet connection, or ask IT whether onrender.com is blocked.';

export async function waitForServer() {
  const boot = U.$('boot'), status = U.$('boot-status'), hint = U.$('boot-hint');
  const bar = U.$('boot-bar'), track = U.$('boot-progress');
  UI.setScreen('loading');
  boot.classList.add('ready');                 // the world is built: let the map show through
  status.textContent = 'Connecting to the game server…';

  // Seconds since the page opened: the wake-up request started at boot, before the world build.
  const update = () => {
    const s = performance.now() / 1000;
    if (s < SLOW_S) return;
    track.classList.remove('busy');
    bar.style.width = `${Math.min(95, 6 + (s / EXPECTED_S) * 89)}%`;
    const blocked = Net.wakeProgress().unreachable >= BLOCKED_AFTER;
    status.textContent = blocked ? `Can't reach the game server… ${Math.round(s)} s` : `Waking up the game server… ${Math.round(s)} s`;
    hint.textContent = blocked ? BLOCKED_HINT : s < LONG_S ? HINT : LONG_HINT;
  };
  update();
  const timer = setInterval(update, 250);
  try {
    const health = await Net.wake();
    track.classList.remove('busy');
    bar.style.width = '100%';
    return health;
  } finally {
    clearInterval(timer);
  }
}

export function showLocked(message) {
  UI.setScreen('loading');
  U.$('boot').classList.add('ready', 'error');
  U.$('boot-status').textContent = message;
  U.$('boot-hint').textContent = '';
}
