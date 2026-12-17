/**
 * Weapon skins: what they are called, the level each needs, what it costs, the
 * guns that can wear one, and the rules for buying. Pure data and functions,
 * shared so that the server decides a purchase and the client shows the same
 * prices. How a skin looks is client/src/weapons/skins.js.
 *
 *   SKINS                             { [skin]: { name, desc, level, price } }, in the order of the shop
 *   SKIN_GUNS                         ids (Config.WEAPONS) of the guns that can wear one; the rest keep their own look
 *   ownsSkin(progress, gun, skin)     is it bought? (progress.skins: { [gun]: [skin, ...] })
 *   buySkin(progress, gun, skin)      { progress, bought } (a new progress; `bought` false when it was already
 *                                     owned, and nothing is charged) or { error: 'unknown' | 'level' | 'credits' }
 *
 * A skin is bought for one gun at a time.
 */
import { levelOf } from './progress.js';

export const SKINS = Object.freeze({
  woodland: { name: 'Woodland', desc: 'Four greens and browns in big soft blotches.', level: 2, price: 250 },
  desert: { name: 'Desert', desc: 'Sand, tan and dust, drawn out along the gun.', level: 2, price: 250 },
  arctic: { name: 'Arctic', desc: 'White, ice and cold grey.', level: 5, price: 400 },
  ramp: { name: 'Ramp', desc: 'Airport orange with hazard stripes, like the trucks under the wing.', level: 10, price: 600 },
  azulejo: { name: 'Azulejo', desc: 'Glazed Lisbon tiles, blue on white.', level: 20, price: 1000 },
  titanium: { name: 'Heat-blued titanium', desc: 'Bare metal, coloured by fire from straw to violet to blue.', level: 30, price: 1500 }
});

export const SKIN_GUNS = Object.freeze(['m4a1', 'm4a1s', 'mp5k', 'm249', 'awp', 'm870', 'deagle', 'usps', 'm9']);

const owned = (progress, gun) => (progress.skins && Object.hasOwn(progress.skins, gun) ? progress.skins[gun] : []);

export const ownsSkin = (progress, gun, skin) => owned(progress, gun).includes(skin);

export function buySkin(progress, gun, skin) {
  if (!SKIN_GUNS.includes(gun) || typeof skin !== 'string' || !Object.hasOwn(SKINS, skin)) return { error: 'unknown' };
  if (ownsSkin(progress, gun, skin)) return { progress, bought: false };
  const { level, price } = SKINS[skin];
  if (levelOf(progress.xp) < level) return { error: 'level' };
  if (progress.credits < price) return { error: 'credits' };
  return {
    progress: { ...progress, credits: progress.credits - price, skins: { ...progress.skins, [gun]: [...owned(progress, gun), skin] } },
    bought: true
  };
}
