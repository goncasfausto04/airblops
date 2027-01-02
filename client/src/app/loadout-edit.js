/**
 * The screen a card of the loadout screen opens: one part of the loadout picked (SLOTS), with a look of its own by kind.
 *
 *   guns    primary, secondary: the guns as cards with their pictures on the left (the primaries a class at a time, by tabs,
 *           opening on the class of the loadout's gun), the gun hanging in the middle (backdrop.js, kind 'edit': drag to turn
 *           it), its stats on the right, and below it the places for attachments. Pressing one opens what fits there;
 *           the last, Skin, opens the Armoury on that gun
 *   body    the four bodies on the left, the operator in the middle, health and speed on the right
 *   cards   perk, lethal, tactical, kill rewards: big cards with the icon and what it does, the numbers on the right
 *
 * Resting on a choice shows it, with its numbers against what is in the loadout; a click puts it in. White is what is in.
 * The same goes for an attachment, against what is on the gun. Rewards are always three of the four: a click on one of the
 * three leaves it out, and the fourth comes in.
 *
 * It opens from the loadout screen, also over a match while dead (menu.js), and keeps the map behind it. Every change is
 * saved at once (match/my-loadouts.js; attachments match/armoury.js); in a match it comes with the next spawn.
 *
 * API
 *   wireLoadoutEdit({ customize })   once; customize(gun): the Armoury on that gun
 *   openEdit({ slot, keep })   the screen opens on that slot of the loadout picked, or where it was (keep)
 *   closePart()                Back or Esc: closes the attachments that are open; false when none are
 */
import { applyAttachments } from '@shared/attachments.js';
import { Sfx } from '../audio/sfx.js';
import { Config } from '../core/config.js';
import { BODIES, GRENADES, LETHALS, PERKS, PERK_NUMBERS, PRIMARIES, PRIMARY_CLASSES, SECONDARIES, STREAKS, TACTICALS, countOf } from '../core/loadouts.js';
import { U } from '../core/utils.js';
import { Armoury } from '../match/armoury.js';
import { Loadouts } from '../match/my-loadouts.js';
import { UI } from '../ui/index.js';
import { REWARDS } from '../ui/streaks.js';
import { partChoices, skinOn, wireTurning } from './armoury.js';
import { setBackdrop, setBackdropGun } from './backdrop.js';
import { gunPicture, takePictures } from './gun-pictures.js';
import { bar, row, seconds, statBars, statRows, statsNote } from './gun-stats.js';
import { queueLoadout } from './loadouts.js';
import { GRENADE_ICONS, PERK_ICONS } from './perk-icons.js';

const REST = 90;           // ms on a choice before it is shown: passing over the cards doesn't build every gun

let slot = 'primary', seen = null, resting = 0;   // (seen: the choice looked at, null for what is in the loadout)
let group = 0;                       // the class of guns whose tab is open
let part = null, trying = null;      // the place for attachments that is open, and the one looked at ({ slot, id })

