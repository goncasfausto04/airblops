/**
 * Supabase Edge Function "discord": the address Discord calls for /bug and /pedido (reports.js).
 * Deploy it with JWT checks off: Discord has no Supabase token, and reports.js checks its signature.
 *
 * Secrets (Supabase → Edge Functions → Secrets):
 *   DISCORD_PUBLIC_KEY        the app's Public Key (Discord Developer Portal → General Information)
 *   DISCORD_BOT_TOKEN         the bot's token (Bot page); it posts the reports
 *   DISCORD_REPORTS_CHANNEL   the reports channel's id
 *   SUPABASE_DB_URL           set by Supabase
 */
import postgres from 'npm:postgres@3.4.7';
import { createHandler } from './reports.js';

const PER_PERSON = 5, EVERYONE = 60;   // reports an hour

const API = 'https://discord.com/api/v10';

const env = (name) => Deno.env.get(name) ?? '';
// (no prepared statements: they fail through a transaction pooler)
const sql = postgres(env('SUPABASE_DB_URL'), { max: 1, prepare: false, idle_timeout: 20, connect_timeout: 10 });

async function save(r) {
  const rows = await sql`
    insert into airblops_reports (kind, body, place, mode, steps, discord_id, discord_name)
    select ${r.kind}, ${r.body}, ${r.place}, ${r.mode}, ${r.steps}, ${r.discordId}, ${r.discordName}
    where (select count(*) from airblops_reports where discord_id = ${r.discordId} and created_at > now() - interval '1 hour') < ${PER_PERSON}
      and (select count(*) from airblops_reports where created_at > now() - interval '1 hour') < ${EVERYONE}
    returning id`;
  return rows.length ? Number(rows[0].id) : null;
}

async function send(method, path, body, headers = {}) {
  const res = await fetch(API + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
  if (!res.ok) throw new Error(`Discord answered ${res.status}: ${await res.text()}`);
}

/** The message only the sender sees. */
const original = (interaction) =>
  `/webhooks/${interaction.application_id}/${interaction.token}/messages/@original`;

async function post(message) {
  const channel = env('DISCORD_REPORTS_CHANNEL');
  await send('POST', `/channels/${channel}/messages`, message, { Authorization: `Bot ${env('DISCORD_BOT_TOKEN')}` });
  return channel;
}

Deno.serve(createHandler({
  publicKey: env('DISCORD_PUBLIC_KEY'),
  save,
  post,
  reply: (interaction, content) => send('PATCH', original(interaction), { content: content.slice(0, 2000), allowed_mentions: { parse: [] } }),
  clear: (interaction) => send('DELETE', original(interaction)),
  background: (promise) => EdgeRuntime.waitUntil(promise)
}));
