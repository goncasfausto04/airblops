/** Tests of reports.js, with a made-up signing key in Discord's place (npm test). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { COMMANDS, createHandler } from './reports.js';

const hex = (buffer) => Buffer.from(buffer).toString('hex');
const keys = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
const publicKey = hex(await crypto.subtle.exportKey('raw', keys.publicKey));

function setup(overrides = {}) {
  const calls = { saved: [], posted: [], replies: [], cleared: 0, work: [] };
  const handler = createHandler({
    publicKey,
    save: async (r) => { calls.saved.push(r); return 7; },
    post: async (m) => { calls.posted.push(m); return 'reports'; },
    reply: async (i, text) => { calls.replies.push(text); },
    clear: async () => { calls.cleared++; },
    background: (p) => calls.work.push(p),
    ...overrides
  });
  return { handler, calls };
}

async function signed(interaction, { at = Date.now(), tamper = '' } = {}) {
  const body = JSON.stringify(interaction);
  const timestamp = String(Math.floor(at / 1000));
  const signature = hex(await crypto.subtle.sign('Ed25519', keys.privateKey, new TextEncoder().encode(timestamp + body)));
  return new Request('http://test/', {
    method: 'POST', body: body + tamper,
    headers: { 'x-signature-ed25519': signature, 'x-signature-timestamp': timestamp }
  });
}

const part = (component) => ({ type: 18, component });
const submit = (name, ...components) => ({
  type: 5, application_id: '1', token: 't', data: { custom_id: name, components },
  member: { user: { id: '42', username: 'ze', global_name: 'Zé' } }
});
const bug = submit('bug',
  part({ type: 4, custom_id: 'body', value: ' Caí do autocarro @everyone ' }),
  part({ type: 3, custom_id: 'place', values: ['Ponte 25 de Abril'] }),
  part({ type: 3, custom_id: 'mode', values: [] }),
  part({ type: 4, custom_id: 'steps', value: '' }));

test('answers the ping Discord sends to check the address', async () => {
  const res = await setup().handler(await signed({ type: 1 }));
  assert.deepEqual(await res.json(), { type: 1 });
});

test('refuses requests Discord did not sign', async () => {
  const { handler, calls } = setup();
  const unsigned = new Request('http://test/', { method: 'POST', body: JSON.stringify(bug) });
  for (const req of [unsigned, await signed(bug, { tamper: ' ' }), await signed(bug, { at: Date.now() - 3600e3 })]) {
    assert.equal((await handler(req)).status, 401);
  }
  assert.equal((await setup({ publicKey: '' }).handler(await signed(bug)).catch(() => ({ status: 500 }))).status, 500);
  assert.equal(calls.work.length, 0);
});

test('each command opens its form, within Discord\'s limits', async () => {
  assert.deepEqual(COMMANDS.map((c) => c.name), ['bug', 'pedido']);
  for (const { name } of COMMANDS) {
    const { type, data } = await (await setup().handler(await signed({ type: 2, data: { name } }))).json();
    assert.equal(type, 9);
    assert.equal(data.custom_id, name);
    assert.ok(data.title.length <= 45 && data.components.length <= 5);
    for (const { label, component } of data.components) {
      assert.ok(label.length <= 45 && component.placeholder.length <= 100);
    }
  }
});

test('a report is saved, posted without pinging anyone, and confirmed to its sender only', async () => {
  const { handler, calls } = setup();
  const res = await handler(await signed(bug));
  assert.deepEqual(await res.json(), { type: 5, data: { flags: 64 } });
  await Promise.all(calls.work);
  assert.deepEqual(calls.saved, [{
    kind: 'bug', body: 'Caí do autocarro @everyone', place: 'Ponte 25 de Abril', mode: null, steps: null, discordId: '42', discordName: 'Zé'
  }]);
  assert.equal(calls.posted[0].embeds[0].title, '🐛 Bug #7');
  assert.equal(calls.posted[0].embeds[0].fields.length, 1);
  assert.deepEqual(calls.posted[0].allowed_mentions, { parse: [] });
  assert.match(calls.replies[0], /Bug #7 recebido/);
});

test('no private confirmation when sent from the reports channel, where the report shows', async () => {
  for (const [channel, cleared, replies] of [['reports', 1, 0], ['general', 0, 1]]) {
    const { handler, calls } = setup();
    await handler(await signed({ ...bug, channel_id: channel }));
    await Promise.all(calls.work);
    assert.deepEqual([calls.posted.length, calls.cleared, calls.replies.length], [1, cleared, replies]);
  }
});

test('says so when it is over the limit or cannot save, and gives the text back', async () => {
  const failures = [async () => null, async () => { throw new Error('database down'); }];
  for (const save of failures) {
    const { handler, calls } = setup({ save });
    await handler(await signed(bug));
    await Promise.all(calls.work);
    assert.equal(calls.posted.length, 0);
    assert.match(calls.replies[0], /Caí do autocarro/);
  }
});

test('a saved report is confirmed even if the channel post fails', async () => {
  const { handler, calls } = setup({ post: async () => { throw new Error('no channel'); } });
  await handler(await signed(submit('pedido', part({ type: 4, custom_id: 'body', value: 'Um mapa novo' }))));
  await Promise.all(calls.work);
  assert.equal(calls.saved[0].kind, 'request');
  assert.match(calls.replies[0], /Pedido #7 recebido/);
});

test('an unknown command is refused', async () => {
  assert.equal((await setup().handler(await signed({ type: 2, data: { name: 'constructor' } }))).status, 400);
});
