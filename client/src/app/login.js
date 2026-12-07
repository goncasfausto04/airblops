/**
 * Accounts screen: log in, or create an account. Singleplayer needs none;
 * multiplayer does, and creating an account needs the team password (the
 * server's GAME_PASSWORD), so only the team gets on the servers. The menu opens
 * this screen when someone picks Multiplayer without being logged in, or when
 * the server refuses a login; Back returns to the menu. With "Stay logged in",
 * the session is kept in this browser (Net.restore() picks it up at boot).
 *
 * The username is the in-game callsign: the menu's top bar shows it read-only,
 * next to a Log out button.
 *
 * If the server is still waking up, the screen says so (loading.js serverWait)
 * and a submit waits for it.
 *
 * API
 *   showLogin(note, { onDone, onBack })   onDone() after logging in, onBack() on Back
 *   rememberUser(name)                     prefill the username next time
 */
import { passwordProblem, usernameProblem } from '@shared/protocol.js';
import { U } from '../core/utils.js';
import { Net } from '../net/net.js';
import { UI } from '../ui/index.js';
import { serverWait } from './loading.js';

const LAST_USER_KEY = 'airblops.lastUser';
const DB_DOWN = 'The account database is not responding, so logging in may fail. If nobody has played for a week, ' +
  'the free Supabase project pauses and its owner has to restore it at supabase.com.';

let wired = false, mode = 'login', busy = false, note = '', waitTimer = 0, done = null, back = null, waiting = false;
const $ = (id) => U.$(id);

function lastUser() { try { return localStorage.getItem(LAST_USER_KEY) || ''; } catch { return ''; } }
export function rememberUser(name) { try { localStorage.setItem(LAST_USER_KEY, name); } catch { /* storage disabled */ } }

function say(text, kind = 'error') {
  const el = $('login-status');
  el.textContent = text;
  el.className = text ? `small ${kind}` : 'small';
}

function setMode(next) {
  mode = next;
  $('login-form').classList.toggle('signup', mode === 'signup');
  $('login-tabs').querySelectorAll('button').forEach((b) => {
    const on = b.dataset.v === mode;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', String(on));
  });
  $('login-submit').textContent = mode === 'signup' ? 'Create account' : 'Log in';
  $('acc-password').autocomplete = mode === 'signup' ? 'new-password' : 'current-password';
  $('login-sub').textContent = mode === 'signup'
    ? 'Multiplayer is for the team: creating an account needs the team password. After that you just log in.'
    : 'Multiplayer needs an account. Log in to see the servers.';
  showNote();
}

/** The standing note: the server waking up, the account database down, or what the caller asked to say. */
function showNote() {
  if (busy) return;
  const wait = serverWait();
  waiting = !!wait;
  if (wait) { say(wait.text, 'note'); return; }
  say(Net.accountsDown() ? DB_DOWN : note, 'note');
}
/** Every half second while the screen shows: keep the wake-up count going, and drop it once the server answers. */
const tickNote = () => { if (waiting || serverWait()) showNote(); };

function setBusy(on) {
  busy = on;
  ['acc-username', 'acc-password', 'acc-confirm', 'acc-team', 'acc-remember', 'login-submit'].forEach((id) => { $(id).disabled = on; });
}

/** First problem with the form, as [message, field id], or null. */
function formProblem(f) {
  if (mode === 'login') {
    if (!f.username.trim()) return ['Enter your username.', 'acc-username'];
    if (!f.password) return ['Enter your password.', 'acc-password'];
    return null;
  }
  const u = usernameProblem(f.username);
  if (u) return [u, 'acc-username'];
  const p = passwordProblem(f.password);
  if (p) return [p, 'acc-password'];
  if (f.confirm !== f.password) return ['The passwords do not match.', 'acc-confirm'];
  if (!f.teamPassword.trim()) return ['Enter the team password.', 'acc-team'];
  return null;
}

/** Which field to focus (and clear) for a server error. */
const ERROR_FIELD = { username: 'acc-username', taken: 'acc-username', password: 'acc-password', credentials: 'acc-password', 'team-password': 'acc-team' };

async function submit(e) {
  e.preventDefault();
  if (busy) return;
  const f = {
    username: $('acc-username').value, password: $('acc-password').value,
    confirm: $('acc-confirm').value, teamPassword: $('acc-team').value
  };
  const problem = formProblem(f);
  if (problem) { say(problem[0]); $(problem[1]).focus(); return; }

  const remember = $('acc-remember').checked;
  setBusy(true);
  if (!Net.awake()) {
    const tick = setInterval(() => { const w = serverWait(); if (w) say(w.text, 'note'); }, 250);
    await Net.wake();
    clearInterval(tick);
  }
  say(mode === 'signup' ? 'Creating your account…' : 'Logging in…', 'note');
  const result = mode === 'signup'
    ? await Net.signup({ username: f.username.trim(), password: f.password, teamPassword: f.teamPassword }, remember)
    : await Net.login({ username: f.username.trim(), password: f.password }, remember);
  setBusy(false);
  if (result.ok) {
    ['acc-password', 'acc-confirm', 'acc-team'].forEach((id) => { $(id).value = ''; });
    rememberUser(Net.username());
    close();
    done?.();
    return;
  }
  say(result.message);
  const field = ERROR_FIELD[result.error];
  if (field) {
    if (field !== 'acc-username') $(field).value = '';
    $(field).focus();
  }
}

function wire() {
  if (wired) return;
  wired = true;
  $('login-tabs').querySelectorAll('button').forEach((b) => { b.onclick = () => { setMode(b.dataset.v); $('acc-username').focus(); }; });
  $('login-form').onsubmit = submit;
  $('login-back').onclick = () => { if (busy) return; close(); back?.(); };
  addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && !$('login').hidden && !busy) { e.preventDefault(); close(); back?.(); }
  });
}

function close() {
  clearInterval(waitTimer);
  UI.setScreen('menu');
}

/** Open the accounts screen; `onDone` runs once logged in, `onBack` when the player goes back. */
export function showLogin(text = '', { onDone = null, onBack = null } = {}) {
  wire();
  note = text; done = onDone; back = onBack;
  const last = lastUser();
  setMode(last ? 'login' : 'signup');   // a browser that never logged in probably needs an account
  $('acc-username').value = last;
  UI.setScreen('login');
  $(last ? 'acc-password' : 'acc-username').focus();
  clearInterval(waitTimer);
  waitTimer = setInterval(tickNote, 500);
}
