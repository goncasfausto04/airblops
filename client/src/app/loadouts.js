/**
 * The loadout screen: the player's loadouts on the left, what is in the one picked on the right.
 *
 * It is drawn in two places, always the same: the menu's free-for-all screen (also over a running match while dead,
 * menu.js setRespawnLobby) and the pause menu's picker. It only picks one: its parts, its name and deleting it are on the
 * Edit loadout screen (loadout-edit.js), which the card's Edit and New loadout open. The pause menu has neither: the
 * match goes on behind it.
 *
 * What is picked is saved at once (match/my-loadouts.js). During a match it goes through Player.chooseLoadout, so it
 * comes with the next spawn.
 *
 * API
 *   wireLoadouts(edit)        once; edit(naming): the Edit loadout screen, on the name of a new one
 *   showLoadouts()            draw both again: another account, a change, or the screen opening
 *   queueLoadout()            the loadout picked is another now, or was changed: in a match, the next spawn brings it
 *   pickerClosed()            the pause menu's picker closed: say what the next spawn brings
 */
import { Sfx } from '../audio/sfx.js';
import { Config } from '../core/config.js';
import { DEFAULT_LOADOUT, MAX_OWN, PERKS, GRENADES, bodyOf, countOf } from '../core/loadouts.js';
import { Keybinds } from '../core/keybinds.js';
import { S } from '../core/state.js';
import { U } from '../core/utils.js';
import { Loadouts } from '../match/my-loadouts.js';
import { Player } from '../player/player.js';
import { UI } from '../ui/index.js';
import { REWARDS } from '../ui/streaks.js';
import { partNames } from './armoury.js';
import { setBackdrop } from './backdrop.js';
import { inMatch } from './controls.js';
import { PERK_ICONS } from './perk-icons.js';

const MENU = 'class', PAUSE = 'loadout';   // the two places: #class-list and #class-detail, #loadout-list and #loadout-detail

const gunName = (id) => U.esc(Config.WEAPONS[id].name);
const svg = (icon) => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${icon}</svg>`;

// ------------------------------------------------------------------
// Drawing
// ------------------------------------------------------------------
function listHtml(all, current, place) {
  const full = Loadouts.full();
  return all.map((l, i) => `<button class="class-item${l.id === current.id ? ' on' : ''}" data-loadout="${l.id}" aria-pressed="${l.id === current.id}">` +
    `<span class="ci-num">${String(i + 1).padStart(2, '0')}</span><span class="ci-name">${U.esc(l.name)}</span><span class="ci-hp">${bodyOf(l).hp}<small>HP</small></span>` +
    `<span class="ci-meta">${l.id === DEFAULT_LOADOUT.id ? 'Default · ' : ''}${gunName(l.primary)} · ${gunName(l.secondary)}</span></button>`).join('') +
    (place === PAUSE ? '' : `<button class="class-item lo-new" data-act="new"${full ? ' disabled' : ''}><span class="ci-num">+</span><span class="ci-name">New loadout</span><span class="ci-hp"><small>${all.length - 1} of ${MAX_OWN}</small></span>` +
      `<span class="ci-meta">${full ? 'Delete one to make room' : 'Starts as a copy of the one selected'}</span></button>`);
}

const part = (label, value, small = '') => `<div class="lo-row"><small>${label}</small><div><b>${value}</b>${small ? `<span>${small}</span>` : ''}</div></div>`;

function cardHtml(l, place) {
  const gun = (id) => [gunName(id), U.esc(partNames(id).join(' · ') || Config.WEAPONS[id].category)], body = bodyOf(l), kills = Config.MATCH.streaks;
  return `<div class="cd-head"><h3>${U.esc(l.name)}</h3></div>` +
    part('Primary', ...gun(l.primary)) + part('Secondary', ...gun(l.secondary)) +
    part('Perk', `${svg(PERK_ICONS[l.perk])}${U.esc(PERKS[l.perk].name)}`, U.esc(PERKS[l.perk].desc)) +
    part('Body', body.name, `${body.hp} HP · ${Math.round(body.speed * 100)}% speed`) + part('Grenades', [l.lethal, l.tactical].map((g) => `${GRENADES[g].short} ×${countOf(l, g)}`).join(' · ')) +
    `<div class="lo-row"><small>Rewards</small><div class="lo-kills">${REWARDS.filter((r) => l.streaks.includes(r.id)).map((r) => `<span title="${r.name}">${svg(r.icon)}<b>${kills[r.id]}</b></span>`).join('')}</div></div>` +
    (place === PAUSE ? `<span class="lo-note">To edit it, press ${U.esc(Keybinds.name('loadout'))} the next time you die.</span>` : '<button class="lo-edit" data-act="edit">Edit loadout</button>');
}

/** Draw into `root` without losing the keyboard's place. */
function redraw(root, html) {
  const at = root.contains(document.activeElement) ? JSON.stringify(document.activeElement.dataset) : null;
  root.innerHTML = html;
  if (at) [...root.querySelectorAll('button')].find((b) => JSON.stringify(b.dataset) === at)?.focus({ preventScroll: true });
}

export function showLoadouts() {
  const all = Loadouts.list(), current = Loadouts.current();
  for (const place of [MENU, PAUSE]) {
    redraw(U.$(`${place}-list`), listHtml(all, current, place));
    redraw(U.$(`${place}-detail`), cardHtml(current, place));
  }
}

// ------------------------------------------------------------------
// Picking
// ------------------------------------------------------------------
export function queueLoadout() {
  if (inMatch() && S.game.mode === 'FFA') Player.chooseLoadout(Loadouts.current());
}

function onClick(e, edit) {
  const b = e.target.closest('button');
  if (!b) return;
  const { loadout, act } = b.dataset;
  Sfx.play('ui');
  if (act === 'edit') { edit(false); return; }
  if (act === 'new') { if (Loadouts.add()) { queueLoadout(); edit(true); } return; }
  Loadouts.pick(loadout);
  queueLoadout();
  if (!inMatch() || S.game.lobby) setBackdrop('mp');   // (the operator takes its gun)
  showLoadouts();
}

export function wireLoadouts(edit) {
  for (const place of [MENU, PAUSE]) for (const side of ['list', 'detail']) U.$(`${place}-${side}`).addEventListener('click', (e) => onClick(e, edit));
  showLoadouts();
}

export function pickerClosed() {
  if (S.player.nextLoadout) UI.banner(Loadouts.current().name, 'Equipped on your next spawn');
}
