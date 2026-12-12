# Characters — rules for this area

`characters.js` builds the soldiers (bots and other players' avatars) as `SkinnedMesh`es (round 23).

- **Materials:** `bake` merges body parts into the shared `bodyMats` (`plain`, `fabric`, `metal`) with their colour as a vertex colour. A part that must keep its own material needs to be textured, transparent, emissive, glossy (roughness < 0.6) or slightly metallic (0.1 ≤ metalness < 0.3); it is drawn through a skinned clone (`skinned(m)`). A material used on a character needs `skinning: true`, which only the clones and `bodyMats` have.
- **Bones:** every part hangs under a bone (hips, thighs, knees, spine, head, arms, gun), and anything animated moves a bone, not a mesh: meshes are merged per material.
- **Free them:** bots are rebuilt every match and avatars come and go, and `Characters.create` bakes new geometry each time. Remove them with `Characters.dispose(group)` (which also frees the skeleton), never just `scene.remove`.
- Zombies are not characters: they are instanced bodies in `zombies/model.js`.
