/**
 * Gun game's part of the HUD: your place on the list with a mark per kill the gun takes (at the top),
 * who leads (under the timer) and the next gun (under the one in hand).
 *
 * gunGame(info)   call every frame, info from GunGame.info() or null in other modes; it writes only what changed
 */
import { U } from '../core/utils.js';
import { html, show, shown, text } from './dom.js';

export function gunGame(info) {
  const on = !!info;
  if (shown.gg !== on) { shown.gg = on; document.body.classList.toggle('mode-gg', on); }
  show('hud-next', on);
  if (!on) return;
  let pips = '';
  for (let i = 0; i < info.need; i++) pips += i < info.kills ? '<i class="on"></i>' : '<i></i>';
  html('hud-score', `<b>${info.place + 1}</b> / ${info.count}<div class="gg-pips">${pips}</div>`);
  html('hud-tags', leaderTag(info.leader, info.count));
  text('hud-next', info.next ? `Next: ${info.next}` : 'One kill wins');
}

function leaderTag({ name, place, me }, count) {
  if (place === 0) return '<span>Everyone on the first gun</span>';
  if (me) return '<span class="lead">You lead</span>';
  const last = place === count - 1;
  return `<span${last ? ' class="hot"' : ''}><b>${U.esc(name)}</b> leads · ${last ? 'on the knife' : `${place + 1} / ${count}`}</span>`;
}
