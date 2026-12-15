/**
 * Class lists (main menu and in-match picker), scoreboard and end-of-match results.
 * Zombies (mode 'ZM') shows other columns: status, kills and points; arena 1v1 ('AR') the rounds won.
 */
import { Config } from '../core/config.js';
import { U } from '../core/utils.js';
import { el, html, show, shown, text } from './dom.js';

export function renderClasses(onPick) {
  const current = Config.profile.classId;
  const item = (c, i) => {
    const b = document.createElement('button');
    b.className = 'class-item' + (c.id === current ? ' on' : '');
    b.innerHTML = `<span class="ci-num">${String(i + 1).padStart(2, '0')}</span><span class="ci-name">${U.esc(c.name)}</span>` +
      `<span class="ci-hp">${c.hp}<small>HP</small></span><span class="ci-meta">${U.esc(c.role)} · ${U.esc(Config.WEAPONS[c.primary].name)}</span>`;
    b.onclick = () => onPick(c);
    return b;
  };
  el['class-list'].replaceChildren(...Config.CLASSES.map(item));
  el['loadout-list'].replaceChildren(...Config.CLASSES.map(item));

  // Class screen: the class, its two guns with stat bars, its perk
  const c = Config.classById(current);
  const stat = (label, v) => `<div class="stat"><span>${label}</span><i><b style="width:${v}%;--w:${Math.max(1, v)}"></b></i></div>`;
  const weapon = (slot, w) => `<div class="cd-weapon"><div class="cd-slot">${slot} · ${U.esc(w.category)}</div><div class="cd-wname">${U.esc(w.name)}</div>` +
    stat('Damage', w.stats.damage) + stat('Fire rate', w.stats.rate) + stat('Range', w.stats.range) + stat('Mobility', w.stats.mobility) + '</div>';
  el['class-detail'].innerHTML =
    `<div class="cd-head"><span class="eyebrow">${U.esc(c.role)}</span><h3>${U.esc(c.name)}</h3></div>` +
    `<div class="cd-chips"><div><small>Health</small><b>${c.hp}</b></div><div><small>Speed</small><b>${Math.round(c.speed * 100)}%</b></div>` +
    `<div><small>Frags</small><b>${c.grenades}</b></div></div>` +
    weapon('Primary', Config.WEAPONS[c.primary]) + weapon('Secondary', Config.WEAPONS[c.secondary]) +
    `<div class="cd-perk"><span class="eyebrow">Perk</span><b>${U.esc(c.perk)}</b><span>${U.esc(c.perkDesc)}</span></div>` +
    '<div class="cd-extra">Also carries an M9 bayonet</div>';
}

/** Table rows: the first column is the name, `cols` produce the rest. */
function rowsHtml(rows, cols) {
  return rows.map((r) => {
    const cells = cols.map((c) => `<td>${U.esc(c(r))}</td>`).join('');
    return `<tr class="${r.me ? 'me' : ''}"><td>${U.esc(r.name)}</td>${cells}</tr>`;
  }).join('');
}

const head = (labels) => `<tr>${labels.map((l) => `<th>${l}</th>`).join('')}</tr>`;

export function scoreboard(visible, data) {
  show('scoreboard', visible);
  if (!visible || !data) return;
  const zm = data.mode === 'ZM', ar = data.mode === 'AR';
  text('sb-title', data.title);
  text('sb-time', zm ? data.time : U.fmtTime(data.timeLeft));
  if (shown.sbMode !== data.mode) {
    shown.sbMode = data.mode;
    el['sb-head'].innerHTML = zm ? head(['Player', 'Status', 'Kills', 'Points']) : ar ? head(['Player', 'Weapon', 'Rounds', 'Kills', 'Deaths']) : head(['Player', 'Weapon', 'Kills', 'Deaths', 'K/D', 'Score']);
  }
  // Called every frame while Tab is held: html() only touches the DOM when a row changed
  html('sb-body', zm
    ? rowsHtml(data.rows, [(r) => r.state, (r) => r.kills, (r) => r.score.toLocaleString()])
    : ar ? rowsHtml(data.rows, [(r) => r.weapon, (r) => r.rounds, (r) => r.kills, (r) => r.deaths]) : rowsHtml(data.rows, [
      (r) => r.weapon, (r) => r.kills, (r) => r.deaths, (r) => (r.kills / Math.max(1, r.deaths)).toFixed(2), (r) => r.score
    ]));
}

export function results(d) {
  const zm = d.mode === 'ZM', ar = d.mode === 'AR';
  el['res-title'].textContent = d.title;
  el['res-title'].className = d.win ? 'win' : d.draw ? '' : 'loss';
  el['res-sub'].textContent = d.sub;
  el['res-mode'].textContent = d.modeLabel;
  el['res-stats'].innerHTML = d.stats.map(([k, v]) => `<div><small>${U.esc(k)}</small><b>${U.esc(v)}</b></div>`).join('');
  el['res-head'].innerHTML = zm ? head(['Player', 'Kills', 'Points']) : ar ? head(['Player', 'Rounds', 'Kills', 'Deaths']) : head(['Player', 'Kills', 'Deaths', 'Score']);
  el['res-body'].innerHTML = zm
    ? rowsHtml(d.rows, [(r) => r.kills, (r) => r.score.toLocaleString()])
    : ar ? rowsHtml(d.rows, [(r) => r.rounds, (r) => r.kills, (r) => r.deaths]) : rowsHtml(d.rows, [(r) => r.kills, (r) => r.deaths, (r) => r.score]);
  resultsNote(d.note || '');
}

/** A line under the results (zombies: your record). */
export function resultsNote(t) {
  el['res-note'].textContent = t;
  el['res-note'].hidden = !t;
}
