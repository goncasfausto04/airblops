/**
 * Render the game's sound effects to files, to listen to them or look at them: a WAV each, and a
 * spectrogram PNG (time across, 0-8 kHz up, louder brighter) with its peak and loudness printed.
 *
 *   node audio/render.mjs [names] [outdir]      e.g. node audio/render.mjs scream,pu_instakill
 *                                               names: sfx.js play() types; shot:<kind> for a shot (shot:<kind>:sup suppressed)
 *                                               (shot:ion is the Zephyr); scream is a runner's held
 *                                               scream (Sfx.scream, 5 s of frames, 6 s long), scream:shrill a sprinter's;
 *                                               cry (cry:shrill) one 2 s cry as the game plays it (fading in and out).
 *                                               Default: the zombies set.
 *
 * Each sound plays through a fresh copy of audio/sfx.js whose AudioContext is an OfflineAudioContext
 * (3 s, 44.1 kHz; 6 s for the scream), so the whole chain renders as the game would play it: master gain, compressor,
 * reverb. Positional sounds are rendered 6 m in front of the listener. The spectrograms need Python
 * with numpy and Pillow (tools/audio/spectrogram.py); without them only the WAVs are written.
 */
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { openGame, outDir } from '../lib/game.mjs';

const DEFAULT = ['cry', 'cry:shrill', 'scream', 'scream:shrill', 'z_groan', 'z_gurgle', 'z_burst', 'pu_maxammo', 'pu_instakill', 'pu_kaboom', 'pu_double', 'pu_spawn', 'shot:ion', 'shot:pistol'];
const names = process.argv[2] ? process.argv[2].split(',') : DEFAULT;
const dir = outDir('audio', process.argv[3]);
fs.mkdirSync(dir, { recursive: true });

const { browser, page, errors } = await openGame({ start: false });
let n = 0;
for (const name of names) {
  const out = await page.evaluate(async (name, n) => {
    const made = [];
    const Real = window.AudioContext;
    window.AudioContext = function OfflineStandIn() { const c = new OfflineAudioContext(2, 44100 * (name.startsWith('scream') ? 6 : 3), 44100); made.push(c); return c; };
    try {
      const { Sfx } = await import(`/src/audio/sfx.js?render=${n}`);
      const [type, kind, sup] = name.split(':');
      Sfx.setWorld({ mapId: () => 'aeroporto', shotSpace: () => ({ indoor: sup === 'indoor', muffled: sup === 'muffled' }) });
      Sfx.setListener({ x: 0, y: 1.6, z: 0 }, 0);
      const positional = /^(z_|shot|ion_burst|explosion|flash_bang|stun_bang|nade_bounce|impact|glass)/.test(type);
      if (type === 'scream') {   // the held scream: frames every 1/60 s for 5 s, then the frames stop and it fades by itself
        const h = Sfx.scream({ shrill: kind === 'shrill' });
        for (let s = 0; s < 5; s += 1 / 60) h?.set({ x: 0, y: 1.6, z: -6 }, 1, s);
      } else if (type === 'cry') {   // one cry as Zombies plays it: 2 s, its level sin² (zombies/index.js updateScreams)
        const h = Sfx.scream({ shrill: kind === 'shrill' });
        for (let s = 0; s < 2; s += 1 / 60) h?.set({ x: 0, y: 1.6, z: -6 }, Math.pow(Math.sin(Math.PI * Math.min(1, (s / 2) * 1.1)), 2), s);
      } else Sfx.play(type, { kind, surface: kind, suppressed: sup === 'sup', indoor: sup === 'indoor',
        muffled: sup === 'muffled', crawl: sup === 'crawl', pos: positional ? { x: 0, y: 1.6, z: sup === 'far' ? -60 : -6 } : null, important: true });
      if (!made.length) return { error: 'no context made' };
      Sfx.setVolume(1);
      const buf = await made[0].startRendering();
      const a = buf.getChannelData(0), b = buf.getChannelData(1);
      const mono = new Float32Array(a.length);
      let peak = 0, sum = 0;
      for (let i = 0; i < a.length; i++) { mono[i] = (a[i] + b[i]) / 2; peak = Math.max(peak, Math.abs(a[i]), Math.abs(b[i])); sum += mono[i] * mono[i]; }
      // 16-bit stereo WAV, as base64
      const len = a.length, data = new DataView(new ArrayBuffer(44 + len * 4));
      const str = (o, s) => { for (let i = 0; i < s.length; i++) data.setUint8(o + i, s.charCodeAt(i)); };
      str(0, 'RIFF'); data.setUint32(4, 36 + len * 4, true); str(8, 'WAVEfmt '); data.setUint32(16, 16, true);
      data.setUint16(20, 1, true); data.setUint16(22, 2, true); data.setUint32(24, 44100, true); data.setUint32(28, 44100 * 4, true);
      data.setUint16(32, 4, true); data.setUint16(34, 16, true); str(36, 'data'); data.setUint32(40, len * 4, true);
      for (let i = 0; i < len; i++) {
        data.setInt16(44 + i * 4, Math.max(-1, Math.min(1, a[i])) * 32767, true);
        data.setInt16(46 + i * 4, Math.max(-1, Math.min(1, b[i])) * 32767, true);
      }
      const bytes = new Uint8Array(data.buffer);
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return { wav: btoa(bin), peak, rms: Math.sqrt(sum / len) };
    } finally { window.AudioContext = Real; }
  }, name, n++);
  if (out.error) { console.log(`${name}: ${out.error}`); continue; }
  const file = `${dir}/${name.replaceAll(':', '_')}.wav`;
  fs.writeFileSync(file, Buffer.from(out.wav, 'base64'));
  let spec;
  try { spec = execFileSync('python3', [new URL('./spectrogram.py', import.meta.url).pathname, file], { encoding: 'utf8' }).trim(); } catch (e) { spec = '(no spectrogram)'; }
  console.log(`${name.padEnd(14)} peak ${out.peak.toFixed(2)}  rms ${(20 * Math.log10(out.rms || 1e-9)).toFixed(1)} dBFS  ${spec}`);
}
console.log(`in ${dir}`, errors.length ? { errors } : '');
await browser.close();
