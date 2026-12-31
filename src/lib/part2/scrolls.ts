// What decides an infusion scroll's grade, what the scroll gives, and what can be infused beyond it. Pure.
//
// Contents per grade: loasplit.co.kr/refining?tab=infuse (2026-12-29). Grades 3–5 match, to the last digit, the lines on
// 107 accessories of 182 public KR characters; grades 1, 2 and 6 didn't come up there. The game's English names for the two
// effects aren't known yet: these translate 스킬 위력 and 스킬 피해 (+ 지원 for supports).

import { BRACELET_EFFECTS } from '../upgrade-planner/game-data';
import { ACCESSORY_SLOTS, type AccessorySlot } from '../upgrade-planner/simulate';
import { SUPPORT_BRACELET_EFFECTS } from '../upgrade-planner/support-data';
import type { ItemStat } from '../upgrade-planner/types';
import type { Tier } from '../upgrade-planner/tables';
import { convertAccessory, isImbued, type AccessoryRole, type BraceletStat, type CurrentGear } from './convert';
import type { Part2Build } from './sim';

/** `attack` and `stat` are flat; only rolled infusions have them, scrolls don't. */
export type InfusionEffect = 'power' | 'damage' | 'attack' | 'stat';
/** `roll` from best (0) to worst (4). */
export interface InfusionLine { effect: InfusionEffect; roll: number }
/** What is infused into a slot. A null line is empty, or one that gives no CP (mana, defense). */
export interface Infusion { phase: number; lines: (InfusionLine | null)[] }
export type InfusionSlot = AccessorySlot | 'bracelet' | 'sigil' | 'halidom';
export const INFUSION_LINES = 3;
export const MAX_PHASE = 11;
export const emptyInfusion = (): Infusion => ({ phase: 1, lines: Array(INFUSION_LINES).fill(null) });

type Effect = 'power' | 'damage';
/** [effect, roll] per line. */
const SCROLLS: Record<number, { phase: number; lines: readonly (readonly [Effect, number])[] }> = {
	1: { phase: 9, lines: [['power', 0], ['damage', 1], ['damage', 1]] },
	2: { phase: 8, lines: [['power', 0], ['power', 0]] },
	3: { phase: 7, lines: [['power', 1], ['damage', 1], ['damage', 1]] },
	4: { phase: 5, lines: [['power', 0], ['power', 3], ['damage', 4]] },
	5: { phase: 3, lines: [['power', 1], ['power', 3], ['damage', 4]] },
	6: { phase: 1, lines: [['damage', 1], ['damage', 2], ['damage', 3]] }
};
const PHASE_STEP = 0.15;
type Rolls = Record<Effect, Record<AccessoryRole, readonly number[]>> & Record<'attack' | 'stat', readonly number[]>;
/** Value at phase 1, by roll; each phase adds 15% of it. All 687 such lines on 181 KR characters (2026-12-29) match, except
 *  that no accessory had a mid main stat: that one is a third of the artifacts'. */
const ROLLS: Record<'accessory' | 'artifact', Rolls> = {
	accessory: {
		power: { dps: [0.5, 0.37, 0.18, 0.15, 0.11], support: [0.17, 0.12, 0.06, 0.05, 0.04] },
		damage: { dps: [0.5, 0.37, 0.14, 0.11, 0.08], support: [0.17, 0.12, 0.05, 0.04, 0.03] },
		attack: [1080, 570, 280, 230, 170],
		stat: [5670, 2830, 1420, 1130, 850]
	},
	artifact: {
		power: { dps: [1.5, 1.11, 0.56, 0.45, 0.33], support: [0.5, 0.37, 0.18, 0.15, 0.11] },
		damage: { dps: [1.5, 1.11, 0.4, 0.32, 0.24], support: [0.5, 0.37, 0.14, 0.11, 0.08] },
		attack: [3250, 1730, 860, 690, 520],
		stat: [17000, 8500, 4250, 3400, 2550]
	}
};
const EFFECT_NAMES: Record<InfusionEffect, Record<AccessoryRole, string>> = {
	power: { dps: 'Skill Power', support: 'Ally Skill Power' },
	damage: { dps: 'Skill Damage', support: 'Ally Skill Damage' },
	attack: { dps: 'Attack Power', support: 'Attack Power' },
	stat: { dps: 'Main stat', support: 'Main stat' }
};
export const isArtifact = (slot: InfusionSlot) => slot === 'sigil' || slot === 'halidom';

