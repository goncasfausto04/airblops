/**
 * The Armoury screen: the guns that can wear a skin on the left, the chosen one hanging in the hangar (backdrop.js),
 * and on the right two tabs. Skins: one button puts the skin looked at on the gun, or takes it off.
 * Attachments: the sight, muzzle, magazine and grip rows, the gun's own part first; clicking one puts it on. Under the gun,
 * its stats with all that is on it, against the gun as it came (gun-stats.js).
 *
 * Everything is open to everyone. Clicking a skin only shows it on the gun.
 * The gun always shows the attachments on it (they count only in free-for-all; match/armoury.js).
 * What is on a gun is kept by match/armoury.js.
 * Dragging the empty middle of the screen turns the gun.
 *
 * API
 *   wireArmoury()          once
 *   openArmoury(gun?)      the screen opens: show the gun (the last one looked at if none) with what is on it
 *   syncArmoury()          the account changed: show the gun with what that account has on it
 *   wireTurning(screen)    once: dragging the empty middle of that screen turns the gun
 *   loadoutParts(gun)      the Edit loadout screen's chips for one gun's sight, muzzle, magazine and grip (HTML), and its
 *                          Customize link
 *   partNames(gun)         the names of what is on that gun, for the loadout card
 *   wireLoadout(root, { changed, open })   once: clicks on those chips put a part on (then changed()),
 *                          the link calls open(gun)
 */
import { ATTACHMENTS, FITS, SIGHTS, SLOTS, applyAttachments, choices } from '@shared/attachments.js';
import { SKINS, SKIN_GUNS } from '@shared/skins.js';
import { Sfx } from '../audio/sfx.js';
import { Config } from '../core/config.js';
import { U } from '../core/utils.js';
import { Armoury } from '../match/armoury.js';
import { setBackdropGun, turnGun } from './backdrop.js';
import { changes, statBars, statRows, statsNote } from './gun-stats.js';
import { skinSwatches } from './menu-art.js';

const PLAIN = 'Own finish';
const nameOf = (skin) => (skin ? SKINS[skin].name : PLAIN);

let gun = SKIN_GUNS[0], viewed = null;   // the gun picked, and the skin being looked at (null: its own finish)
let painted = false;
let tab = 'skins', seen = null, rowsFor = null;   // the tab open, the part looked at ({ slot, id }), the gun its rows are for

/** The button for the skin looked at (null: the gun's own finish): [label, can it be pressed]. */
function action(skin) {
  if (Armoury.equipped(gun) === skin) return [skin ? 'On your gun' : 'No skin on it', false];
  return [skin ? 'Put it on' : 'Take the skin off', true];
}

// ------------------------------------------------------------------
// Attachments
// ------------------------------------------------------------------
const SLOT_NAMES = { sight: 'Sight', muzzle: 'Muzzle', mag: 'Magazine', grip: 'Grip' };
const plural = (n) => (n === 1 ? '' : 's');

function partName(slot, id) {
  const w = Config.WEAPONS[gun];
  if (slot === 'sight') return SIGHTS[id || FITS[gun].sight[0]];
  if (slot === 'muzzle') return id ? ATTACHMENTS[id].name : 'Standard muzzle';
  if (slot === 'grip') return id ? ATTACHMENTS[id].name : 'No foregrip';
  const rounds = id ? FITS[gun].mag : w.magSize, what = w.shellReload ? 'shell' : 'round';
  return `${id ? 'Extended' : w.shellReload ? 'Tube' : 'Standard'} (${rounds} ${what}${plural(rounds)})`;
}

/** What one part does to this gun as it came: what its numbers don't say, then the numbers, the better ones first. */
function describePart(slot, id) {
  if (!id) return 'The gun\'s own part: its numbers are tuned with it.';
  const w = Config.WEAPONS[gun], list = changes(applyAttachments(w, { [slot]: id }), w), { note } = ATTACHMENTS[id];
  const said = (up) => list.filter((c) => c.up === up).map((c) => `<span class="${up ? 'up' : 'down'}">${c.text}</span>`).join(' ');
  return `${note ? `${U.esc(note)} ` : ''}${said(true)} ${said(false)}`;
}

/** Under the gun: its bars and numbers with everything that is on it, against the gun as it came. */
function drawStats() {
  const w = Config.WEAPONS[gun], built = applyAttachments(w, Armoury.picks(gun)), box = U.$('arm-stats');
  box.hidden = tab !== 'parts' || !Object.hasOwn(FITS, gun);
  if (!box.hidden) box.innerHTML = `<div class="as-bars">${statBars(built, w)}</div><div class="as-rows">${statRows(built, w)}<span class="lo-note">${statsNote(built, w)} Attachments count in free-for-all only.</span></div>`;
}

