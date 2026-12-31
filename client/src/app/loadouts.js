/**
 * The loadout screen: the player's loadouts on the left, the parts of the one picked on the right.
 *
 * It is drawn in two places, always the same: the menu's free-for-all screen (also over a running match while dead,
 * menu.js setRespawnLobby) and the pause menu's picker. The card is a list of rows, one open at a time: the guns with
 * their stats and attachments (the chips of armoury.js), the perk, the body type and the rewards for kills in a row.
 * The default loadout can't be edited: its card offers a copy instead.
 *
 * Every change is saved at once (match/my-loadouts.js). During a match it goes through Player.chooseLoadout, so it
 * comes with the next spawn.
 *
 * API
 *   wireLoadouts(customize)   once; customize(gun): the Armoury on that gun
 *   showLoadouts()            draw both again: another account, its kills, or the screen opening
 *   pickerClosed()            the pause menu's picker closed: say what the next spawn brings
 */
import { Sfx } from '../audio/sfx.js';
import { Config } from '../core/config.js';
import { BODIES, DEFAULT_LOADOUT, MAX_OWN, NAME_MAX, PERKS, PRIMARIES, SECONDARIES, STREAKS, bodyOf, fragsOf } from '../core/loadouts.js';
import { S } from '../core/state.js';
import { U } from '../core/utils.js';
import { Loadouts } from '../match/my-loadouts.js';
import { Player } from '../player/player.js';
import { UI } from '../ui/index.js';
import { REWARDS } from '../ui/streaks.js';
import { loadoutParts, wireLoadout } from './armoury.js';
import { setBackdrop } from './backdrop.js';
import { inMatch } from './controls.js';

const VIEWS = [['class-list', 'class-detail'], ['loadout-list', 'loadout-detail']];   // the menu's, the pause menu's

let open = 'primary';      // the row of the card that is open (null: none)
let deleting = false, forget = 0;   // Delete was clicked once (forgotten after a few seconds)
let partsChanged = false;  // an attachment, in the pause menu's picker

const gunName = (id) => U.esc(Config.WEAPONS[id].name);
const button = (kind, v, on, off, inner, title = '') =>
  `<button class="cd-pick" data-pick="${kind}" data-id="${v}" aria-pressed="${on}"${off ? ' disabled' : ''}${title ? ` title="${U.esc(title)}"` : ''}>${inner}</button>`;

// ------------------------------------------------------------------
// Drawing
// ------------------------------------------------------------------
function listHtml(all, current) {
  const own = all.length - 1, full = Loadouts.full();
  return all.map((l, i) => `<button class="class-item${l.id === current.id ? ' on' : ''}" data-loadout="${l.id}" aria-pressed="${l.id === current.id}">` +
    `<span class="ci-num">${String(i + 1).padStart(2, '0')}</span><span class="ci-name">${U.esc(l.name)}</span><span class="ci-hp">${bodyOf(l).hp}<small>HP</small></span>` +
    `<span class="ci-meta">${l.id === DEFAULT_LOADOUT.id ? 'Default · ' : ''}${gunName(l.primary)} · ${gunName(l.secondary)}</span></button>`).join('') +
    `<button class="class-item lo-new" data-act="new"${full ? ' disabled' : ''}><span class="ci-num">+</span><span class="ci-name">New loadout</span><span class="ci-hp"><small>${own} of ${MAX_OWN}</small></span>` +
    `<span class="ci-meta">${full ? 'Delete one to make room' : 'Starts as a copy of the one selected'}</span></button>`;
}

function gunBody(l, slot, guns, off) {
  const { stats } = Config.WEAPONS[l[slot]];
  const stat = (label, v) => `<div class="stat"><span>${label}</span><i><b style="width:${v}%;--w:${Math.max(1, v)}"></b></i></div>`;
  return (off ? '' : `<div class="lo-pick">${guns.map((g) => button(slot, g, l[slot] === g, off, gunName(g))).join('')}</div>`) +
    `<div class="cd-weapon"><div class="cd-slot">${U.esc(Config.WEAPONS[l[slot]].category)}</div>${stat('Damage', stats.damage)}${stat('Fire rate', stats.rate)}${stat('Range', stats.range)}${stat('Mobility', stats.mobility)}${loadoutParts(l[slot])}</div>`;
}

