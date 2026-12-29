/**
 * Announcer: short spoken lines in zombies mode ("Max ammo!", "Round 5"),
 * through the browser's built-in speech synthesis, low and slow, at the game
 * volume. Lines are queued behind each other and old ones are dropped, so a
 * burst of events never piles up. Silently does nothing where speech
 * synthesis is missing or blocked.
 *
 * API: Announcer.say(text, { delay }), Announcer.stop()
 */
import { Config } from '../core/config.js';

let voice = null, picked = false;
const timers = new Set();
const level = () => Math.min(1, Config.settings.volume * 1.1) * Config.settings.announcer;

/** A deep English voice if the system has one (names differ per OS). */
function pickVoice() {
  if (picked) return voice;
  const list = window.speechSynthesis?.getVoices?.() || [];
  if (!list.length) return null;
  picked = true;
  const en = list.filter((v) => /^en/i.test(v.lang));
  voice = en.find((v) => /male|daniel|george|alex|fred|david|guy|ryan/i.test(v.name) && !/female/i.test(v.name)) || en[0] || list[0];
  return voice;
}

function say(text, { delay = 0 } = {}) {
  const synth = window.speechSynthesis;
  if (!synth || !text || !level()) return;
  const timer = setTimeout(() => {
    timers.delete(timer);
    if (!level()) return;
    try {
      if (synth.pending) synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const v = pickVoice();
      if (v) u.voice = v;
      u.pitch = 0.35; u.rate = 0.88; u.volume = level();
      synth.speak(u);
    } catch { /* speech blocked */ }
  }, delay * 1000);
  timers.add(timer);
}

function stop() {
  for (const t of timers) clearTimeout(t);
  timers.clear();
  try { window.speechSynthesis?.cancel(); } catch { /* nothing to stop */ }
}

if (typeof window !== 'undefined' && window.speechSynthesis) {
  try { window.speechSynthesis.addEventListener?.('voiceschanged', () => { picked = false; pickVoice(); }); } catch { /* old browser */ }
}

export const Announcer = { say, stop };
