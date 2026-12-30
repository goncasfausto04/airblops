# Characters — rules for this area

The soldiers: bots, other players' avatars and the menu's operators. `characters.js` (the API, rig, hitboxes, level of detail), `body.js` (clothed body, head, boots, the bind pose's joints), `gear.js` (carrier, pouches, belt, helmet, goggles), `parts.js` (shapes and the merging `Collector`), `soldier-material.js` (colour schemes, camouflage, cloth), `held-gun.js` (the gun and the gloves on it), `motion.js` (gait, IK, deaths). History: rounds 60 and 61.

- **Shapes come from workers (round 123):** `soldier-shape.js` says what the body and gear are, and `weapons/meshes.js` has them made off the page. Wait for `Characters.ready(guns)` before `create` where a pause would show: without it the page makes the missing ones on the spot.
- **A gun that first shows in the middle of a match** needs `Characters.prepare(guns)` behind the loading screen (round 146): it also sends the guns to the graphics card and compiles their shaders, which `ready` doesn't.
- **Meshes are shared:** every soldier uses the same body and gear geometry, and every soldier with the same gun the same gloves and gun. They are never disposed; `Characters.dispose(group)` frees only the skeleton. Always remove a soldier with it, never just `scene.remove`.
- **Colours are in the material:** a vertex carries a palette slot (`PAL`), so a colour scheme is a material. Never bake a scheme's colour into the mesh.
- **Hit areas are gameplay:** the hitboxes are fixed boxes on the bones. After any change to the rig or `motion.js`, run `tools/characters/hitboxes.mjs` against the version before: the head and body must stay where they were.
- **Hands come from the first person:** `info.hands` and the glove poses place them, so refitting a gun's grip (the `fit-hand` skill) changes the soldiers too.
- **Bind pose:** it is close to aiming a rifle, so joints bend little from it. A limb's bending axis in `boneInverses` must match what `solve` (`motion.js`) gives, or the shoulder twists by half a turn.
- **Feet:** a foot carrying weight moves back at exactly the body's speed. Change the steps through `cadence`, not the stride, or the feet slide.
- **Level of detail:** `pickLevel` uses the distance and the camera's FOV, so a scope shows the detailed soldier. About 60,000 triangles near, 18,000 far: keep the grid steps (`STEP`) unless you measure again.
- **The body is drawn whole, also under the gear:** skipping what the gear covers saved 0.5% of the triangles and left holes in the head and armpits. `gearProxies` are rough volumes for shading only, never a test of what is hidden. After a mesh change run `tools/characters/holes.mjs`.
- **Materials need `skinning: true`** (r128), and `soldier-material.js` replaces r128 shader chunks.
- Zombies are not characters: they are instanced bodies in `zombies/model.js`.
- **Holds:** a gun picks its stance by `info.hold` (`HOLDS`). The AUG's `bullpup` hold points the support elbow out to the side: a fist on a vertical foregrip at arm's length twists the forearm under the rifle hold's elbow (round 85). Look at a new gun's soldier (`tools/characters/studio.mjs hands`).
- **Optional foregrips (round 93).** Apply the fist after placing the standard hitboxes. Keep the left cuff and sleeve in the same turned bind frame. Check both holds with `FOREGRIP=1 node characters/hitboxes.mjs <gun>` and inspect the sleeves in `characters/studio.mjs m4a1Grip,m249Grip`.
