/**
 * The Edit loadout screen: the slots of the loadout picked on the left, what is looked at in the middle, and what it does
 * on the right. In the middle: a gun hangs (backdrop.js, kind 'edit': drag to turn it), a grenade, a perk or a reward shows its
 * icon, and for the body the operator stands there.
 *
 * A slot opens its choices. Resting on one shows it, with its numbers against what is in the loadout; a click puts it in.
 * The primaries come by class: a click on a class opens it and closes the one before. The slot opens on the class of its gun.
 * Rewards are always three of the four: a click on one of the three leaves it out, and the fourth comes in.
 * The name is typed at the top. A loadout of one's own can be deleted, the default put back as it came.
 *
 * It opens from the loadout screen, also over a match while dead (menu.js), and keeps the map behind it. Every change is
 * saved at once (match/my-loadouts.js); in a match it comes with the next spawn.
 *
 * API
 *   wireLoadoutEdit({ customize, leave })   once; customize(gun): the Armoury on that gun; leave(): back to the loadout screen
 *   openEdit({ keep, naming })   the screen opens on the loadout picked: at its slots, or where it was (keep); naming: with
 *                                the name selected, to type over
 *   closeChoices()               Back or Esc: from a slot's choices to the slots; false when it was there already
 */
import { applyAttachments } from '@shared/attachments.js';
import { Sfx } from '../audio/sfx.js';
import { Config } from '../core/config.js';
import { BODIES, GRENADES, LETHALS, PERKS, PERK_NUMBERS, PRIMARIES, PRIMARY_CLASSES, SECONDARIES, STREAKS, TACTICALS, bodyOf, countOf } from '../core/loadouts.js';
import { U } from '../core/utils.js';
import { Armoury } from '../match/armoury.js';
import { Loadouts } from '../match/my-loadouts.js';
import { UI } from '../ui/index.js';
import { REWARDS } from '../ui/streaks.js';
import { loadoutParts, wireLoadout, wireTurning } from './armoury.js';
import { setBackdrop, setBackdropGun } from './backdrop.js';
import { queueLoadout } from './loadouts.js';
import { GRENADE_ICONS, PERK_ICONS } from './perk-icons.js';

const STATS = [['Damage', 'damage'], ['Fire rate', 'rate'], ['Range', 'range'], ['Mobility', 'mobility']];
const REST = 90;           // ms on a choice before it is shown: passing over the list doesn't build every gun
const SURE = 4000;         // ms the second click on Delete or Reset may take

let slot = 'primary', choosing = false, seen = null, resting = 0;   // (seen: what is looked at, null for what is in the slot)
let sure = false, forget = 0;
let group = -1;            // the class of guns that is open (-1: none)

