/**
 * Weapon skins: what they are called and the guns that can wear one. Every skin is open to everyone, on every
 * gun here. Pure data, shared with the tools. How a skin looks is client/src/weapons/skins.js; which one is on
 * a gun is the browser's business (client/src/match/armoury.js).
 *
 *   SKINS       { [skin]: { name, desc } }, in the order of the Armoury's list
 *   SKIN_GUNS   ids (Config.WEAPONS) of the guns that can wear one; the rest keep their own look
 */
export const SKINS = Object.freeze({
  woodland: { name: 'Woodland', desc: 'Four greens and browns in big soft blotches.' },
  desert: { name: 'Desert', desc: 'Sand, tan and dust, drawn out along the gun.' },
  arctic: { name: 'Arctic', desc: 'White, ice and cold grey.' },
  ramp: { name: 'Ramp', desc: 'Airport orange with hazard stripes, like the trucks under the wing.' },
  azulejo: { name: 'Azulejo', desc: 'Glazed Lisbon tiles, blue on white.' },
  titanium: { name: 'Heat-blued titanium', desc: 'Bare metal, coloured by fire from straw to violet to blue.' },
  gold: { name: 'Gold', desc: 'Polished gold with an engraved scroll.' },
  diamond: { name: 'Diamond', desc: 'Cut crystal that throws the light back.' }
});

export const SKIN_GUNS = Object.freeze(['m4a1', 'aug', 'g3', 'scar', 'mp5k', 'ump45', 'bizon', 'm249', 'negev', 'awp', 'kar98k', 'm870', 'spas12', 'deagle', 'usp', 'glock', 'fiveseven', 'm9']);
