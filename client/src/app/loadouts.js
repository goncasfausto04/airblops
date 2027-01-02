/**
 * The loadout screen: the player's loadouts on the left, what is in the one picked on the right, as cards (the guns with
 * their pictures, gun-pictures.js); the operator between them carries its gun (backdrop.js).
 *
 * It is drawn in two places from the same code: the menu's free-for-all screen (also over a running match while dead,
 * menu.js setRespawnLobby) and the pause menu's picker. In the menu every card is a button: pressing it opens the screen
 * where that part is chosen (loadout-edit.js). The loadout's name is typed over the cards; beside it, one of the player's own
 * can be deleted and the default put back as it came (a second click does it). The pause menu only picks: the match goes on
 * behind it.
 *
 * What is picked or changed is saved at once (match/my-loadouts.js). During a match it goes through Player.chooseLoadout,
 * so it comes with the next spawn.
 *
 * API
 *   wireLoadouts(open)        once; open(slot): the screen of that card ('primary', 'perk', ...)
 *   showLoadouts()            draw both again: another account, a change, or the screen opening (after it shows: the guns' pictures
 *                             are taken for what is on the page). Opened with the keyboard, the card last opened has the focus again
 *   queueLoadout()            the loadout picked is another now, or was changed: in a match, the next spawn brings it
 *   pickerClosed()            the pause menu's picker closed: say what the next spawn brings
 */
import { Sfx } from '../audio/sfx.js';
import { Config } from '../core/config.js';
import { FITS, SLOTS } from '@shared/attachments.js';
import { MAX_OWN, PERKS, GRENADES, bodyOf, countOf } from '../core/loadouts.js';
import { Keybinds } from '../core/keybinds.js';
import { S } from '../core/state.js';
import { U } from '../core/utils.js';
import { Armoury } from '../match/armoury.js';
import { Loadouts } from '../match/my-loadouts.js';
import { Player } from '../player/player.js';
import { UI } from '../ui/index.js';
import { REWARDS } from '../ui/streaks.js';
import { partNames } from './armoury.js';
import { setBackdrop } from './backdrop.js';
import { inMatch } from './controls.js';
import { gunPicture, takePictures } from './gun-pictures.js';
import { GRENADE_ICONS, PERK_ICONS } from './perk-icons.js';

const MENU = 'class', PAUSE = 'loadout';   // the two places: #class-list and #class-detail, #loadout-list and #loadout-detail
const SURE = 4000;                         // ms the second click on Delete or Reset may take

let sure = false, forget = 0;              // (Delete or Reset was clicked once)
let opened = null;                         // the card a key opened: it has the focus again on the way back