/** The rows of the gun's slots (built again when the gun changes: each takes different parts). */
function partRows() {
  rowsFor = gun;
  if (!Object.hasOwn(FITS, gun)) { U.$('arm-parts').innerHTML = '<p class="arm-desc">Nothing fits on this one.</p>'; return; }
  U.$('arm-parts').innerHTML = SLOTS.filter((slot) => slot !== 'grip' || FITS[gun].grip).map((slot) => `<div class="arm-slot">${SLOT_NAMES[slot]}</div>` + choices(gun, slot).map((id) =>
    `<button class="arm-skin arm-part" data-slot="${slot}" data-v="${id || ''}"><span class="as-name">${U.esc(partName(slot, id))}</span><span class="as-state"></span></button>`).join('')).join('');
  U.$('arm-parts').querySelectorAll('button').forEach((b) => { b.onclick = () => pickPart(b.dataset.slot, b.dataset.v || null); });
}

function pickPart(slot, id) {
  seen = { slot, id };
  Armoury.attach(gun, slot, id);
  Sfx.play('ui');
  setBackdropGun(gun, shownLook());
  draw();
}

/** The gun as the backdrop shows it: the skin looked at (or worn) with the attachments on it. */
const shownLook = () => ({ skin: tab === 'skins' ? viewed : Armoury.equipped(gun), ...Armoury.picks(gun) });

function syncParts() {
  if (rowsFor !== gun) partRows();
  const picks = Armoury.picks(gun);
  U.$('arm-parts').querySelectorAll('button').forEach((b) => {
    const slot = b.dataset.slot, id = b.dataset.v || null, on = picks[slot] === id;
    b.dataset.state = on ? 'on' : '';
    b.classList.toggle('viewed', !!seen && seen.slot === slot && seen.id === id);
    b.setAttribute('aria-pressed', String(on));
    b.querySelector('.as-state').textContent = on ? 'On' : id ? 'Put on' : '';
  });
  const look = seen || { slot: 'sight', id: picks.sight };
  U.$('arm-part-desc').innerHTML = Object.hasOwn(FITS, gun) ? describePart(look.slot, look.id) : '';
  drawStats();
}

function draw() {
  const w = Config.WEAPONS[gun], worn = Armoury.equipped(gun);
  U.$('arm-guns').querySelectorAll('button').forEach((b) => {
    const on = Armoury.equipped(b.dataset.v), p = Armoury.picks(b.dataset.v), n = SLOTS.filter((k) => p[k]).length;
    b.classList.toggle('on', b.dataset.v === gun);
    b.setAttribute('aria-pressed', String(b.dataset.v === gun));
    b.querySelector('.ci-meta').textContent = nameOf(on) + (n ? ` · ${n} attachment${plural(n)}` : '');
  });
  U.$('arm-skins').querySelectorAll('button').forEach((b) => {
    const skin = b.dataset.v || null, on = skin === worn;
    b.classList.toggle('viewed', skin === viewed);
    b.setAttribute('aria-pressed', String(skin === viewed));
    b.dataset.state = on ? 'on' : '';
    b.querySelector('.as-state').textContent = on ? 'On' : '';
  });
  syncParts();
  U.$('arm-tabs').querySelectorAll('button').forEach((b) => { b.classList.toggle('on', b.dataset.v === tab); b.setAttribute('aria-selected', String(b.dataset.v === tab)); });
  U.$('arm-category').textContent = w.category;
  U.$('arm-gun').textContent = w.name;
  U.$('arm-desc').textContent = viewed ? SKINS[viewed].desc : 'As it left the factory.';
  const [label, ready] = action(viewed), btn = U.$('arm-action');
  btn.textContent = label;
  btn.disabled = !ready;
}

/** Look at a gun and a skin on it. */
function view(nextGun, skin) {
  if (nextGun !== gun) seen = null;
  gun = nextGun; viewed = skin;
  setBackdropGun(gun, shownLook());
  draw();
}

/** Another account (or none): the gun looked at, with what that account has on it. */
export function syncArmoury() {
  seen = null;
  view(gun, Armoury.equipped(gun));
}

function act() {
  if (!Armoury.equip(gun, viewed)) return;
  Sfx.play('ui');
  draw();
}

