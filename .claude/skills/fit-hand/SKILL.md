---
name: fit-hand
description: Use when a gun's grip, trigger, handguard or a viewmodel hand's placement changes in Airblops, or a new gun or glove pose is added: fits the glove pose to the gun with the tools in tools/fit/ and checks it.
---

# Fit a glove pose to a gun

The rules for how each kind of gun is held are in `client/src/weapons/CLAUDE.md`, and the full tool reference is in `tools/README.md` ("Fitting a hand to a gun"). History: rounds 26 (the method), 35–38 (real holds) and 48 (the gloves rebuilt).

## Steps
1. **Serve the game** (Vite on a spare port; see the `verify` skill) and dump the gun: `node viewmodel/dump.mjs <id>` → `out/geo/<id>.json`.
2. **Write or change the spec** in `tools/fit/specs/<pose>.json` (named after the pose: `m4L`, `uspR`…): where the hand sits (`palm`, `fingers`, `anchor` → `at`), the thumb target, `trigger` for a shooting index, `with: "right"` for a pistol's support hand, `keep` to re-solve only a thumb or trigger finger, `slide: false` to keep the palm where `at` puts it (a hand that holds a part by its fingers alone), and the wrist's `ext` / `dev` for the elbow (about 30° extension and 25° ulnar deviation at most).
3. **Fit:** `node fit/close-hand.mjs fit/specs/<pose>.json > out/fit_<pose>.txt` (about 40 s a hand; run several in parallel), then write it in: `python3 fit/apply.py <pose> <model file> <right|left> < out/fit_<pose>.txt`. The model file is its name in `client/src/weapons/models/` (e.g. `knife.js`). `apply.py` only replaces existing entries: for a new pose, first add a placeholder line `  <pose>: { ... },` to `poses.js` (copy a similar pose) and a `right: { pose: '<pose>', ... }` (or `left`) hand entry in the model's `hands`. For a pistol: fit and apply the shooting hand, dump again, then fit the support hand.
4. **Check:** `node fit/anatomy.mjs` (could a real hand make the pose), dump again, then `node fit/check-hand.mjs out/geo/<id>.json`: the palm touching (about 1 mm), every finger closed to contact, nothing deeper than about 2 mm, no thumb inside the gun. If the thumb misses by more than a few mm or goes in, move its target a few mm, or give a `start` from a similar hand.
5. **Look at it:** `viewmodel/shots.mjs <id>`, a `viewmodel/studio.mjs` spec from the sides, the front and the player's eye (`"eye": 0.55`), and `viewmodel/pen.mjs <id>` in the browser. Look for a cuff showing end-on (a dark disc: the forearm must continue along the hand) and a snapped wrist.
6. **Moving hands:** if the pose animates (reload, sprint, swing), check `viewmodel/states.mjs` and `viewmodel/phases.mjs`.
7. Add any new pose to `PREWARM` in `poses.js`.

Never edit pose numbers by hand: change the spec and fit again. The Zephyr uses the USP's grip (`pistolGrip`), so a grip change reaches it by itself; the frame's sides and the trigger are copied in `zephyr.js`.
