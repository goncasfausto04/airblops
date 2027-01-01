/**
 * Account store without a database: in memory (tests), or a JSON file
 * (local development; server/.data/accounts.json, git-ignored).
 *
 * Not for Render: its disk is wiped whenever the server sleeps or redeploys,
 * which is why index.js requires DATABASE_URL there. Same interface as
 * store/postgres.js:
 *   kind, init(), ping(), find(key), create({ username, key, passwordHash }) -> account | null (taken),
 *   touch(id), close()      account = { id, username, passwordHash, admin }
 * (admin: an account's `"admin": true` in the file, set by hand; never set by the server)
 * Records (key = the username in lower case):
 *   recordKill(killerKey, victimKey)              one kill and one death between real players
 *   recordZombies(key, { round, score, kills })   -> { best: { round, score, kills }, improved }
 *   records(key) -> { kills, deaths, zombies: { round, score, kills, games } }
 *   leaderboards(limit) -> { zombies: [{ username, round, score, kills }], players: [{ username, kills, deaths }] }
 *                          admin accounts are left out (their own records() still has everything)
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const emptyRecord = () => ({ kills: 0, deaths: 0, zmRound: 0, zmScore: 0, zmKills: 0, zmGames: 0 });
/** Is run a better than the best so far (higher round, then more points)? */
export const betterRun = (a, best) => a.round > best.round || (a.round === best.round && a.score > best.score);

export function createLocalStore(file = null) {
  let data = { nextId: 1, accounts: [], stats: {} };
  let loading = null;

  const load = () => (loading ??= (async () => {
    if (!file) return;
    try { data = JSON.parse(await readFile(file, 'utf8')); } catch (err) { if (err.code !== 'ENOENT') throw err; }
    data.stats ??= {};   // files written before records existed
  })());

  async function save() {
    if (!file) return;
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file + '.tmp', JSON.stringify(data, null, 2));
    await rename(file + '.tmp', file);
  }

  const publicAccount = (a) => ({ id: a.id, username: a.username, passwordHash: a.passwordHash, admin: !!a.admin });
  const record = (key) => (data.stats[key] ??= emptyRecord());
  const nameOf = (key) => data.accounts.find((a) => a.key === key)?.username ?? key;

  const store = {
    kind: file ? 'file' : 'memory',
    init: load,
    async ping() {},
    async find(key) {
      await load();
      const a = data.accounts.find((x) => x.key === key);
      return a ? publicAccount(a) : null;
    },
    async create({ username, key, passwordHash }) {
      await load();
      if (data.accounts.some((x) => x.key === key)) return null;
      const a = { id: data.nextId++, username, key, passwordHash, createdAt: new Date().toISOString() };
      data.accounts.push(a);
      await save();
      return publicAccount(a);
    },
    async touch() {},
    async recordKill(killerKey, victimKey) {
      await load();
      record(killerKey).kills++;
      record(victimKey).deaths++;
      await save();
    },
    async recordZombies(key, run) {
      await load();
      const r = record(key);
      r.zmGames++;
      const improved = betterRun(run, { round: r.zmRound, score: r.zmScore });
      if (improved) Object.assign(r, { zmRound: run.round, zmScore: run.score, zmKills: run.kills });
      await save();
      return { best: { round: r.zmRound, score: r.zmScore, kills: r.zmKills }, improved };
    },
    async records(key) {
      await load();
      const r = data.stats[key] ?? emptyRecord();
      return { kills: r.kills, deaths: r.deaths, zombies: { round: r.zmRound, score: r.zmScore, kills: r.zmKills, games: r.zmGames } };
    },
    async leaderboards(limit = 10) {
      await load();
      // admins stay off the boards; asked through find() at call time, so the flag is read as login reads it
      const all = [];
      for (const [key, r] of Object.entries(data.stats)) if (!(await store.find(key))?.admin) all.push({ key, ...r });
      const zombies = all.filter((r) => r.zmRound > 0)
        .sort((a, b) => b.zmRound - a.zmRound || b.zmScore - a.zmScore).slice(0, limit)
        .map((r) => ({ username: nameOf(r.key), round: r.zmRound, score: r.zmScore, kills: r.zmKills }));
      const players = all.filter((r) => r.kills + r.deaths > 0)
        .sort((a, b) => b.kills - a.kills || b.kills / Math.max(1, b.deaths) - a.kills / Math.max(1, a.deaths)).slice(0, limit)
        .map((r) => ({ username: nameOf(r.key), kills: r.kills, deaths: r.deaths }));
      return { zombies, players };
    },
    async close() {}
  };
  return store;
}
