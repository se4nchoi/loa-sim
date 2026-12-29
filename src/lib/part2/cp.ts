// Part 2 Combat Power of a converted dealer.
//
// CP = SCALE × √(main stat × Weapon Power ÷ 6) × Π(1 + part). Not published by the game: a community fit
// (loasplit.co.kr/guides/combat-power, values of 2026-12-25). Checked against public KR part 2 characters: median error
// 1.5%, worst 3.3% on 46 (2026-12-26); median 1.3%, worst 4.7% on 40 others with the scale fixed (2026-12-29); 3.2% at most
// from item level 1770. Freshly converted ones read low, by about 3%. Profiles listing no gems were left out.
// Supports have no published values, and Sidereal weapons were in neither sample.

import { astrogemTotals, coreStates } from '../upgrade-planner/upgrades';
import { initSimState } from '../upgrade-planner/simulate';
import type { Loadout } from '../upgrade-planner/types';
import type { Part2SlotId } from './convert';
import type { Part2Build } from './sim';

const SCALE = 0.001781;
/** Error to show with an estimate, in %. */
export const CP_ERROR = 5;
/** Main stat that doesn't come from the 16 slots. */
const OTHER_MAIN_STAT = 66600;

/** Main stat (armor, accessories) or Weapon Power (weapons, artifacts) at item level 1675; ×1.15 every 25 levels.
 *  Read from 77 public KR characters' tooltips on 2026-12-29: 1,232 items of levels 1675–1825, all within 0.001%. */
const BASE_STAT: Record<Part2SlotId, number> = {
	weapon: 64890, vambraces: 63630, halidom: 62370, sigil: 61110,
	head: 90300, shoulder: 96600, upper_body: 72450, lower_body: 78750, hand: 108150, belt: 78750,
	neck: 102900, ear1: 89250, ear2: 89250, finger1: 73500, finger2: 73500, bracelet: 96600
};
const WEAPON_POWER_SLOTS = new Set<Part2SlotId>(['weapon', 'vambraces', 'halidom', 'sigil']);

export const slotStat = (id: Part2SlotId, itemLevel: number) => BASE_STAT[id] * 1.15 ** ((itemLevel - 1675) / 25);

/** Attack Amplification per slot honing level 0–25, from the same tooltips (level 14 is interpolated). */
const AMP_WEAPON = [0, 70, 141, 214, 288, 364, 442, 521, 601, 683, 767, 852, 939, 1028, 1119, 1211, 1328, 1449, 1573, 1700, 1830, 1990, 2155, 2324, 2499, 2679];
const AMP_ARMOR = [0, 22, 45, 69, 94, 120, 146, 173, 200, 227, 255, 283, 312, 342, 373, 405, 443, 483, 524, 566, 609, 662, 717, 774, 832, 892];
/** Total Attack Amplification → CP %. */
const AMP_CP = [[0, 0], [1448, 11.59], [3064, 24.21], [4852, 37.83], [7314, 56.09], [10710, 80.49]] as const;

function honingPct(amp: number): number {
	const i = Math.max(1, AMP_CP.findIndex(([at]) => amp <= at));
	const [[x0, y0], [x1, y1]] = [AMP_CP[i - 1], AMP_CP[i]];
	return y0 + ((y1 - y0) * (amp - x0)) / (x1 - x0);
}

/** CP % per engraving: no relic books, relic Lv. 4, and Lv. 4 in a slot at Lv. 7. Linear in between. */
const ENGRAVINGS: Record<number, readonly [number, number, number]> = {
	1118: [18, 21, 26.25], 1168: [14.36, 17.4, 22.71], 1295: [14.23, 17.18, 22.35], 1254: [13.96, 17.11, 22.26], 1247: [13.99, 16.99, 22.24],
	1299: [13.2, 17.33, 22.23], 1253: [13.98, 16.98, 22.23], 1288: [14.64, 17.43, 22.12], 1297: [13.81, 16.81, 22.05], 1249: [14.48, 17.26, 21.95],
	1141: [13.99, 16.95, 21.82], 1121: [14.82, 17.23, 21.44], 1300: [14.32, 16.71, 20.91]
};
/** CP % per gem, whichever slot it's in; an empty slot adds nothing. Lower levels aren't published. */
const GEMS: Record<number, number> = { 7: 4, 8: 4.62, 9: 5.27, 10: 5.9, 11: 6.5, 12: 6.87 };
/** Astrogem option id → % per level: Attack Power, Additional Damage, Boss Damage. */
const ASTROGEMS: Record<number, number> = { 2001: 6.5 / 120, 2002: 9.7 / 120, 2003: 13 / 120 };
const CORE = { order: { base: 2.486, ancient: 0.99, point: 0.15 }, chaos: { base: 3.99, ancient: 0.77, point: 0.23 } };

const factor = (pct: number) => 1 + pct / 100;

export type Part2Cp =
	| { cp: number }
	/** What has no known value. */
	| { missing: string };

/** Without infusion scrolls: they're items, applied by hand after the update. */
export function part2Cp(l: Loadout, out: Part2Build): Part2Cp {
	if (l.battlePoint.isSupport) return { missing: 'support values' };
	const state = initSimState(l);
	if (state.sidereal) return { missing: 'Sidereal weapon stats' };
	if (out.slots.some((s) => !s.piece || s.honing === null)) return { missing: 'gear in this snapshot' };
	if (state.skins.bonus === null) return { missing: 'skins in this snapshot' };

	let mainStat = OTHER_MAIN_STAT, weaponPower = 0, amp = 0;
	for (const s of out.slots) {
		// Below 1675 the stats follow another curve.
		if (s.piece!.itemLevel < 1675) return { missing: 'stats below item level 1675' };
		const stat = slotStat(s.id, s.piece!.itemLevel);
		if (WEAPON_POWER_SLOTS.has(s.id)) weaponPower += stat;
		else mainStat += stat;
		amp += (s.id === 'weapon' || s.id === 'vambraces' ? AMP_WEAPON : AMP_ARMOR)[s.honing ?? 0];
	}
	let cp = SCALE * Math.sqrt((mainStat * factor(state.skins.bonus) * weaponPower) / 6) * factor(honingPct(amp));

	if (out.engravings.length < 5) return { missing: 'engravings in this snapshot' };
	for (const e of out.engravings) {
		const v = ENGRAVINGS[e.id];
		if (!v) return { missing: `${e.name} value` };
		cp *= factor(v[0] + ((v[1] - v[0]) * e.books) / 4 + ((v[2] - v[1]) * e.slot) / 7);
	}
	for (const level of out.gems) {
		if (!level) continue;
		if (!GEMS[level]) return { missing: `Lv. ${level} gem value` };
		cp *= factor(GEMS[level]);
	}
	const cores = coreStates(l);
	if (cores.length < 6) return { missing: 'cores in this snapshot' };
	for (const c of cores) {
		if (c.points < 17 || (c.info.grade !== 'relic' && c.info.grade !== 'ancient')) return { missing: 'value of cores under 17P' };
		const v = CORE[c.info.attr];
		cp *= factor(v.base) * (c.info.grade === 'ancient' ? factor(v.ancient) : 1) * factor(v.point) ** (Math.min(20, c.points) - 17);
	}
	const { levels } = astrogemTotals(l);
	for (const [id, pct] of Object.entries(ASTROGEMS)) cp *= factor((levels[Number(id)] ?? 0) * pct);
	return { cp };
}
