// Guns renamed (round 82): the M4A1-S merged into the M4A1, the USP-S's 'usps' now 'usp'. Progress saved and
// reports sent before that are read under the new ids.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { cleanPicks } from '../../shared/attachments.js';
import { GUNS, RENAMED, cleanReport, emptyProgress, gunKills, migrateProgress, renameGuns } from '../../shared/progress.js';
import { MASTERY_GUNS, SKIN_GUNS, hasDiamond, hasGold, ownsSkin } from '../../shared/skins.js';
import { createProgress } from '../src/progress.js';
import { createLocalStore } from '../src/store/local.js';

const old = (over = {}) => ({ ...emptyProgress(), xp: 1234, credits: 56, ...over });

test('the old ids are gone from every list', () => {
  for (const id of Object.keys(RENAMED)) {
    assert.ok(!GUNS.includes(id) && !SKIN_GUNS.includes(id) && !MASTERY_GUNS.includes(id), id);
    assert.ok(GUNS.includes(RENAMED[id]), RENAMED[id]);
  }
});

test('the M4A1-S merges into the M4A1: kills added, skins of either owned', () => {
  const p = migrateProgress(old({
    guns: { m4a1: [10, 2, 30, 4], m4a1s: [5, 1, 20, 6], awp: [3, 3, 0, 0] },
    skins: { m4a1: ['woodland', 'desert'], m4a1s: ['desert', 'azulejo'], awp: ['arctic'] }
  }));
  assert.deepEqual(p.guns, { m4a1: [15, 3, 50, 10], awp: [3, 3, 0, 0] });
  assert.deepEqual(p.skins, { m4a1: ['woodland', 'desert', 'azulejo'], awp: ['arctic'] });
  assert.deepEqual([p.xp, p.credits], [1234, 56], 'XP and credits are left alone');
});

test('the USP-S becomes the USP, the M4A1-S alone becomes the M4A1', () => {
  const p = migrateProgress(old({ guns: { usps: [7, 2, 0, 0], m4a1s: [4, 0, 0, 0] }, skins: { usps: ['ramp'], m4a1s: ['woodland'] } }));
  assert.deepEqual(p.guns, { usp: [7, 2, 0, 0], m4a1: [4, 0, 0, 0] });
  assert.deepEqual(p.skins, { usp: ['ramp'], m4a1: ['woodland'] });
  assert.ok(ownsSkin(p, 'usp', 'ramp') && ownsSkin(p, 'm4a1', 'woodland'));
});

test('legacy USP kills unlock the new muzzle without giving the Glock a head start', () => {
  const p = migrateProgress(old({ guns: { usps: [24, 2, 10, 0] } }));
  const picks = { muzzle: 'suppressor' };
  assert.equal(cleanPicks('usp', picks, gunKills(p, 'usp')).muzzle, 'suppressor');
  assert.equal(cleanPicks('glock', picks, gunKills(p, 'glock')).muzzle, null);
});

test('gold and diamond earned before are kept', () => {
  const was = ['m4a1', 'm4a1s', 'mp5k', 'm249', 'awp', 'm870', 'deagle', 'usps'];
  const golds = migrateProgress(old({ guns: Object.fromEntries(was.map((g) => [g, [150, 30, 0, 0]])) }));
  assert.ok(hasGold(golds, 'usp') && hasGold(golds, 'm4a1'));
  // the seven distinct guns after merging need one more gold for diamond
  assert.ok(!hasDiamond(golds));
  const all = migrateProgress(old({ guns: Object.fromEntries([...was, 'aug'].map((g) => [g, [150, 30, 0, 0]])) }));
  assert.ok(hasDiamond(all));
  // gold on the M4A1-S alone is gold on the M4A1
  assert.ok(hasGold(migrateProgress(old({ guns: { m4a1s: [150, 30, 0, 0] } })), 'm4a1'));
});

test('progress under the new ids comes back as it was', () => {
  const now = old({ guns: { m4a1: [1, 0, 0, 0] }, skins: { usp: ['woodland'] } });
  assert.equal(migrateProgress(now), now);
  const once = migrateProgress(old({ guns: { usps: [1, 0, 0, 0] } }));
  assert.deepEqual(migrateProgress(once), once);
});

test('renameGuns: the new id wins where both are there, whichever comes first', () => {
  assert.deepEqual(renameGuns({ m4a1s: 'azulejo', m4a1: 'desert' }), { m4a1: 'desert' });
  assert.deepEqual(renameGuns({ m4a1: 'desert', m4a1s: 'azulejo', usps: 'ramp' }), { m4a1: 'desert', usp: 'ramp' });
  const parts = (a, b) => ({ ...b, ...a });
  assert.deepEqual(renameGuns({ m4a1s: { sight: 'acog', mag: 'extmag' }, m4a1: { sight: 'reddot' } }, parts), { m4a1: { sight: 'reddot', mag: 'extmag' } });
});

test('a report sent before the rename pays the new guns', () => {
  const r = cleanReport({ id: 'report-old-1', mode: 'ffa', seconds: 360, result: 'loss', guns: { m4a1s: [2, 1, 1, 0, 0, 0], m4a1: [1, 0, 0, 0, 0, 0], usps: [1, 1, 0, 0, 0, 0] } });
  assert.deepEqual(r.guns, { m4a1: [3, 1, 1, 0, 0, 0], usp: [1, 1, 0, 0, 0, 0] });
});

test('the store: an account saved before is read and paid under the new ids', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'airblops-renamed-')), file = join(dir, 'accounts.json');
  const store = createLocalStore(file);
  await store.change('veteran', () => ({ xp: 900, credits: 90, guns: { m4a1: [10, 0, 0, 0], m4a1s: [5, 0, 0, 0], usps: [2, 0, 0, 0] }, skins: { m4a1s: ['woodland'] }, clock: 0 }));
  const { progress } = createProgress({ store, sessions: { verify: () => ({ username: 'Veteran' }) } });
  const read = await progress({ token: 't' });
  assert.deepEqual(read.body.progress.guns, { m4a1: [15, 0, 0, 0], usp: [2, 0, 0, 0] });
  assert.deepEqual(read.body.progress.skins, { m4a1: ['woodland'] });
  const paid = await progress({ token: 't', report: { id: 'report-new-1', mode: 'ffa', seconds: 60, result: 'loss', guns: { usp: [1, 0, 0, 0, 0, 0] } } });
  assert.deepEqual(paid.body.progress.guns, { m4a1: [15, 0, 0, 0], usp: [3, 0, 0, 0] });
  const saved = JSON.parse(await readFile(file, 'utf8')).progress.veteran;
  assert.deepEqual([Object.keys(saved.guns), Object.keys(saved.skins)], [['m4a1', 'usp'], ['m4a1']], 'saved under the new ids');
  await rm(dir, { recursive: true, force: true });
});
