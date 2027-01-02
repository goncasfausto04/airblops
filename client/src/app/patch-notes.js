/**
 * The Patch notes card (#patch-notes, from the menu's top bar): what changed in each update.
 * The text is in patch-notes-data.js. A dot marks the button until the newest entry has been
 * opened in this browser.
 *
 * API
 *   wirePatchNotes()    once, with the menus (Esc and Backspace press the card's Back: menu.js)
 */
import { Sfx } from '../audio/sfx.js';
import { U } from '../core/utils.js';
import { PATCH_NOTES } from './patch-notes-data.js';

const SEEN_KEY = 'airblops.patchNotes';
const newest = `${PATCH_NOTES[0].date} ${PATCH_NOTES[0].title}`;

function seen() { try { return localStorage.getItem(SEEN_KEY) === newest; } catch { return true; } }   // (storage blocked: no dot that never goes)

function mark(isNew) {
  const b = U.$('btn-patch-notes');
  b.classList.toggle('new', isNew);
  b.setAttribute('aria-label', isNew ? 'Patch notes, new' : 'Patch notes');
}

/** '2026-12-05' -> '5 December 2026' (noon, so no time zone moves the day) */
const dayName = (date) => new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

function openPatchNotes() {
  try { localStorage.setItem(SEEN_KEY, newest); } catch { /* storage blocked */ }
  mark(false);
  U.$('patch-notes').hidden = false;
  const list = U.$('patch-notes-list');
  list.scrollTop = 0;
  list.focus();   // (so the arrow keys and Page Down scroll it)
  Sfx.play('ui');
}

function closePatchNotes() { U.$('patch-notes').hidden = true; Sfx.play('ui'); }

export function wirePatchNotes() {
  U.$('patch-notes-list').innerHTML = PATCH_NOTES.map((p) => `<article><time datetime="${p.date}">${dayName(p.date)}</time>
    <h3>${U.esc(p.title)}</h3><ul>${p.notes.map((n) => `<li>${U.esc(n)}</li>`).join('')}</ul></article>`).join('');
  U.$('btn-patch-notes').onclick = openPatchNotes;
  U.$('btn-patch-notes-close').onclick = closePatchNotes;
  mark(!seen());
}