/** `role` is the wearer's: supports get the ally version of a skill line. */
export function infusionValue(slot: InfusionSlot, { effect, roll }: InfusionLine, phase: number, role: AccessoryRole): { name: string; value: number; text: string } {
	const rolls = ROLLS[isArtifact(slot) ? 'artifact' : 'accessory'];
	const percent = effect === 'power' || effect === 'damage';
	const scaled = (percent ? rolls[effect][role] : rolls[effect])[roll] * (1 + PHASE_STEP * (phase - 1));
	// The game cuts to two decimals; the small addend absorbs floating point error.
	const value = percent ? Math.floor(scaled * 100 + 1e-6) / 100 : Math.floor(scaled + 1e-6);
	return { name: EFFECT_NAMES[effect][role], value, text: percent ? `+${value.toFixed(2)}%` : `+${value.toLocaleString('en-US')}` };
}
/** Every line that gives CP, best roll first. */
export const INFUSION_CHOICES: readonly InfusionLine[] = (['power', 'damage', 'attack', 'stat'] as const).flatMap((effect) => [0, 1, 2, 3, 4].map((roll) => ({ effect, roll })));

const infusion = ({ phase, lines }: (typeof SCROLLS)[number]): Infusion => ({
	phase,
	lines: Array.from({ length: INFUSION_LINES }, (_, i) => (lines[i] ? { effect: lines[i][0], roll: lines[i][1] } : null))
});
export const scrollInfusion = (grade: number) => infusion(SCROLLS[grade]);

/** What the scrolls alone put into the slots. */
export function scrollInfusions(build: Pick<CurrentGear, 'accessories' | 'bracelet'>, role: AccessoryRole): Partial<Record<InfusionSlot, Infusion>> {
	const out: Partial<Record<InfusionSlot, Infusion>> = {};
	for (const slot of ACCESSORY_SLOTS) {
		const a = build.accessories[slot];
		const result = a && convertAccessory(slot, a, role).result;
		if (result?.kind === 'scroll') out[slot] = scrollInfusion(result.grade);
	}
	const sigil = build.bracelet && sigilGrade(build.bracelet, role);
	if (sigil) out.sigil = sigilInfusion(sigil);
	return out;
}
/** With the slots infused further by hand. */
export const infusionsOf = (build: Pick<Part2Build, 'accessories' | 'bracelet' | 'growth'>, role: AccessoryRole) => ({ ...scrollInfusions(build, role), ...build.growth.infusion });

/** The new slots no scroll fills, as KR characters had them a week after release: real lines worth close to the average CP of
 *  26 infused Bracelets (0.8%) and 21 infused Halidoms (2.0%), at their average phase. */
export const KR_AVERAGE: Record<'bracelet' | 'halidom', Infusion> = {
	bracelet: { phase: 3, lines: [{ effect: 'power', roll: 1 }, { effect: 'attack', roll: 2 }, null] },
	halidom: { phase: 2, lines: [{ effect: 'power', roll: 1 }, { effect: 'stat', roll: 2 }, { effect: 'attack', roll: 3 }] }
};

/** Accessory rolls → grade, for a table. Support earrings follow their own column. */
export const SCROLL_RULES: readonly { rolls: string; grade: number; supportEarring: string }[] = [
	{ rolls: 'High High + High', grade: 1, supportEarring: '2 (Max HP) or 3' },
	{ rolls: 'High High + Mid', grade: 2, supportEarring: '4' },
	{ rolls: 'High High', grade: 3, supportEarring: '5' },
	{ rolls: 'High Mid', grade: 4, supportEarring: '6' },
	{ rolls: 'High Low', grade: 5, supportEarring: '6' },
	{ rolls: 'Mid Mid or lower', grade: 6, supportEarring: '6' }
];