/** The rows: [id, label, what it is now, what opens under it]. */
function rows(l, off) {
  const kills = Config.MATCH.streaks;
  return [
    ['primary', 'Primary', gunName(l.primary), () => gunBody(l, 'primary', PRIMARIES, off)],
    ['secondary', 'Secondary', gunName(l.secondary), () => gunBody(l, 'secondary', SECONDARIES, off)],
    ['perk', 'Perk', U.esc(PERKS[l.perk].name), () => `<div class="lo-pick">${Object.entries(PERKS).map(([id, p]) => button('perk', id, l.perk === id, off, U.esc(p.name), p.desc)).join('')}</div><span class="lo-note">${U.esc(PERKS[l.perk].desc)}</span>`],
    ['body', 'Body', BODIES[l.body].name, () => `<div class="lo-pick four">${Object.entries(BODIES).map(([id, b]) =>
      button('body', id, l.body === id, off, `<b>${b.name}</b><span>${b.hp} HP · ${Math.round(b.speed * 100)}%</span>`)).join('')}</div><span class="lo-note">Health and speed: more of one is less of the other.</span>`],
    ['streaks', 'Rewards', `Kills ${STREAKS.filter((s) => l.streaks.includes(s)).map((s) => kills[s]).join(' · ')}`, () => `<div class="lo-pick four">${REWARDS.map((r) =>
      button('streaks', r.id, l.streaks.includes(r.id), off, `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${r.icon}</svg><b>${kills[r.id]}</b><span>${r.name}</span>`)).join('')}</div>` +
      `<span class="lo-note">For that many kills in a row.${off ? '' : ' Three of the four: click one to leave it out.'}</span>`]
  ];
}

function cardHtml(l) {
  const own = Loadouts.isOwn(l.id);
  return (own ? `<div class="lo-top"><input class="lo-name" type="text" maxlength="${NAME_MAX}" value="${U.esc(l.name)}" aria-label="Loadout name" spellcheck="false" autocomplete="off">` +
      `<button class="lo-del" data-act="delete">${deleting ? 'Sure?' : 'Delete'}</button></div>`
    : `<div class="cd-head"><h3>${U.esc(l.name)}</h3></div><span class="lo-note">Everyone has it, and it stays as it is.</span>` +
      `<button class="btn lo-copy" data-act="new"${Loadouts.full() ? ' disabled' : ''}>${Loadouts.full() ? `You have ${MAX_OWN} of ${MAX_OWN}` : 'Make your own copy'}</button>`) +
    rows(l, !own).map(([id, label, value, body]) => `<div class="lo-row"><button class="lo-head" data-row="${id}" aria-expanded="${id === open}"><small>${label}</small><span>${value}</span><i>${id === open ? '–' : '+'}</i></button>` +
      `${id === open ? `<div class="lo-body">${body()}</div>` : ''}</div>`).join('') +
    `<div class="lo-row"><div class="lo-head"><small>Frags</small><span>${fragsOf(l)}</span><em>${l.perk === 'danger' ? 'Danger close' : '3 with Danger close'}</em></div></div>`;
}

/** Draw into `root` without losing the keyboard's place. A name being typed is left alone. */
function redraw(root, html) {
  const at = root.contains(document.activeElement) ? document.activeElement : null;
  const key = (el) => JSON.stringify({ ...el.dataset, state: '' });   // (an attachment's state changes with the click)
  const place = at?.tagName === 'BUTTON' ? key(at) : null;
  root.innerHTML = html;
  if (place) [...root.querySelectorAll('button')].find((b) => key(b) === place)?.focus({ preventScroll: true });
}

