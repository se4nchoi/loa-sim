// Estimated part 2 Combat Power, and how much of it each part makes up. Pure.
//
// CP = SCALE × √(main stat × Weapon Power ÷ 6) × Π(1 + part). The game doesn't publish it: this is the community's fit
// (loasplit.co.kr, values of 2026-12-29). Its infusion values read low on characters with little infusion, so SCALE and the
// two scroll effects are refitted here on public KR characters. Each predicted from all the others (2026-12-29):
//   74 dealers, 16 of them with a Sidereal weapon: median error 1.0%, 90% within 2.7%, worst 4.9%
//   16 supports: median 0.7%, 90% within 2.5%, worst 2.7%
// KR has a balance patch on 2027-01-06: check the values again after it.

import { initSimState, optionLevel, simCoreInfo, simCorePoints, type SimCore } from '../upgrade-planner/simulate';
import { CORE_BREAKPOINTS } from '../upgrade-planner/tables';
import { astrogemTotals, coreStates } from '../upgrade-planner/upgrades';
import type { Loadout } from '../upgrade-planner/types';
import { roleOf, type AccessoryRole, type Part2SlotId } from './convert';
import { infusionsOf, infusionValue, isArtifact, type Infusion, type InfusionSlot } from './scrolls';
import { grownEngravings, grownGems, grownSlots, MAX_BOOKS, MAX_ENGRAVING_SLOT, type Part2Build } from './sim';

/** In %. The formula is within 3% for 9 in 10 characters; two Sigil scroll grades either way are about 2% more. */
export const CP_ERROR = 4;

/** ln of the scale; Skill Power and Skill Damage as exponents of 1 + their %. */
const FIT: Record<AccessoryRole, { scale: number; power: number; damage: number }> = {
	dps: { scale: -6.2876, power: 1.1346, damage: 0.7569 },
	support: { scale: -6.2052, power: 2.8315, damage: 2.6548 }
};

/** Main stat (armor, accessories) or Weapon Power (weapons, artifacts) at item level 1675; ×1.15 every 25 levels.
 *  From 177 public KR characters' tooltips: 2,834 items of level 1675 and up, all within 0.001%. Sidereal weapons follow it too. */
const BASE_STAT: Record<Part2SlotId, number> = {
	weapon: 64890, vambraces: 63630, halidom: 62370, sigil: 61110,
	head: 90300, shoulder: 96600, upper_body: 72450, lower_body: 78750, hand: 108150, belt: 78750,
	neck: 102900, ear1: 89250, ear2: 89250, finger1: 73500, finger2: 73500, bracelet: 96600
};
const WEAPON_POWER_SLOTS = new Set<Part2SlotId>(['weapon', 'vambraces', 'halidom', 'sigil']);
/** Below this the stats follow another curve. */
const MIN_STAT_LEVEL = 1675;
export const slotStat = (id: Part2SlotId, itemLevel: number) => BASE_STAT[id] * 1.15 ** ((itemLevel - 1675) / 25);

/** Attack Amplification per slot honing level 0–25, from the same tooltips (level 14 is interpolated). */
const AMP_WEAPON = [0, 70, 141, 214, 288, 364, 442, 521, 601, 683, 767, 852, 939, 1028, 1119, 1211, 1328, 1449, 1573, 1700, 1830, 1990, 2155, 2324, 2499, 2679];
const AMP_ARMOR = [0, 22, 45, 69, 94, 120, 146, 173, 200, 227, 255, 283, 312, 342, 373, 405, 443, 483, 524, 566, 609, 662, 717, 774, 832, 892];
const AMP_EXPONENT = 0.8111;

/** The +10% basic effect of a fully refined Elgic 4 weapon; lower stages' bonus isn't known. */
const SIDEREAL_FULL = { elgic: 4, refine: 5, ln: 0.88 * Math.log(1.1) };

