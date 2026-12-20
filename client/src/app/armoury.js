/**
 * The Armoury screen: the guns that can wear a skin on the left, the chosen one hanging in the hangar (backdrop.js),
 * and on the right two tabs. Skins: each with what it needs, and one button that buys, puts on or takes off.
 * Attachments: the sight, muzzle, magazine and grip rows, the gun's own part first; clicking an open one puts it on.
 *
 * Clicking a skin only shows it on the gun; any skin can be looked at, also by a guest or before it opens.
 * A gun that none of the player's open classes carries has a padlock and says which class brings it; it can still
 * be looked at, and a skin bought for it (it may be used in the arena or zombies before its class opens).
 * The gun always shows the attachments on it (they count only in free-for-all; match/armoury.js).
 * The rules (what is owned, what it costs, what is on a gun) are in match/armoury.js; the server decides a purchase.
 * Dragging the empty middle of the screen turns the gun.
 *
 * API
 *   wireArmoury(onLogin)   once; onLogin() opens the login screen
 *   openArmoury(gun?)      the screen opens: show the gun (the last one looked at if none) with what is on it
 *   syncArmoury()          the account, its level or its credits changed
 *   loadoutParts(gun)      the class card's chips for one gun's sight, muzzle, magazine and grip (HTML), and its
 *                          Customize link
 *   wireLoadout(root, { changed, open })   once: clicks on those chips put a part on (then changed()),
 *                          the link calls open(gun)
 */
import { ATTACHMENTS, FITS, SIGHTS, SLOTS, applyAttachments, choices } from '@shared/attachments.js';
import { gunKills } from '@shared/progress.js';
import { DIAMOND_GOLDS, SKINS, SKIN_GUNS, skinKills } from '@shared/skins.js';
import { Sfx } from '../audio/sfx.js';
import { Config } from '../core/config.js';
import { U } from '../core/utils.js';
import { Armoury } from '../match/armoury.js';
import { Progress } from '../match/progress.js';
import { Net } from '../net/net.js';
import { UI } from '../ui/index.js';
import { setBackdropGun, turnGun } from './backdrop.js';
import { skinSwatches } from './menu-art.js';

const PLAIN = 'Own finish';
const num = (n) => n.toLocaleString('en-GB');
const nameOf = (skin) => (skin ? SKINS[skin].name : PLAIN);

let gun = SKIN_GUNS[0], viewed = null;   // the gun picked, and the skin being looked at (null: its own finish)
let buying = false, note = '', noteFor = null, painted = false;   // (noteFor: the account the note is about)
let tab = 'skins', seen = null, rowsFor = null;   // the tab open, the part looked at ({ slot, id }), the gun its rows are for

const stateOf = (skin) => (skin ? Armoury.state(gun, skin) : Armoury.equipped(gun) ? 'owned' : 'equipped');

/** The word at the end of a skin's row. */
function tag(skin, state) {
  if (state === 'equipped') return 'On';
  if (state === 'owned') return skin ? 'Owned' : '';
  if (SKINS[skin].earned) return state === 'earn' ? earnedSoFar(skin) : 'Earned';
  return state === 'locked' ? `${skinKills(gun, skin)} kills` : num(SKINS[skin].price);
}

/** Gold: "87/150" kills (the fewer done of kills and headshots); diamond: "3/8" golds. */
function earnedSoFar(skin) {
  const m = Armoury.mastery(gun);
  if (!m) return 'Earned';
  if (skin === 'diamond') return `${m.golds}/${m.of} gold`;
  const g = m.gold;
  return g.kills < g.needKills || !g.needHeads ? `${Math.min(g.kills, g.needKills)}/${g.needKills} kills` : `${Math.min(g.heads, g.needHeads)}/${g.needHeads} heads`;
}

/** The button: [label, can it be pressed]. */
function action(skin, state) {
  if (buying) return ['Buying…', false];
  switch (state) {
    case 'equipped': return [skin ? 'On your gun' : 'No skin on it', false];
    case 'owned': return [skin ? 'Put it on' : 'Take the skin off', true];
    case 'buy': return [`Buy for ${num(SKINS[skin].price)} credits`, true];
    case 'poor': return [`${num(SKINS[skin].price - Progress.current().credits)} credits short`, false];
    case 'locked': return [`Opens after ${skinKills(gun, skin)} kills`, false];
    case 'earn': return [skin === 'diamond' ? `Earned with gold on ${DIAMOND_GOLDS} guns` : 'Earned with kills and headshots', false];
    case 'guest': return [SKINS[skin].earned ? 'Log in to earn it' : 'Log in to buy skins', true];
    default: return ['Waiting for the server…', false];
  }
}

