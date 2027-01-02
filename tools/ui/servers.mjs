/**
 * The multiplayer menus against a game server this harness starts itself (port 8798, scratch accounts):
 * the login screen, the server list empty and with servers in every mode, joining and leaving.
 *
 *   node ui/servers.mjs [outdir] [width] [height]       defaults: tools/out/servers 1280 720
 *
 * Checks the tabs' counts, switching mode, that a full server can't be joined, that one click joins, which button is
 * highlighted, the Back and Deploy labels (joining, joined), leaving, that each mode offers its own maps, and a match
 * on a server opened on the Oriente, with the class screen opened while dead (Deploy, and the match ending meanwhile). Exits 1 on a failure or page error.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ACCOUNT_PATHS, MSG, PROTOCOL_VERSION, WS_PATH } from '../../shared/protocol.js';
import { loaded, openGame, outDir, sleep } from '../lib/game.mjs';

const [dirArg, w = 1280, h = 720] = process.argv.slice(2);
const dir = outDir('servers', dirArg);
fs.mkdirSync(dir, { recursive: true });
const PORT = 8798, SERVER = `http://localhost:${PORT}`, PASS = 'harness-pass-1';
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'airblops-servers-'));
// (its own small environment: never the real database or password)
const server = spawn(process.execPath, [new URL('../../server/src/index.js', import.meta.url).pathname], {
  env: { PATH: process.env.PATH, PORT: String(PORT), ACCOUNTS_FILE: path.join(scratch, 'accounts.json') }, cwd: scratch, stdio: 'ignore'
});
process.on('exit', () => { server.kill(); fs.rmSync(scratch, { recursive: true, force: true }); });
for (let i = 0; i < 50; i++) { try { if ((await fetch(`${SERVER}/status`)).ok) break; } catch { await sleep(100); } }

let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };

/** A player without a browser: an account and a socket on the server. */
async function ghost(username, join) {
  const res = await fetch(SERVER + ACCOUNT_PATHS.signup, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password: PASS }) });
  const { token } = await res.json();
  const ws = new WebSocket(`ws://localhost:${PORT}${WS_PATH}`);
  await new Promise((r) => { ws.onopen = r; });
  const welcome = new Promise((r) => { ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.type === MSG.WELCOME || m.type === MSG.ERROR) r(m); }; });
  ws.send(JSON.stringify({ type: MSG.JOIN, v: PROTOCOL_VERSION, token, ...join }));
  return welcome;
}

const { browser, page, errors } = await openGame({ start: false, server: SERVER, width: +w, height: +h });
let n = 0;
const shot = (name) => page.screenshot({ path: `${dir}/${String(++n).padStart(2, '0')}_${name}.png` });
const click = async (sel, wait = 700) => { await page.click(sel); await sleep(wait); };
const text = (id) => page.evaluate((id) => document.getElementById(id).textContent, id);
const at = () => page.evaluate(() => document.getElementById('lobby').dataset.screen);
const maps = () => page.evaluate(() => [...document.querySelectorAll('#srv-map button')].map((b) => b.dataset.v + (b.classList.contains('on') ? '*' : '')).join(' '));
const createPrimary = () => page.evaluate(() => document.getElementById('srv-create').classList.contains('primary'));

await click('#play-mp'); await shot('login');
await page.type('#acc-username', 'Ana_Teste');
for (const id of ['password', 'confirm']) await page.type(`#acc-${id}`, PASS);
await click('#login-submit', 2000);
check(await at() === 'start' && await page.evaluate(() => document.getElementById('play-mp').getAttribute('aria-current')) === 'page', 'signing up leads to the multiplayer modes');
await shot('modes');
await click('#mode-mp', 1500);
check(/No Free-for-all servers open/.test(await text('srv-list')) && await createPrimary(), 'nothing open: the list says so and opening one is the highlighted button');
await click('#srv-map [data-v="oriente"]', 300);
check(await maps() === 'ponte aeroporto oriente*', `free-for-all offers every map (${await maps()})`);
await shot('empty');

await ghost('Rui_Teste', { create: { name: "Rui's bridge", mode: 'ffa', map: 'ponte', players: 6, skill: 1 } });
await ghost('Eva_Teste', { create: { name: 'A very long server name1', mode: 'ffa', map: 'aeroporto', players: 8, skill: 1.3 } });
await ghost('Gil_Teste', { create: { name: 'Night shift', mode: 'zm', map: 'aeroporto' } });
const duel = await ghost('Ivo_Teste', { create: { name: 'Duel', mode: 'ar' } });
await ghost('Noa_Teste', { create: { name: 'Knife last', mode: 'gg', map: 'aeroporto', players: 4, skill: 0.75 } });
await ghost('Lia_Teste', { room: duel.server?.id ?? duel.room });
await sleep(5500);   // (the list refreshes by itself)
check(/Free-for-all 2Zombies 1Arena 1v1 1Gun game 1/.test(await text('srv-modes')), `the tabs count every mode's servers (${await text('srv-modes')})`);
check(!await createPrimary(), 'with servers to join, opening one is not the highlighted button');
await page.hover('.srv-row'); await sleep(300); await shot('ffa');
await click('#srv-modes [data-v="ar"]');
check(await page.evaluate(() => document.querySelector('.srv-row')?.disabled && /2\/2Full/.test(document.querySelector('.srv-row').textContent)) && await createPrimary(), 'a full duel cannot be joined');
await shot('arena_full');
await click('#srv-modes [data-v="zm"]'); await shot('zombies');
check(await maps() === 'ponte aeroporto oriente*', `zombies offers only its own maps (${await maps()})`);

