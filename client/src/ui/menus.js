/**
 * Class lists (main menu and in-match picker), scoreboard and end-of-match results.
 */
import { Config } from '../core/config.js';
import { U } from '../core/utils.js';
import { el, show, text } from './dom.js';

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

export function scoreboard(visible, data) {
  show('scoreboard', visible);
  if (!visible || !data) return;
  text('sb-title', data.title);
  text('sb-time', U.fmtTime(data.timeLeft));
  el['sb-body'].innerHTML = rowsHtml(data.rows, data.mode, [
    (r) => r.weapon, (r) => r.kills, (r) => r.deaths, (r) => (r.kills / Math.max(1, r.deaths)).toFixed(2), (r) => r.score
  ]);
}

export function results(d) {
  el['res-title'].textContent = d.title;
  el['res-title'].className = d.win ? 'win' : 'loss';
  el['res-sub'].textContent = d.sub;
  el['res-mode'].textContent = d.modeLabel;
  el['res-stats'].innerHTML = d.stats.map(([k, v]) => `<div><small>${U.esc(k)}</small><b>${U.esc(v)}</b></div>`).join('');
  el['res-body'].innerHTML = rowsHtml(d.rows, d.mode, [(r) => r.kills, (r) => r.deaths, (r) => r.score]);
}
