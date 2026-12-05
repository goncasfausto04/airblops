/**
 * Accounts screen: log in, or create an account. Nobody reaches the menu (bot
 * matches included) without one. Creating an account needs the team password
 * (the server's GAME_PASSWORD); after that it is username + password. With
 * "Stay logged in", the session is kept in this browser and returning players
 * go straight from the loading screen to the menu.
 *
 * The username is the in-game callsign: the menu shows it read-only, next to
 * a Log out button.
 *
 * Builds without a server have nothing to log in to: development builds
 * (npm run dev with ?server=) skip accounts and keep an editable callsign;
 * production builds stay locked on the loading screen and say why.
 *
 * API
 *   startAccess()     loading screen -> saved session? -> this screen -> menu
 *   showLogin(note)   back to this screen (after log out or an expired session)
 */
import { passwordProblem, usernameProblem } from '@shared/protocol.js';
import { Config } from '../core/config.js';
import { U } from '../core/utils.js';
import { Net } from '../net/net.js';
import { UI } from '../ui/index.js';
import { showLocked, waitForServer } from './loading.js';
import { refreshRecords } from './menu.js';

const LAST_USER_KEY = 'airblops.lastUser';
const DB_DOWN = 'The account database is not responding, so logging in may fail. If nobody has played for a week, ' +
  'the free Supabase project pauses and its owner has to restore it at supabase.com.';

let wired = false, mode = 'login', busy = false, dbDown = false;
const $ = (id) => U.$(id);

function lastUser() { try { return localStorage.getItem(LAST_USER_KEY) || ''; } catch { return ''; } }
function rememberUser(name) { try { localStorage.setItem(LAST_USER_KEY, name); } catch { /* storage disabled */ } }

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
  $('login-sub').textContent = mode === 'signup' ? 'Create your account. From then on you just log in.' : 'Log in to play.';
  say(dbDown ? DB_DOWN : '', 'note');
}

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
  say(mode === 'signup' ? 'Creating your account…' : 'Logging in…', 'note');
  const result = mode === 'signup'
    ? await Net.signup({ username: f.username.trim(), password: f.password, teamPassword: f.teamPassword }, remember)
    : await Net.login({ username: f.username.trim(), password: f.password }, remember);
  setBusy(false);
  if (result.ok) {
    ['acc-password', 'acc-confirm', 'acc-team'].forEach((id) => { $(id).value = ''; });
    enterMenu();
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
  $('btn-logout').onclick = () => {
    Net.logout();
    UI.records(null);
    const input = $('opt-name');
    input.readOnly = false;
    $('btn-logout').hidden = true;
    showLogin('You are logged out.');
  };
}

/** Logged in: the username becomes the callsign, then the menu. */
function enterMenu() {
  const name = Net.username();
  rememberUser(name);
  Config.profile.name = name;
  Config.saveProfile();
  const input = $('opt-name');
  input.value = name;
  input.readOnly = true;
  input.title = 'Your username is your callsign';
  $('btn-logout').hidden = false;
  UI.setScreen('menu');
  refreshRecords();
}

export function showLogin(note = '') {
  wire();
  const last = lastUser();
  setMode(last ? 'login' : 'signup');   // a browser that never logged in probably needs an account
  $('acc-username').value = last;
  if (note) say(note, 'note');
  UI.setScreen('login');
  $(last ? 'acc-password' : 'acc-username').focus();
}

export async function startAccess() {
  wire();   // before anything else: a saved session goes straight to the menu, whose Log out button lives here
  if (Net.mode() === 'local') {
    if (import.meta.env.DEV) UI.setScreen('menu');
    else showLocked('This copy of the game has no game server configured (VITE_SERVER_URL), so nobody can log in.');
    return;
  }
  const health = await waitForServer();
  dbDown = health?.accounts === 'unavailable';
  const resumed = await Net.resume();
  if (resumed === 'ok') enterMenu();
  else showLogin(resumed === 'expired' ? 'Your login has expired. Log in again.' : '');
}