/** CP % per dealer engraving: no relic books, relic Lv. 4, and what slot Lv. 7 adds; then the fit's correction (ln). */
const ENGRAVINGS: Record<number, readonly [none: number, books: number, slot: number, fix: number]> = {
	1118: [18, 21, 5.25, 0], 1299: [15.2, 19.4, 4.9875, -0.01748], 1254: [16, 19.2, 5.25, -0.01772], 1295: [16, 19, 5.25, -0.01538],
	1288: [15.3, 18.1, 4.725, -0.00573], 1249: [15.3, 18.1, 4.725, -0.00713], 1141: [14.39, 17.36, 4.8912, -0.0035], 1300: [14.4, 16.8, 4.2, -0.00073],
	1121: [14.4, 16.8, 4.2, 0.00367], 1168: [13, 16, 5.25, 0.01197], 1247: [14, 17, 5.25, -0.00009], 1297: [14, 17, 5.25, -0.00166], 1253: [14, 17, 5.25, -0.00016]
};
/** Damage engravings too rare in the samples to measure; they count as a typical one. */
const TYPICAL_ENGRAVING = [14, 17, 5.25, 0] as const;
const UNMEASURED = new Set([1303, 1238, 1110, 1111]);
/** Any support engraving (ln). */
const SUPPORT_ENGRAVING = { none: 0.11545, books: 0.0242, slot: 0.04414 };

/** CP % per gem by level, in any slot. */
const GEMS = [0, 0.78, 1.33, 1.89, 2.45, 3.01, 3.57, 4, 4.62, 5.27, 5.9, 6.5, 6.87];

/** Astrogem option id → tooltip % per level, and its exponent. */
const ASTROGEMS: Record<number, readonly [pct: number, exponent: number]> = {
	2001: [6.5 / 120, 1], 2002: [9.7 / 120, 1], 2003: [13 / 120, 1],
	2011: [6.3 / 120, 1.11], 2012: [20 / 120, 0.5295], 2013: [15.6 / 120, 0.8273]
};
/** Per core point and per ancient core (ln). The points were fitted on active cores; below 10P a core does nothing. */
const CORES = { order: { point: 0.001453, ancient: 0.009879 }, chaos: { point: 0.002302, ancient: 0.007684 }, support: { point: 0.00234, ancient: 0.00817 } };
/** A dealer's Chaos Star core other than Weapon. */
const ATTACK_STAR = 0.00865;

/** Base Attack % per phase above 1, from KR tooltips. */
const PHASE_PCT = { accessory: 0.0778, artifact: 0.233 };
/** ln per point of an infused Attack Power line. */
const FLAT_ATTACK = 0.1896e-5;

const ln = (pct: number) => Math.log1p(pct / 100);
const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);

/** The equipped Ark Grid; kept, as the grid card's previews ask for it many times per edit. */
const equippedGrids = new WeakMap<Loadout, SimCore[]>();
function equippedGrid(l: Loadout): SimCore[] {
	let grid = equippedGrids.get(l);
	if (!grid) equippedGrids.set(l, (grid = initSimState(l).arkGrid));
	return grid;
}

export type CpPart = 'gear' | 'honing' | 'gems' | 'engravings' | 'stone' | 'arkGrid' | 'scrolls';
export type Part2Cp =
	| {
			cp: number;
			/** CP from each part; they add up to `cp`. Gear is what the item stats alone give; the rest multiply it, and split what they add by the logarithm of their factor. */
			parts: { id: CpPart; cp: number }[];
			/** What the estimate leaves out or approximates. */
			gaps: string[];
	  }
	/** Why there is no estimate. */
	| { missing: string };

