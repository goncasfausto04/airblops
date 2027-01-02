/* ==========================================================================
 * Keybinds — which keys and mouse buttons do what (the player can change them)
 * --------------------------------------------------------------------------
 * The one list of actions and their default keys. Input.held(action) reads held
 * ones, app/controls.js runs the one-off ones, app/keys.js is the editor, and
 * every on-screen text that names a key takes it from name(action).
 *
 * A code is KeyboardEvent.code ('KeyW': the place on the keyboard, whatever the
 * layout prints there), 'Shift' / 'Control' for either side's key, or
 * 'Mouse0'..'Mouse4' for a button. A code belongs to one action at a time.
 *
 * Saved in Config.settings: `keys` holds only the actions that differ from the
 * defaults, `keyNames` what the player's keyboard prints on keys they picked.
 *
 * API
 *   ACTIONS                    [{ id, label, keys }] in the editor's order
 *   keys(id)                   the action's codes (at most SLOTS)
 *   actionFor(code)            the action on that code, or undefined
 *   name(id)                   its first key, for prompts ('F', 'Mouse 4')
 *   label(code)                a code's name
 *   codeOf(event)              the code of a keyboard or mouse event
 *   refused(code)              why a key can't be bound, or null
 *   warning(code)              what to know about a key that can be bound, or null
 *   isBack(event)              Back in every menu: one of BACK's two fixed keys (not while a text is being typed)
 *   learnName(event)           remember what this key prints (saved with the next bind)
 *   bind(id, slot, code)       returns the action that lost the key, or null
 *   clear(id, slot), reset()
 * ========================================================================== */
import { Config } from './config.js';

const SLOTS = 2;

// No default on Ctrl: with W held it is the browser's shortcut to close the tab, which a page can't block outside full screen
const ACTIONS = [
  { id: 'forward', label: 'Move forward', keys: ['KeyW'] },
  { id: 'back', label: 'Move back', keys: ['KeyS'] },
  { id: 'left', label: 'Move left', keys: ['KeyA'] },
  { id: 'right', label: 'Move right', keys: ['KeyD'] },
  { id: 'jump', label: 'Jump', keys: ['Space'] },
  { id: 'sprint', label: 'Sprint / steady scope', keys: ['Shift'] },
  { id: 'crouch', label: 'Crouch / slide', keys: ['KeyC'] },
  { id: 'prone', label: 'Toggle prone', keys: ['KeyZ'] },
  { id: 'leanLeft', label: 'Lean left', keys: ['KeyQ'] },
  { id: 'leanRight', label: 'Lean right', keys: ['KeyE'] },
  { id: 'scores', label: 'Scoreboard', keys: ['Tab'] },
  { id: 'fire', label: 'Fire', keys: ['Mouse0'] },
  { id: 'aim', label: 'Aim', keys: ['Mouse2'] },
  { id: 'reload', label: 'Reload', keys: ['KeyR'] },
  { id: 'use', label: 'Melee / use (zombies)', keys: ['KeyF'] },
  { id: 'grenade', label: 'Grenade', keys: ['KeyG'] },
  { id: 'tactical', label: 'Tactical grenade', keys: ['KeyY'] },
  { id: 'airstrike', label: 'Airstrike', keys: ['KeyX'] },
  { id: 'bombcar', label: 'Bomb car', keys: ['KeyN'] },
  { id: 'lastWeapon', label: 'Last weapon', keys: ['KeyB'] },
  { id: 'slot1', label: 'Weapon 1', keys: ['Digit1'] },
  { id: 'slot2', label: 'Weapon 2', keys: ['Digit2'] },
  { id: 'slot3', label: 'Weapon 3', keys: ['Digit3'] },
  { id: 'slot4', label: 'Weapon 4', keys: ['Digit4'] },
  { id: 'inventory', label: 'Change weapon slots (zombies)', keys: ['KeyT'] },
  { id: 'dropWeapon', label: 'Drop weapon (zombies)', keys: ['KeyH'] },
  { id: 'inspect', label: 'Inspect knife', keys: ['KeyV'] },
  { id: 'loadout', label: 'Change loadout (when dead)', keys: ['KeyM'] }
];

/** Back. Two keys, as most browsers keep Esc in full screen: there it only leaves it (app/fullscreen.js says which one shows). */
const BACK = ['Escape', 'Backspace'];
/** Where Backspace is for the text (a slider or a tick box has none). */
const TEXT = 'input:not([type=range]):not([type=checkbox]), select, textarea';