function drawLists() {
  const all = Loadouts.list(), current = Loadouts.current();
  VIEWS.forEach(([list]) => redraw(U.$(list), listHtml(all, current)));
}

export function showLoadouts() {
  drawLists();
  const l = Loadouts.current();
  for (const [, detail] of VIEWS) {
    const root = U.$(detail), typing = root.contains(document.activeElement) && document.activeElement.matches('.lo-name');
    if (typing && root.dataset.shown === l.id) continue;
    root.dataset.shown = l.id;
    redraw(root, cardHtml(l));
  }
}

// ------------------------------------------------------------------
// Changing
// ------------------------------------------------------------------
/** The loadout picked, or one of its parts, is another now: queue it in a match, and show its gun on the menu. */
function changed(draw = showLoadouts) {
  if (inMatch() && S.game.mode === 'FFA') Player.chooseLoadout(Loadouts.current());
  if (!inMatch() || S.game.lobby) setBackdrop('mp');
  draw();
}

function pickPart(kind, id) {
  const l = Loadouts.current();
  if (kind !== 'streaks') { if (l[kind] !== id) { Loadouts.edit(l.id, { [kind]: id }); changed(); } return; }
  // Always three of the four: leaving one out brings back the one that was out
  if (l.streaks.includes(id)) { Loadouts.edit(l.id, { streaks: STREAKS.filter((s) => s !== id) }); changed(); } else UI.toast('Three rewards at most. Click one you have to leave it out.');
}

function add(detail) {
  if (!Loadouts.add()) return;
  changed();
  U.$(detail).querySelector('.lo-name')?.select();   // (the name first: it can be typed straight away)
}

function onClick(e, detail) {
  const b = e.target.closest('button');
  if (!b || b.dataset.gun) return;   // (the attachments' chips have their own listener)
  const { loadout, act, row, pick, id } = b.dataset;
  Sfx.play('ui');
  const sure = deleting;
  deleting = act === 'delete' && !sure;
  if (loadout) { Loadouts.pick(loadout); changed(); }
  else if (act === 'new') add(detail);
  else if (act === 'delete' && !sure) { showLoadouts(); clearTimeout(forget); forget = setTimeout(() => { deleting = false; showLoadouts(); }, 4000); }
  else if (act === 'delete') { Loadouts.remove(Loadouts.current().id); changed(); }
  else if (row) { open = open === row ? null : row; showLoadouts(); }
  else if (pick) pickPart(pick, id);
  else showLoadouts();
}

function wireName(root) {
  const isName = (e) => e.target.matches('.lo-name');
  root.addEventListener('input', (e) => { if (isName(e)) { Loadouts.edit(Loadouts.current().id, { name: e.target.value }); changed(drawLists); } });
  root.addEventListener('focusout', (e) => { if (isName(e)) e.target.value = Loadouts.current().name; });   // (left empty: the name it had)
  // Enter and Esc finish the name; they must not also deploy, go back or close the picker
  root.addEventListener('keydown', (e) => {
    if (!isName(e) || !['Enter', 'NumpadEnter', 'Escape'].includes(e.code)) return;
    e.preventDefault(); e.stopPropagation();
    e.target.blur();
  });
}

export function wireLoadouts(customize) {
  for (const [list, detail] of VIEWS) {
    U.$(list).addEventListener('click', (e) => onClick(e, detail));
    U.$(detail).addEventListener('click', (e) => onClick(e, detail));
    wireName(U.$(detail));
    wireLoadout(U.$(detail), { open: customize, changed: () => { deleting = false; partsChanged = inMatch() && !S.game.lobby; changed(); } });
  }
  showLoadouts();
}

export function pickerClosed() {
  deleting = false;
  if (S.player.nextLoadout || partsChanged) UI.banner(Loadouts.current().name, 'Equipped on your next spawn');
  partsChanged = false;
}
