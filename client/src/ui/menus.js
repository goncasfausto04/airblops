/**
 * Class lists (main menu and in-match picker), scoreboard and end-of-match results.
 * Zombies (mode 'ZM') shows other columns: status, kills and points.
 */
import { Config } from '../core/config.js';
import { U } from '../core/utils.js';
import { el, html, show, shown, text } from './dom.js';

export function renderClasses(onPick) {
  const current = Config.profile.classId;
  const item = (c) => {
    const b = document.createElement('button');
    b.className = 'class-item' + (c.id === current ? ' on' : '');
    b.innerHTML = `<span class="name">${U.esc(c.name)}</span><span class="hp">${c.hp} HP</span>` +
      `<span class="meta">${U.esc(c.role)} · ${U.esc(Config.WEAPONS[c.primary].name)}</span>`;
    b.onclick = () => onPick(c);
    return b;
  };
  el['class-list'].replaceChildren(...Config.CLASSES.map(item));
  el['loadout-list'].replaceChildren(...Config.CLASSES.map(item));

  const c = Config.classById(current);
  const stat = (label, v) => `<div class="stat"><span>${label}</span><i><b style="width:${v}%"></b></i></div>`;
  const weapon = (w) => `<div><div class="w-cat">${U.esc(w.category)}</div><div class="w-name">${U.esc(w.name)}</div>` +
    stat('Damage', w.stats.damage) + stat('Fire rate', w.stats.rate) + stat('Range', w.stats.range) + stat('Mobility', w.stats.mobility) + '</div>';
  el['class-detail'].innerHTML = weapon(Config.WEAPONS[c.primary]) + weapon(Config.WEAPONS[c.secondary]) +
    `<div class="perk"><b>${U.esc(c.perk)}.</b> ${U.esc(c.perkDesc)} ${c.grenades} frag grenades, butterfly knife.</div>`;
}

/** Table rows: first column is the (team-dotted) name, `cols` produce the rest. */
function rowsHtml(rows, mode, cols) {
  return rows.map((r) => {
    const team = mode === 'TDM' ? `<span class="team ${r.team === 'A' ? 'team-a' : 'team-b'}"></span>` : '';
    const cells = cols.map((c) => `<td>${U.esc(c(r))}</td>`).join('');
    return `<tr class="${r.me ? 'me' : ''}"><td>${team}${U.esc(r.name)}</td>${cells}</tr>`;
  }).join('');
}

const head = (labels) => `<tr>${labels.map((l) => `<th>${l}</th>`).join('')}</tr>`;

export function scoreboard(visible, data) {
  show('scoreboard', visible);
  if (!visible || !data) return;
  const zm = data.mode === 'ZM';
  text('sb-title', data.title);
  text('sb-time', zm ? data.time : U.fmtTime(data.timeLeft));
  if (shown.sbMode !== data.mode) {
    shown.sbMode = data.mode;
    el['sb-head'].innerHTML = zm ? head(['Player', 'Status', 'Kills', 'Points']) : head(['Player', 'Weapon', 'Kills', 'Deaths', 'K/D', 'Score']);
  }
  // Called every frame while Tab is held: html() only touches the DOM when a row changed
  html('sb-body', zm
    ? rowsHtml(data.rows, data.mode, [(r) => r.state, (r) => r.kills, (r) => r.score.toLocaleString()])
    : rowsHtml(data.rows, data.mode, [
      (r) => r.weapon, (r) => r.kills, (r) => r.deaths, (r) => (r.kills / Math.max(1, r.deaths)).toFixed(2), (r) => r.score
    ]));
}

export function results(d) {
  const zm = d.mode === 'ZM';
  el['res-title'].textContent = d.title;
  el['res-title'].className = d.win ? 'win' : 'loss';
  el['res-sub'].textContent = d.sub;
  el['res-mode'].textContent = d.modeLabel;
  el['res-stats'].innerHTML = d.stats.map(([k, v]) => `<div><small>${U.esc(k)}</small><b>${U.esc(v)}</b></div>`).join('');
  el['res-head'].innerHTML = zm ? head(['Player', 'Kills', 'Points']) : head(['Player', 'Kills', 'Deaths', 'Score']);
  el['res-body'].innerHTML = zm
    ? rowsHtml(d.rows, d.mode, [(r) => r.kills, (r) => r.score.toLocaleString()])
    : rowsHtml(d.rows, d.mode, [(r) => r.kills, (r) => r.deaths, (r) => r.score]);
  resultsNote(d.note || '');
}

/** A line under the results (zombies: your record). */
export function resultsNote(t) {
  el['res-note'].textContent = t;
  el['res-note'].hidden = !t;
}