const kills = Config.MATCH.streaks;
const gunName = (id) => U.esc(Config.WEAPONS[id].name);
const reward = (id) => REWARDS.find((r) => r.id === id);
const percent = (v) => `${Math.round(v * 100)}%`;
const svg = (icon) => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${icon}</svg>`;

// ------------------------------------------------------------------
// What the panel says
// ------------------------------------------------------------------
const head = (name, small = '') => `<div class="col-head"><h3>${name}</h3><span>${small}</span></div>`;
const note = (text) => `<span class="lo-note">${text}</span>`;
/** What is on a gun, with the attachment looked at in its place. */
const picksOf = (id) => (trying ? { ...Armoury.picks(id), [trying.slot]: trying.id } : Armoury.picks(id));
/** A gun with its attachments on, as a match uses it. */
const built = (id, picks = Armoury.picks(id)) => applyAttachments(Config.WEAPONS[id], picks);

/** The loadout's gun against itself with nothing on it, or what an attachment would change; another gun against the loadout's. */
function gunPanel(id, now) {
  const own = id === now, plain = Config.WEAPONS[id], b = built(id, picksOf(id)), before = !own ? built(now) : trying ? built(id) : plain;
  const says = !own ? `Compared with the ${gunName(now)}. Click to put it in.` : trying ? 'Compared with what is on it now. Click to put it on.' : b === plain ? '' : statsNote(b, plain);
  return head(gunName(id), U.esc(plain.category)) + `<div>${statBars(b, before)}</div><div>${statRows(b, before)}</div>${says && note(says)}`;
}

const perkRow = (label, what, text) => row(label, text(PERK_NUMBERS[what].with), text(PERK_NUMBERS[what].without));

/** What each perk changes, in numbers, for the guns and the body of this loadout. */
const PERK_ROWS = {
  sleight: (l) => [l.primary, l.secondary].map((g) => perkRow(`Reload · ${gunName(g)}`, 'reload', (v) => seconds(built(g).reloadTime * v))).join(''),
  steady: (l) => perkRow(`Aiming · ${gunName(l.primary)}`, 'aim', (v) => seconds(built(l.primary).adsTime / v)) + perkRow('Scope sway', 'sway', percent) +
    perkRow('Breath hold', 'breath', (v) => `${v} s`) + (Config.WEAPONS[l.primary].boltAction ? perkRow('Bolt', 'bolt', seconds) : ''),
  marathon: (l) => row('Sprint', ...['marathonMult', 'sprintMult'].map((k) => `${(speedOf(l.body, l) * Config.PHYS[k]).toFixed(1)} m/s`)) +
    perkRow('Slide', 'slide', seconds) + perkRow('Taking out a gun', 'draw', seconds),
  flak: () => perkRow('Damage from explosions', 'blast', percent),
  danger: (l) => {
    const g = GRENADES[l.lethal];
    return row(`Carried · ${g.name}`, g.carried[1], g.carried[0]) + row('Blast radius', `${g.radius[1]} m`, `${g.radius[0]} m`);
  },
  silence: () => perkRow('Your footsteps', 'steps', percent) + row('Bots hear you sprint', 'No', 'Yes')
};

const perkPanel = (id, now, l) => head(U.esc(PERKS[id].name)) + `<div>${PERK_ROWS[id](l)}</div>` +
  note(id === now ? 'Struck out: without the perk.' : `Click to put it in, instead of ${U.esc(PERKS[now].name)}.`);

/** Walking with this loadout's primary in hand, in m/s. */
const speedOf = (body, l) => Config.PHYS.walkSpeed * BODIES[body].speed * built(l.primary).moveMult;

function bodyPanel(id, now, l) {
  const b = BODIES[id], was = BODIES[now], speed = (k) => `${speedOf(k, l).toFixed(1)} m/s`;
  return head(b.name) + `<div>${bar('Health', b.hp, was.hp, 130)}${bar('Speed', Math.round(b.speed * 100), Math.round(was.speed * 100), 105)}</div>` +
    `<div>${row('Health', b.hp, was.hp)}${row(`Walking · ${gunName(l.primary)}`, speed(id), speed(now))}</div>` + note('More health is always less speed.');
}

/** What a grenade does, against the one in the loadout. */
function grenadePanel(id, now, l) {
  const g = GRENADES[id], was = GRENADES[now], radius = (n) => `${[n.radius].flat().at(l.perk === 'danger' ? -1 : 0)} m`;
  return head(g.name) +
    `<div>${row('Carried', countOf(l, id), countOf(l, now))}${row('Fuse', `${g.fuse} s`, `${was.fuse} s`)}${g.radius ? row('Blast radius', radius(g), radius(was)) : ''}</div>` +
    (id === now ? '' : note(`Click to put it in, instead of the ${was.name.toLowerCase()}.`));
}

function rewardPanel(id, now, l) {
  const says = !id ? 'Three of the four. They start again when you die.' : l.streaks.includes(id)
    ? `Click to leave it out: ${reward(STREAKS.find((s) => !l.streaks.includes(s))).name} comes in.` : 'Left out. To bring it in, click the one to leave out instead.';
  return head('Your three', 'kills in a row') + `<div>${REWARDS.filter((r) => l.streaks.includes(r.id)).map((r) => row(r.name, kills[r.id])).join('')}</div>` + note(says);
}

// ------------------------------------------------------------------
// The slots
// ------------------------------------------------------------------
const gunCard = (id) => `${gunPicture(id)}<span class="ci-name">${gunName(id)}</span>`;
const iconCard = (icon, name, desc, small = '') => `${svg(icon)}${small && `<span class="pk-num">${small}</span>`}<span class="ci-name">${name}</span><span class="ci-meta">${desc}</span>`;
const grenades = (label, ids) => ({ label, ids, kind: 'cards', panel: grenadePanel, card: (id) => iconCard(GRENADE_ICONS[id], GRENADES[id].name, GRENADES[id].desc) });

/**
 * Each slot: its name, its choices (ids) and their classes (groups) when there are many, its kind of screen, what a
 * choice's card says, and its panel (the choice looked at, the one in the loadout, the loadout).
 */
const SLOTS = {
  primary: { label: 'Primary', ids: PRIMARIES, groups: PRIMARY_CLASSES, kind: 'guns', card: gunCard, panel: gunPanel },
  secondary: { label: 'Secondary', ids: SECONDARIES, kind: 'guns', card: gunCard, panel: gunPanel },
  perk: { label: 'Perk', ids: Object.keys(PERKS), kind: 'cards', panel: perkPanel, card: (id) => iconCard(PERK_ICONS[id], U.esc(PERKS[id].name), U.esc(PERKS[id].desc)) },
  body: {
    label: 'Body', ids: Object.keys(BODIES), kind: 'body', panel: bodyPanel,
    card: (id) => `<span class="ci-name">${BODIES[id].name}</span><span class="ci-meta">${percent(BODIES[id].speed)} speed</span><span class="lo-hp">${BODIES[id].hp}<small>HP</small></span>`
  },
  lethal: grenades('Lethal', LETHALS),
  tactical: grenades('Tactical', TACTICALS),
  streaks: {
    label: 'Kill rewards', ids: [...STREAKS], kind: 'cards', panel: rewardPanel, card: (id) => iconCard(reward(id).icon, reward(id).name, reward(id).desc, `${kills[id]} kills`)
  }
};
const isIn = (l, id) => (slot === 'streaks' ? l.streaks.includes(id) : l[slot] === id);

// ------------------------------------------------------------------
// Drawing
// ------------------------------------------------------------------
/** The gun shown (null: this screen has none). */
const gunShown = () => (SLOTS[slot].kind === 'guns' ? seen ?? Loadouts.current()[slot] : null);

/** The choices: all of them, or the open class. Drawn once; picking one only moves the mark, so the pointer and the keyboard keep their place. */
function drawList() {
  const { groups, ids, card, kind } = SLOTS[slot], list = groups ? groups[group].ids : ids;
  U.$('edit-tabs').innerHTML = (groups ?? []).map((g, i) => `<button role="tab" data-group="${i}" aria-selected="${i === group}"${i === group ? ' class="on"' : ''}>${g.name}</button>`).join('');
  U.$('edit-list').innerHTML = list.map((id) => `<button class="pick pick-${kind}" data-choice="${id}">${card(id)}</button>`).join('');
  U.$('edit-list').style.setProperty('--across', list.length > 4 ? 3 : 2);
  mark();
  takePictures();
}

/** White for what is in the loadout. */
function mark() {
  const l = Loadouts.current();
  U.$('edit-list').querySelectorAll('button').forEach((b) => { const on = isIn(l, b.dataset.choice); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
}

/** Under the gun: a card for each place something can go, what fits in the open one over it, and the skin. */
function partsHtml(gun) {
  return partChoices(gun).map(({ slot: at, name, options }) => {
    const open = at === part, on = options.find((o) => o.on);
    return `<div class="pt"><button class="pt-card${on.id ? ' fitted' : ''}" data-part="${at}" aria-expanded="${open}"><span>${name}</span><strong>${U.esc(on.name)}</strong></button>` +
      (open ? `<div class="pt-options">${options.map((o) => `<button data-slot="${at}" data-v="${o.id ?? ''}" aria-pressed="${o.on}">${U.esc(o.name)}</button>`).join('')}</div>` : '') + '</div>';
  }).join('') + `<div class="pt pt-skin"><button class="pt-card" data-act="skin"><span>Skin</span><strong>${U.esc(skinOn(gun))}</strong></button></div>`;
}

/** The places for attachments, drawn again only when something in them changed (the one the pointer is on must stay). */
let partsDrawn = '';
function drawParts() {
  const gun = gunShown(), root = U.$('edit-parts'), html = gun ? partsHtml(gun) : '';
  if (html === partsDrawn) return;
  const at = root.contains(document.activeElement) ? JSON.stringify(document.activeElement.dataset) : null;
  partsDrawn = root.innerHTML = html;
  if (at) [...root.querySelectorAll('button')].find((b) => JSON.stringify(b.dataset) === at)?.focus({ preventScroll: true });
}

/** What is looked at: the middle, the panel and the places for attachments. */
function show() {
  const l = Loadouts.current(), s = SLOTS[slot], now = slot === 'streaks' ? null : l[slot], gun = gunShown();
  if (s.kind === 'body') setBackdrop('mp', { aside: false });
  else { setBackdropGun(gun, gun && { skin: Armoury.equipped(gun), ...picksOf(gun) }); setBackdrop('edit'); }
  U.$('edit-detail').innerHTML = s.panel(seen ?? now, now, l);
  drawParts();
}

/** Look at the choice the pointer or the keyboard is on (null: back to what is in the loadout). */
function look(choice) {
  clearTimeout(resting);
  resting = setTimeout(() => {
    if (choice === seen) return;
    seen = choice; part = trying = null;
    show();
  }, REST);
}

/** Look at an attachment (null: back to what is on the gun). */
function tryOn(b) {
  clearTimeout(resting);
  resting = setTimeout(() => {
    const id = b && (b.dataset.v || null), next = b && Armoury.picks(gunShown())[b.dataset.slot] !== id ? { slot: b.dataset.slot, id } : null;
    if (next?.slot === trying?.slot && next?.id === trying?.id) return;
    trying = next;
    show();
  }, REST);
}

// ------------------------------------------------------------------
// Changing
// ------------------------------------------------------------------
function change(with_) {
  Loadouts.edit(Loadouts.current().id, with_);
  queueLoadout();
}

function choose(id) {
  const l = Loadouts.current();
  if (slot !== 'streaks') { if (l[slot] !== id) change({ [slot]: id }); return; }
  if (l.streaks.includes(id)) change({ streaks: STREAKS.filter((s) => s !== id) });
  else UI.toast('Three rewards at most. Click the one to leave out.');
}

function onChoice(e) {
  const id = e.target.closest('button')?.dataset.choice;
  if (!id) return;
  clearTimeout(resting);
  Sfx.play('ui');
  choose(id);
  if (slot !== 'streaks') { seen = null; part = trying = null; }
  mark();
  show();
}

function onPart(e, customize) {
  const b = e.target.closest('button');
  if (!b) return;
  clearTimeout(resting);
  seen = null;   // (a gun only looked at on the way here: what is pressed goes on the loadout's own)
  Sfx.play('ui');
  const gun = gunShown(), { act, part: at, slot: place, v } = b.dataset;
  if (act === 'skin') { customize(gun); return; }
  trying = null;
  if (at) part = part === at ? null : at;
  else if (Armoury.attach(gun, place, v || null)) {
    queueLoadout();
    U.$('edit-list').querySelectorAll('.gun-pic').forEach((i) => { if (i.dataset.gun === gun) i.outerHTML = gunPicture(gun); });
    takePictures();
  }
  show();
}

/** Which button the pointer or the keyboard is on, for the buttons of `root` that `of` picks out: fn(it), and fn(null) once off them. */
function onRest(root, of, fn) {
  // (moves, not 'over': cards that open under a still mouse show what is in the loadout, not what landed there)
  let on = null;
  const at = (b) => { if (b !== on) fn(on = b); };
  root.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') at(e.target.closest(of)); });
  root.addEventListener('pointerleave', () => at(null));
  root.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) at(e.target.closest(of)); });
  root.addEventListener('focusout', (e) => { if (e.target.matches(of) && !root.contains(e.relatedTarget)) at(null); });
}

export function wireLoadoutEdit({ customize }) {
  U.$('edit-tabs').addEventListener('click', (e) => {
    const to = e.target.closest('button')?.dataset.group;
    if (!to || +to === group) return;
    Sfx.play('ui');
    group = +to;
    drawList();
    U.$('edit-tabs').querySelector('.on').focus({ preventScroll: true });
  });
  U.$('edit-list').addEventListener('click', onChoice);
  U.$('edit-parts').addEventListener('click', (e) => onPart(e, customize));
  onRest(U.$('edit-list'), '[data-choice]', (b) => look(b?.dataset.choice ?? null));
  onRest(U.$('edit-parts'), 'button[data-slot]', tryOn);   // (the screen itself has a data-slot too)
  wireTurning(U.$('scr-edit'));
}

export function openEdit({ slot: to = slot, keep = false } = {}) {
  clearTimeout(resting);
  const l = Loadouts.current();
  slot = to;
  if (!keep || SLOTS[slot].groups) group = Math.max(0, (SLOTS[slot].groups ?? []).findIndex((g) => g.ids.includes(l[slot])));
  seen = part = trying = null;
  U.$('scr-edit').dataset.kind = SLOTS[slot].kind;
  U.$('scr-edit').dataset.slot = slot;
  U.$('edit-title').textContent = SLOTS[slot].label;
  U.$('edit-of').textContent = l.name;
  drawList();
  show();
}

export function closePart() {
  clearTimeout(resting);
  if (!part) return false;
  const was = part;
  part = trying = null;
  show();
  U.$('edit-parts').querySelector(`[data-part="${was}"]`)?.focus({ preventScroll: true });
  return true;
}
