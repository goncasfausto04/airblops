# Realistic Soldier Implementation Plan

> Executed in one session with superpowers:executing-plans (the user didn't ask for subagents).

**Goal:** Replace the box-and-tube soldier with a realistic, smoothly skinned one, without changing hit areas or frame rate noticeably.

**Architecture:** Geometry is built once and shared by every soldier: a signed-distance body (meshed with `weapons/sdf.js`) with smooth bone weights, plus modelled gear bound to bones. Colours come from a small palette in the material, so a colour scheme is a material, not a mesh. Arms and legs are solved with two-bone IK every frame; the hands are the first-person gloves meshed coarser, placed by each gun's `info.hands`. Two levels of detail, picked in `animate` from the distance and the camera's FOV.

**Spec:** `docs/superpowers/specs/2026-12-13-realistic-soldier-design.md`

## Global Constraints
- `Characters.create / animate / dispose`, `userData.rig` and `userData.hitMeshes` keep their meaning for callers.
- Hitbox sizes, zones and standing/crouched positions stay (within 3 cm).
- three.js 0.128.0; nothing committed before the user approves.

## Review Focus
- A scoped shot at a distant soldier must see the detailed model (LOD uses FOV).
- Weapon change rebuilds an avatar mid-match: no leak, no hitch.
- Every weapon, the knife and shuriken included, has both hands somewhere sensible.
- Walking backwards, sideways, crouched: feet don't slide or cross the body.
- Death in each style, and revival (respawn) afterwards, leave no stale pose.

## Tasks
- [x] **1. Studio:** `tools/characters/studio.mjs`: lineup, close-ups, poses; timing and triangle counts. Baseline pictures taken.
- [x] **2. Material:** `characters/soldier-material.js`: palette, cloth print, weave, folds, skin edge, per pixel.
- [x] **3. Body:** `characters/body.js`: distance shape in a bind pose, weights, boots, head.
- [x] **4. Gear:** `characters/gear.js`: carrier, belt, pouches, helmet, goggles, headset, pads.
- [x] **5. Rig:** `characters/characters.js`: bones, shared skeleton inverses, gun and hands, hitboxes, LOD; `characters/motion.js`: gait, IK, breathing, deaths.
- [x] **6. Show the user the M4 soldier, before and after. Wait for their yes.**
- [x] **7. Every gun and colour, then checks:** hitbox comparison with the old model, `npm run check`, `match/botmatch.mjs` on both maps, `ui/tour.mjs`.
