/**
 * Weapon skins: what they are called, the kills each needs with that gun, what it costs, the guns that can wear
 * one, the two earned ones (gold and diamond) and the rules for buying. Pure data and functions, shared so that
 * the server decides a purchase and the client shows the same prices. How a skin looks is
 * client/src/weapons/skins.js.
 *
 *   SKINS                             { [skin]: { name, desc, kills, price, earned? } }, in the order of the shop;
 *                                     earned ones (gold, diamond) have no price and are never sold
 *   SKIN_GUNS                         ids (Config.WEAPONS) of the guns that can wear one; the rest keep their own look
 *   MASTERY_GUNS                      the guns whose gold makes diamond: the loadout guns (not the knife)
 *   DIAMOND_GOLDS, goldCount(progress)    loadout guns needed for Diamond and how many have Gold
 *   GOLD                              { kills, heads, knife }: what gold needs with one gun (the knife: kills only)
 *   skinKills(gun, skin)              kills with that gun that open a shop skin on it (the knife needs a third)
 *   goldProgress(progress, gun)       { kills, heads, needKills, needHeads, done }
 *   hasGold(progress, gun)  hasDiamond(progress)
 *   ownsSkin(progress, gun, skin)     is it the player's? (bought: progress.skins { [gun]: [skin, ...] }; earned: by
 *                                     the counts)
 *   skinsOpened(gun, before, after)   the shop skins a rise in the gun's kills opened (results screen)
 *   buySkin(progress, gun, skin)      { progress, bought } (a new progress; `bought` false when it was already
 *                                     owned, and nothing is charged) or { error: 'unknown' | 'kills' | 'credits' }
 *
 * A skin is bought for one gun at a time, and opens on a gun by kills with that gun (gunKills: bots' kills
 * count, ten zombies count as one), as attachments do (round 79; it was the account's level before).
 */
import { gunHeads, gunKills } from './progress.js';

export const SKINS = Object.freeze({
  woodland: { name: 'Woodland', desc: 'Four greens and browns in big soft blotches.', kills: 10, price: 250 },
  desert: { name: 'Desert', desc: 'Sand, tan and dust, drawn out along the gun.', kills: 20, price: 250 },
  arctic: { name: 'Arctic', desc: 'White, ice and cold grey.', kills: 40, price: 400 },
  ramp: { name: 'Ramp', desc: 'Airport orange with hazard stripes, like the trucks under the wing.', kills: 60, price: 600 },
  azulejo: { name: 'Azulejo', desc: 'Glazed Lisbon tiles, blue on white.', kills: 90, price: 1000 },
  titanium: { name: 'Heat-blued titanium', desc: 'Bare metal, coloured by fire from straw to violet to blue.', kills: 120, price: 1500 },
  gold: { name: 'Gold', desc: 'Polished gold with an engraved scroll. Earned, never sold.', kills: 150, price: null, earned: true },
  diamond: { name: 'Diamond', desc: 'Cut crystal that throws the light back. Earned, never sold.', kills: 0, price: null, earned: true }
});

export const SKIN_GUNS = Object.freeze(['m4a1', 'aug', 'g3', 'scar', 'mp5k', 'ump45', 'bizon', 'm249', 'negev', 'awp', 'kar98k', 'm870', 'spas12', 'deagle', 'usp', 'glock', 'fiveseven', 'm9']);
export const MASTERY_GUNS = Object.freeze(SKIN_GUNS.filter((g) => g !== 'm9'));
export const GOLD = Object.freeze({ kills: 150, heads: 30, knife: 50 });

const KNIFE = 'm9';
const isSkin = (skin) => typeof skin === 'string' && Object.hasOwn(SKINS, skin);

export const skinKills = (gun, skin) => (gun === KNIFE ? Math.ceil(SKINS[skin].kills / 3) : SKINS[skin].kills);

export function goldProgress(progress, gun) {
  const knife = gun === KNIFE, kills = gunKills(progress, gun), heads = knife ? 0 : gunHeads(progress, gun);
  const needKills = knife ? GOLD.knife : GOLD.kills, needHeads = knife ? 0 : GOLD.heads;
  return { kills, heads, needKills, needHeads, done: kills >= needKills && heads >= needHeads };
}

export const hasGold = (progress, gun) => SKIN_GUNS.includes(gun) && goldProgress(progress, gun).done;
// Keep Diamond earned before the Glock and the Five-seveN joined the loadout guns.
export const DIAMOND_GOLDS = 8;
export const goldCount = (progress) => MASTERY_GUNS.filter((g) => hasGold(progress, g)).length;
export const hasDiamond = (progress) => goldCount(progress) >= DIAMOND_GOLDS;

const owned = (progress, gun) => (progress.skins && Object.hasOwn(progress.skins, gun) ? progress.skins[gun] : []);

export function ownsSkin(progress, gun, skin) {
  if (skin === 'gold') return hasGold(progress, gun);
  if (skin === 'diamond') return SKIN_GUNS.includes(gun) && hasDiamond(progress);
  return owned(progress, gun).includes(skin);
}

export const skinsOpened = (gun, before, after) => (SKIN_GUNS.includes(gun)
  ? Object.keys(SKINS).filter((s) => !SKINS[s].earned && before < skinKills(gun, s) && after >= skinKills(gun, s)) : []);

export function buySkin(progress, gun, skin) {
  if (!SKIN_GUNS.includes(gun) || !isSkin(skin) || SKINS[skin].earned) return { error: 'unknown' };
  if (ownsSkin(progress, gun, skin)) return { progress, bought: false };
  if (gunKills(progress, gun) < skinKills(gun, skin)) return { error: 'kills' };
  const { price } = SKINS[skin];
  if (progress.credits < price) return { error: 'credits' };
  return {
    progress: { ...progress, credits: progress.credits - price, skins: { ...progress.skins, [gun]: [...owned(progress, gun), skin] } },
    bought: true
  };
}
