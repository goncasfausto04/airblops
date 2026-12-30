/**
 * Loading screen and the server's wake-up.
 *
 * The loading screen is the first thing on the page (markup and styles are
 * inline in index.html, so it shows before any script runs). It covers the boot
 * up to the menu, and later only the way into a match whose map the menu hasn't
 * got ready yet: the map's picture and name, how far it is, and a tip. The menu
 * itself never waits for a map. Singleplayer never waits for the server.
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
 *   bootProgress(part)                      the boot's bar, 0 to 1
 *   await loadMap({ map, mood, mode, label, guns }, wanted)   the rest of what a map needs, behind the loading screen, which
 *                                           still shows at the end; false if `wanted()` stopped being true on the way.
 *                                           mode: 'ffa' | 'zm' | 'ar' | 'gg'; label: the line over the map's name;
 *                                           guns: weapon ids to have ready in everyone's hands as well
 *   mapLoading()                            whether that is going on: nothing is drawn and no other map is worked on
 *   await breathe()                         let the page draw and answer between two pieces of work
 *   await drawn()                           wait until what was just put on the page is on the screen
 */
import { Characters } from '../characters/characters.js';
import { mapFor } from '../maps/index.js';
import { Net } from '../net/net.js';
import { UI } from '../ui/index.js';
import { World } from '../world/index.js';
import { fetchPicture, loadingPicture } from './pictures.js';
import { tipFor } from './tips.js';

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

const $ = (id) => document.getElementById(id);
let shown = 0;
/** The bar, 0 to 1: a transform, so it glides on while a script is busy. It never goes back. */
function progress(part, from = shown) {
  shown = Math.max(from, Math.min(1, part));
  const box = $('boot-progress'), percent = Math.round(shown * 100);
  box.classList.remove('busy');
  box.setAttribute('aria-valuenow', percent);
  $('boot-bar').style.transform = `scaleX(${shown.toFixed(3)})`;
  $('boot-part').textContent = `${percent}%`;
}
export const bootProgress = (part) => progress(part);

let loading = false;
export const mapLoading = () => loading;

/** How long a turn of the work lasts, in milliseconds: nothing else is drawn meanwhile, but the page still answers. */
const TURN = 40;
export async function loadMap({ map, mood, mode, label, guns = null }, wanted) {
  loading = true;
  const pic = $('boot-pic'), url = loadingPicture(map, mood);
  $('boot').dataset.mode = mode;
  $('boot-label').textContent = label;
  $('boot-title').textContent = mapFor(map).NAME;
  $('boot-status').textContent = 'Loading…';
  $('boot-hint').textContent = tipFor(mode);
  pic.classList.remove('in');
  pic.style.backgroundImage = url ? `url(${url})` : '';
  fetchPicture(url).then(() => pic.classList.toggle('in', !!url));
  progress(World.progress(map, mood), 0);
  UI.setScreen('loading');
  await drawn();
  while (wanted() && !World.prepare(map, mood, TURN)) { progress(World.progress(map, mood)); await breathe(); }
  // (last, once the map's lights are in: the guns' shaders are compiled for them)
  if (guns && wanted()) await Characters.prepare(guns);
  loading = false;
  return wanted();
}
