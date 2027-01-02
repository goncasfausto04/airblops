/**
 * The Controls card (#keys-help, from the menu's top bar and the pause menu): every action
 * with its two keys, changed by clicking one and pressing the new key or mouse button.
 *
 * While it waits for a key (`waiting`), listeners on window in the capture phase take the
 * next key or button before the game or the menu sees it. Esc cancels, Backspace clears the
 * box. The left button only counts on the box itself: a click anywhere else cancels, so
 * the card's own buttons keep working.
 *
 * API
 *   wireKeys()     once, with the menus
 *   openKeys()     show the card (Esc and Backspace press its Back: menu.js, controls.js)
 */
import { Sfx } from '../audio/sfx.js';
import { Keybinds } from '../core/keybinds.js';
import { U } from '../core/utils.js';

let waiting = null;        // { id, slot }
let swallowMouse = false;  // the rest of a mouse press that was bound (its release, click or menu)
let swallowKey = null;     // likewise a key's release (Space would click the focused box again)

const note = (text) => { U.$('keys-note').textContent = text; };
const boxOf = ({ id, slot }) => U.$('keys-list').querySelector(`[data-id="${id}"][data-slot="${slot}"]`);

/** Paint the boxes from the current keys. */
function sync() {
  U.$('keys-list').querySelectorAll('button').forEach((b) => {
    const { id } = b.dataset, slot = Number(b.dataset.slot);
    const code = Keybinds.keys(id)[slot];
    const on = waiting?.id === id && waiting.slot === slot;
    b.textContent = on ? 'Press a key…' : code ? Keybinds.label(code) : '–';
    b.classList.toggle('waiting', on);
    b.classList.toggle('empty', !on && !code);
    b.setAttribute('aria-label', `${b.dataset.label}, ${slot ? 'second' : 'first'} key: ${on ? 'press a key' : code ? Keybinds.label(code) : 'not set'}`);
  });
}

function stop() { waiting = null; sync(); }

function take(code) {
  const why = Keybinds.refused(code);
  if (why) { note(`${why}. Press another key, or Esc to cancel.`); return; }
  const { id, slot } = waiting;
  const lost = Keybinds.bind(id, slot, code);
  const left = lost && Keybinds.keys(lost.id).length === 0 ? ', which has no key now' : '';
  const careful = Keybinds.warning(code);
  note((lost ? `${Keybinds.label(code)} was taken from “${lost.label}”${left}.` : 'Saved.') + (careful ? ` ${careful}.` : ''));
  stop();
}

const eat = (e) => { e.preventDefault(); e.stopPropagation(); };

function onKeyDown(e) {
  if (!waiting) return;
  eat(e);
  if (e.repeat) return;
  swallowKey = e.code;
  if (e.code === 'Escape') { note(''); stop(); return; }
  if (e.code === 'Backspace') { Keybinds.clear(waiting.id, waiting.slot); note('Cleared.'); stop(); return; }
  Keybinds.learnName(e);
  take(Keybinds.codeOf(e));
}

function onKeyUp(e) {
  if (e.code !== swallowKey) return;
  swallowKey = null;
  eat(e);
}

function onMouseDown(e) {
  swallowMouse = false;
  if (!waiting) return;
  if (e.button === 0 && !boxOf(waiting).contains(e.target)) { note(''); stop(); return; }
  eat(e);
  swallowMouse = true;
  take(Keybinds.codeOf(e));
}

function onMouseRest(e) {
  if (!swallowMouse) return;
  eat(e);
  // (the click or the context menu comes right after the release)
  if (e.type === 'mouseup') setTimeout(() => { swallowMouse = false; }, 50);
}

export function openKeys() {
  waiting = null;
  note('');
  sync();
  U.$('keys-help').hidden = false;
  Sfx.play('ui');
}

export function wireKeys() {
  const list = U.$('keys-list');
  Keybinds.ACTIONS.forEach((a) => {
    const row = document.createElement('div');
    row.className = 'key-row';
    const name = document.createElement('span');
    name.textContent = a.label;
    row.append(name);
    for (let slot = 0; slot < Keybinds.SLOTS; slot++) {
      const b = document.createElement('button');
      b.type = 'button';
      Object.assign(b.dataset, { id: a.id, slot, label: a.label });
      b.onclick = () => { waiting = { id: a.id, slot }; note('Press a key or a mouse button. Esc cancels, Backspace clears.'); sync(); };
      row.append(b);
    }
    list.append(row);
  });
  U.$('btn-keys-reset').onclick = () => { Keybinds.reset(); note('Back to the default keys.'); stop(); };
  U.$('btn-keys-close').onclick = () => { waiting = null; U.$('keys-help').hidden = true; Sfx.play('ui'); };
  addEventListener('keydown', onKeyDown, true);
  addEventListener('keyup', onKeyUp, true);
  addEventListener('mousedown', onMouseDown, true);
  ['mouseup', 'click', 'auxclick', 'contextmenu'].forEach((t) => addEventListener(t, onMouseRest, true));
  addEventListener('blur', () => { if (waiting) { note(''); stop(); } });
}
