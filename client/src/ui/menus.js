/**
 * Scoreboard and end-of-match results.
 * Zombies (mode 'ZM') shows other columns: status, kills and points; arena 1v1 ('AR') the rounds won;
 * gun game ('GG') each one's place on the list and its gun.
 */
import { Config } from '../core/config.js';
import { S } from '../core/state.js';
import { U } from '../core/utils.js';
import { GUNGAME, gunAt, hasWon } from '../match/gungame-rules.js';
import { el, html, show, shown, text } from './dom.js';

/** Gun game's rows (the only ones with a `place`, from 0): who won, the place, and its gun (not a knife held for a moment). */
const finished = (r) => r.place !== undefined && hasWon(r.gg);
const placeOf = (r) => (finished(r) ? 'Finished' : `${r.place + 1} / ${GUNGAME.count}`);
const stepGun = (r) => Config.WEAPONS[S.game.gg && gunAt(S.game.gg.order, r.place)]?.name ?? r.weapon;

/** Table rows: the first column is the name (with the account's level, if it has one), `cols` produce the rest. */
function rowsHtml(rows, cols) {
  return rows.map((r) => {
    const cells = cols.map((c) => `<td>${U.esc(c(r))}</td>`).join('');
    const lvl = r.level ? `<span class="sb-lvl" title="Level ${r.level}">${r.level}</span>` : '';
    return `<tr class="${r.me ? 'me' : ''}${finished(r) ? ' won' : ''}"><td>${lvl}${U.esc(r.name)}</td>${cells}</tr>`;
  }).join('');
}

const head = (labels) => `<tr>${labels.map((l) => `<th>${l}</th>`).join('')}</tr>`;

export function scoreboard(visible, data) {
  show('scoreboard', visible);
  if (!visible || !data) return;
  const zm = data.mode === 'ZM', ar = data.mode === 'AR', gg = data.mode === 'GG';
  text('sb-title', data.title);
  text('sb-time', zm ? data.time : U.fmtTime(data.timeLeft));
  if (shown.sbMode !== data.mode) {
    shown.sbMode = data.mode;
    el['sb-head'].innerHTML = zm ? head(['Player', 'Status', 'Kills', 'Points']) : ar ? head(['Player', 'Weapon', 'Rounds', 'Kills', 'Deaths']) : gg ? head(['Player', 'Place', 'Weapon', 'Kills', 'Deaths', 'K/D']) : head(['Player', 'Weapon', 'Kills', 'Deaths', 'K/D', 'Score']);
  }
  // Called every frame while Tab is held: html() only touches the DOM when a row changed
  html('sb-body', zm
    ? rowsHtml(data.rows, [(r) => r.state, (r) => r.kills, (r) => r.score.toLocaleString()])
    : ar ? rowsHtml(data.rows, [(r) => r.weapon, (r) => r.rounds, (r) => r.kills, (r) => r.deaths])
    : gg ? rowsHtml(data.rows, [placeOf, stepGun, (r) => r.kills, (r) => r.deaths, (r) => (r.kills / Math.max(1, r.deaths)).toFixed(2)]) : rowsHtml(data.rows, [
      (r) => r.weapon, (r) => r.kills, (r) => r.deaths, (r) => (r.kills / Math.max(1, r.deaths)).toFixed(2), (r) => r.score
    ]));
}

export function results(d) {
  const zm = d.mode === 'ZM', ar = d.mode === 'AR', gg = d.mode === 'GG';
  el['res-title'].textContent = d.title;
  el['res-title'].className = d.win ? 'win' : d.draw ? '' : 'loss';
  el['res-sub'].textContent = d.sub;
  el['res-mode'].textContent = d.modeLabel;
  el['res-stats'].innerHTML = d.stats.map(([k, v]) => `<div><small>${U.esc(k)}</small><b>${U.esc(v)}</b></div>`).join('');
  el['res-head'].innerHTML = zm ? head(['Player', 'Kills', 'Points']) : ar ? head(['Player', 'Rounds', 'Kills', 'Deaths']) : gg ? head(['Player', 'Place', 'Weapon', 'Kills', 'Deaths']) : head(['Player', 'Kills', 'Deaths', 'Score']);
  el['res-body'].innerHTML = zm
    ? rowsHtml(d.rows, [(r) => r.kills, (r) => r.score.toLocaleString()])
    : ar ? rowsHtml(d.rows, [(r) => r.rounds, (r) => r.kills, (r) => r.deaths])
    : gg ? rowsHtml(d.rows, [placeOf, stepGun, (r) => r.kills, (r) => r.deaths]) : rowsHtml(d.rows, [(r) => r.kills, (r) => r.deaths, (r) => r.score]);
  resultsNote(d.note || '');
}

/** A line under the results (zombies: your record). */
export function resultsNote(t) {
  el['res-note'].textContent = t;
  el['res-note'].hidden = !t;
}
