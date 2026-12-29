// What decides an infusion scroll's grade, and what the scroll gives. Pure.
//
// Contents per grade: loasplit.co.kr/refining?tab=infuse (2026-12-29). Grades 3–5 match, to the last digit, the lines on
// 107 accessories of 182 public KR characters; grades 1, 2 and 6 didn't come up there. The game's English names for the two
// effects aren't known yet: these translate 스킬 위력 and 스킬 피해 (+ 지원 for supports).

import { BRACELET_EFFECTS } from '../upgrade-planner/game-data';
import { SUPPORT_BRACELET_EFFECTS } from '../upgrade-planner/support-data';
import type { ItemStat } from '../upgrade-planner/types';
import type { AccessoryRole, BraceletStat } from './convert';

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

/** `role` is the wearer's: supports get the ally version of each line. */
export function scrollContents(grade: number, role: AccessoryRole): { phase: number; lines: { name: string; pct: number }[] } {
	const { phase, lines } = SCROLLS[grade];
	return {
		phase,
		lines: lines.map(([effect, roll]) => ({
			name: EFFECT_NAMES[role][effect],
			// The game cuts to two decimals; the small addend absorbs floating point error.
			pct: Math.floor(ROLLS[role][effect][roll] * (1 + 0.15 * (phase - 1)) * 100 + 1e-6) / 100
		}))
	};
}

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

export interface BraceletRow {
	text: string;
	/** The published performance tier for this role, "1" the best; null when the list doesn't have the effect. */
	tier: string | null;
}

/** Special effects by the id without its roll digit. */
const EFFECT_TIERS: Record<string, readonly [dps: string, support: string | null]> = {
	'3:1101': ['1', null], '3:1102': ['1', null], '3:1104': ['1', null], '3:1105': ['1', null], '4:60510003': ['1', null],
	'4:60510013': ['2', null], '4:60510015': ['2', null], '4:60510016': ['2', null], '4:60510017': ['2', null],
	'3:1111': ['3+', '3+'], '3:1112': ['3+', '3+'], '4:60510010': ['3', '3'],
	'3:1106': ['4', '1'], '3:1107': ['4', '1'], '3:1108': ['4', '1'], '3:1109': ['4', '1']
};
const MAIN_STAT: (typeof STATS)[string] = { name: 'Main stat', value: 12000, dps: '5', support: '4' };
/** Lines stored as stats, by "type:index"; `percent` ones are in 1/100 %. `value` is a high roll, for a line picked by hand. */
const STATS: Record<string, { name: string; value: number; percent?: boolean; dps: string | null; support: string | null }> = {
	'2:15': { name: 'Crit', value: 120, dps: '2+', support: null },
	'2:16': { name: 'Specialization', value: 120, dps: '2+', support: '2' },
	'2:18': { name: 'Swiftness', value: 120, dps: '2+', support: '2' },
	'2:17': { name: 'Domination', value: 120, dps: null, support: null },
	'2:19': { name: 'Endurance', value: 120, dps: null, support: null },
	'2:20': { name: 'Expertise', value: 120, dps: null, support: null },
	'2:6': { name: 'Vitality', value: 4000, dps: null, support: null },
	'2:74': { name: 'Crit Rate', value: 500, percent: true, dps: '2', support: null },
	'2:76': { name: 'Crit Damage', value: 1000, percent: true, dps: '2', support: null },
	'2:50': { name: 'Additional Damage', value: 400, percent: true, dps: '2', support: null },
	'2:151': { name: 'Weapon Power', value: 9000, dps: '3', support: '3' },
	'2:27': { name: 'Max HP', value: 16800, dps: null, support: null },
	'54:0': { name: 'Ally Atk. Power Enhancement Effect', value: 600, percent: true, dps: null, support: '2' },
	'59:0': { name: 'Ally Damage Enhancement Effect', value: 900, percent: true, dps: null, support: '2' }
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
		return { text, tier: EFFECT_TIERS[key]?.[role === 'dps' ? 0 : 1] ?? null };
	}
	const stat = key === 'main' ? MAIN_STAT : STATS[key];
	if (!stat) return { text: 'Other stat', tier: null };
	return { text: `${stat.name} +${stat.percent ? `${Number((s.value / 100).toFixed(2))}%` : s.value.toLocaleString('en-US')}`, tier: stat[role] };
}

/** "2+" sits between tiers 1 and 2; no tier comes last. */
const tierRank = (tier: string | null) => (tier === null ? 9 : parseInt(tier) - (tier.endsWith('+') ? 0.5 : 0));

/** Every line a bracelet can have, at a high roll, best tier for the role first. */
export function braceletChoices(role: AccessoryRole): (BraceletRow & { key: string; stat: BraceletStat })[] {
	const effects = EFFECTS.filter((e) => e.t4 && e.grade === 0).map((e) => {
		const [type, index] = e.key.split(':').map(Number);
		return { type, index, value: 0 };
	});
	const stats = Object.entries(STATS).map(([key, { value }]) => {
		const [type, index] = key.split(':').map(Number);
		return { type, index, value };
	});
	const seen = new Set<string>();
	return [...effects, ...stats, { type: 2, index: 11, value: MAIN_STAT.value }]
		.map((stat) => ({ key: braceletKey(stat), stat, ...braceletRow(stat, role) }))
		.filter((c) => !seen.has(c.key) && seen.add(c.key))
		.sort((a, b) => tierRank(a.tier) - tierRank(b.tier));
}
