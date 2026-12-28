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
 *
 * An account's `admin` column (false unless set by hand in the database) opens the game's admin panel
 * and keeps the account off the leaderboards (its own records still count and show to it).
 *
 * Records live in airblops_stats, one row per account that has any (kills and
 * deaths against real players, the best zombies run), created on first use too.
 * Progress (XP, credits, kills per gun, bought skins) is in airblops_progress, also one row per
 * account (`claimed`: how many of the recorded kills have been paid; null in rows from
 * before the column); airblops_payments holds the match reports already paid, so that none
 * is paid twice.
 */
import pg from 'pg';
import { emptyProgress, migrateProgress } from '../../../shared/progress.js';
import { log } from '../log.js';
import { PAYMENT_DAYS } from './local.js';

const SCHEMA = `
create table if not exists airblops_accounts (
  id bigint generated always as identity primary key,
  username text not null,
  username_key text not null unique,
  password_hash text not null,
  created_at timestamptz not null default now(),
  last_login_at timestamptz
);
alter table airblops_accounts add column if not exists admin boolean not null default false;
alter table airblops_accounts enable row level security;
create table if not exists airblops_stats (
  username_key text primary key references airblops_accounts (username_key) on delete cascade,
  kills integer not null default 0,
  deaths integer not null default 0,
  zm_best_round integer not null default 0,
  zm_best_score integer not null default 0,
  zm_best_kills integer not null default 0,
  zm_games integer not null default 0,
  zm_best_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table airblops_stats enable row level security;
create table if not exists airblops_progress (
  username_key text primary key references airblops_accounts (username_key) on delete cascade,
  xp integer not null default 0,
  credits integer not null default 0,
  guns jsonb not null default '{}',
  clock bigint not null default 0,
  updated_at timestamptz not null default now()
);
alter table airblops_progress add column if not exists skins jsonb not null default '{}';
alter table airblops_progress add column if not exists claimed integer;
alter table airblops_progress alter column claimed set default 0;
alter table airblops_progress enable row level security;
create table if not exists airblops_payments (
  username_key text not null references airblops_accounts (username_key) on delete cascade,
  report_id text not null,
  paid_at timestamptz not null default now(),
  primary key (username_key, report_id)
);
alter table airblops_payments enable row level security;`;

/** Add one to a counter column of an account's records (the row is created on first use). */
const bump = (column) => `insert into airblops_stats (username_key, ${column}) values ($1, 1)
  on conflict (username_key) do update set ${column} = airblops_stats.${column} + 1, updated_at = now()`;

/** Count a zombies run and keep it if it beats the best (higher round, then more points). */
const RECORD_ZOMBIES = `
with prev as (select zm_best_round, zm_best_score from airblops_stats where username_key = $1)
insert into airblops_stats as s (username_key, zm_best_round, zm_best_score, zm_best_kills, zm_games, zm_best_at)
values ($1, $2, $3, $4, 1, now())
on conflict (username_key) do update set
  zm_games = s.zm_games + 1,
  zm_best_kills = case when (excluded.zm_best_round, excluded.zm_best_score) > (s.zm_best_round, s.zm_best_score) then excluded.zm_best_kills else s.zm_best_kills end,
  zm_best_at = case when (excluded.zm_best_round, excluded.zm_best_score) > (s.zm_best_round, s.zm_best_score) then now() else s.zm_best_at end,
  zm_best_round = greatest(s.zm_best_round, excluded.zm_best_round),
  zm_best_score = case when excluded.zm_best_round > s.zm_best_round then excluded.zm_best_score
                       when excluded.zm_best_round = s.zm_best_round then greatest(s.zm_best_score, excluded.zm_best_score)
                       else s.zm_best_score end,
  updated_at = now()
returning zm_best_round, zm_best_score, zm_best_kills,
  (select zm_best_round from prev) as prev_round, (select zm_best_score from prev) as prev_score`;

