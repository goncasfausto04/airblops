/**
 * Zombies HUD and the lobby's records panel.
 *
 *   zombiesMode(on)        switch the HUD (and the pause menu) between multiplayer and zombies
 *   zombies(d)             per frame: round, zombies left, the team's points, perks, power-up
 *                          timers, the use prompt (with a progress bar while reviving), downed state
 *   zombiesPoints(n)       "+n" floating up from your points
 *   inventory(d | null)    the weapons by number: { rows: [{ key, name, ammo, on }], note }
 *   spectate(d | null, dead)   the card while watching a teammate ({ name, down, hp, keys }) in place of the
 *                          death card; null puts it away (dead: the death card comes back)
 *   records(data | null)   lobby: your kills, deaths and K/D, your best zombies run, leaderboards
 */
import { U } from '../core/utils.js';
import { el, html, show, shown, text } from './dom.js';

export function zombiesMode(on) {
  document.body.classList.toggle('mode-zm', on);
  if (!on) document.body.classList.remove('zm-downed');
  show('zm', on);
}

export function zombies(d) {
  text('zm-round', d.round ? String(d.round) : '');
  text('zm-left', d.phase === 'wait' ? 'Joining…' : d.phase === 'break' || !d.round ? (d.round ? 'Break' : 'Get ready') : `${d.left} left`);
  html('zm-team', d.team.map((p) => `<li class="${p.me ? 'me' : ''} ${p.state}"><span>${U.esc(p.name)}${p.state ? ` <em>${p.state}</em>` : ''}</span><b>${p.points.toLocaleString()}</b></li>`).join(''));
  html('zm-perks', d.perks.map((p) => `<span style="--c:${p.color}">${U.esc(p.name)}</span>`).join(''));
  html('zm-powers', d.powers.map((p) => `<span>${U.esc(p.label)} <b>${Math.ceil(p.t)}</b></span>`).join(''));
  show('zm-prompt', !!d.prompt);
  if (d.prompt) {
    text('zm-prompt-text', d.prompt.text);
    const bar = d.prompt.progress !== null && d.prompt.progress !== undefined;
    show('zm-prompt-bar', bar);
    if (bar) el['zm-prompt-fill'].style.width = `${Math.round(U.clamp(d.prompt.progress, 0, 1) * 100)}%`;
  }
  const down = !!d.down;
  show('zm-down', down);
  if (shown.zmDowned !== down) { shown.zmDowned = down; document.body.classList.toggle('zm-downed', down); }
  if (down) text('zm-down-text', d.down.self ? `Getting up in ${Math.ceil(d.down.t)} s` : `Bleeding out in ${Math.ceil(d.down.t)} s · a teammate can revive you`);
}

export function zombiesPoints(n) {
  const s = document.createElement('span');
  s.textContent = `+${n}`;
  s.style.setProperty('--dx', `${Math.round(Math.random() * 30 - 10)}px`);
  el['zm-pops'].appendChild(s);
  setTimeout(() => s.remove(), 900);
  while (el['zm-pops'].children.length > 12) el['zm-pops'].firstChild.remove();
}

export function inventory(d) {
  show('zm-inv', !!d);
  if (!d) return;
  html('zm-inv-list', d.rows.map((r) => `<li class="${r.on ? 'on' : ''} ${r.name ? '' : 'none'}"><kbd>${U.esc(r.key)}</kbd><span>${U.esc(r.name || 'Empty')}</span><small>${U.esc(r.ammo)}</small></li>`).join(''));
  text('zm-inv-note', d.note);
}

export function spectate(d, dead = false) {
  show('spectate', !!d);
  if (d || dead) show('death', !d);
  el['fx-death'].style.opacity = !d && dead ? '1' : '0';
  el.hud.classList.toggle('watching', !!d);
  if (!d) return;
  text('spectate-name', d.name);
  text('spectate-state', d.down ? 'Down, needs a revive' : `${d.hp} health`);
  el['spectate-state'].classList.toggle('down', d.down);
  text('spectate-keys', d.keys);
}

/** Lobby records panel (hidden when there is nothing to show: local play or not logged in). */
export function records(data) {
  show('records', !!data);
  if (!data) return;
  const me = data.me || { kills: 0, deaths: 0, zombies: null };
  const kd = (k, d) => (k / Math.max(1, d)).toFixed(2);
  const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const z = me.zombies;
  el['rec-me'].innerHTML =
    `<div><small>Multiplayer</small><b>${count(me.kills, 'kill')} · ${count(me.deaths, 'death')} · K/D ${kd(me.kills, me.deaths)}</b></div>` +
    `<div><small>Zombies best</small><b>${z && z.round ? `Round ${z.round} · ${z.score.toLocaleString()} points` : 'No run yet'}</b></div>`;
  const row = (i, name, value, mine) => `<li class="${mine ? 'me' : ''}"><i>${i + 1}</i><span>${U.esc(name)}</span><b>${value}</b></li>`;
  const mine = (n) => n.toLowerCase() === String(data.username || '').toLowerCase();
  el['rec-zm'].innerHTML = (data.zombies || []).slice(0, 5).map((r, i) => row(i, r.username, `R${r.round} · ${r.score.toLocaleString()}`, mine(r.username))).join('') || '<li class="empty">No runs yet</li>';
  el['rec-mp'].innerHTML = (data.players || []).slice(0, 5).map((r, i) => row(i, r.username, `${r.kills} · K/D ${kd(r.kills, r.deaths)}`, mine(r.username))).join('') || '<li class="empty">No kills yet</li>';
}
