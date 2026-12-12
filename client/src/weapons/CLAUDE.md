# Weapons — rules for this area

Files: `models/` (one file per gun, plus `shuriken.js`, the cheat weapon, and `zephyr.js`, the zombies crate's ray pistol), `kit.js` (`K.shape`, `K.section` and other part helpers), `optics.js`, `hands.js` (gloves, forearms, `poseArm`), `poses.js` (glove poses and `PREWARM`), `sdf.js` (the signed-distance modeller behind the gloves), `index.js` (viewmodel building, `bakeStatic`). The viewmodel's animation is in `player/viewmodel.js` (see `player/CLAUDE.md`). History: rounds 25–26, 29, 33–38 (gloves, poses, the knife), 41–42 (the Zephyr).

## Models
- A gun's origin is the trigger, with the bore along −Z. Each weapon's `grips` (third-person hand targets for IK), `hold` (third-person stance) and `hands` (viewmodel) live in its model file.
- Shape anything with a silhouette with `K.shape` (side outline) or `K.section` (cross-section), not stacked boxes. Their geometry is cached by key: a different outline needs its own key (the holo body's key carries its height for that reason).
- Keep a pistol magazine leaning with its grip (the grip's bottom is further +Z, so the box rotates by a negative x).
- **Viewmodel parts:** anything a viewmodel animates (or hides) must be in its `parts`, or under one: `bakeStatic` merges every other opaque visible mesh into per-material batches.
- **The Zephyr's model** copies the USP's frame, guard, trigger and grip outlines (same geometry keys) so the USP's fitted hands hold it: a change to the USP's grip means the same change in `zephyr.js`. It plays like the classic zombies ray gun (the user asked for that, short of copying it) but looks like the generic 1950s pulp raygun: candy-apple red enamel, chrome, green glow. Keep its shape and name unlike Call of Duty's.

## Hands (fitting: the `fit-hand` skill)
- Every weapon hand has a pose fitted to its gun (`poses.js`). A change to a gun's grip, trigger, handguard or a hand's placement means fitting again: palm touching, fingers closed to contact, no thumb inside the gun. The specs are in `tools/fit/specs/<pose>.json`: change a grip there and run `close-hand.mjs` again rather than editing numbers by hand.
- Grips follow real holds (rounds 35–38, from the Army's TC 3-22.9 and the Marine Corps' MCRP 8-10B.3):
  - A rifle's support hand sits forward on the handguard (or the M870's pump), the palm on its lower left, the fingers crossing it at about 50° so they wrap up its far side, the thumb lying forward along its top-left edge, pointing at the target (wrapped over the top it hooks above the rail; where the forend sits low in the view, a target too close to the palm stands the thumb up).
  - A rifle's shooting hand: the thumb at the selector on the grip's left, the fingers wrapped, the index into the guard. The M870's shooting thumb wraps over the stock's wrist, the AWP's goes through the thumbhole; the MP5K's support hand is a fist on its vertical foregrip. These are `keep` specs, which re-solve only the thumb or the trigger finger of a hand already in place.
  - A pistol is a two-hand grip: the shooting hand high on the backstrap, the index's pad on the trigger (`trigger` in the spec), the middle finger under the guard; the support heel on the grip's left, its fingers closed over the shooting fingers (`with: "right"`), both thumbs forward on the left (the support thumb along the frame under the slide, the shooting thumb above and behind it, never crossed).
  - The knife (the M9 bayonet, id `m9`) is a right-handed hammer grip (`fit/specs/m9.json`): the palm on the handle's +X side, the fingers round it under the edge, the index behind the guard, the thumb over it. The viewmodel animates only `knifeRoot` and the hand follows it (`handRel`); its melee rotation turns the knife so the back of the hand faces out, so change the grip and the rotation together.
- Keep elbows derived from the wrist's bend (extension and ulnar deviation within a real wrist's range) rather than typed in, or the wrist snaps. `poseArm` moves each elbow by its hand's offset from rest, and the support elbow drops while a reload tilts the gun (`armDrop`): a fixed elbow lets a moving hand swing the forearm flat across the view, its open end showing.
- Viewmodel hands: the wrist is the hand's origin, so a forearm (wrist → elbow) should continue roughly along the hand's axis, or the glove cuff shows end-on as a dark disc. The viewmodel camera is 58° vertical with near 0.01.

## Gloves are SDF meshes
- A change to `gloveShape` or `cuffSteps` (`hands.js`) changes meshing time: keep the grid step (`h` 0.0024) and time it (about 175 ms a hand).
- Every weapon's poses belong in `PREWARM` (`poses.js`), the default class's first.
- `surfMaterial` (`sdf.js`) replaces three r128's `roughnessmap_fragment` and `bumpmap_pars_fragment` chunks, so a three upgrade needs it redone. In r128 a bump map uses the colour map's `uvTransform` when there is one (the sleeve's camo `repeat` sets both).