/** A row as progress, under today's gun ids (an old row is moved over when read, and saved so at its next change). */
const progressRow = (r) => (r ? migrateProgress({ xp: r.xp, credits: r.credits, guns: r.guns, skins: r.skins, clock: Number(r.clock), claimed: r.claimed }) : { ...emptyProgress(), clock: 0, claimed: 0 });
const READ_PROGRESS = 'select xp, credits, guns, skins, clock, claimed from airblops_progress where username_key = $1';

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
  const row = (r) => (r ? { id: String(r.id), username: r.username, passwordHash: r.password_hash, admin: !!r.admin } : null);

  /**
   * Change an account's progress in one transaction. `work(db, before)` -> { after, result }; without an
   * `after` everything is rolled back. The account's row is locked, so two changes run one after the other.
   */
  async function withProgress(key, work) {
    await ensure();
    const db = await pool.connect();
    let broken;
    try {
      await db.query('begin');
      await db.query('insert into airblops_progress (username_key) values ($1) on conflict do nothing', [key]);
      const before = progressRow((await db.query(`${READ_PROGRESS} for update`, [key])).rows[0]);
      const { after, result } = await work(db, before);
      if (after) {
        await db.query(
          'update airblops_progress set xp = $2, credits = $3, guns = $4, skins = $5, clock = $6, claimed = $7, updated_at = now() where username_key = $1',
          [key, after.xp, after.credits, JSON.stringify(after.guns), JSON.stringify(after.skins), after.clock, after.claimed]);
      }
      await db.query(after ? 'commit' : 'rollback');
      return result;
    } catch (err) {
      await db.query('rollback').catch((e) => { broken = e; });
      throw err;
    } finally {
      db.release(broken);   // a connection that can't even roll back is thrown away
    }
  }

  return {
    kind: 'postgres',
    init: ensure,
    async ping() { await pool.query('select 1'); },
    async find(key) {
      await ensure();
      const { rows } = await pool.query('select id, username, password_hash, admin from airblops_accounts where username_key = $1', [key]);
      return row(rows[0]);
    },
    async create({ username, key, passwordHash }) {
      await ensure();
      try {
        const { rows } = await pool.query(
          'insert into airblops_accounts (username, username_key, password_hash) values ($1, $2, $3) returning id, username, password_hash, admin',
          [username, key, passwordHash]);
        return row(rows[0]);
      } catch (err) {
        if (err.code === '23505') return null;   // unique_violation: username taken
        throw err;
      }
    },
    async touch(id) { await pool.query('update airblops_accounts set last_login_at = now() where id = $1', [id]); },
    async recordKill(killerKey, victimKey) {
      await ensure();
      await pool.query(bump('kills'), [killerKey]);
      await pool.query(bump('deaths'), [victimKey]);
    },
    async recordZombies(key, { round, score, kills }) {
      await ensure();
      const { rows: [r] } = await pool.query(RECORD_ZOMBIES, [key, round, score, kills]);
      const prev = { round: r.prev_round ?? 0, score: r.prev_score ?? 0 };
      return {
        best: { round: r.zm_best_round, score: r.zm_best_score, kills: r.zm_best_kills },
        improved: round > prev.round || (round === prev.round && score > prev.score)
      };
    },
    async records(key) {
      await ensure();
      const { rows: [r] } = await pool.query(
        'select kills, deaths, zm_best_round, zm_best_score, zm_best_kills, zm_games from airblops_stats where username_key = $1', [key]);
      return r
        ? { kills: r.kills, deaths: r.deaths, zombies: { round: r.zm_best_round, score: r.zm_best_score, kills: r.zm_best_kills, games: r.zm_games } }
        : { kills: 0, deaths: 0, zombies: { round: 0, score: 0, kills: 0, games: 0 } };
    },
    async leaderboards(limit = 10) {
      await ensure();
      const zombies = await pool.query(`select a.username, s.zm_best_round as round, s.zm_best_score as score, s.zm_best_kills as kills
        from airblops_stats s join airblops_accounts a using (username_key) where s.zm_best_round > 0 and not a.admin
        order by s.zm_best_round desc, s.zm_best_score desc, s.zm_best_at asc limit $1`, [limit]);
      const players = await pool.query(`select a.username, s.kills, s.deaths
        from airblops_stats s join airblops_accounts a using (username_key) where s.kills + s.deaths > 0 and not a.admin
        order by s.kills desc, s.kills::float / greatest(s.deaths, 1) desc limit $1`, [limit]);
      return { zombies: zombies.rows, players: players.rows };
    },
    async progress(key) {
      await ensure();
      return progressRow((await pool.query(READ_PROGRESS, [key])).rows[0]);
    },
    pay: (key, reportId, apply) => withProgress(key, async (db, before) => {
      const { rowCount } = await db.query(
        'insert into airblops_payments (username_key, report_id) values ($1, $2) on conflict do nothing', [key, reportId]);
      if (!rowCount) return { result: { progress: before, duplicate: true } };
      const { rows: [counted] } = await db.query('select kills from airblops_stats where username_key = $1', [key]);
      const after = apply(before, counted?.kills ?? 0);
      if (!after) return { result: null };
      await db.query(
        'delete from airblops_payments where username_key = $1 and paid_at < now() - make_interval(days => $2)', [key, PAYMENT_DAYS]);
      return { after, result: { progress: after, duplicate: false } };
    }),
    change: (key, apply) => withProgress(key, async (db, before) => {
      const after = apply(before);
      return { after, result: after ?? before };
    }),
    close: () => pool.end()
  };
}
