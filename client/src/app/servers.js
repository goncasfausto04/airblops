/**
 * Server browser (multiplayer, logged in): the open game servers of one mode,
 * and the form that opens a new one.
 *
 * The list comes from the Airblops server (Net.listServers) when the screen
 * opens, every few seconds while it stays open, and on Refresh. A full server
 * can't be picked; clicking any other joins it. The tabs above the list switch
 * mode and say how many servers each has open, so a friend's server in another
 * mode isn't missed. "Open and join" is the highlighted button only when there
 * is nothing to join. While the server is still waking up, the note under the list
 * says so (loading.js serverWait) and the list waits for it.
 *
 * Opening a server takes a name (default "<username>'s server"), the map and,
 * for free-for-all and gun game, how many players the bots fill up to and how good they are.
 * Arena 1v1 only takes the name: its map is the office and it holds two players, no bots.
 * Whoever is on a server plays its settings; it closes when its last player leaves.
 *
 * API
 *   wireServers(onEnter, onMode)   once; onEnter() runs after joining or opening a server was asked for,
 *                          onMode(mode) when a tab is picked (it should call openServers again)
 *   openServers(mode)      'ffa' | 'zm' | 'ar' | 'gg': show that mode's servers and keep them fresh
 *   closeServers()         stop refreshing
 */
import { mapIn, mapsFor } from '@shared/protocol.js';
import { Sfx } from '../audio/sfx.js';
import { Config } from '../core/config.js';
import { U } from '../core/utils.js';
import { mapFor } from '../maps/index.js';
import { Net } from '../net/net.js';
import { serverWait } from './loading.js';
import { mapBackground, mapButtons, segmented } from './menu.js';

/** How often the open list refreshes itself (ms). */
const REFRESH_MS = 4000;
const SKILL = { 0.75: 'Easy', 1: 'Normal', 1.3: 'Hard' };
const MODE_NAME = { ffa: 'Free-for-all', zm: 'Zombies', ar: 'Arena 1v1', gg: 'Gun game' };

let mode = 'ffa', open = false, list = null, failed = false, fetching = false, lastFetch = 0, timer = 0;
let onEnter = null, syncPlayers = null, syncSkill = null;
let shownList = '', shownNote = '', shownTabs = '';

/** Zombies is played by night. */
const moodOf = (m) => (m === 'zm' ? 'night' : 'day');
const skillName = (v) => SKILL[v] || (v < 0.9 ? 'Easy' : v > 1.15 ? 'Hard' : 'Normal');

function row(s) {
  const full = s.count >= s.max;
  const match = s.mode === 'ar' ? '' : `<span class="sr-match"><b>${U.esc(mapFor(s.map).SHORT)}</b>${s.mode === 'zm' ? '' : `<small>Bots fill to ${s.players} · ${skillName(s.skill)}</small>`}</span>`;
  return `<button class="srv-row${full ? ' full' : ''}" data-id="${U.esc(s.id)}" role="listitem"${full ? ' disabled' : ''}>` +
    `<span class="sr-map" style="${mapBackground(s.map, moodOf(s.mode))}"></span>` +
    `<span class="sr-name"><b>${U.esc(s.name)}</b><small>Opened by ${U.esc(s.owner)} · ID ${U.esc(s.id)}</small></span>${match}` +
    `<span class="sr-count"><b>${s.count}</b>/${s.max}</span><span class="sr-join">${full ? 'Full' : 'Join'}</span></button>`;
}

/** The mode tabs, each with how many servers it has open (no number until the list is here, or for none). */
function renderTabs() {
  const markup = Object.keys(MODE_NAME).map((m) => {
    const n = list ? list.filter((s) => s.mode === m).length : 0;
    return `<button data-v="${m}" class="${m === mode ? 'on' : ''}" aria-pressed="${m === mode}">${MODE_NAME[m]}${n ? ` <b aria-label="${n} open">${n}</b>` : ''}</button>`;
  }).join('');
  if (markup !== shownTabs) { shownTabs = markup; U.$('srv-modes').innerHTML = markup; }
}

