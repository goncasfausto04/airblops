/**
 * Short edited CC0 layers for shots, handling and steps (sources in docs/audio-plan.md).
 * Vite embeds these PCM WAVs. Decode only on first use, synchronously, so even
 * the first shot and offline renders have the same sound without a fetch.
 * clip(name) -> { data: Float32Array, rate } in the clip's original mono format.
 */
import step1 from './clips/step1.wav?inline';
import step2 from './clips/step2.wav?inline';
import step3 from './clips/step3.wav?inline';
import step4 from './clips/step4.wav?inline';
import rifle1 from './clips/rifle1.wav?inline';
import rifle2 from './clips/rifle2.wav?inline';
import rifle3 from './clips/rifle3.wav?inline';
import rifle4 from './clips/rifle4.wav?inline';
import pistol from './clips/pistol.wav?inline';
import sniper from './clips/sniper.wav?inline';
import shotgun from './clips/shotgun.wav?inline';
import dry from './clips/dry.wav?inline';
import latch from './clips/latch.wav?inline';

const sources = { rifle1, rifle2, rifle3, rifle4, pistol, sniper, shotgun, dry, latch, step1, step2, step3, step4 };
const clips = new Map();

export function clip(name) {
  if (!clips.has(name)) {
    const url = sources[name], bytes = atob(url.slice(url.indexOf(',') + 1));
    // Our exports have a 44-byte PCM header, no other chunks, signed little-endian samples.
    const word = (i) => bytes.charCodeAt(i) | (bytes.charCodeAt(i + 1) << 8);
    if (word(20) !== 1 || word(22) !== 1 || word(34) !== 16 || bytes.slice(36, 40) !== 'data') {
      throw new Error('Expected mono 16-bit PCM for ' + name);
    }
    const data = new Float32Array((bytes.length - 44) / 2);
    for (let i = 0; i < data.length; i++) data[i] = ((word(44 + 2 * i) << 16) >> 16) / 32768;
    clips.set(name, { data, rate: word(24) + 65536 * word(26) });
  }
  return clips.get(name);
}