const NAMES = {
  Escape: 'Esc',
  Mouse0: 'Left mouse', Mouse1: 'Middle mouse', Mouse2: 'Right mouse', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5',
  Control: 'Ctrl', AltLeft: 'Alt', AltRight: 'Right Alt', CapsLock: 'Caps Lock',
  ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
  PageUp: 'Page Up', PageDown: 'Page Down',
  Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Backslash: '\\',
  IntlBackslash: '<', Comma: ',', Period: '.', Slash: '/',
  NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /', NumpadDecimal: 'Num .'
};
/** Keys the game or the browser keeps for itself. */
const REFUSED = {
  Escape: 'Esc always pauses', Backspace: 'Backspace clears a key here', Backquote: 'That key opens the admin panel',
  F5: 'The browser uses F5', F11: 'The browser uses F11', F12: 'The browser uses F12',
  MetaLeft: 'The system uses that key', MetaRight: 'The system uses that key', OSLeft: 'The system uses that key', OSRight: 'The system uses that key'
};

/** Keys that can be bound, but with something to know first. */
const WARNINGS = { Control: 'Careful: Ctrl+W closes the browser tab' };

const st = Config.settings;
const learned = { ...st.keyNames };
let binds = {};                       // action id -> codes
let byCode = Object.create(null);     // code -> action id

const validCode = (c) => typeof c === 'string' && /^([A-Z][A-Za-z]*\d{0,2}|Mouse[0-4])$/.test(c) && !(c in REFUSED);
const index = () => {
  byCode = Object.create(null);
  ACTIONS.forEach((a) => binds[a.id].forEach((c) => { byCode[c] = a.id; }));
};

/** The saved keys over the defaults. A saved key wins over a default on the same code (an action added later). */
function restore() {
  const used = new Set();
  const claim = (codes) => codes.filter((c) => !used.has(c) && used.add(c));
  binds = {};
  ACTIONS.forEach((a) => {
    const saved = Object.hasOwn(st.keys, a.id) && st.keys[a.id];
    if (Array.isArray(saved)) binds[a.id] = claim(saved.filter(validCode)).slice(0, SLOTS);
  });
  ACTIONS.forEach((a) => { binds[a.id] ||= claim(a.keys); });
  index();
}

function save() {
  index();
  st.keys = {};
  ACTIONS.forEach((a) => { if (binds[a.id].join() !== a.keys.join()) st.keys[a.id] = [...binds[a.id]]; });
  st.keyNames = {};
  Object.keys(byCode).forEach((c) => { if (learned[c]) st.keyNames[c] = learned[c]; });
  Config.saveSettings();
}

function label(code) {
  if (learned[code]) return learned[code];
  if (NAMES[code]) return NAMES[code];
  return code.replace(/^(Key|Digit)(?=.$)/, '').replace(/^Numpad/, 'Num ');
}

function bind(id, slot, code) {
  if (binds[id][slot] === code) return null;
  const before = byCode[code];
  if (before) binds[before] = binds[before].filter((c) => c !== code);
  const list = binds[id];
  if (slot < list.length) list[slot] = code;
  else if (list.length < SLOTS) list.push(code);
  else list[SLOTS - 1] = code;
  save();
  return before && before !== id ? ACTIONS.find((a) => a.id === before) : null;
}

restore();

export const Keybinds = {
  ACTIONS, SLOTS, BACK, bind, label,
  isBack: (e) => e.code === BACK[0] || (e.code === BACK[1] && !e.target?.matches?.(TEXT)),
  keys: (id) => binds[id],
  actionFor: (code) => byCode[code],
  name: (id) => (binds[id].length ? label(binds[id][0]) : '[no key set]'),
  codeOf: (e) => (e.type.startsWith('mouse') ? `Mouse${e.button}` : e.code.replace(/^(Shift|Control)(Left|Right)$/, '$1')),
  refused: (code) => REFUSED[code] || (validCode(code) ? null : "That key can't be used"),
  warning: (code) => WARNINGS[code] || null,
  learnName: (e) => {
    if (/^(Numpad|Space)/.test(e.code)) return;
    if (e.key?.length === 1 && e.key.trim()) learned[e.code] = e.key.toUpperCase().slice(0, 2);
  },
  clear: (id, slot) => { binds[id].splice(slot, 1); save(); },
  reset: () => { st.keys = {}; restore(); save(); }
};
