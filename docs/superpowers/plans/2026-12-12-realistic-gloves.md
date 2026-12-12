# Realistic Gloves Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (the user didn't ask for subagents). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** First-person gloves that look like fitted tactical gloves on a real hand, without the ragged colours, balloon shapes and broken thumbs.

**Architecture:** The glove stays one signed-distance mesh per side and pose. The mesher stops baking colours per vertex: it stores continuous fields (signed distance to each panel edge, distance along the finger, crease distance, occlusion), and a new material turns them into sharp panels, stitches, weave, leather grain and creases per pixel. The shape gets real anatomy, and the thumb solver gets anatomical limits.

**Tech Stack:** three.js 0.128.0 (`onBeforeCompile`), the Node fitting tools in `tools/fit/`, puppeteer-core harnesses.

**Spec:** `docs/superpowers/specs/2026-12-12-realistic-gloves-design.md`

## Global Constraints
- Gloves, not bare hands. Sleeves, the watch, animations and third-person hands unchanged.
- three.js stays at 0.128.0; `npm run build:single --prefix client` keeps working; no new downloads.
- Meshing: no noticeable extra loading (about 175 ms a hand today; measure before and after).
- Poses come from `tools/fit` specs, never edited by hand. Glove depth in a gun: about 2 mm at most.
- **Stop after Task 4 and show the user the M4 and USP before and after. Tasks 5 and 6 wait for their yes.**

## Review Focus
- A pose without `thumbRoot` (`wrap`, the unknown-name fallback) still meshes: Task 2 meshes every pose in `POSES`.
- The left hand mirrors the right, seams and creases included: Task 2 compares fields at mirrored points.
- Panel edges flicker or shimmer at a distance or while moving: Task 1 fades stitches and weave with `fwidth`; Task 4 looks at motion frames.
- LOW graphics (no shadows, no flashlight) still reads as a glove: Task 4 takes a LOW picture.
- A shader that compiles in Firefox but logs warnings or errors: Task 4 fails on page errors.

### Task 1: Per-pixel glove material
**Files:** create `client/src/weapons/glove-material.js`; modify `client/src/weapons/sdf.js` (`meshSDFSteps` takes the caller's attributes), `client/src/weapons/hands.js`.
**Interfaces:** `gloveMaterial()` → one shared `MeshStandardMaterial` reading vertex attributes `gA` vec4 (leather edge distance, guard edge distance, distance along the seam, occlusion) and `gB` vec4 (crease offset, crease strength, strap edge distance, cuff edge distance), metres, positive inside.
- [ ] Replace `shadeGlove` with continuous fields (blend finger and palm fields by distance, never by nearest primitive)
- [ ] Material: anti-aliased edges, stitch dashes, triplanar weave and leather, creases as bump
- [ ] Close-ups of the M4, USP and M9: no ragged edge anywhere; no page errors

### Task 2: Anatomy
**Files:** modify `gloveShape` in `hands.js`; create `tools/fit/anatomy.mjs` (`node fit/anatomy.mjs [poses]`, exit 1 on a failure).
- [ ] `anatomy.mjs`: every pose meshes; left mirrors right; thumb metacarpal at most 60° from the hand's axis; joint curls within the solver's limits. Run it: it must FAIL today on `m4L` and `uspR` (the thumbs the user sees)
- [ ] Shape: flatter palm, knuckles and tendons, waisted phalanges, thumb base with its muscle and web, slim moulded guard
- [ ] Meshing time against today's

### Task 3: Thumb solver limits
**Files:** modify `tools/fit/close-hand.mjs` (the same 60° limit in `cost`), `tools/fit/specs/{m4L,m4R,uspR,uspL}.json`.
- [ ] Refit `m4R`, `m4L`, then `uspR`, dump, `uspL`; `anatomy.mjs` passes for these four; `check-hand.mjs` about 2 mm or less

### Task 4: Show the M4 and USP
- [ ] `shots.mjs`, `studio.mjs`, reload phases, a LOW picture, `pen.mjs`; `npm run check`; `build:single`
- [ ] Commit; before-and-after pictures to the user. **Stop.**

### Task 5 (after the user's yes): the other weapons
- [ ] Refit the AWP, M249, M870, MP5K, Desert Eagle, knife and shuriken; the Zephyr follows the USP, the M4A1-S the M4. The whole of `anatomy.mjs` passes

### Task 6 (after the user's yes): finish
- [ ] The `verify` skill's checks, the weapons `CLAUDE.md`, `tools/README.md`, the `record-round` skill, merge to `main`
