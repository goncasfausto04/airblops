/**
 * Password gate: the first screen. Nobody reaches the menu (bot matches
 * included) without the game password, which only the server knows
 * (GAME_PASSWORD on Render). A password that worked is remembered in this
 * browser and checked again on every visit, so returning players go straight
 * to the menu and everyone is asked again after the password changes.
 *
 * The check also wakes a sleeping free Render instance, so the first visitor
 * after a quiet spell sees a "waking up" note instead of a silent wait.
 *
 * Builds without a server have nothing to check the password against:
 *   development (npm run dev, ?server=)  the gate is skipped (local rooms)
 *   production                          the gate stays locked and says why, so a
 *                                       deployment missing VITE_SERVER_URL is
 *                                       obvious instead of silently open
 *
 * API: showGate()   shows the gate, then the menu once the password is accepted
 */
import { U } from '../core/utils.js';
import { Net } from '../net/net.js';
import { UI } from '../ui/index.js';

const MESSAGES = {
  checking: 'Checking…',
  waking: 'Waking up the game server. After a quiet spell this takes up to a minute…',
  empty: 'Enter the password.',
  wrong: 'Wrong password.',
  changed: 'The password has changed. Enter the new one.',
  blocked: 'Too many wrong passwords from your network. Wait a few minutes and try again.',
  forbidden: 'This page is not allowed to use the game server (ALLOWED_ORIGINS on the server).',
  unreachable: 'Could not reach the game server. Check your connection, then press Enter to try again.',
  noServer: 'This copy of the game has no game server configured (VITE_SERVER_URL), so the password cannot be checked.'
};
/** After this long, explain that the server may be waking up. */
const SLOW_MS = 2500;

export function showGate() {
  if (Net.mode() === 'local' && import.meta.env.DEV) { UI.setScreen('menu'); return; }

  const form = U.$('gate-form'), input = U.$('gate-password'), button = U.$('gate-enter'), status = U.$('gate-status');
  const say = (text, error = false) => { status.textContent = text; status.classList.toggle('error', error); };
  const busy = (on) => { input.disabled = on; button.disabled = on; };
  UI.setScreen('gate');

  if (Net.mode() === 'local') { busy(true); say(MESSAGES.noServer, true); return; }

  let checking = false;
  async function attempt(candidate, remembered) {
    checking = true;
    busy(true);
    say(MESSAGES.checking);
    const slow = setTimeout(() => say(MESSAGES.waking), SLOW_MS);
    const result = await Net.checkPassword(candidate);
    clearTimeout(slow);
    checking = false;
    busy(false);
    if (result === 'ok') { say(''); UI.setScreen('menu'); return; }
    if (result === 'wrong') input.value = '';
    say(remembered && result === 'wrong' ? MESSAGES.changed : MESSAGES[result], true);
    input.focus();
  }

  form.onsubmit = (e) => {
    e.preventDefault();
    if (checking) return;
    if (!input.value.trim()) { say(MESSAGES.empty, true); input.focus(); return; }
    attempt(input.value, false);
  };

  const saved = Net.savedPassword();
  if (saved) { input.value = saved; attempt(saved, true); }
  else input.focus();
}
