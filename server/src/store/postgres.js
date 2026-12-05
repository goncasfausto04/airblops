/**
 * Account store in PostgreSQL (Supabase in production), through DATABASE_URL.
 *
 * The table is created on first use, so a fresh database needs no setup.
 * Row level security is switched on with no policies: Supabase's public API
 * (anon key) then cannot read it, while this server connects as the table
 * owner and is unaffected.
 *
 * TLS: hosted databases are always reached over TLS. With DATABASE_CA_CERT
 * (the provider's root certificate, PEM) the server certificate is verified;
 * without it the connection is encrypted but not verified. Local hosts use
 * plain connections, and sslmode=disable in the URL forces them.
 *
 * A database that is down or paused does not stop the server: queries fail,
 * the account routes answer 503 and table creation is retried on the next use.
 * Same interface as store/local.js.
 */
import pg from 'pg';
import { log } from '../log.js';

const SCHEMA = `
create table if not exists airblops_accounts (
  id bigint generated always as identity primary key,
  username text not null,
  username_key text not null unique,
  password_hash text not null,
  created_at timestamptz not null default now(),
  last_login_at timestamptz
);
alter table airblops_accounts enable row level security;`;

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
const SSL_PARAMS = ['sslmode', 'ssl', 'sslcert', 'sslkey', 'sslrootcert', 'uselibpqcompat'];

/** TLS options for `url`. Exported for the tests. */
export function sslOptions(url, caCert = '') {
  const u = new URL(url);
  const mode = u.searchParams.get('sslmode');
  if (mode === 'disable' || (!mode && LOCAL_HOSTS.has(u.hostname))) return false;
  return caCert ? { ca: caCert, rejectUnauthorized: true } : { rejectUnauthorized: false };
}

/** The URL without TLS parameters: pg would let them override the `ssl` options above. */
export function withoutSslParams(url) {
  const u = new URL(url);
  SSL_PARAMS.forEach((p) => u.searchParams.delete(p));
  return u.toString();
}

export function createPostgresStore(url, { caCert = '' } = {}) {
  const pool = new pg.Pool({
    connectionString: withoutSslParams(url), ssl: sslOptions(url, caCert),
    max: 3, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 10_000
  });
  // Poolers close idle connections; without a listener that error would crash the process.
  pool.on('error', (err) => log.warn('db-idle-error', { message: err.message }));

  let ready = null;
  const ensure = () => (ready ??= pool.query(SCHEMA).catch((err) => { ready = null; throw err; }));
  const row = (r) => (r ? { id: String(r.id), username: r.username, passwordHash: r.password_hash } : null);

  return {
    kind: 'postgres',
    init: ensure,
    async ping() { await pool.query('select 1'); },
    async find(key) {
      await ensure();
      const { rows } = await pool.query('select id, username, password_hash from airblops_accounts where username_key = $1', [key]);
      return row(rows[0]);
    },
    async create({ username, key, passwordHash }) {
      await ensure();
      try {
        const { rows } = await pool.query(
          'insert into airblops_accounts (username, username_key, password_hash) values ($1, $2, $3) returning id, username, password_hash',
          [username, key, passwordHash]);
        return row(rows[0]);
      } catch (err) {
        if (err.code === '23505') return null;   // unique_violation: username taken
        throw err;
      }
    },
    async touch(id) { await pool.query('update airblops_accounts set last_login_at = now() where id = $1', [id]); },
    close: () => pool.end()
  };
}
