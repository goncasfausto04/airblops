/**
 * The Armoury screen: the guns that can wear a skin on the left, the chosen one hanging in the hangar (backdrop.js),
 * its skins on the right with what each needs, and one button that buys, puts on or takes off.
 *
 * Clicking a skin only shows it on the gun; any skin can be looked at, also by a guest or before its level.
 * The rules (what is owned, what it costs, what is on a gun) are in match/armoury.js; the server decides a purchase.
 * Dragging the empty middle of the screen turns the gun.
 *
 * API
 *   wireArmoury(onLogin)   once; onLogin() opens the login screen
 *   openArmoury()          the screen opens: show the gun with what is on it
 *   syncArmoury()          the account, its level or its credits changed
 */
import { SKINS, SKIN_GUNS } from '@shared/skins.js';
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

const stateOf = (skin) => (skin ? Armoury.state(gun, skin) : Armoury.equipped(gun) ? 'owned' : 'equipped');

/** The word at the end of a skin's row. */
function tag(skin, state) {
  if (state === 'equipped') return 'On';
  if (state === 'owned') return skin ? 'Owned' : '';
  return state === 'locked' ? `Level ${SKINS[skin].level}` : num(SKINS[skin].price);
}

/** The button: [label, can it be pressed]. */
function action(skin, state) {
  if (buying) return ['Buying…', false];
  switch (state) {
    case 'equipped': return [skin ? 'On your gun' : 'No skin on it', false];
    case 'owned': return [skin ? 'Put it on' : 'Take the skin off', true];
    case 'buy': return [`Buy for ${num(SKINS[skin].price)} credits`, true];
    case 'poor': return [`${num(SKINS[skin].price - Progress.current().credits)} credits short`, false];
    case 'locked': return [`Unlocks at level ${SKINS[skin].level}`, false];
    case 'guest': return ['Log in to buy skins', true];
    default: return ['Waiting for the server…', false];
  }
}

function describe(skin) {
  if (!skin) return 'As it left the factory.';
  const { desc, level, price } = SKINS[skin];
  return Net.mode() === 'offline' ? desc : `${desc} Level ${level}, ${num(price)} credits, for this gun only.`;
}

export function syncArmoury() {
  if (noteFor !== Net.username()) { note = ''; noteFor = Net.username(); }
  const w = Config.WEAPONS[gun], state = stateOf(viewed), me = Net.username() ? Progress.current() : null;
  U.$('arm-guns').querySelectorAll('button').forEach((b) => {
    const on = Armoury.equipped(b.dataset.v);
    b.classList.toggle('on', b.dataset.v === gun);
    b.setAttribute('aria-pressed', String(b.dataset.v === gun));
    b.querySelector('.ci-meta').textContent = nameOf(on);
  });
  U.$('arm-skins').querySelectorAll('button').forEach((b) => {
    const skin = b.dataset.v || null, s = stateOf(skin);
    b.classList.toggle('viewed', skin === viewed);
    b.setAttribute('aria-pressed', String(skin === viewed));
    b.dataset.state = s;
    b.querySelector('.as-state').textContent = tag(skin, s);
  });
  U.$('arm-category').textContent = w.category;
  U.$('arm-gun').textContent = w.name;
  U.$('arm-desc').textContent = describe(viewed);
  const [label, ready] = action(viewed, state), btn = U.$('arm-action');
  btn.textContent = label;
  btn.disabled = !ready;
  U.$('arm-note').textContent = note;
  U.$('arm-account').innerHTML = me ? `<span>Level <b>${me.level}</b></span><span>Credits <b>${num(me.credits)}</b></span>`
    : `<span>${Net.mode() === 'offline' ? 'This copy has no server: every skin is open.' : Net.username() ? 'Your credits show once the server answers.' : 'Every match you play logged in earns credits.'}</span>`;
}

/** Look at a gun and a skin on it. */
function view(nextGun, skin) {
  gun = nextGun; viewed = skin; note = '';
  setBackdropGun(gun, skin);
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
    `<button class="class-item" data-v="${id}"><span class="ci-num">${String(i + 1).padStart(2, '0')}</span><span class="ci-name">${U.esc(Config.WEAPONS[id].name)}</span><span></span><span class="ci-meta"></span></button>`).join('');
  U.$('arm-skins').innerHTML = ['', ...Object.keys(SKINS)].map((id) =>
    `<button class="arm-skin" data-v="${id}"><span class="as-art"></span><span class="as-name">${U.esc(nameOf(id))}</span><span class="as-state"></span></button>`).join('');
  U.$('arm-guns').querySelectorAll('button').forEach((b) => { b.onclick = () => { Sfx.play('ui'); view(b.dataset.v, Armoury.equipped(b.dataset.v)); }; });
  U.$('arm-skins').querySelectorAll('button').forEach((b) => { b.onclick = () => { Sfx.play('ui'); view(gun, b.dataset.v || null); }; });
  U.$('arm-action').onclick = act;

  const scr = U.$('scr-armoury');
  scr.addEventListener('pointerdown', (e) => { if (e.target === scr && e.button === 0) { scr.setPointerCapture(e.pointerId); scr.classList.add('turning'); } });
  scr.addEventListener('pointermove', (e) => { if (scr.classList.contains('turning')) turnGun(e.movementX * 0.008); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => scr.addEventListener(n, () => scr.classList.remove('turning')));
}

export function openArmoury() {
  if (!painted) {
    painted = true;
    const art = skinSwatches();
    U.$('arm-skins').querySelectorAll('button').forEach((b) => { if (art[b.dataset.v]) b.querySelector('.as-art').style.backgroundImage = `url(${art[b.dataset.v]})`; });
  }
  view(gun, Armoury.equipped(gun));
}
