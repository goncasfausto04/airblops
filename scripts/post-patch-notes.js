/**
 * Posts the patch notes to Discord, through a channel's webhook. Run by
 * .github/workflows/patch-notes.yml after a push that changes them.
 *
 *   node scripts/post-patch-notes.js [--since <commit>] [--dry-run]
 *
 * --since    only the notes added after that commit, one message per day, oldest first
 *            (without it: the newest day, in full)
 * --dry-run  print the messages instead of sending them
 *
 * The webhook's URL comes from DISCORD_PATCH_NOTES_WEBHOOK. It is a secret: anyone who has it can post.
 */
import { execFileSync } from 'node:child_process';
import { PATCH_NOTES } from '../client/src/app/patch-notes-data.js';

const FILE = 'client/src/app/patch-notes-data.js';
const GAME_URL = 'https://airblops.vercel.app';
const COLOUR = 0xf2a33a;
const MAX_TEXT = 4000;   // Discord allows 4096 characters in an embed's description

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const since = args.includes('--since') ? args[args.indexOf('--since') + 1] : null;

/** The notes as they were at a commit. */
async function notesAt(commit) {
  let source;
  try {
    source = execFileSync('git', ['show', `${commit}:${FILE}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    // (a force push can leave the old commit out of the clone)
    console.error(`Can't read the notes at ${commit}. Run without --since to post the newest day in full.`);
    process.exit(1);
  }
  return (await import(`data:text/javascript,${encodeURIComponent(source)}`)).PATCH_NOTES;
}

/** The days with notes that weren't there before, each with only those notes, oldest first. */
function added(before, now) {
  const days = [];
  for (const entry of now) {
    const old = before.find((e) => e.date === entry.date)?.notes ?? [];
    // No more notes than before: some were reworded, which isn't news
    if (entry.notes.length <= old.length) continue;
    // The title sums up the whole day, so it doesn't fit a later part of it
    const title = old.length ? 'Another Airblops update' : entry.title;
    days.unshift({ ...entry, title, notes: entry.notes.filter((n) => !old.includes(n)) });
  }
  return days;
}

function message({ date, title, notes }) {
  const lines = [];
  let length = 0;
  for (const note of notes) {
    length += note.length + 3;   // the bullet and the line break
    if (length > MAX_TEXT) { lines.push('…and more, in the game\'s patch notes.'); break; }
    lines.push(`- ${note}`);
  }
  const day = new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  return {
    embeds: [{ title, url: GAME_URL, description: lines.join('\n'), color: COLOUR, footer: { text: day } }],
    allowed_mentions: { parse: [] }
  };
}

async function send(webhook, body) {
  const res = await fetch(webhook, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (!res.ok) throw new Error(`Discord answered ${res.status}: ${await res.text()}`);
}

const days = since ? added(await notesAt(since), PATCH_NOTES) : [PATCH_NOTES[0]];
if (!days.length) console.log('No new notes to post.');

const webhook = process.env.DISCORD_PATCH_NOTES_WEBHOOK;
if (days.length && !dryRun && !webhook) {
  console.error('DISCORD_PATCH_NOTES_WEBHOOK is not set (README → Deploying).');
  process.exit(1);
}
for (const day of days) {
  if (dryRun) { console.log(JSON.stringify(message(day), null, 2)); continue; }
  await send(webhook, message(day));
  console.log(`Posted ${day.date}: ${day.notes.length} notes.`);
}