const kills = Config.MATCH.streaks;
const gunName = (id) => U.esc(Config.WEAPONS[id].name);
const reward = (id) => REWARDS.find((r) => r.id === id);
const percent = (v) => `${Math.round(v * 100)}%`;
const seconds = (v) => `${v.toFixed(2)} s`;
const svg = (icon) => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${icon}</svg>`;

// ------------------------------------------------------------------
// What the panel says
// ------------------------------------------------------------------
const head = (small, name) => `<div class="cd-head"><span class="eyebrow">${small}</span><h3>${name}</h3></div>`;
const note = (text) => `<span class="lo-note">${text}</span>`;
/** A number, and what it was before when that is another one. */
const row = (label, now, before = now) => `<div class="pg-row"><span>${label}</span><b>${before === now ? '' : `<s>${before}</s>`}${now}</b></div>`;

/** One bar; next to another's, how far it is from the one in the loadout, which a line on the bar marks. */
function bar(label, v, now, full = 100) {
  const d = v - now, at = (n) => (n / full) * 100;
  return `<div class="stat le-stat"><span>${label}</span><i><b style="width:${at(v)}%;--w:${Math.max(1, at(v))}"></b>${d ? `<u style="left:${at(now)}%"></u>` : ''}</i>` +
    `<em class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d > 0 ? `+${d}` : d < 0 ? `−${-d}` : ''}</em></div>`;
}

/** A gun with its attachments on, as a match uses it. */
const built = (id) => applyAttachments(Config.WEAPONS[id], Armoury.picks(id));

function gunPanel(id, now) {
  const w = Config.WEAPONS[id], b = built(id);
  return head(U.esc(w.category), gunName(id)) +
    `<div>${STATS.map(([label, k]) => bar(label, w.stats[k], Config.WEAPONS[now].stats[k])).join('')}</div>` +
    `<div>${row('Magazine', b.magSize)}${row('Aiming', seconds(b.adsTime))}${row('Reload', `${seconds(b.reloadTime)}${b.shellReload ? ' a shell' : ''}`)}</div>` +
    (id === now ? `<div class="cd-weapon le-parts">${loadoutParts(id)}</div>` : note(`Compared with the ${gunName(now)}. Click to put it in.`));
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

/** Walking with this loadout's primary in hand, in m/s. */
const speedOf = (body, l) => Config.PHYS.walkSpeed * BODIES[body].speed * (Config.WEAPONS[l.primary].moveMult || 1);

function bodyPanel(id, now, l) {
  const b = BODIES[id], was = BODIES[now], speed = (k) => `${speedOf(k, l).toFixed(1)} m/s`;
  return head('Body', b.name) + `<div>${bar('Health', b.hp, was.hp, 130)}${bar('Speed', Math.round(b.speed * 100), Math.round(was.speed * 100), 105)}</div>` +
    `<div>${row('Health', b.hp, was.hp)}${row(`Walking · ${gunName(l.primary)}`, speed(id), speed(now))}</div>` + note('More health is always less speed.');
}

/** What a grenade does, against the one in the loadout. */
function grenadePanel(id, now, l) {
  const g = GRENADES[id], was = GRENADES[now], radius = (n) => `${[n.radius].flat().at(l.perk === 'danger' ? -1 : 0)} m`;
  return head(LETHALS.includes(id) ? 'Lethal' : 'Tactical', g.name) + note(g.desc) +
    `<div>${row('Carried', countOf(l, id), countOf(l, now))}${row('Fuse', `${g.fuse} s`, `${was.fuse} s`)}${g.radius ? row('Blast radius', radius(g), radius(was)) : ''}</div>` +
    (id === now ? '' : note(`Click to put it in, instead of the ${was.name.toLowerCase()}.`));
}

const swapNote = (id, l) => (!l.streaks.includes(id) ? 'Left out. To bring it in, click the one to leave out instead.'
  : `In this loadout. Click to leave it out: ${reward(STREAKS.find((s) => !l.streaks.includes(s))).name} comes in.`);

const rewardsIn = (l) => REWARDS.filter((r) => l.streaks.includes(r.id));

// ------------------------------------------------------------------
// The slots
// ------------------------------------------------------------------
const gunSlot = (label, ids) => ({
  label, ids, name: gunName, meta: (id) => U.esc(Config.WEAPONS[id].category), value: (l, s) => gunName(l[s]), gun: (id) => id, panel: gunPanel
});

const grenadeSlot = (label, ids) => ({
  label, ids, name: (id) => GRENADES[id].name, meta: (id) => `${GRENADES[id].fuse} s fuse`, value: (l, s) => `${GRENADES[l[s]].name} ×${countOf(l, l[s])}`,
  big: (id) => svg(GRENADE_ICONS[id]), panel: grenadePanel
});

/**
 * Each slot: its name, its choices, a choice's name and small print, what the slots list says it holds, its panel
 * (id, the one in the loadout, the loadout), what stands in the middle (a gun, a big icon, or the operator),
 * and its choices by class (groups) when there are many.
 */
const SLOTS = {
  primary: { ...gunSlot('Primary', PRIMARIES), groups: PRIMARY_CLASSES },
  secondary: gunSlot('Secondary', SECONDARIES),
  lethal: grenadeSlot('Lethal', LETHALS),
  tactical: grenadeSlot('Tactical', TACTICALS),
  perk: {
    label: 'Perk', ids: Object.keys(PERKS), name: (id) => U.esc(PERKS[id].name), meta: (id) => U.esc(PERKS[id].desc), value: (l) => U.esc(PERKS[l.perk].name),
    big: (id) => svg(PERK_ICONS[id]),
    panel: (id, now, l) => head('Perk', U.esc(PERKS[id].name)) + note(U.esc(PERKS[id].desc)) + `<div>${PERK_ROWS[id](l)}</div>` + (id === now ? '' : note(`Click to put it in, instead of ${U.esc(PERKS[now].name)}.`))
  },
  body: {
    label: 'Body', ids: Object.keys(BODIES), name: (id) => BODIES[id].name, meta: (id) => `${BODIES[id].hp} HP · ${percent(BODIES[id].speed)} speed`,
    value: (l) => `${bodyOf(l).name} · ${bodyOf(l).hp} HP`, operator: true, panel: bodyPanel
  },
  streaks: {
    label: 'Rewards', ids: [...STREAKS], name: (id) => reward(id).name, meta: (id) => `${kills[id]} kills in a row`, value: (l) => `Kills ${rewardsIn(l).map((r) => kills[r.id]).join(' · ')}`,
    big: (id, l) => (id ? `${svg(reward(id).icon)}<b>${kills[id]} kills</b>` : `<div>${rewardsIn(l).map((r) => `<span>${svg(r.icon)}<b>${kills[r.id]}</b></span>`).join('')}</div>`),
    panel: (id, now, l) => (id ? head(`${kills[id]} kills in a row`, reward(id).name) + note(reward(id).desc) + (choosing ? note(swapNote(id, l)) : '')
      : head('Rewards', 'Kills in a row') + rewardsIn(l).map((r) => `<div>${row(r.name, `${kills[r.id]} kills`)}${note(r.desc)}</div>`).join('') + note('Three of the four. They start again when you die.'))
  }
};
const isIn = (l, id) => (slot === 'streaks' ? l.streaks.includes(id) : l[slot] === id);

// ------------------------------------------------------------------
// Drawing
// ------------------------------------------------------------------
const item = (attrs, num, name, meta, on) =>
  `<button class="class-item${on ? ' on' : ''}" ${attrs}><span class="ci-num">${num}</span><span class="ci-name">${name}</span><span class="ci-meta">${meta}</span></button>`;

const slotsHtml = (l) => Object.entries(SLOTS).map(([id, s], i) => item(`data-slot-open="${id}"`, i + 1, s.value(l, id), s.label, id === slot)).join('');

const choices = (l, ids) => ids.map((id, i) => {
  const on = isIn(l, id), left = slot === 'streaks' && !on;
  return item(`data-choice="${id}" aria-pressed="${on}"`, i + 1, SLOTS[slot].name(id), SLOTS[slot].meta(id) + (on && slot !== 'perk' ? ' · in this loadout' : left ? ' · left out' : ''), on);
}).join('');

/** The class that holds the gun of the loadout. */
const groupOf = (l) => (SLOTS[slot].groups ?? []).findIndex((g) => g.ids.includes(l[slot]));

/** A class: its name, then the guns in it, in small print while it is closed. */
function groupHtml(l, g, i) {
  const open = i === group;
  return `<button class="class-item le-group${groupOf(l) === i ? ' holds' : ''}" data-group="${i}" aria-expanded="${open}"><span class="ci-name">${g.name}</span>` +
    `<span class="ci-meta">${open ? '' : g.ids.map(SLOTS[slot].name).join(' · ')}</span></button>${open ? choices(l, g.ids) : ''}`;
}

function choicesHtml(l) {
  const { groups, ids } = SLOTS[slot];
  return groups ? groups.map((g, i) => groupHtml(l, g, i)).join('') : choices(l, ids);
}

/** The middle and the panel; the list stays, so the pointer and the keyboard keep their place. */
function show() {
  const l = Loadouts.current(), s = SLOTS[slot], now = slot === 'streaks' ? null : l[slot], id = seen ?? now, root = U.$('edit-detail');
  if (s.operator) setBackdrop('mp');
  else { setBackdropGun(s.gun ? id : null, s.gun ? Armoury.look(id, true) : null); setBackdrop('edit'); }
  U.$('scr-edit').toggleAttribute('data-gun', !!s.gun);
  U.$('edit-big').innerHTML = s.big ? s.big(id, l) : '';
  const at = root.contains(document.activeElement) ? document.activeElement.dataset : null;
  root.innerHTML = s.panel(id, now, l);
  if (at?.slot) [...root.querySelectorAll('button')].find((b) => b.dataset.slot === at.slot && b.dataset.v === at.v)?.focus({ preventScroll: true });
}

function drawRemove() {
  const own = Loadouts.isOwn(Loadouts.current().id), b = U.$('edit-remove');
  b.hidden = choosing || !(own || Loadouts.isChanged());
  b.textContent = sure ? 'Sure? Click again' : own ? 'Delete loadout' : 'Reset to the original';
}

function draw() {
  const l = Loadouts.current(), name = U.$('edit-name');
  U.$('edit-eyebrow').textContent = choosing ? l.name : 'Edit loadout';
  U.$('edit-title').textContent = SLOTS[slot].label;
  U.$('edit-title').hidden = !choosing;
  name.hidden = choosing;
  if (document.activeElement !== name) name.value = l.name;
  U.$('edit-list').innerHTML = choosing ? choicesHtml(l) : slotsHtml(l);
  drawRemove();
  show();
}

/** Look at what the pointer or the keyboard is on (null: back to what is in the slot). */
function look(b) {
  clearTimeout(resting);
  resting = setTimeout(() => {
    const { slotOpen, choice } = b?.dataset ?? {};
    if (slotOpen && slotOpen !== slot) {
      slot = slotOpen;
      U.$('edit-list').querySelectorAll('[data-slot-open]').forEach((e) => e.classList.toggle('on', e.dataset.slotOpen === slot));
    } else if ((choice ?? null) === seen) return;
    seen = choice ?? null;
    show();
  }, REST);
}

// ------------------------------------------------------------------
// Changing
// ------------------------------------------------------------------
function change(part) {
  Loadouts.edit(Loadouts.current().id, part);
  queueLoadout();
}

function choose(id) {
  const l = Loadouts.current();
  if (slot !== 'streaks') { if (l[slot] !== id) change({ [slot]: id }); return; }
  if (l.streaks.includes(id)) change({ streaks: STREAKS.filter((s) => s !== id) });
  else UI.toast('Three rewards at most. Click the one to leave out.');
}

function onClick(e) {
  const b = e.target.closest('button');
  if (!b) return;
  clearTimeout(resting);
  Sfx.play('ui');
  calm();
  const { slotOpen, choice, group: opened } = b.dataset;
  if (opened) group = +opened === group ? -1 : +opened;
  else if (slotOpen) { slot = slotOpen; choosing = true; group = groupOf(Loadouts.current()); } else choose(choice);
  seen = slot === 'streaks' && choice ? choice : null;   // (a reward clicked stays in the middle: it isn't "the one in the slot")
  draw();
  U.$('edit-list').querySelector(opened ? `[data-group="${opened}"]` : slotOpen ? '.on' : `[data-choice="${choice}"]`)?.focus({ preventScroll: true });
}

function calm() { clearTimeout(forget); sure = false; }

function onRemove(leave) {
  Sfx.play('ui');
  if (!sure) { sure = true; drawRemove(); clearTimeout(forget); forget = setTimeout(() => { sure = false; drawRemove(); }, SURE); return; }
  calm();
  const { id } = Loadouts.current(), own = Loadouts.isOwn(id);
  if (own) Loadouts.remove(id); else Loadouts.reset();
  queueLoadout();
  if (own) leave(); else draw();
}

function wireName() {
  const name = U.$('edit-name');
  name.addEventListener('input', () => { change({ name: name.value }); drawRemove(); });
  name.addEventListener('blur', () => { name.value = Loadouts.current().name; });   // (left empty: the name it had)
  // Enter and Esc finish the name; they must not also go back
  name.addEventListener('keydown', (e) => {
    if (!['Enter', 'NumpadEnter', 'Escape'].includes(e.code)) return;
    e.preventDefault(); e.stopPropagation();
    name.blur();
  });
}

export function wireLoadoutEdit({ customize, leave }) {
  const list = U.$('edit-list');
  list.addEventListener('click', onClick);
  // (moves, not 'over': a list that opens under a still mouse shows what is in the slot, not what landed there)
  let on = null;
  list.addEventListener('pointermove', (e) => { const b = e.target.closest('button'); if (b && b !== on) look(on = b); });
  list.addEventListener('pointerleave', () => { on = null; look(null); });
  list.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) look(e.target); });
  U.$('edit-remove').addEventListener('click', () => onRemove(leave));
  wireName();
  wireLoadout(U.$('edit-detail'), { open: customize, changed: () => { queueLoadout(); show(); } });
  wireTurning(U.$('scr-edit'));
}

export function openEdit({ keep = false, naming = false } = {}) {
  clearTimeout(resting);
  calm();
  if (!keep) { slot = 'primary'; choosing = false; }
  seen = null;
  draw();
  if (naming) U.$('edit-name').select();
}

export function closeChoices() {
  clearTimeout(resting);
  if (!choosing) return false;
  choosing = false; seen = null;
  draw();
  U.$('edit-list').querySelector('.on')?.focus({ preventScroll: true });
  return true;
}