// --- Bracelet → Sigil scroll --------------------------------------------------------------------

// The game scores a bracelet's lines and turns the sum into a grade, 1–21. Only the tier of each effect is published, not
// the points. These are fitted to 39 results KR players posted on Inven after the 2026-12-23 update (docs/sigil-grade-samples.md),
// 14 of them with screenshots. Predicting each screenshot from all the other results: 12 within 1 grade, 13 within 2, the
// worst 3 off. A stat's roll barely counts: +74 and +68 with three high tier 1 effects gave grade 1.
// Left out: a grade 21 for a bracelet that others got grade 9 for, and supports who say they got a wrong scroll.
/** Grades each line takes off `NO_LINES`. No result had a tier 4 effect; one support had main stat. */
const TIER_POINTS: Record<string, number> = { '1': 10.27, '2+': 6.35, '2': 5.64, '3+': 2.5, '3': 2.5, '4': 1, '5': 0.86 };
/** Crit, Specialization and Swiftness, for supports too. */
const COMBAT_STAT_POINTS = 6.35;
const ROLL_POINTS: Record<BraceletRoll, number> = { high: 1, mid: 0.88, low: 0.76, normal: 0.76 };
const COMBAT_ROLL_POINTS: Record<BraceletRoll, number> = { high: 1, mid: 1, low: 0.91, normal: 0.82 };
const NO_LINES: Record<AccessoryRole, number> = { dps: 44.2, support: 42.35 };
const LAST_GRADE = 21;
/** The estimate is usually within this many grades. */
export const SIGIL_ERROR = 2;

/** Estimated grade; null for a bracelet without imbued effects, which gives no scroll. */
export function sigilGrade(stats: readonly BraceletStat[], role: AccessoryRole): number | null {
	if (!isImbued(stats)) return null;
	const grade = (as: AccessoryRole) => {
		const points = stats.reduce((sum, s) => {
			const { tier, roll } = braceletRow(s, as);
			if (!tier || !roll) return sum;
			return sum + (isCombatStat(s) ? COMBAT_STAT_POINTS * COMBAT_ROLL_POINTS[roll] : TIER_POINTS[tier] * ROLL_POINTS[roll]);
		}, 0);
		return Math.min(LAST_GRADE, Math.max(1, Math.round(NO_LINES[as] - points)));
	};
	// A bracelet counts by its better role, but damage classes have no support score.
	return role === 'support' ? Math.min(grade('dps'), grade('support')) : grade('dps');
}

/** From loadex.pages.dev (game files). Grades 8–19 match, to the last digit, 69 Sigil slots
 *  of 182 public KR characters; the other 5 filled ones were rolled by hand. */
const SIGIL_SCROLLS: typeof SCROLLS = {
	1: { phase: 11, lines: [['power', 0], ['power', 0], ['power', 0]] },
	2: { phase: 11, lines: [['power', 0], ['power', 0], ['power', 1]] },
	3: { phase: 11, lines: [['power', 0], ['power', 0], ['damage', 1]] },
	4: { phase: 11, lines: [['power', 0], ['power', 1], ['power', 1]] },
	5: { phase: 11, lines: [['power', 0], ['power', 0], ['power', 2]] },
	6: { phase: 11, lines: [['power', 0], ['power', 1], ['damage', 1]] },
	7: { phase: 11, lines: [['power', 1], ['power', 1], ['power', 1]] },
	8: { phase: 11, lines: [['power', 0], ['damage', 1], ['damage', 1]] },
	9: { phase: 11, lines: [['power', 1], ['power', 1], ['damage', 1]] },
	10: { phase: 10, lines: [['power', 0], ['power', 2], ['damage', 1]] },
	11: { phase: 9, lines: [['power', 1], ['damage', 1], ['damage', 1]] },
	12: { phase: 8, lines: [['power', 0], ['damage', 1], ['damage', 3]] },
	13: { phase: 7, lines: [['power', 0], ['power', 2], ['power', 4]] },
	14: { phase: 6, lines: [['power', 1], ['damage', 1], ['damage', 2]] },
	15: { phase: 5, lines: [['power', 0], ['damage', 2], ['damage', 3]] },
	16: { phase: 4, lines: [['power', 2], ['power', 3], ['damage', 1]] },
	17: { phase: 3, lines: [['power', 3], ['damage', 1], ['damage', 2]] },
	18: { phase: 2, lines: [['power', 2], ['power', 2], ['power', 4]] },
	19: { phase: 2, lines: [['power', 2], ['power', 3], ['power', 4]] },
	20: { phase: 1, lines: [['power', 4], ['damage', 1]] },
	21: { phase: 1, lines: [['power', 3], ['damage', 2], ['damage', 4]] }
};
export const sigilInfusion = (grade: number) => infusion(SIGIL_SCROLLS[grade]);