function describe(skin) {
  if (!skin) return 'As it left the factory.';
  const { desc, price, earned } = SKINS[skin], w = Config.WEAPONS[gun].name;
  if (Net.openAll()) return desc;
  if (!earned) return `${desc} Opens after ${skinKills(gun, skin)} kills with the ${w}${soFar()}, then ${num(price)} credits, for this gun only.`;
  const m = Armoury.mastery(gun);
  if (skin === 'diamond') return `${desc} Needs gold on any ${DIAMOND_GOLDS} class guns${m ? ` (${m.golds} so far)` : ''}, then it goes on any of them.`;
  const g = m?.gold;
  if (gun === 'm9') return `${desc} Needs 50 kills with the ${w}${g ? ` (${num(g.kills)} so far)` : ''}.`;
  return `${desc} Needs 150 kills and 30 headshots with the ${w}${g ? ` (${num(g.kills)} and ${num(g.heads)} so far)` : ''}. Ten zombies count as one.`;
}
const soFar = () => { const n = Armoury.kills(gun); return n != null && Number.isFinite(n) ? ` (${num(n)} so far)` : ''; };

/** The padlock on a gun no open class carries yet. */
const LOCK_ICON = '<svg viewBox="0 0 12 14" width="11" height="13" aria-hidden="true"><path d="M3 6V4a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="1" y="6" width="10" height="8" rx="1" fill="currentColor"/></svg>';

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

/** What one part changes on this gun, from the numbers themselves. */
function changes(slot, id) {
  const a = Config.WEAPONS[gun], b = applyAttachments(a, { [slot]: id }), out = [];
  const s = (v) => `${v.toFixed(2)} s`, m = (w) => `${Math.round(w.rangeStart)}–${Math.round(w.rangeEnd)} m`;
  if (b.adsTime !== a.adsTime) out.push(`aiming ${s(a.adsTime)} → ${s(b.adsTime)}`);
  if (b.spreadAds !== a.spreadAds) out.push(`aimed spread ${Math.round((b.spreadAds / a.spreadAds - 1) * 100)}%`);
  if (b.adsFov !== a.adsFov) out.push(`zoom ×${(80 / a.adsFov).toFixed(2)} → ×${(80 / b.adsFov).toFixed(2)}`);
  if (b.rangeEnd !== a.rangeEnd) out.push(`damage falls off over ${m(a)} → ${m(b)}`);
  if (b.damageMin !== a.damageMin) out.push(`far damage ${Math.round(a.damageMin)} → ${Math.round(b.damageMin)}`);
  const pct = (k) => Math.round((b[k] / a[k] - 1) * 100), sign = (n) => (n > 0 ? `+${n}%` : `${n}%`);
  if (b.recoilKick !== a.recoilKick) out.push(`kick ${sign(pct('recoilKick'))}`);
  if (b.recoilSide !== a.recoilSide) out.push(`side kick ${sign(pct('recoilSide'))}`);
  if (b.moveMult !== a.moveMult) out.push(`moving speed ${sign(pct('moveMult'))}`);
  if (b.magSize !== a.magSize) out.push(`magazine ${a.magSize} → ${b.magSize}`);
  if (b.reloadTime !== a.reloadTime) out.push(`reload ${s(a.reloadTime)} → ${s(b.reloadTime)}`);
  return out.join(', ');
}

/** "Opens after 25 kills with the M4A1 (12 so far)": attachments open per gun, by its kills. */
function opensAt(g, id) {
  const n = Armoury.kills(g);
  return `Opens after ${ATTACHMENTS[id].kills} kills with the ${Config.WEAPONS[g].name}${n != null && Number.isFinite(n) ? ` (${num(n)} so far)` : ''}`;
}

