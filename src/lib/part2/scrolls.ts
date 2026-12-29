// What decides an infusion scroll's grade, and what the scroll gives. Pure.
//
// Contents per grade: loasplit.co.kr/refining?tab=infuse (2026-12-29). Grades 3–5 match, to the last digit, the lines on
// 107 accessories of 182 public KR characters; grades 1, 2 and 6 didn't come up there. The game's English names for the two
// effects aren't known yet: these translate 스킬 위력 and 스킬 피해 (+ 지원 for supports).

import { BRACELET_EFFECTS } from '../upgrade-planner/game-data';
import { SUPPORT_BRACELET_EFFECTS } from '../upgrade-planner/support-data';
import type { ItemStat } from '../upgrade-planner/types';
import type { Tier } from '../upgrade-planner/tables';
import { isImbued, type AccessoryRole, type BraceletStat } from './convert';

type Effect = 'power' | 'damage';
/** [effect, roll from best (0) to worst (4)] per line. */
const SCROLLS: Record<number, { phase: number; lines: readonly (readonly [Effect, number])[] }> = {
	1: { phase: 9, lines: [['power', 0], ['damage', 1], ['damage', 1]] },
	2: { phase: 8, lines: [['power', 0], ['power', 0]] },
	3: { phase: 7, lines: [['power', 1], ['damage', 1], ['damage', 1]] },
	4: { phase: 5, lines: [['power', 0], ['power', 3], ['damage', 4]] },
	5: { phase: 3, lines: [['power', 1], ['power', 3], ['damage', 4]] },
	6: { phase: 1, lines: [['damage', 1], ['damage', 2], ['damage', 3]] }
};
/** Percent at phase 1, by roll. Each phase adds 15% of it. */
const ROLLS: Record<AccessoryRole, Record<Effect, readonly number[]>> = {
	dps: { power: [0.5, 0.37, 0.18, 0.15, 0.11], damage: [0.5, 0.37, 0.14, 0.11, 0.08] },
	support: { power: [0.17, 0.12, 0.06, 0.05, 0.04], damage: [0.17, 0.12, 0.05, 0.04, 0.03] }
};
const EFFECT_NAMES: Record<AccessoryRole, Record<Effect, string>> = {
	dps: { power: 'Skill Power', damage: 'Skill Damage' },
	support: { power: 'Ally Skill Power', damage: 'Ally Skill Damage' }
};

export interface ScrollContents {
	phase: number;
	lines: { name: string; pct: number }[];
}
const contents = ({ phase, lines }: (typeof SCROLLS)[number], rolls: Record<Effect, readonly number[]>, role: AccessoryRole): ScrollContents => ({
	phase,
	lines: lines.map(([effect, roll]) => ({
		name: EFFECT_NAMES[role][effect],
		// The game cuts to two decimals; the small addend absorbs floating point error.
		pct: Math.floor(rolls[effect][roll] * (1 + 0.15 * (phase - 1)) * 100 + 1e-6) / 100
	}))
});

/** `role` is the wearer's: supports get the ally version of each line. */
export const scrollContents = (grade: number, role: AccessoryRole) => contents(SCROLLS[grade], ROLLS[role], role);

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
// the points. Points: loasplit.co.kr. Grades per point: loadex.pages.dev, fitted to 9 bracelets KR players posted on
// 2026-12-23; 5 more came out within 1 grade, and most are within 2.
const TIER_POINTS: Record<string, number> = { '1': 7, '2+': 6, '2': 5, '3+': 4, '3': 3, '4': 2, '5': 1 };
const ROLL_POINTS: Record<Tier, number> = { high: 1, mid: 0.85, low: 0.7 };
const BEST_SCORE: Record<AccessoryRole, number> = { dps: 33, support: 31 };
const GRADES_PER_POINT = 1.45;
const LAST_GRADE = 21;
/** The estimate is usually within this many grades. */
export const SIGIL_ERROR = 2;

/** Estimated grade; null for a bracelet without imbued effects, which gives no scroll. */
export function sigilGrade(stats: readonly BraceletStat[], role: AccessoryRole): number | null {
	if (!isImbued(stats)) return null;
	const grade = (as: AccessoryRole) => {
		const score = stats.reduce((sum, s) => { const { tier, roll } = braceletRow(s, as); return sum + (tier && roll ? TIER_POINTS[tier] * ROLL_POINTS[roll] : 0); }, 0);
		return Math.min(LAST_GRADE, Math.max(1, Math.round((BEST_SCORE[as] - score) * GRADES_PER_POINT) + 1));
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
const SIGIL_ROLLS: typeof ROLLS = {
	dps: { power: [1.5, 1.11, 0.56, 0.45, 0.33], damage: [1.5, 1.11, 0.4, 0.32, 0.24] },
	support: { power: [0.5, 0.37, 0.18, 0.15, 0.11], damage: [0.5, 0.37, 0.14, 0.11, 0.08] }
};
export const sigilContents = (grade: number, role: AccessoryRole) => contents(SIGIL_SCROLLS[grade], SIGIL_ROLLS[role], role);

export interface BraceletRow {
	text: string;
	/** The published performance tier for this role, "1" the best; null when the list doesn't have the effect. */
	tier: string | null;
	/** Null for a line the list doesn't have. */
	roll: Tier | null;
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
	values: readonly [number, number, number];
	/** Where mid and high start, for stats that roll any value; otherwise at their own value. */
	from?: readonly [mid: number, high: number];
	/** In 1/100 %. */
	percent?: boolean;
	dps: string | null;
	support: string | null;
}
const COMBAT_STAT = { values: [80, 100, 120], from: [81, 101] } as const;
const MAIN_STAT: StatLine = { name: 'Main stat', values: [12000, 15000, 16000], from: [13000, 16000], dps: '5', support: '4' };
/** Lines stored as stats, by "type:index". */
const STATS: Record<string, StatLine> = {
	'2:15': { name: 'Crit', ...COMBAT_STAT, dps: '2+', support: null },
	'2:16': { name: 'Specialization', ...COMBAT_STAT, dps: '2+', support: '2' },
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
		return { text, tier, roll: tier ? (['high', 'mid', 'low'] as const)[Math.min(3, s.index % 10) - 1] : null };
	}
	const stat = key === 'main' ? MAIN_STAT : STATS[key];
	if (!stat) return { text: 'Other stat', tier: null, roll: null };
	const [mid, high] = stat.from ?? [stat.values[1], stat.values[2]];
	const roll = !stat[role] ? null : s.value >= high ? 'high' : s.value >= mid ? 'mid' : 'low';
	return { roll, text: `${stat.name} +${stat.percent ? `${Number((s.value / 100).toFixed(2))}%` : s.value.toLocaleString('en-US')}`, tier: stat[role] };
}

/** The same line at another roll. */
export function withRoll(s: BraceletStat, roll: Tier): BraceletStat {
	const i = ['low', 'mid', 'high'].indexOf(roll);
	if (s.type === 3 || s.type === 4) return { ...s, index: Math.floor(s.index / 10) * 10 + 3 - i };
	const key = braceletKey(s);
	const stat = key === 'main' ? MAIN_STAT : STATS[key];
	return stat ? { ...s, value: stat.values[i] } : s;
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
