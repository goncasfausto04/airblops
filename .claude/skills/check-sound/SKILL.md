---
name: check-sound
description: Use when adding or changing a sound in Airblops (client/src/audio/), or when the user says a sound is too loud, harsh, high or annoying: renders it offline and judges it by measurement, since Claude can't listen.
---

# Check a sound without speakers

You can't hear the game. A spectrogram shows pitch and timbre, but in round 46 it hid a cry that opened at full volume: always measure loudness over time too, and compare with a sound the user already accepts.

## 1. Render it
With Vite running (see the `verify` skill), from `tools/`:
`AIRBLOPS_URL=http://localhost:5180 node audio/render.mjs <names> <scratch folder>`
- Names are `sfx.js` `play()` types (`z_groan`, `z_burst`…), `shot:<kind>`, `cry` / `cry:shrill` (one zombie cry as the game plays it), `scream` / `scream:shrill` (the same voice held at full level).
- Positional sounds render 6 m in front of the listener. Render a reference with it: `z_groan` for zombie voices, `shot:pistol` for weapons.
- It prints the peak, the RMS and the main frequency every 0.25 s, and writes a WAV and a spectrogram PNG (look at the PNG).

- For a gun, reload or bolt: `node audio/compare.mjs` renders it before and after the change, prints both levels and writes a page where the user can play both.

## 2. Measure the loudness over time
For each WAV, print the RMS in dB every 0.1 s (Python with numpy and the `wave` module, run with `python3 -I`). Check:
- **The onset:** no burst louder than the body of the sound unless it's meant (a thump). A sound driven every frame must rise from silence (see the Firefox automation rule in `client/src/audio/CLAUDE.md`).
- **The level against the reference:** zombie voices sit at or under a groan's peak; nothing ambient should be the loudest thing on screen.
- **How long it lasts and how it ends:** it fades, no cut.
- To find a leak, render with the level forced to 0: it must be silent.

## 3. Judge the character
- Peak frequencies: harsh and annoying lives at 2–5 kHz; a held sound with strong energy there will grate. Low-pass held voices (the cries stop at 3 kHz).
- Fast amplitude flutter (40–90 Hz) and heavy clipping read as harsh; the user rejected both.
- Held or repeated sounds must not be constant: gaps matter more than timbre for "annoying".

## 4. Tell the user
Give the numbers (peak and level against the reference, onset), say plainly that you couldn't listen, and name the one or two values (level, gap, pitch) to change if it still sounds wrong to them.