function describePart(slot, id) {
  if (!id) return 'Standard equipment. Uses the base weapon stats.';
  const a = ATTACHMENTS[id], text = (Config.WEAPONS[gun].pistol && a.pistol) || a, state = Armoury.partState(gun, slot, id);
  const why = state === 'locked' || state === 'unknown' ? ` ${opensAt(gun, id)}.` : state === 'guest' ? ' Log in to use attachments.' : '';
  const what = changes(slot, id);
  return `<b>${U.esc(text.up)}</b> ${U.esc(text.down)}${what ? ` <br>${U.esc(what[0].toUpperCase() + what.slice(1))}.` : ''}${why} Free-for-all only.`;
}

function partTag(slot, id, state) {
  if (state === 'on') return 'On';
  if (!id) return '';
  return state === 'locked' || state === 'guest' || state === 'unknown' ? `${ATTACHMENTS[id].kills} kills` : 'Put on';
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
  if (Armoury.partState(gun, slot, id) === 'open') Armoury.attach(gun, slot, id);
  Sfx.play('ui');
  setBackdropGun(gun, shownLook());
  syncArmoury();
}

/** The gun as the backdrop shows it: the skin looked at (or worn) with the attachments on it. */
const shownLook = () => ({ skin: tab === 'skins' ? viewed : Armoury.equipped(gun), ...Armoury.picks(gun) });

function syncParts() {
  if (rowsFor !== gun) partRows();
  const picks = Armoury.picks(gun);
  U.$('arm-parts').querySelectorAll('button').forEach((b) => {
    const slot = b.dataset.slot, id = b.dataset.v || null, st = Armoury.partState(gun, slot, id);
    b.dataset.state = st;
    b.classList.toggle('viewed', !!seen && seen.slot === slot && seen.id === id);
    b.setAttribute('aria-pressed', String(picks[slot] === id));
    b.querySelector('.as-state').textContent = partTag(slot, id, st);
  });
  const look = seen || { slot: 'sight', id: picks.sight };
  U.$('arm-part-desc').innerHTML = Object.hasOwn(FITS, gun) ? describePart(look.slot, look.id) : '';
}

export function syncArmoury() {
  if (noteFor !== Net.username()) { note = ''; noteFor = Net.username(); }
  const w = Config.WEAPONS[gun], state = stateOf(viewed), me = Net.username() ? Progress.current() : null;
  U.$('arm-guns').querySelectorAll('button').forEach((b) => {
    const on = Armoury.equipped(b.dataset.v), p = Armoury.picks(b.dataset.v), n = SLOTS.filter((k) => p[k]).length, lock = Armoury.gunLock(b.dataset.v);
    b.classList.toggle('locked', !!lock);
    b.querySelector('.ci-lockbox').innerHTML = lock ? `<span class="ci-lock" title="Opens with the ${U.esc(lock.cls.name)} at level ${lock.level}">${LOCK_ICON}${lock.level}</span>` : '';
    b.classList.toggle('on', b.dataset.v === gun);
    b.setAttribute('aria-pressed', String(b.dataset.v === gun));
    b.querySelector('.ci-meta').textContent = nameOf(on) + (n ? ` · ${n} attachment${plural(n)}` : '');
  });
  U.$('arm-skins').querySelectorAll('button').forEach((b) => {
    const skin = b.dataset.v || null, s = stateOf(skin);
    b.classList.toggle('viewed', skin === viewed);
    b.setAttribute('aria-pressed', String(skin === viewed));
    b.dataset.state = s;
    b.querySelector('.as-state').textContent = tag(skin, s);
  });
  syncParts();
  U.$('arm-tabs').querySelectorAll('button').forEach((b) => { b.classList.toggle('on', b.dataset.v === tab); b.setAttribute('aria-selected', String(b.dataset.v === tab)); });
  const lock = Armoury.gunLock(gun);
  U.$('arm-lock').hidden = !lock;
  if (lock) U.$('arm-lock').innerHTML = `${LOCK_ICON}<span>Locked: comes with the <b>${U.esc(lock.cls.name)}</b> at level ${lock.level}.</span>`;
  U.$('arm-category').textContent = w.category;
  U.$('arm-gun').textContent = w.name;
  U.$('arm-desc').textContent = describe(viewed);
  const [label, ready] = action(viewed, state), btn = U.$('arm-action');
  btn.textContent = label;
  btn.disabled = !ready;
  U.$('arm-note').textContent = note;
  U.$('arm-account').innerHTML = me ? `<span>Kills with the ${U.esc(w.name)} <b>${num(gunKills(me, gun))}</b></span><span>Credits <b>${num(me.credits)}</b></span>${Net.openAll() ? '<span>Admin: all open</span>' : ''}`
    : `<span>${Net.openAll() ? `${Net.mode() === 'offline' ? 'This copy has no server' : 'Testing locally'}: every ${tab === 'skins' ? 'skin' : 'attachment'} is open.`
      : Net.username() ? `Your ${tab === 'skins' ? 'credits show' : 'kills show'} once the server answers.`
        : tab === 'skins' ? 'Skins open on a gun as you get kills with it; matches earn the credits.' : 'Attachments open on a gun as you get kills with it.'}</span>`;
}