/** `gems`: the levels the roster's gems fill the 11 slots with, 0 for an empty one. */
export function part2Cp(l: Loadout, build: Part2Build, gems: readonly number[]): Part2Cp {
	const role = roleOf(l);
	const support = role === 'support';
	const fit = FIT[role];
	const gaps: string[] = [];
	const slots = grownSlots(build);

	if (slots.some((s) => !s.piece || s.honing === null)) return { missing: 'Needs all gear pieces' };
	if (slots.some((s) => s.piece!.itemLevel < MIN_STAT_LEVEL)) return { missing: `Needs every part 2 item at ${MIN_STAT_LEVEL}+` };
	let mainStat = 0, weaponPower = 0, amp = 0;
	for (const s of slots) {
		const stat = slotStat(s.id, s.piece!.itemLevel);
		if (WEAPON_POWER_SLOTS.has(s.id)) weaponPower += stat;
		else mainStat += stat;
		amp += (s.id === 'weapon' || s.id === 'vambraces' ? AMP_WEAPON : AMP_ARMOR)[s.honing ?? 0];
	}
	let gear = fit.scale + Math.log((mainStat * weaponPower) / 6) / 2;
	const weapon = slots.find((s) => s.id === 'weapon')!;
	if (weapon.piece!.grade === 'sidereal') {
		if (weapon.elgic === SIDEREAL_FULL.elgic && weapon.piece!.refine === SIDEREAL_FULL.refine) gear += SIDEREAL_FULL.ln;
		else gaps.push(`Without the Elgic ${weapon.elgic} weapon’s bonus`);
	}

	let engravings = 0, stone = 0;
	for (const e of grownEngravings(build)) {
		const books = e.books / MAX_BOOKS, slot = e.slot / MAX_ENGRAVING_SLOT;
		if (support) {
			engravings += SUPPORT_ENGRAVING.none + SUPPORT_ENGRAVING.books * books;
			stone += SUPPORT_ENGRAVING.slot * slot;
			continue;
		}
		const v = ENGRAVINGS[e.id] ?? (UNMEASURED.has(e.id) ? TYPICAL_ENGRAVING : null);
		if (!v) { gaps.push(`Without ${e.name}`); continue; }
		if (!ENGRAVINGS[e.id]) gaps.push(`${e.name} counted as a typical engraving`);
		const pct = v[0] + (v[1] - v[0]) * books;
		engravings += ln(pct) + v[3];
		stone += ln(pct + v[2] * slot) - ln(pct);
	}

	const equipped = { arkGrid: equippedGrid(l) };
	const levels = Object.fromEntries(Object.entries(astrogemTotals(l).levels)
		.map(([id, level]) => [id, level + optionLevel(build.arkGrid, Number(id)) - optionLevel(equipped.arkGrid, Number(id))]));
	// The tooltip cuts to two decimals; the small addend absorbs floating point error.
	const tooltip = (id: number, pct: number) => Math.floor((levels[id] ?? 0) * pct * 100 + 1e-9) / 100;
	let arkGrid = sum(Object.keys(levels).map(Number).map((id) => { const o = ASTROGEMS[id]; return o ? o[1] * ln(tooltip(id, o[0])) : 0; }));
	const cores = coreStates(l).map((c) => ({
		info: simCoreInfo(c.info, build.arkGrid.find((x) => x.id === c.id)),
		points: simCorePoints(l, build, equipped, c.id)
	})).filter((c) => c.points >= CORE_BREAKPOINTS[0]);
	for (const { info, points } of cores) {
		const v = CORES[support ? 'support' : info.attr];
		arkGrid += points * v.point + (info.grade === 'ancient' ? v.ancient : 0);
	}
	const star = cores.find((c) => c.info.attr === 'chaos' && c.info.shape === 'star');
	if (!support && star && !star.info.weaponCore) arkGrid += ATTACK_STAR;

	let power = 0, damage = 0, attack = 0, flatAttack = 0, flatStat = 0;
	for (const [slot, { phase, lines }] of Object.entries(infusionsOf(build, role)) as [InfusionSlot, Infusion][]) {
		attack += (phase - 1) * PHASE_PCT[isArtifact(slot) ? 'artifact' : 'accessory'];
		for (const line of lines) {
			if (!line) continue;
			const { value } = infusionValue(slot, line, phase, role);
			if (line.effect === 'power') power += value;
			else if (line.effect === 'damage') damage += value;
			else if (line.effect === 'attack') flatAttack += value;
			else flatStat += value;
		}
	}

	const factors: [CpPart, number][] = [
		['honing', AMP_EXPONENT * Math.log1p(amp / 1e4)],
		['gems', sum(grownGems(build, gems).map((lv) => ln(GEMS[lv])))],
		['engravings', engravings],
		['stone', stone],
		['arkGrid', arkGrid],
		['scrolls', fit.power * ln(power) + fit.damage * ln(damage) + ln(attack) + FLAT_ATTACK * flatAttack + Math.log1p(flatStat / mainStat) / 2]
	];
	const added = sum(factors.map(([, v]) => v));
	const base = Math.exp(gear), cp = Math.exp(gear + added);
	return { cp, gaps, parts: [{ id: 'gear', cp: base }, ...factors.map(([id, v]) => ({ id, cp: added ? ((cp - base) * v) / added : 0 }))] };
}
