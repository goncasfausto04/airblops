/**
 * The patch notes' text: what changed for players, newest first, written by hand from the git
 * history (one entry per day with something a player would notice; docs, tools and tidying stay out).
 * Bundled with the game, so it works offline. The panel is app/patch-notes.js.
 *
 *   { date: 'YYYY-MM-DD', title, notes: [text, ...] }
 */
export const PATCH_NOTES = [
  { date: '2026-12-31', title: 'Make your own loadouts, new zombies and zombies money', notes: [
    'Free-for-all: the six classes are gone. Make up to five loadouts of your own: main gun, pistol, perk, body type and three of the four killstreak rewards. Give each one a name.',
    'Everyone starts with the A320 Striker, and it can be changed too. Press New loadout to copy the one selected.',
    'Edit loadout has its own screen: see each gun, perk, body and reward up close, compare it with what you have, and click to put it in.',
    'Every gun, perk and body type is open from level 1. Attachments still open with kills, and skins are still bought.',
    'Four body types: Light, Regular, Sturdy and Heavy. The more health, the slower you run.',
    'Everyone carries 2 frags, or 3 with the Danger close perk.',
    'Change your loadout from the pause menu, or with M while you are dead. It comes with your next spawn.',
    'Every fifth level now pays 500 credits more.',
    'Loadouts are saved in this browser, so for now they don\'t follow you to another computer.',
    'Zombies: you now see the glowing Mk II engraving on your teammates\' overhauled guns.',
    'Zombies have new bodies: torn clothes, hi-vis vests, bare ribs and swollen bellies instead of boxes. Each walks its own way: some limp, some drag an arm, and the fast ones flail or sprint with their claws out.',
    'Zombies react to where you hit them, stumble from heavy hits, and fall in different ways: thrown back by a blast, onto their knees, or diving forward when you stop one at a run.',
    'Zombies: only kills pay now, the same with every gun: 60 for the body, 100 for the head, 130 with the knife, 50 with a blast, and 40 more for a bloater. Hits no longer pay.',
    'Zombies: ammo costs about half of what it did, and less than that for overhauled guns. Bringing back a teammate costs 1,000 instead of 2,000.'
  ] },
  { date: '2026-12-30', title: 'Gun game, a bomb car, zombies that climb and better nights', notes: [
    'New mode, alone or with friends: Gun game. Everyone climbs the same list of nine guns, in a new order every match. Two kills give you the next gun, and the first kill with the knife at the end wins.',
    'Gun game: you always carry the knife. Knife someone and they go back one gun. If the 8 minutes run out, whoever is furthest up the list wins.',
    'Free-for-all: 7 kills in a row now earn a bomb car. Press N to drive it up to someone, jump with it, and fire to blow it up. It lasts 20 seconds.',
    'You can shoot other players\' bomb cars before they reach you, or the driver, who stands still meanwhile. The airstrike now takes 9 kills in a row.',
    'You now see the weapon other players really have in their hands: pistol, knife or main gun. You also see them stab.',
    'Zombies: far fewer safe places. Zombies now climb onto the A350\'s wings and up the bridge towers, and leap at you when you stand on something they can\'t climb.',
    'Zombies: while you wait to come back, the camera no longer jumps about or hides behind your teammate in the A350\'s aisles.',
    'The stars no longer line up in rows, and at night crates and trucks are no longer black shapes.',
    'The dark smudges on the A350 are gone on High, and smaller on Medium and Low.',
    'The MP5K\'s charging handle now sits at the front and slides in its slot when you reload. The back of the pistols\' grip has lost its fold.',
    'The menu\'s top bar fits on smaller screens, even with a long name.',
  ] },
  { date: '2026-12-29', title: 'Estação do Oriente, faster loading, kill rewards, directional sound and new controls', notes: [
    'New map for free-for-all and zombies, alone or with friends: Estação do Oriente. Fight on three platforms under the steel trees, through two trains, over a footbridge, and round a café and a command post.',
    'Lisbon around the station now looks like the real one: the Vasco da Gama mall and its twin towers, the buildings beside them, colourful flats, jacarandas, and traffic on the avenue.',
    'Zombies in the station, at night: you start shut in on the south platform. Pay to open the centre platform, then the north one, where the café has the overhaul machine. Zombies only come in from the areas you have opened.',
    'Free-for-all: your rewards for kills in a row are now in a column on the right, with the kills left, the seconds they still last, and the key for the airstrike.',
    'Free-for-all: when you die, press M to change your loadout. You go back to the class screen, pick a class and its attachments, and Deploy puts you back in the same match.',
    'No more waiting in the menu: change maps, modes and classes as much as you like. A map now loads only once, when you press Deploy, with its picture, a tip and a bar that shows how far it is. If it is already ready, you go straight in.',
    'Crouch is now only on C. Ctrl no longer crouches, because Ctrl+W made the browser try to close the game. You can still put it back in Controls.',
    'New setting: Full screen. In Chrome and Edge it also keeps Ctrl+W from closing the game.',
    'Sounds behind you are softer and walls muffle footsteps and zombie voices. Nearby warnings cut through debris. You can adjust ambience and the announcer separately in Settings.',
    'Unsuppressed guns have new reports and reloads follow the moving parts. Spent casings sound different on each floor. The Zephyr spins up when you seat a cell and crackles where its bolt lands.',
  ] },
  { date: '2026-12-28', title: 'Fairer records, no more freezing menu and a new Zephyr', notes: [
    'Online matches and records are harder to cheat: the server now refuses hits, kills and zombies runs that nobody could really have made.',
    'On the bridge, shots through the bus now go where they look like they should: between the seats and out of the windows, and no longer through the window posts.',
    'The menu shows sooner when you open the game, and no longer freezes while the maps get ready.',
    'Zombies: while you wait to come back, you now watch your living teammates. Fire and aim switch between them, and the mouse looks around.',
    'Zombies: drop the gun in your hands with H, and anyone can pick it up, with the ammo and overhaul it had.',
    'Zombies: press T, then a number, to choose which key each weapon is on.',
    'Lamps, headlights and fires now have a soft glow, and so do zombies\' eyes at night.',
    'At night, a few street lamps and two cars\' headlights light up the bridge.',
    'The airport has mist too: a thin haze over the runway by day, and low on the ground at night.',
    'On the bridge, the sun now shines through the bunting, awnings, washing and flags.',
    'Zombies: every overhauled gun now looks the part, in dark metal with glowing violet lines, and fires with a violet flash. Your skin stays on under the lines.',
    'The overhaul machine now hands the gun back with its new look on, and the lines light up each time you draw it.',
    'Zombies: the Zephyr has a whole new design, with a fan at the back, a glowing glass tube and a ring sight to aim through.',
    'The Zephyr also comes alive in your hands: the fan races when you fire, the tube dims as it empties, and its bolts, flash and bursts are new.',
  ] },
  { date: '2026-12-27', title: 'Bring back your friends, new perk machines and smoother sprinting', notes: [
    'Zombies: pay 2,000 points beside a dead teammate to bring them back at once, instead of waiting for the next round.',
    'Each perk machine now has its own look, and hands you the perk in its own way.',
    'Overhauling a gun now happens in a real machine: watch it clamp, hammer and charge your gun before you take it back.',
    'Sprinting down stairs and down the A350\'s wing no longer stops and starts.',
    'Less flickering round the jet bridge and the catering truck at the airport.',
  ] },
  { date: '2026-12-26', title: 'Patch notes', notes: [
    'You can now read what changed in each update here, from the menu.',
  ] },
  { date: '2026-12-25', title: 'Zombies guns, class speeds and mist', notes: [
    'Zombies: the AWP does less damage, and the M870 does much more up close.',
    'Free-for-all: every class is a little slower, and the Recon is no longer so far ahead of the rest.',
    'Low mist lies on the river by day and along the bridge at night.',
  ] },
  { date: '2026-12-23', title: 'New light and sky', notes: [
    'New lighting, sky and surfaces on every map, with sharper shadows.',
    'Crates and cars remade.',
    'Much less flickering on walls, floors and props.',
  ] },
  { date: '2026-12-22', title: 'Guns rebuilt', notes: [
    'New models for the M249, M870, AWP, Desert Eagle, AUG, MP5K, USP and Glock 17.',
    'Slimmer iron sights on the pistols, so you see more of your target.',
    'Zombies cry out less often, and explosions and kill sounds no longer pile up.',
  ] },
  { date: '2026-12-21', title: 'Office lighting', notes: [
    'Better shading and materials in the arena office.',
    'Light changes more smoothly on your hands and gun.',
  ] },
  { date: '2026-12-20', title: 'Prone, reloads and the Glock 17', notes: [
    'Go prone and crawl (Z, unless you changed your keys).',
    'Footsteps match the floor, and shots sound different indoors and behind cover.',
    'Reloads redone: your hands now stay on the parts they move.',
    'The Recon and the Marksman carry a Glock 17, and the USP\'s suppressor is optional.',
    'The airport\'s tent roofs are solid, for landing on and for shots.',
    'The bridge and the airport look more worn, and holes in the bridge\'s road are closed.',
  ] },
  { date: '2026-12-19', title: 'M4A1 and MP5K', notes: [
    'The M4A1 has a collapsible stock.',
    'A better MP5K, with more open iron sights.',
    'Soft shadows under the airport\'s vehicles and cover.',
  ] },
  { date: '2026-12-18', title: 'Attachments, gold and diamond skins, and the AUG', notes: [
    'Attachments for your guns, opened by getting kills with each one.',
    'Gold and diamond skins. Other players see your skin and your level.',
    'A new gun, the AUG, carried by the Ghost.',
    'Each family of guns has its own iron sights.',
    'The knife breaks glass.',
    'Bots can climb the stairs in the bridge\'s houses.',
  ] },
  { date: '2026-12-17', title: 'Levels, credits and the Armoury', notes: [
    'Matches earn XP and credits for your account, against bots too.',
    'New classes open as you level up.',
    'The Armoury: buy skins for your guns with credits.',
    'Anyone can create an account. There is no team password any more.',
  ] },
  { date: '2026-12-16', title: 'The bridge reworked', notes: [
    'Bridge: new houses, tank, A380 and wreckage.',
    'A new menu room, in a bombed hangar.',
    'The server list shows every mode, and one click joins.',
    'A livelier Lisbon outside the arena office.',
  ] },
  { date: '2026-12-15', title: 'Arena 1v1', notes: [
    'A new mode: one against one in a two-level office, against a friend or a bot. First to 10 rounds.',
  ] },
  { date: '2026-12-14', title: 'Gun sounds', notes: [
    'Guns sound more real and hit harder.',
  ] },
  { date: '2026-12-13', title: 'Airport and soldiers rebuilt', notes: [
    'Airport: new terminal, hangars, tower and skyline, with more cover and less clutter.',
    'New vehicles and equipment on both maps.',
    'New soldiers that move more smoothly.',
    'Choose your own keys, in Controls.',
  ] },
  { date: '2026-12-12', title: 'A350, gloves and zombie kinds', notes: [
    'The A350 and the A321s rebuilt, inside and out.',
    'New gloves, fitted to every gun.',
    'Each kind of zombie has its own body, and bloaters join the horde.',
    'Players can no longer get out of the A350 through the cockpit.',
  ] },
  { date: '2026-12-11', title: 'The Zephyr', notes: [
    'A ray pistol that only comes from the zombies crate.',
    'Zombies rebalanced: stronger pistols early on and a gentler climb in difficulty.',
    'Settings in the main menu, with invert mouse and an FPS counter.',
    'The crosshair shows how far your shots really spread.',
    'Knives and zombies no longer hit through walls.',
  ] },
  { date: '2026-12-10', title: 'Bayonet', notes: [
    'An M9 bayonet replaces the butterfly knife.',
    'Your hands hold every gun better.',
    'A button in the pause menu to kill yourself and respawn.',
  ] },
  { date: '2026-12-08', title: 'Zombies at night', notes: [
    'Zombies can be played at the airport and at night.',
    'Graphics presets, for slower and faster computers.',
  ] },
  { date: '2026-12-07', title: 'Lisbon airport', notes: [
    'A new map: Aeroporto de Lisboa, with an A350 you can go inside.',
    'A server browser replaces room codes.',
    'A new menu and class screen.',
    'Team deathmatch is gone.',
  ] },
  { date: '2026-12-06', title: 'Ponte 25 de Abril', notes: [
    'The first map moves onto the 25 de Abril bridge.',
    'Bots play in multiplayer matches too.',
    'Lean left and right.',
  ] },
  { date: '2026-12-05', title: 'Zombies', notes: [
    'A new mode: survive round after round, with records for the best runs.',
    'Player accounts.',
    'Breakable glass, and the real Lisbon in the distance.',
  ] },
];