/** Look at a gun and a skin on it. */
function view(nextGun, skin) {
  if (nextGun !== gun) seen = null;
  gun = nextGun; viewed = skin; note = '';
  setBackdropGun(gun, shownLook());
  syncArmoury();
}

async function act() {
  const state = stateOf(viewed), skin = viewed, forGun = gun;
  if (state === 'guest') { login(); return; }
  if (state === 'owned') { Armoury.equip(gun, skin); Sfx.play('ui'); syncArmoury(); return; }
  if (state !== 'buy' || buying) return;
  buying = true; note = '';
  Sfx.play('ui');
  syncArmoury();
  const r = await Armoury.buy(forGun, skin);
  buying = false;
  if (r.ok) UI.toast(`${SKINS[skin].name} is on your ${Config.WEAPONS[forGun].name}`);
  else if (gun === forGun && viewed === skin) note = r.message;
  else if (r.message) UI.toast(r.message);
  syncArmoury();
}

let login = null;

export function wireArmoury(onLogin) {
  login = onLogin;
  U.$('arm-guns').innerHTML = SKIN_GUNS.map((id, i) =>
    `<button class="class-item" data-v="${id}"><span class="ci-num">${String(i + 1).padStart(2, '0')}</span><span class="ci-name">${U.esc(Config.WEAPONS[id].name)}</span><span class="ci-lockbox"></span><span class="ci-meta"></span></button>`).join('');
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
      syncArmoury();
    };
  });
  U.$('arm-tabs').parentElement.dataset.tab = tab;

  const scr = U.$('scr-armoury');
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
// The class card's chips (the class screen, app/menu.js): the same picks, a click away from the loadout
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

export function loadoutParts(g) {
  if (!Object.hasOwn(SKIN_GUNS_SET, g)) return '';
  const link = `<button class="cd-custom" data-gun="${g}" title="Skins and attachments in the Armoury">Customize</button>`;
  if (!Object.hasOwn(FITS, g)) return link;
  const picks = Armoury.picks(g);
  const rows = SLOTS.filter((slot) => choices(g, slot).length > 1).map((slot) => `<div class="cd-part"><span>${SLOT_NAMES[slot]}</span><div>` +
    choices(g, slot).map((id) => {
      const st = Armoury.partState(g, slot, id), shut = st === 'locked' || st === 'guest' || st === 'unknown';
      return `<button class="cd-pick" data-gun="${g}" data-slot="${slot}" data-v="${id || ''}" data-state="${st}" aria-pressed="${picks[slot] === id}"` +
        `${shut ? ` title="${st === 'guest' ? 'Log in to use attachments' : U.esc(opensAt(g, id))}"` : ''}>` +
        `${U.esc(chipName(g, slot, id))}${shut ? `<small>${ATTACHMENTS[id].kills}</small>` : ''}</button>`;
    }).join('') + '</div></div>').join('');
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
    const id = b.dataset.v || null, st = Armoury.partState(g, slot, id);
    if (st === 'open') { Armoury.attach(g, slot, id); changed(); }
    else if (st === 'guest') UI.toast('Log in to use attachments.');
    else if (st === 'locked' || st === 'unknown') UI.toast(`${ATTACHMENTS[id].name}. ${opensAt(g, id)}.`);
  });
}
