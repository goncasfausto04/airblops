/**
 * The player's progress on screen (match/progress.js has the numbers): the card
 * on the start screen, and what a match paid on the results screen.
 *
 *   progressCard(progress, loggedIn)   progress: Progress.current(); null = not known yet
 *   matchProgress(last, progress)      last: Progress.last(); hidden when null
 */
import { ATTACHMENTS } from '@shared/attachments.js';
import { SKINS } from '@shared/skins.js';
import { BONUS_CREDITS, LEVELS, bonusLevels, nextBonus, xpForNext, xpToReach } from '@shared/progress.js';
import { Config } from '../core/config.js';
import { U } from '../core/utils.js';
import { Progress } from '../match/progress.js';
import { el, show } from './dom.js';

const num = (n) => Math.round(n).toLocaleString();

/** Level, the bar to the next one, and the XP still missing. */
function levelBar({ xp, level }) {
  const top = level >= LEVELS, need = xpForNext(level), have = xp - xpToReach(level);
  const part = top ? 1 : U.clamp(have / need, 0, 1);
  return `<div class="pg-level"><b>${level}</b><div><div class="pg-line"><span>Level ${level}</span><span>${top ? 'Top level' : `${num(have)} / ${num(need)} XP`}</span></div>` +
    `<i class="pg-bar"><b style="width:${(part * 100).toFixed(1)}%"></b></i></div></div>`;
}

export function progressCard(progress, loggedIn) {
  show('progress-card', loggedIn);
  if (!loggedIn) return;
  if (!progress) {
    el['progress-body'].innerHTML = '<span class="small muted">Your level shows as soon as the game server answers.</span>';
    return;
  }
  const guns = Object.entries(progress.guns).map(([id, n]) => [id, n[0] + n[2]]).filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1]).slice(0, 3);
  const row = (label, value) => `<div class="pg-row"><span>${label}</span><b>${value}</b></div>`;
  const next = nextBonus(progress.level);
  el['progress-body'].innerHTML = levelBar(progress) +
    row('Credits', num(progress.credits)) +
    (next ? row('Next bonus', `${num(BONUS_CREDITS)} at level ${next}`) : '') +
    (guns.length ? row('Most kills', guns.map(([id, n]) => `${U.esc(Progress.gunName(id))} ${num(n)}`).join('<br>')) : '');
}

const NOTES = {
  guest: 'You are playing as a guest. Log in to earn XP, levels and credits.',
  cheated: 'No XP: admin tools were used.',
  sending: 'Saving…',
  waiting: 'Not saved yet: the game server isn\'t answering. It is kept in this browser and sent later.',
  saved: ''
};

const gunLabel = (gun) => Config.WEAPONS[gun]?.name ?? gun;

export function matchProgress(last, progress) {
  show('res-progress', !!last);
  if (!last) return;
  const { state, paid, known, opened: parts, skins } = last;
  const note = paid && !paid.xp ? 'No XP this time.' : NOTES[state];
  let html = '';
  if (paid?.xp) {
    html += `<div class="pg-paid"><b>+${num(paid.xp)} XP</b>${known ? `<b class="pg-credits">+${num(paid.credits)} credits</b>` : ''}` +
      `<ul>${paid.lines.map((l) => `<li>${U.esc(l.label)}${l.count > 1 ? ` × ${num(l.count)}` : ''} <b>+${num(l.xp)}</b></li>`).join('')}</ul></div>`;
    if (known && paid.to > paid.from) {
      const bonus = bonusLevels(paid.from, paid.to) * BONUS_CREDITS;
      html += `<div class="pg-up"><b>Level up</b>${bonus ? `<span>Bonus: ${num(bonus)} credits</span>` : ''}</div>`;
    }
    if (parts?.length) {
      const byGun = new Map();
      for (const [gun, id] of parts) byGun.set(gun, [...(byGun.get(gun) ?? []), ATTACHMENTS[id].name]);
      const text = [...byGun].map(([gun, names]) => `${gunLabel(gun)}: ${names.join(', ')}`).join(' · ');
      html += `<div class="pg-up"><b>New attachments</b><span>${U.esc(text)}</span></div>`;
    }
    const earned = skins?.filter(([, s]) => SKINS[s].earned) ?? [], shop = skins?.filter(([, s]) => !SKINS[s].earned) ?? [];
    for (const [gun, s] of earned) {
      html += `<div class="pg-up pg-${s}"><b>${s === 'diamond' ? 'Diamond' : 'Gold'}</b><span>${U.esc(s === 'diamond'
        ? 'Diamond unlocked for every weapon' : `${gunLabel(gun)} mastered: gold is in the Armoury`)}</span></div>`;
    }
    if (shop.length) {
      const byGun = new Map();
      for (const [gun, s] of shop) byGun.set(gun, [...(byGun.get(gun) ?? []), SKINS[s].name]);
      html += `<div class="pg-up"><b>Skins to buy</b><span>${U.esc([...byGun].map(([gun, names]) => `${gunLabel(gun)}: ${names.join(', ')}`).join(' · '))}</span></div>`;
    }
    if (progress) html += levelBar(progress);
  }
  if (note) html += `<span class="small muted">${U.esc(note)}</span>`;
  el['res-progress'].innerHTML = html;
}