const gunName = (id) => U.esc(Config.WEAPONS[id].name);
const svg = (icon) => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${icon}</svg>`;

// ------------------------------------------------------------------
// Drawing
// ------------------------------------------------------------------
function listHtml(all, current, place) {
  const full = Loadouts.full();
  return all.map((l) => `<button class="lo-item${l.id === current.id ? ' on' : ''}" data-loadout="${l.id}" aria-pressed="${l.id === current.id}">` +
    `<span><span class="ci-name">${U.esc(l.name)}</span><small>${gunName(l.primary)}, ${gunName(l.secondary)}</small></span>${gunPicture(l.primary)}</button>`).join('') +
    (place === PAUSE ? '' : `<button class="lo-new" data-act="new"${full ? ' disabled' : ''}>${full ? `${MAX_OWN} of ${MAX_OWN} <small>Delete one to make room</small>` : '+ New loadout'}</button>`);
}

/** A mark for each place a part can go on that gun, lit if the player put one there. */
function pips(gun) {
  const picks = Armoury.picks(gun) ?? {}, places = SLOTS.filter((s) => FITS[gun]?.[s]);
  return places.length ? `<span class="lo-pips" title="${places.filter((s) => picks[s]).length} of ${places.length} attachments"><span>Attachments</span>${places.map((s) => `<i${picks[s] ? ' class="on"' : ''}></i>`).join('')}</span>` : '';
}

/** A card: in the menu a button that opens its slot, in the pause menu only a card. */
const card = (place, slot, kind, title, inside) => {
  const tip = title ? ` title="${U.esc(title)}"` : '';
  return place === PAUSE ? `<div class="lo-card ${kind}"${tip}>${inside}</div>` : `<button class="lo-card ${kind}" data-slot-open="${slot}"${tip}>${inside}</button>`;
};
const label = (text) => `<span class="label">${text}</span>`;

function cardHtml(l, place) {
  const body = bodyOf(l), kills = Config.MATCH.streaks, perk = PERKS[l.perk];
  const gun = (slot, text) => card(place, slot, `gun ${slot}`, '', `${label(text)}${gunPicture(l[slot])}` +
    `<span class="lo-what"><strong>${gunName(l[slot])}</strong><span class="lo-parts">${U.esc(partNames(l[slot]).join(', '))}</span></span>${pips(l[slot])}`);
  const grenade = (slot, text) => card(place, slot, '', GRENADES[l[slot]].name,
    `${label(text)}${svg(GRENADE_ICONS[l[slot]])}<strong>${U.esc(GRENADES[l[slot]].short)} <small>×${countOf(l, l[slot])}</small></strong>`);
  return (place === PAUSE ? `<div class="lo-head"><h3>${U.esc(l.name)}</h3></div>` : '') +
    gun('primary', `Primary, ${U.esc(Config.WEAPONS[l.primary].category.toLowerCase())}`) + gun('secondary', 'Secondary') +
    card(place, 'perk', '', perk.desc, `${label('Perk')}${svg(PERK_ICONS[l.perk])}<strong>${U.esc(perk.name)}</strong>`) +
    card(place, 'body', '', `${body.hp} HP, ${Math.round(body.speed * 100)}% speed`, `${label('Body')}<span class="lo-hp">${body.hp}<small>HP</small></span><strong>${U.esc(body.name)}</strong>`) +
    grenade('lethal', 'Lethal') + grenade('tactical', 'Tactical') +
    card(place, 'streaks', 'kills', '', `${label('Kill rewards')}<span class="lo-kills">${REWARDS.filter((r) => l.streaks.includes(r.id)).map((r) => `<span title="${r.name}: ${kills[r.id]} kills">${svg(r.icon)}${kills[r.id]}</span>`).join('')}</span>`) +
    (place === PAUSE ? `<p class="lo-note">To change what is in it, press ${U.esc(Keybinds.name('loadout'))} the next time you die.</p>` : '');
}

/** Draw into `root` without losing the keyboard's place. */
function redraw(root, html) {
  const at = root.contains(document.activeElement) ? JSON.stringify(document.activeElement.dataset) : null;
  root.innerHTML = html;
  if (at) [...root.querySelectorAll('button')].find((b) => JSON.stringify(b.dataset) === at)?.focus({ preventScroll: true });
}

const drawList = (place) => redraw(U.$(`${place}-list`), listHtml(Loadouts.list(), Loadouts.current(), place));

/** The name over the cards (left alone while it is being typed) and the button beside it. */
function drawHead() {
  const l = Loadouts.current(), own = Loadouts.isOwn(l.id), name = U.$('lo-name'), b = U.$('lo-remove');
  if (document.activeElement !== name) name.value = l.name;
  b.hidden = !(own || Loadouts.isChanged());
  b.textContent = sure ? 'Sure? Click again' : own ? 'Delete' : 'Reset';
  b.title = own ? 'Delete this loadout' : 'Put the original back';
}

export function showLoadouts() {
  const current = Loadouts.current();
  drawHead();
  for (const place of [MENU, PAUSE]) {
    drawList(place);
    redraw(U.$(`${place}-detail`), cardHtml(current, place));
  }
  if (opened) U.$(`${MENU}-detail`).querySelector(`[data-slot-open="${opened}"]`).focus({ preventScroll: true });
  opened = null;
  takePictures();
}

// ------------------------------------------------------------------
// Picking
// ------------------------------------------------------------------
export function queueLoadout() {
  if (inMatch() && S.game.mode === 'FFA') Player.chooseLoadout(Loadouts.current());
}

/** Another loadout is picked, or this one is as it came again: draw it, and the operator takes its gun. */
function picked() {
  queueLoadout();
  if (!inMatch() || S.game.lobby) setBackdrop('mp');
  showLoadouts();
}

function calm() { clearTimeout(forget); sure = false; }

function onClick(e, open) {
  const b = e.target.closest('button');
  if (!b) return;
  const { loadout, act, slotOpen } = b.dataset;
  Sfx.play('ui');
  calm();
  if (slotOpen) { opened = e.detail ? null : slotOpen; open(slotOpen); return; }   // (detail 0: a key pressed it, no click)
  if (act === 'new') {
    if (!Loadouts.add()) return;
    picked();
    U.$('lo-name').focus(); U.$('lo-name').select();
    return;
  }
  Loadouts.pick(loadout);
  picked();
}

/** Delete one of one's own, or put the default back: the first click only asks. */
function onRemove() {
  Sfx.play('ui');
  clearTimeout(forget);
  if (!sure) { sure = true; drawHead(); forget = setTimeout(() => { sure = false; drawHead(); }, SURE); return; }
  calm();
  const { id } = Loadouts.current();
  if (Loadouts.isOwn(id)) Loadouts.remove(id); else Loadouts.reset();
  picked();
}

function wireName() {
  const name = U.$('lo-name');
  name.addEventListener('input', () => {
    Loadouts.edit(Loadouts.current().id, { name: name.value });
    queueLoadout(); drawHead(); drawList(MENU); takePictures();
  });
  name.addEventListener('blur', () => { name.value = Loadouts.current().name; });   // (left empty: the name it had)
  // Enter and Esc finish the name; they must not also deploy or go back
  name.addEventListener('keydown', (e) => {
    if (!['Enter', 'NumpadEnter', 'Escape'].includes(e.code)) return;
    e.preventDefault(); e.stopPropagation();
    name.blur();
  });
}

export function wireLoadouts(open) {
  for (const place of [MENU, PAUSE]) for (const side of ['list', 'detail']) U.$(`${place}-${side}`).addEventListener('click', (e) => onClick(e, open));
  U.$('lo-remove').addEventListener('click', onRemove);
  wireName();
  showLoadouts();
}

export function pickerClosed() {
  if (S.player.nextLoadout) UI.banner(Loadouts.current().name, 'Equipped on your next spawn');
}
