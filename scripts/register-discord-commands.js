/**
 * Tells Discord about /bug and /pedido (COMMANDS in supabase/functions/discord/reports.js).
 * Run it once, and again after changing a command's name or description (a form's fields need only
 * a new deploy of the function).
 *
 *   node scripts/register-discord-commands.js
 *
 * It asks for the app's Application ID and Client Secret (Discord Developer Portal → your app).
 * The secret is used once, to get a token that can only change commands, and is not stored.
 */
import { createInterface } from 'node:readline/promises';
import { COMMANDS } from '../supabase/functions/discord/reports.js';

const API = 'https://discord.com/api/v10';

async function call(url, options) {
  const res = await fetch(url, options);
  if (!res.ok) throw new Error(`Discord answered ${res.status}: ${await res.text()}`);
  return res.json();
}

const ask = createInterface({ input: process.stdin, output: process.stdout });
const id = (await ask.question('Application ID: ')).trim();
const secret = (await ask.question('Client Secret (OAuth2 page): ')).trim();
ask.close();

try {
  const { access_token: token } = await call(`${API}/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}` },
    body: new URLSearchParams({ grant_type: 'client_credentials', scope: 'applications.commands.update' })
  });
  const commands = await call(`${API}/applications/${id}/commands`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(COMMANDS)
  });
  console.log(`Registered: ${commands.map((c) => `/${c.name}`).join(', ')}`);
  // Permissions: view channels, send messages, embed links
  console.log(`Add the bot to the server: https://discord.com/oauth2/authorize?client_id=${id}&scope=bot+applications.commands&permissions=19456&integration_type=0`);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
