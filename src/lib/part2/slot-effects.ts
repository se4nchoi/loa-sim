// What an engraving slot's level adds, by the engraving in it. Values: Namuwiki's engraving page (2026-12-31); the official
// guide shows the same ones for Keen Blunt Weapon. All-Out Attack's slot and relic rows are swapped there: its CP row in cp.ts
// (14.4 / 16.8 / 4.2) is 0.8 × 18% base, 21% with relic books and 5.25% from the slot, as for Super Charge, so the seven
// values up to 5.25% are the slot's. Crushing Fist has the same mix-up with nothing to check it against, so it's left out.

type Values = number | readonly number[];
/** A number is what each level adds. */
const DAMAGE: readonly [string, Values] = ['Damage', 0.75];
const POSITIONAL = [0.7, 1.35, 2.05, 2.7, 3.4, 4.05, 4.75];
const CONVERSION = [1.9, 3.75, 5.65, 7.5, 9.4, 11.25, 13.15];

const EFFECTS: Record<number, readonly [name: string, values: Values]> = {
	// Damage: Grudge, Cursed Doll, Mass Increase, Hit Master, Barricade, MP Efficiency Increase, Super Charge, All-Out Attack,
	// Stabilized Status, Master's Tenacity, Propulsion
	...Object.fromEntries([1118, 1247, 1295, 1297, 1253, 1168, 1121, 1300, 1111, 1238, 1296].map((id) => [id, DAMAGE])),
	1249: ['Damage', POSITIONAL], // Ambush Master
	1288: ['Damage', POSITIONAL], // Master Brawler
	1254: ['Move Speed to Damage', CONVERSION], // Raid Captain
	1141: ['Crit Damage', CONVERSION], // Keen Blunt Weapon
	1299: ['Atk. Power per stack', [0.12, 0.24, 0.36, 0.48, 0.59, 0.71, 0.83]], // Adrenaline
	1110: ['Atk. Power per stack', [0.03, 0.05, 0.08, 0.1, 0.13, 0.15, 0.18]], // Ether Predator
	1303: ['Crit Rate', 0.75], // Precise Dagger
	1107: ['Damage', 1.5], // Disrespect
	1245: ['Damage to staggered', 1], // Broken Bone
	1298: ['Next skill’s Damage', 1], // Sight Focus
	1255: ['Awakening Cooldown', -1.5], // Awakening
	1134: ['Ether Effect', 3], // Drops of Ether
	1251: ['MP Recovery per stack', 0.3], // Magick Stream
	1301: ['Heals under 50% HP', 1], // Expert
	1240: ['Defense', 3], // Heavy Armor
	1142: ['Stagger', 1], // Vital Point Hit
	1140: ['HP Recovered', 7.5], // Crisis Evasion
	1109: ['Atk. & Move Speed', 0.75], // Spirit Absorption
	1167: ['Max MP', 1], // Max MP Increase
	1241: ['Bomb Damage', 10] // Explosive Expert
};

/** What a slot level raises, e.g. “Crit Damage”; undefined for engravings without known values. */
export const slotEffectName = (id: number): string | undefined => EFFECTS[id]?.[0];
/** How much, e.g. “+13.15%”; undefined at Lv. 0. */
export function slotEffect(id: number, level: number): string | undefined {
	const values = EFFECTS[id]?.[1];
	if (values === undefined || !level) return undefined;
	const value = typeof values === 'number' ? values * level : values[level - 1];
	return `${value < 0 ? '−' : '+'}${Number(Math.abs(value).toFixed(2))}%`;
}
