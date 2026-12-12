/**
 * Accounts: sign up (needs the team password), log in, check a session.
 * Each method resolves with { status, body } for the HTTP layer (http.js).
 *
 *   createAccounts({ store, sessions, teamPassword, limiter })
 *     .signup({ username, password, teamPassword }, address)
 *     .login({ username, password }, address)
 *     .session({ token })
 *
 * Every success carries `admin`: the account's admin flag, read from the store
 * (set by hand in the database), never from the token, so taking it away works
 * at once. It opens the game's admin panel (testing tools).
 *
 * Usernames are unique ignoring case ("Ace" and "ace" are the same account)
 * and keep the spelling chosen at sign-up. Wrong team passwords and wrong
 * logins both count against the caller's address (auth.js). A store failure
 * (database down or paused) answers 503 instead of crashing.
 */
import { PASSWORD_MAX_LENGTH, passwordProblem, usernameProblem } from '../../shared/protocol.js';
import { sameSecret } from './auth.js';
import { log } from './log.js';
import { hashPassword, verifyPassword } from './passwords.js';

const reply = (status, error, message) => ({ status, body: { error, message } });
const BLOCKED = reply(429, 'too-many-attempts', 'Too many wrong attempts from your network. Try again in a few minutes.');
const UNAVAILABLE = reply(503, 'database', 'The account database is not responding. Try again in a minute.');

export function createAccounts({ store, sessions, teamPassword, limiter }) {
  // Logins for unknown usernames still run one scrypt, so response time does not reveal which names exist.
  let dummyHash = null;
  const dummy = async () => (dummyHash ??= await hashPassword('not-a-real-account'));

  const granted = (status, account) => ({ status, body: { token: sessions.issue(account), username: account.username, admin: !!account.admin } });

  async function signup(input, address) {
    if (limiter.blocked(address)) return BLOCKED;
    const { username, password, teamPassword: team } = input ?? {};
    const problem = usernameProblem(username) ?? passwordProblem(password);
    if (problem) return reply(400, usernameProblem(username) ? 'username' : 'password', problem);
    if (!sameSecret(team, teamPassword)) {
      limiter.fail(address);
      return reply(401, 'team-password', 'Wrong team password. Ask your team for it.');
    }
    const name = username.trim();
    try {
      const account = await store.create({ username: name, key: name.toLowerCase(), passwordHash: await hashPassword(password) });
      if (!account) return reply(409, 'taken', 'That username is taken. Pick another one.');
      log.info('signup', { username: account.username });
      return granted(201, account);
    } catch (err) {
      log.error('store-error', { op: 'signup', message: err.message });
      return UNAVAILABLE;
    }
  }

  async function login(input, address) {
    if (limiter.blocked(address)) return BLOCKED;
    const { username, password } = input ?? {};
    const wrong = () => { limiter.fail(address); return reply(401, 'credentials', 'Wrong username or password.'); };
    if (typeof username !== 'string' || typeof password !== 'string' || password.length > PASSWORD_MAX_LENGTH) return wrong();
    let account;
    try {
      account = await store.find(username.trim().toLowerCase());
    } catch (err) {
      log.error('store-error', { op: 'login', message: err.message });
      return UNAVAILABLE;
    }
    const ok = await verifyPassword(password, account ? account.passwordHash : await dummy());
    if (!account || !ok) return wrong();
    store.touch(account.id).catch(() => {});
    return granted(200, account);
  }

  async function session(input) {
    const s = sessions.verify(input?.token);
    if (!s) return reply(401, 'session', 'Your login has expired. Log in again.');
    // the login is good without the database; only the admin flag needs it (no flag while it's down)
    const account = await store.find(s.username.toLowerCase()).catch(() => null);
    return { status: 200, body: { username: s.username, admin: !!account?.admin } };
  }

  return { signup, login, session };
}
