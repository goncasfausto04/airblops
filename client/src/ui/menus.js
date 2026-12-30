/**
 * Class lists (main menu and in-match picker), scoreboard and end-of-match results.
 * Zombies (mode 'ZM') shows other columns: status, kills and points; arena 1v1 ('AR') the rounds won;
 * gun game ('GG') each one's place on the list and its gun.
 */
import { CLASS_LEVELS } from '@shared/progress.js';
import { Config } from '../core/config.js';
import { PERKS, bodyOf } from '../core/loadouts.js';
import { S } from '../core/state.js';
import { U } from '../core/utils.js';
import { GUNGAME, gunAt, hasWon } from '../match/gungame-rules.js';
import { el, html, show, shown, text } from './dom.js';

/** The classes in the order they open. */
const BY_LEVEL = [...Config.LOADOUTS].sort((a, b) => CLASS_LEVELS[a.id] - CLASS_LEVELS[b.id]);

/**
 * onPick(class) on a click. unlocked(id): may this player use it? `viewed`: a locked class whose details
 * to show instead of the chosen one's (class screen only; the in-match picker doesn't offer locked ones).
 * parts(weaponId): HTML put under each gun's stat bars on the class card (its attachments; app/armoury.js).
 */
export function renderClasses(onPick, { unlocked = () => true, viewed = null, guest = false, parts = () => '' } = {}) {
  const current = Config.profile.classId;
  const item = (inMatch) => (c, i) => {
    const locked = !unlocked(c.id);
    const b = document.createElement('button');
    b.className = 'class-item' + (c.id === current ? ' on' : '') + (locked ? ' locked' : '') + (!inMatch && c.id === viewed ? ' viewed' : '');
    b.disabled = locked && inMatch;
    b.innerHTML = `<span class="ci-num">${String(i + 1).padStart(2, '0')}</span><span class="ci-name">${U.esc(c.name)}</span>` +
      (locked ? `<span class="ci-lock">Level ${CLASS_LEVELS[c.id]}</span>` : `<span class="ci-hp">${bodyOf(c).hp}<small>HP</small></span>`) + `<span class="ci-meta">${U.esc(c.role)} · ${U.esc(Config.WEAPONS[c.primary].name)}</span>`;
    b.onclick = () => onPick(c);
    return b;
  };
  el['class-list'].replaceChildren(...BY_LEVEL.map(item(false)));
  el['loadout-list'].replaceChildren(...BY_LEVEL.map(item(true)));

  // Class screen: the class, its two guns with stat bars, its perk
  const c = Config.loadoutById(viewed ?? current);
  const stat = (label, v) => `<div class="stat"><span>${label}</span><i><b style="width:${v}%;--w:${Math.max(1, v)}"></b></i></div>`;
  const weapon = (slot, id) => {
    const w = Config.WEAPONS[id];
    return `<div class="cd-weapon"><div class="cd-slot">${slot} · ${U.esc(w.category)}</div><div class="cd-wname">${U.esc(w.name)}</div>` +
      stat('Damage', w.stats.damage) + stat('Fire rate', w.stats.rate) + stat('Range', w.stats.range) + stat('Mobility', w.stats.mobility) + parts(id) + '</div>';
  };
  el['class-detail'].innerHTML =
    `<div class="cd-head"><span class="eyebrow">${U.esc(c.role)}</span><h3>${U.esc(c.name)}</h3></div>` +
    (viewed ? `<div class="cd-lock"><b>Unlocks at level ${CLASS_LEVELS[c.id]}</b><span>${guest ? 'Log in to earn levels.' : `Until then you deploy as ${U.esc(Config.loadoutById(current).name)}.`}</span></div>` : '') +
    `<div class="cd-chips"><div><small>Health</small><b>${bodyOf(c).hp}</b></div><div><small>Speed</small><b>${Math.round(bodyOf(c).speed * 100)}%</b></div>` +
    `<div><small>Frags</small><b>${c.frags}</b></div></div>` +
    weapon('Primary', c.primary) + weapon('Secondary', c.secondary) +
    `<div class="cd-perk"><span class="eyebrow">Perk</span><b>${U.esc(PERKS[c.perk].name)}</b><span>${U.esc(PERKS[c.perk].desc)}</span></div>` +
    '<div class="cd-extra">Also carries an M9 bayonet</div>';
}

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
