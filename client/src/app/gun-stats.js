/**
 * A gun's numbers as the menus show them: bars from 0 to 100 worked out from the weapon's own fields (core/config.js,
 * with its attachments applied), so whatever changes the gun in a match changes its bars. Used by the Edit loadout
 * screen and the Armoury. More is always better, also where the number behind a bar is one to keep low (spread, kick,
 * seconds). No DOM and no @shared here: server/test/attachments.test.js loads this file in Node.
 *
 *   BARS                      [[label, key], ...] in the order they are shown
 *   gunBars(w)                { [key]: 0..100 } for a weapon
 *   changes(w, before)        [{ text, up }, ...]: every bar that differs and by how much, then magazine, reload and zoom
 *                             (up: better than before)
 *   bar(label, v, now, full)  one bar (HTML); next to another value, how far it is from it, and a line where that one is
 *   row(label, now, before)   a number (HTML), and what it was before when that is another one
 *   seconds(v)                '0.20 s'
 *   statBars(w, before)       every bar of a gun (HTML) against another one, or against itself before its attachments
 *   statRows(w, before)       the same in exact numbers: damage near and far, magazine, aiming, reload, zoom
 *   statsNote(w, plain)       what the lines on the bars mean, for a gun against itself as it came
 */
export const BARS = [['Damage', 'damage'], ['Fire rate', 'rate'], ['Range', 'range'], ['Accuracy', 'accuracy'],
  ['Control', 'control'], ['Hip fire', 'hip'], ['Aim speed', 'aim'], ['Mobility', 'mobility']];

/** Each bar's curve: 0..1 (or past it: clipped), spread so the guns fill the bar and a part's effect can be seen. */
const CURVES = {
  damage: (w) => (w.damage * (w.pellets ? w.pellets * 0.75 : 1) / 130) ** 0.45,   // (a blast seldom lands every pellet)
  rate: (w) => (60 / w.fireRate / 1000) ** 0.8,
  range: (w) => ((w.rangeStart + w.rangeEnd) / 2 / 65) ** 0.75,
  accuracy: (w) => 1 / (1 + w.spreadAds / 0.006),
  control: (w) => Math.exp(-(w.recoilKick + w.recoilSide / 2) / 0.025),
  hip: (w) => Math.exp(-(w.spreadHip + w.spreadMove / 2) / 0.05),
  aim: (w) => 0.11 / w.adsTime,
  mobility: (w) => (w.moveMult - 0.7) / 0.4
};

export const gunBars = (w) => Object.fromEntries(BARS.map(([, k]) => [k, Math.round(Math.min(1, Math.max(0.02, CURVES[k](w))) * 100)]));

export const seconds = (v) => `${v.toFixed(2)} s`;
const zoom = (w) => 80 / w.adsFov;
const signed = (n, text = String(Math.abs(n))) => `${n > 0 ? '+' : '−'}${text}`;

export function changes(w, before) {
  const a = gunBars(before), b = gunBars(w), out = [];
  const add = (label, d, text, up = d > 0) => { if (Math.abs(d) > 1e-6) out.push({ text: `${label} ${text}`, up }); };
  for (const [label, k] of BARS) add(label, b[k] - a[k], signed(b[k] - a[k]));
  const rounds = w.magSize - before.magSize, reload = w.reloadTime - before.reloadTime, closer = zoom(w) - zoom(before);
  add('Magazine', rounds, signed(rounds));
  add('Reload', reload, signed(reload, seconds(Math.abs(reload))), reload < 0);
  add('Zoom', closer, `×${zoom(w).toFixed(1)}`);
  return out;
}

export function bar(label, v, now, full = 100) {
  const d = v - now, at = (n) => (n / full) * 100;
  return `<div class="stat le-stat"><span>${label}</span><i><b style="width:${at(v)}%;--w:${Math.max(1, at(v))}"></b>${d ? `<u style="left:${at(now)}%"></u>` : ''}</i>` +
    `<em class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d ? signed(d) : ''}</em></div>`;
}

export const row = (label, now, before = now) => `<div class="pg-row"><span>${label}</span><b>${before === now ? '' : `<s>${before}</s>`}${now}</b></div>`;

export function statBars(w, before) {
  const a = gunBars(before), b = gunBars(w);
  return BARS.map(([label, k]) => bar(label, b[k], a[k])).join('');
}

const ROWS = [
  ['Damage', (w) => `${w.pellets ? `${w.pellets} × ` : ''}${Math.round(w.damage)}${Math.round(w.damageMin) === Math.round(w.damage) ? '' : `–${Math.round(w.damageMin)}`}`],
  ['Magazine', (w) => String(w.magSize)],
  ['Aiming', (w) => seconds(w.adsTime)],
  ['Reload', (w) => `${seconds(w.reloadTime)}${w.shellReload ? ' a shell' : ''}`],
  ['Zoom', (w) => `×${zoom(w).toFixed(1)}`]
];

export const statRows = (w, before) => ROWS.map(([label, text]) => row(label, text(w), text(before))).join('');

export const statsNote = (w, plain) => (w === plain ? 'Put something on it to see what changes.' : 'The white lines are the gun with nothing on it.');