function renderList() {
  let markup;
  const mine = list ? list.filter((s) => s.mode === mode) : [];
  const wait = serverWait();
  if (list) {
    markup = mine.length ? mine.map(row).join('')
      : `<div class="srv-empty"><b>No ${MODE_NAME[mode]} servers open</b><span>Open the first one: your friends will see it in this list.</span></div>`;
  } else if (wait) {
    markup = `<div class="srv-empty"><b>${U.esc(wait.text)}</b><span>${U.esc(wait.hint)}</span></div>`;
  } else {
    markup = `<div class="srv-empty"><b>${failed ? 'Could not load the servers' : 'Looking for servers…'}</b>${failed ? '<span>Trying again in a few seconds.</span>' : ''}</div>`;
  }
  if (markup !== shownList) { shownList = markup; U.$('srv-list').innerHTML = markup; }

  const note = wait && list ? wait.text
    : failed && list ? 'Could not refresh the list. Trying again…'
    : list ? `${mine.length} open · the list refreshes by itself` : '';
  if (note !== shownNote) { shownNote = note; U.$('srv-note').textContent = note; }
  U.$('srv-create').classList.toggle('primary', !!list && !mine.some((s) => s.count < s.max));
  renderTabs();
}

async function fetchList() {
  if (fetching || !Net.awake()) { renderList(); return; }
  fetching = true;
  lastFetch = Date.now();
  const servers = await Net.listServers();
  fetching = false;
  if (!open) return;
  if (servers) { list = servers; failed = false; } else failed = true;
  renderList();
}

function tick() {
  if (!open) return;
  if (Date.now() - lastFetch >= REFRESH_MS) fetchList(); else renderList();
}

function enter(go) {
  Sfx.play('ui');
  go();
  onEnter?.();
}

function create() {
  const prof = Config.profile;
  const spec = { name: U.$('srv-name').value.trim() || `${Net.username() || 'Player'}'s server`, mode, map: prof.map, players: prof.players, skill: prof.skill };
  enter(() => Net.createServer(spec));
}

export function wireServers(after, onMode) {
  onEnter = after;
  const prof = Config.profile, save = Config.saveProfile;
  syncPlayers = segmented('srv-players', prof.players, (v) => { prof.players = parseInt(v, 10); save(); });
  syncSkill = segmented('srv-skill', prof.skill, (v) => { prof.skill = parseFloat(v); save(); });
  U.$('srv-refresh').onclick = () => { Sfx.play('ui'); lastFetch = 0; fetchList(); };
  U.$('srv-create').onclick = create;
  U.$('srv-name').onkeydown = (e) => { if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); U.$('srv-create').click(); } };
  U.$('srv-list').onclick = (e) => {
    const btn = e.target.closest('.srv-row');
    if (btn && !btn.disabled) enter(() => Net.joinServer(btn.dataset.id));
  };
  U.$('srv-modes').onclick = (e) => {
    const btn = e.target.closest('button');
    if (btn && btn.dataset.v !== mode) onMode(btn.dataset.v);
  };
}

export function openServers(next) {
  mode = next;
  if (!open) list = null;   // (from another tab, the list has every mode's servers already)
  open = true;
  failed = false; lastFetch = 0;
  U.$('srv-name').placeholder = `${Net.username() || 'Player'}'s server`;
  syncPlayers?.(Config.profile.players);
  syncSkill?.(Config.profile.skill);
  // (each mode has its own maps)
  U.$('srv-map').innerHTML = mapButtons(mapsFor(mode), moodOf(mode));
  segmented('srv-map', mapIn(mode, Config.profile.map), (v) => { Config.profile.map = v; Config.saveProfile(); });
  fetchList();
  clearInterval(timer);
  timer = setInterval(tick, 1000);
}

export function closeServers() {
  open = false;
  clearInterval(timer);
}