/** As the game colors them: orange, purple, blue, green. Only stats that roll any value have the last one. */
export type BraceletRoll = Tier | 'normal';

export interface BraceletRow {
	text: string;
	/** The published performance tier for this role, "1" the best; null when the list doesn't have the effect. */
	tier: string | null;
	/** Null for a line the list doesn't have. */
	roll: BraceletRoll | null;
	/** Can be a normal roll. */
	fourRolls: boolean;
}

/** Special effects by the id without its roll digit. */
const EFFECT_TIERS: Record<string, readonly [dps: string, support: string | null]> = {
	'3:1101': ['1', null], '3:1102': ['1', null], '3:1104': ['1', null], '3:1105': ['1', null], '4:60510003': ['1', null],
	'4:60510013': ['2', null], '4:60510015': ['2', null], '4:60510016': ['2', null], '4:60510017': ['2', null],
	'3:1111': ['3+', '3+'], '3:1112': ['3+', '3+'], '4:60510010': ['3', '3'],
	'3:1106': ['4', '1'], '3:1107': ['4', '1'], '3:1108': ['4', '1'], '3:1109': ['4', '1']
};
interface StatLine {
	name: string;
	/** A low, mid and high roll. */
	values: readonly [low: number, mid: number, high: number];
	/** For stats that roll any value: where low, mid and high start, and a normal roll. */
	range?: { from: readonly [low: number, mid: number, high: number]; normal: number };
	/** In 1/100 %. */
	percent?: boolean;
	dps: string | null;
	support: string | null;
}
// The game colors a stat by where it sits in its range: low from 40%, mid from 70%, high at the top. Seen in KR tooltips:
// 83 green, 87 and 102 blue, 105 and 119 purple. For main stat only the color of 10,497 was seen, green; the rest is the same rule.
const COMBAT_STAT = { values: [95, 110, 120], range: { from: [85, 103, 120], normal: 75 } } as const;
const MAIN_STAT: StatLine = { name: 'Main stat', values: [13000, 15000, 16000], range: { from: [12160, 14080, 16000], normal: 11000 }, dps: '5', support: '4' };
/** Lines stored as stats, by "type:index". */
const STATS: Record<string, StatLine> = {
	'2:15': { name: 'Crit', ...COMBAT_STAT, dps: '2+', support: null },
	'2:16': { name: 'Spec', ...COMBAT_STAT, dps: '2+', support: '2' },
	'2:18': { name: 'Swiftness', ...COMBAT_STAT, dps: '2+', support: '2' },
	'2:17': { name: 'Domination', ...COMBAT_STAT, dps: null, support: null },
	'2:19': { name: 'Endurance', ...COMBAT_STAT, dps: null, support: null },
	'2:20': { name: 'Expertise', ...COMBAT_STAT, dps: null, support: null },
	'2:6': { name: 'Vitality', values: [2000, 3000, 4000], dps: null, support: null },
	'2:74': { name: 'Crit Rate', values: [340, 420, 500], percent: true, dps: '2', support: null },
	'2:76': { name: 'Crit Damage', values: [680, 840, 1000], percent: true, dps: '2', support: null },
	'2:50': { name: 'Additional Damage', values: [300, 350, 400], percent: true, dps: '2', support: null },
	'2:151': { name: 'Weapon Power', values: [7200, 8100, 9000], dps: '3', support: '3' },
	'2:27': { name: 'Max HP', values: [11200, 14000, 16800], dps: null, support: null },
	'54:0': { name: 'Ally Atk. Power Enhancement Effect', values: [400, 500, 600], percent: true, dps: null, support: '2' },
	'59:0': { name: 'Ally Damage Enhancement Effect', values: [600, 750, 900], percent: true, dps: null, support: '2' }
};