export function wireArmoury() {
  U.$('arm-guns').innerHTML = SKIN_GUNS.map((id, i) =>
    `<button class="class-item" data-v="${id}"><span class="ci-num">${String(i + 1).padStart(2, '0')}</span><span class="ci-name">${U.esc(Config.WEAPONS[id].name)}</span><span class="ci-meta"></span></button>`).join('');
  U.$('arm-skins').innerHTML = ['', ...Object.keys(SKINS)].map((id) =>
    `<button class="arm-skin" data-v="${id}"><span class="as-art"></span><span class="as-name">${U.esc(nameOf(id))}</span><span class="as-state"></span></button>`).join('');
  U.$('arm-guns').querySelectorAll('button').forEach((b) => { b.onclick = () => { Sfx.play('ui'); view(b.dataset.v, Armoury.equipped(b.dataset.v)); }; });
  U.$('arm-skins').querySelectorAll('button').forEach((b) => { b.onclick = () => { Sfx.play('ui'); view(gun, b.dataset.v || null); }; });
  U.$('arm-action').onclick = act;
  U.$('arm-tabs').querySelectorAll('button').forEach((b) => {
    b.onclick = () => {
      if (tab === b.dataset.v) return;
      Sfx.play('ui');
      tab = b.dataset.v; U.$('arm-tabs').parentElement.dataset.tab = tab;
      if (tab === 'parts') viewed = Armoury.equipped(gun);   // a skin only looked at goes back to the one worn
      setBackdropGun(gun, shownLook());
      draw();
    };
  });
  U.$('arm-tabs').parentElement.dataset.tab = tab;

  wireTurning(U.$('scr-armoury'));
}

export function wireTurning(scr) {
  scr.addEventListener('pointerdown', (e) => { if (e.target === scr && e.button === 0) { scr.setPointerCapture(e.pointerId); scr.classList.add('turning'); } });
  scr.addEventListener('pointermove', (e) => { if (scr.classList.contains('turning')) turnGun(e.movementX * 0.008); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => scr.addEventListener(n, () => scr.classList.remove('turning')));
}

export function openArmoury(nextGun = gun) {
  if (!painted) {
    painted = true;
    const art = skinSwatches();
    U.$('arm-skins').querySelectorAll('button').forEach((b) => { if (art[b.dataset.v]) b.querySelector('.as-art').style.backgroundImage = `url(${art[b.dataset.v]})`; });
  }
  if (nextGun !== gun) tab = 'skins';
  U.$('arm-tabs').parentElement.dataset.tab = tab;
  view(nextGun, Armoury.equipped(nextGun));
}

// ------------------------------------------------------------------
// The loadout card's chips (app/loadouts.js): the same picks, a click away from the loadout
// ------------------------------------------------------------------
const SHORT = { iron: 'Iron', scope: 'Scope', reddot: 'Red dot', holo: 'Holo', acog: 'ACOG' };

const MUZZLE_SHORT = { flashhider: 'Flash hider', suppressor: 'Suppressor', compensator: 'Compensator' };
function chipName(g, slot, id) {
  if (slot === 'sight') return SHORT[id || FITS[g].sight[0]];
  if (slot === 'muzzle') return id ? MUZZLE_SHORT[id] : 'Standard';
  if (slot === 'grip') return id ? 'Vertical' : 'None';
  const w = Config.WEAPONS[g];
  return `${id ? FITS[g].mag : w.magSize} ${w.shellReload ? 'shells' : 'rounds'}`;
}

/** The names of the attachments on a gun, for the loadout card. */
export const partNames = (g) => Object.values(Armoury.picks(g) ?? {}).filter(Boolean).map((id) => ATTACHMENTS[id].name);

export function loadoutParts(g) {
  if (!Object.hasOwn(SKIN_GUNS_SET, g)) return '';
  const link = `<button class="cd-custom" data-gun="${g}" title="Skins and attachments in the Armoury">Customize</button>`;
  if (!Object.hasOwn(FITS, g)) return link;
  const picks = Armoury.picks(g);
  const rows = SLOTS.filter((slot) => choices(g, slot).length > 1).map((slot) => `<div class="cd-part"><span>${SLOT_NAMES[slot]}</span><div>` +
    choices(g, slot).map((id) => `<button class="cd-pick" data-gun="${g}" data-slot="${slot}" data-v="${id || ''}" aria-pressed="${picks[slot] === id}">` +
      `${U.esc(chipName(g, slot, id))}</button>`).join('') + '</div></div>').join('');
  return link + (rows ? `<div class="cd-parts">${rows}</div>` : '');
}
const SKIN_GUNS_SET = Object.fromEntries(SKIN_GUNS.map((id) => [id, true]));

export function wireLoadout(root, { changed, open }) {
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-gun]');
    if (!b) return;
    Sfx.play('ui');
    const g = b.dataset.gun, slot = b.dataset.slot;
    if (!slot) { open(g); return; }
    if (Armoury.attach(g, slot, b.dataset.v || null)) changed();
  });
}
