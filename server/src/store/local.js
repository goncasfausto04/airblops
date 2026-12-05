/**
 * Account store without a database: in memory (tests), or a JSON file
 * (local development; server/.data/accounts.json, git-ignored).
 *
 * Not for Render: its disk is wiped whenever the server sleeps or redeploys,
 * which is why index.js requires DATABASE_URL there. Same interface as
 * store/postgres.js:
 *   kind, init(), ping(), find(key), create({ username, key, passwordHash }) -> account | null (taken),
 *   touch(id), close()      account = { id, username, passwordHash }
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export function createLocalStore(file = null) {
  let data = { nextId: 1, accounts: [] };
  let loading = null;

  const load = () => (loading ??= (async () => {
    if (!file) return;
    try { data = JSON.parse(await readFile(file, 'utf8')); } catch (err) { if (err.code !== 'ENOENT') throw err; }
  })());

  async function save() {
    if (!file) return;
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file + '.tmp', JSON.stringify(data, null, 2));
    await rename(file + '.tmp', file);
  }

  const publicAccount = (a) => ({ id: a.id, username: a.username, passwordHash: a.passwordHash });

  return {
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
    async close() {}
  };
}