const isCombatStat = (s: ItemStat) => s.type === 2 && [15, 16, 18].includes(s.index);
const isMainStat = (s: ItemStat) => s.type === 2 && [3, 4, 5, 11].includes(s.index);
/** The same for every roll of an effect. */
export const braceletKey = (s: ItemStat) =>
	s.type === 3 || s.type === 4 ? `${s.type}:${s.index}`.slice(0, -1) : isMainStat(s) ? 'main' : `${s.type}:${s.type === 2 ? s.index : 0}`;

const EFFECTS = [...BRACELET_EFFECTS, ...SUPPORT_BRACELET_EFFECTS];

export function braceletRow(s: ItemStat, role: AccessoryRole): BraceletRow {
	const key = braceletKey(s);
	if (s.type === 3 || s.type === 4) {
		const text = EFFECTS.find((e) => e.key === `${s.type}:${s.index}`)?.text ?? 'Other effect';
		const tier = EFFECT_TIERS[key]?.[role === 'dps' ? 0 : 1] ?? null;
		// The id's last digit is the roll, 1 the best. A 4 is the lowest of a relic bracelet.
		return { text, tier, roll: tier ? (['high', 'mid', 'low'] as const)[Math.min(3, s.index % 10) - 1] : null, fourRolls: false };
	}
	const stat = key === 'main' ? MAIN_STAT : STATS[key];
	if (!stat) return { text: 'Other stat', tier: null, roll: null, fourRolls: false };
	const [low, mid, high] = stat.range?.from ?? [0, stat.values[1], stat.values[2]];
	const roll = !stat[role] ? null : s.value >= high ? 'high' : s.value >= mid ? 'mid' : s.value >= low ? 'low' : 'normal';
	return { roll, fourRolls: !!stat.range, text: `${stat.name} +${stat.percent ? `${Number((s.value / 100).toFixed(2))}%` : s.value.toLocaleString('en-US')}`, tier: stat[role] };
}

/** The same line at another roll. */
export function withRoll(s: BraceletStat, roll: BraceletRoll): BraceletStat {
	const i = Math.max(0, ['low', 'mid', 'high'].indexOf(roll));
	if (s.type === 3 || s.type === 4) return { ...s, index: Math.floor(s.index / 10) * 10 + 3 - i };
	const key = braceletKey(s);
	const stat = key === 'main' ? MAIN_STAT : STATS[key];
	return stat ? { ...s, value: roll === 'normal' && stat.range ? stat.range.normal : stat.values[i] } : s;
}

/** "2+" sits between tiers 1 and 2; no tier comes last. */
const tierRank = (tier: string | null) => (tier === null ? 9 : parseInt(tier) - (tier.endsWith('+') ? 0.5 : 0));

/** Every line a bracelet can have, at a high roll, best tier for the role first. */
export function braceletChoices(role: AccessoryRole): (BraceletRow & { key: string; stat: BraceletStat })[] {
	const effects = EFFECTS.filter((e) => e.t4 && e.grade === 0).map((e) => {
		const [type, index] = e.key.split(':').map(Number);
		return { type, index, value: 0 };
	});
	const stats = Object.entries(STATS).map(([key, { values: [, , value] }]) => {
		const [type, index] = key.split(':').map(Number);
		return { type, index, value };
	});
	const seen = new Set<string>();
	return [...effects, ...stats, { type: 2, index: 11, value: MAIN_STAT.values[2] }]
		.map((stat) => ({ key: braceletKey(stat), stat, ...braceletRow(stat, role) }))
		.filter((c) => !seen.has(c.key) && seen.add(c.key))
		.sort((a, b) => tierRank(a.tier) - tierRank(b.tier));
}
