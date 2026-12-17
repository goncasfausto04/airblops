/**
 * Account password hashing with scrypt (built into Node, no dependency).
 * The login screen links here, so players can see how their password is kept:
 * the database only ever gets the result of hashPassword(), never the password.
 *
 * Stored format: scrypt$N$r$p$<salt base64url>$<key base64url>, so the cost can
 * be raised later without breaking existing accounts.
 *
 *   hashPassword(password)          -> Promise<string>
 *   verifyPassword(password, hash)  -> Promise<boolean>  (false for a malformed hash)
 */
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
const COST = { N: 16384, r: 8, p: 1 };
const KEY_LENGTH = 32;
const MAX_MEMORY = 64 * 1024 * 1024;

// NFKC so the same password typed on different keyboards/OSes gives the same bytes.
const prepare = (password) => String(password).normalize('NFKC');

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scrypt(prepare(password), salt, KEY_LENGTH, { ...COST, maxmem: MAX_MEMORY });
  return ['scrypt', COST.N, COST.r, COST.p, salt.toString('base64url'), key.toString('base64url')].join('$');
}

export async function verifyPassword(password, stored) {
  const parts = typeof stored === 'string' ? stored.split('$') : [];
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [N, r, p] = parts.slice(1, 4).map(Number);
  const salt = Buffer.from(parts[4], 'base64url'), expected = Buffer.from(parts[5], 'base64url');
  if (![N, r, p].every(Number.isInteger) || !expected.length) return false;
  const key = await scrypt(prepare(password), salt, expected.length, { N, r, p, maxmem: MAX_MEMORY });
  return timingSafeEqual(key, expected);
}