await click('#srv-modes [data-v="gg"]'); await shot('gungame');
check(await maps() === 'ponte aeroporto oriente*', `gun game offers every map (${await maps()})`);
const gg = await page.evaluate(() => {
  const seen = (sel) => !!document.querySelector(sel)?.getClientRects().length;
  return { row: document.querySelector('.srv-row')?.textContent ?? '', match: seen('.srv-row .sr-match'), players: seen('#srv-players'), bots: seen('#srv-skill') };
});
check(/Knife last.*AeroportoBots fill to 4 · Easy/.test(gg.row) && gg.match && gg.players && gg.bots, `and shows its match, slots and bots as free-for-all does (${JSON.stringify(gg)})`);
await page.click('.srv-row'); await sleep(2000);
check(await at() === 'gg' && /Knife last2 players on the server · bots fill to 4/.test(await text('deploy-info')), `joining one opens its briefing (${await text('deploy-info')})`);
await shot('gungame_joined');
await click('#btn-back', 1500);
await click('#srv-modes [data-v="zm"]');

// Join with one click; the labels while joining (read in the same tick) and once joined
const joining = await page.evaluate(() => { document.querySelector('.srv-row').click(); const b = document.getElementById('btn-play'); return { label: b.textContent, off: b.disabled }; });
check(/Joining/.test(joining.label) && joining.off, `while joining, the button says so (${joining.label.trim()})`);
await sleep(2000);
check(await at() === 'zm' && /Deploy/.test(await text('btn-play')) && /Night shift2 players/.test(await text('deploy-info')), `one click joins (${await text('deploy-info')})`);
check(await text('btn-back-label') === 'Leave server', 'Back says it leaves the server');
await shot('joined');
await click('#btn-back', 1500);
check(await at() === 'servers' && await text('btn-back-label') === 'Back' && !await page.evaluate(() => window.airblops.Net.inServer()), 'leaving returns to the list');

// A server of one's own, on the Oriente, played
await click('#srv-modes [data-v="ffa"]'); await click('#srv-create', 2500);
check(/Oriente/.test(await text('map-name')), `the server opened on the Oriente (${await text('map-name')})`);
await shot('oriente_class');
await click('#btn-play', 300);
await loaded(page);   // (the loading screen, if the menu hadn't got the Oriente ready)
await sleep(4000);
const match = await page.evaluate(() => { const A = window.airblops; return { map: A.World.mapId(), phase: A.S.game.phase, mode: A.S.game.mode, bots: A.Bots.list?.length ?? null, server: A.Net.server()?.map }; });
check(match.map === 'oriente' && match.server === 'oriente' && match.phase !== 'menu', `the match is on it (${JSON.stringify(match)})`);
await shot('oriente_match');

// Dead there, the loadout key: the class screen over the match, which goes on for everyone (ui/attachments.mjs has the rest)
const live = () => page.evaluate(() => { const { S, World, Net } = window.airblops; return { lobby: S.game.lobby, dead: S.player.dead, phase: S.game.phase, map: World.mapId(), in: Net.inServer(), left: S.game.timeLeft, results: !document.getElementById('results').hidden, menu: !document.getElementById('lobby').hidden }; });
const dieAndOpen = async () => { await page.evaluate(() => window.airblops.Match.suicide()); await sleep(400); await page.keyboard.press('m'); await sleep(1000); };
await dieAndOpen();
const opened = await live();
await shot('respawn_lobby');
await sleep(4000);
const later = await live();
check(opened.lobby && opened.menu && later.lobby && later.dead && later.in && later.map === 'oriente' && opened.left - later.left > 3, `dead, the class screen opens and the match goes on behind it (${JSON.stringify(later)})`);
await click('#btn-play');
const back = await live();
check(!back.lobby && !back.dead && !back.menu && back.in && back.map === 'oriente', `Deploy spawns in the same match, still on the server (${JSON.stringify(back)})`);
await dieAndOpen();
await page.evaluate(() => { window.airblops.S.game.timeLeft = 0.2; }); await sleep(3500);
const over = await live();
check(over.results && !over.lobby && !over.menu && over.phase === 'results', `a match that ends meanwhile shows its results (${JSON.stringify(over)})`);
// (god mode, or a bot could kill the player before the check; a new match turns it off, so it is kept on)
const god = await page.evaluate(() => setInterval(() => { window.airblops.S.player.god = true; }, 50));
await click('#btn-again', 3000);
const again = await live();
await page.evaluate((id) => { clearInterval(id); window.airblops.S.player.god = false; }, god);
check(again.phase === 'playing' && !again.dead && !again.menu && await page.evaluate(() => !window.airblops.S.game.paused), `and Play again starts the next one (${JSON.stringify(again)})`);
page.on('dialog', (d) => d.accept());   // "leave the page?", asked during a match
await page.reload(); await page.waitForFunction(() => window.airblops?.World, { timeout: 30000 }); await loaded(page); await sleep(1500);
check(await page.evaluate(() => window.airblops.Config.profile.map) === 'oriente', 'the map picked is still picked after a reload');
await click('#play-mp', 1500); await click('#mode-mp', 1500);
check(await maps() === 'ponte aeroporto oriente*', `and the list opens with it (${await maps()})`);

await click('#btn-back'); await click('#play-sp'); await click('#mode-mp', 1200);
check(await text('btn-back-label') === 'Back' && /Deploy/.test(await text('btn-play')) && !await page.evaluate(() => document.getElementById('btn-play').disabled), 'singleplayer keeps Back and Deploy');

check(!errors.length, `no page errors ${errors.slice(0, 5).join(' | ')}`);
console.log(`${n} shots in ${dir}`);
await browser.close();
process.exit(bad ? 1 : 0);
