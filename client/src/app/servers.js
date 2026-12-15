/**
 * Server browser (multiplayer, logged in): the open game servers of one mode,
 * and the form that opens a new one.
 *
 * The list comes from the Airblops server (Net.listServers) when the screen
 * opens, every few seconds while it stays open, and on Refresh. A full server
 * can't be picked. While the server is still waking up, the note under the list
 * says so (loading.js serverWait) and the list waits for it.
 *
 * Opening a server takes a name (default "<username>'s server"), the map and,
 * for free-for-all, how many players the bots fill up to and how good they are.
 * Arena 1v1 only takes the name: its map is the office and it holds two players, no bots.
 * Whoever is on a server plays its settings; it closes when its last player leaves.
 *
 * API
 *   wireServers(onEnter)   once; onEnter() runs after joining or opening a server was asked for
 *   openServers(mode)      'ffa' | 'zm' | 'ar': show that mode's servers and keep them fresh
 *   closeServers()         stop refreshing
 */
import { Sfx } from '../audio/sfx.js';
import { Config } from '../core/config.js';
import { U } from '../core/utils.js';
import { MAP_IDS, mapFor } from '../maps/index.js';
import { Net } from '../net/net.js';
import { serverWait } from './loading.js';
import { segmented } from './menu.js';

/** How often the open list refreshes itself (ms). */
const REFRESH_MS = 4000;
const SKILL = { 0.75: 'Easy', 1: 'Normal', 1.3: 'Hard' };
const MODE_NAME = { ffa: 'free-for-all', zm: 'zombies', ar: 'arena 1v1' };

let mode = 'ffa', open = false, list = null, failed = false, fetching = false, lastFetch = 0, timer = 0;
let onEnter = null, syncPlayers = null, syncSkill = null, syncMap = null;
let shownList = '', shownNote = '';

const skillName = (v) => SKILL[v] || (v < 0.9 ? 'Easy' : v > 1.15 ? 'Hard' : 'Normal');

function row(s) {
  const full = s.count >= s.max;
  const match = s.mode === 'ffa' ? `<span class="sr-match ffa-only"><b>${U.esc(mapFor(s.map).SHORT)}</b> · bots fill to ${s.players} · ${skillName(s.skill)}</span>`
    : s.mode === 'ar' ? '' : `<span class="sr-match zm-only"><b>${U.esc(mapFor(s.map).SHORT)}</b></span>`;
  return `<button class="srv-row${full ? ' full' : ''}" data-id="${U.esc(s.id)}" role="listitem"${full ? ' disabled' : ''}>` +
    `<span class="sr-name"><b>${U.esc(s.name)}</b><small>${full ? 'Full' : `ID ${U.esc(s.id)}`}</small></span>` +
    `<span class="sr-owner">${U.esc(s.owner)}</span>${match}` +
    `<span class="sr-count"><b>${s.count}</b>/${s.max}</span></button>`;
}

function renderList() {
  let markup;
  const wait = serverWait();
  if (list) {
    const mine = list.filter((s) => s.mode === mode);
    markup = mine.length ? mine.map(row).join('')
      : `<div class="srv-empty"><b>No ${MODE_NAME[mode]} servers open</b><span>Open one with the form on the right: your friends will see it here.</span></div>`;
  } else if (wait) {
    markup = `<div class="srv-empty"><b>${U.esc(wait.text)}</b><span>${U.esc(wait.hint)}</span></div>`;
  } else {
    markup = `<div class="srv-empty"><b>${failed ? 'Could not load the servers' : 'Looking for servers…'}</b>${failed ? '<span>Trying again in a few seconds.</span>' : ''}</div>`;
  }
  if (markup !== shownList) { shownList = markup; U.$('srv-list').innerHTML = markup; }

  const n = list ? list.filter((s) => s.mode === mode).length : 0;
  const note = wait && list ? wait.text
    : failed && list ? 'Could not refresh the list. Trying again…'
    : list ? `${n} open · the list refreshes by itself` : '';
  if (note !== shownNote) { shownNote = note; U.$('srv-note').textContent = note; }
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

export function wireServers(after) {
  onEnter = after;
  const prof = Config.profile, save = Config.saveProfile;
  syncPlayers = segmented('srv-players', prof.players, (v) => { prof.players = parseInt(v, 10); save(); });
  syncSkill = segmented('srv-skill', prof.skill, (v) => { prof.skill = parseFloat(v); save(); });
  U.$('srv-map').innerHTML = MAP_IDS.map((id) => `<button data-v="${id}">${U.esc(mapFor(id).SHORT)}</button>`).join('');
  syncMap = segmented('srv-map', prof.map, (v) => { prof.map = v; save(); });
  U.$('srv-refresh').onclick = () => { Sfx.play('ui'); lastFetch = 0; fetchList(); };
  U.$('srv-create').onclick = create;
  U.$('srv-name').onkeydown = (e) => { if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); create(); } };
  U.$('srv-list').onclick = (e) => {
    const btn = e.target.closest('.srv-row');
    if (btn && !btn.disabled) enter(() => Net.joinServer(btn.dataset.id));
  };
}

export function openServers(next) {
  mode = next;
  open = true;
  list = null; failed = false; lastFetch = 0;
  U.$('srv-name').placeholder = `${Net.username() || 'Player'}'s server`;
  syncPlayers?.(Config.profile.players);
  syncSkill?.(Config.profile.skill);
  syncMap?.(Config.profile.map);
  fetchList();
  clearInterval(timer);
  timer = setInterval(tick, 1000);
}

export function closeServers() {
  open = false;
  clearInterval(timer);
}
