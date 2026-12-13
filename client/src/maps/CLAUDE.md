# Maps — rules for this area

Files: `index.js` (`MAPS`, `MAP_IDS`, `MENU_MAP`, `mapFor`), `ponte/` (the bridge, with the generated Lisbon backdrop; `ponte/CLAUDE.md`), `aeroporto/` (the airport and the A350; `aeroporto/CLAUDE.md`). Building blocks are in `world/` (see `world/CLAUDE.md`). Zombies' places for each map are in `zombies/places/`.

- **Original designs:** don't recreate specific existing games' levels or assets. The bus is a generic Lisbon double-decker, never a yellow school bus; liveries are simplified approximations, never traced logos.
- **A new map:** a folder with a module like `MapAeroporto`, an entry in `index.js` and in `SERVER_MAPS` (`shared/protocol.js`: bump `PROTOCOL_VERSION`, redeploy both sides), and a `MENU_SPOT` and `ZM_MENU` for the class screen and the zombies briefing. For zombies, see `zombies/CLAUDE.md`.
- **Visible guards:** any collider players can't pass needs something visible there (the stair guards have mesh infill panels). Run `tools/world/slice.mjs` after changing props: it finds walk-through surfaces, invisible walls and floating objects. The reverse too: anything visible in the space players walk through needs a collider (round 19's scan found guard rails, a helicopter, car bonnets and a fairing poking through the cabin floor). Colliders follow the visible shape: one box per part (body and cabin, not one box to the roof).
- **Routes:** bots walk routes (`gameplay.js`) and zombies climb by `World.routes`; a change on a route (stairs, doors, the bus, the A350's aisles) needs the route walked again with the real movement resolver.
- **Shadows and scenery:** the sun's shadow camera covers about ±42 m around the map, so scenery outside it is built with `cast: false` (a big caster there costs shadow-map time and casts nothing visible). The ditched A380 has a foam ring instead of a shadow.
- **Cameras stay inside `VIEW`** (the airport has one): widen the box before letting a camera go further (an orbit, a cutscene), or scenery looks hollow from behind.
- **Far-away art:** draw a big canvas texture at full size and store it smaller with `canvasTex(..., { res })` (`assets/textures.js`); keep the stored size a power of two.
- **Menu pictures:** the menu's mode tiles are shot from the bridge; a change around (−8, 17) or (12, 16) there needs `SHOTS` in `app/menu-art.js` checked again.
