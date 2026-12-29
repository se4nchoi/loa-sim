// Part 1 loadout (lostark.bible) → the part 2 loadout it is replaced with, by the published replacement rules.
//
// Rules: playlostark.com "Lost Ark Part 2: Changes to Gear, Growth, and Other Systems" (2026-12-04), and the KR notice
// it translates (lostark.game.onstove.com/News/Notice/Views/13608). Where they differ the KR table wins: the Western
// page drops the second main line of each accessory (Necklace is Additional Damage *and* Damage to Enemies).
//
// Only what the character has equipped is known here. The game looks at everything owned (the best bracelet, stone and
// gear per slot), so the real result can be better. Nothing is guessed: what the rules or bible's data don't settle
// comes out as `null` / 'unclear'.

import { itemLook } from '../upgrade-planner/icons';
import type { HoningSlot } from '../upgrade-planner/honing-data';
import { PartType, partHigh } from '../upgrade-planner/cp';
import { siderealItemLevel, type SimSidereal } from '../upgrade-planner/sidereal';
import {
	ACCESSORY_SLOTS, familyOf, gearItemLevel, gemParts, initSimState, lineOf, type AccessorySlot, type GemPart
} from '../upgrade-planner/simulate';
import { STONE_LEVEL_NODES } from '../upgrade-planner/stones';
import { engravingStates } from '../upgrade-planner/upgrades';
import { ACCESSORY_LINES, TIERS, type AccessoryFamily, type Tier } from '../upgrade-planner/tables';
import { SUPPORT_ACCESSORY_LINES } from '../upgrade-planner/support';
import type { ItemStat, Loadout } from '../upgrade-planner/types';

export type Part2Grade = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'relic' | 'ancient' | 'sidereal';

/** What a piece of gear is replaced with. */
export interface Part2Piece {
	tier: number;
	grade: Part2Grade;
	refine: number;
	itemLevel: number;
}

// --- Gear by item level -------------------------------------------------------------------------

/** [up to and including this item level, tier, grade, refine level, new item level]; each starts above the one before. */
const GEAR_BRACKETS: readonly (readonly [number, number, Part2Grade, number, number])[] = [
	[100, 1, 'uncommon', 0, 100], [150, 1, 'rare', 0, 150], [200, 1, 'epic', 0, 200], [250, 1, 'legendary', 0, 250],
	[600, 2, 'common', 0, 600], [700, 2, 'uncommon', 0, 700], [800, 2, 'rare', 0, 800], [900, 2, 'epic', 0, 900], [1000, 2, 'legendary', 0, 1000],
	[1200, 3, 'common', 0, 1200], [1300, 3, 'uncommon', 0, 1300], [1400, 3, 'rare', 0, 1400], [1500, 3, 'epic', 0, 1500], [1600, 3, 'legendary', 0, 1600],
	[1675, 4, 'uncommon', 0, 1675], [1680, 4, 'uncommon', 1, 1680], [1685, 4, 'uncommon', 2, 1685], [1690, 4, 'uncommon', 3, 1690], [1695, 4, 'uncommon', 4, 1695],
	[1700, 4, 'rare', 0, 1700], [1705, 4, 'rare', 1, 1705], [1710, 4, 'rare', 2, 1710], [1715, 4, 'rare', 3, 1715], [1720, 4, 'rare', 4, 1720],
	[1725, 4, 'epic', 0, 1725], [1730, 4, 'epic', 1, 1730], [1735, 4, 'epic', 2, 1735], [1740, 4, 'epic', 3, 1740], [1745, 4, 'epic', 4, 1745],
	[1750, 4, 'legendary', 0, 1750], [1755, 4, 'legendary', 1, 1755], [1760, 4, 'legendary', 2, 1760], [1765, 4, 'legendary', 3, 1765], [1770, 4, 'legendary', 4, 1770],
	[1775, 4, 'relic', 2, 1785], [1780, 4, 'relic', 3, 1790], [1785, 4, 'relic', 4, 1795],
	[1790, 4, 'ancient', 0, 1800], [1795, 4, 'ancient', 2, 1810], [1800, 4, 'ancient', 3, 1815]
];

/** The new gear for an existing item level; null outside the published table (50 and below, above 1800). */
export function convertItemLevel(itemLevel: number): Part2Piece | null {
	if (!(itemLevel > 50)) return null;
	const row = GEAR_BRACKETS.find(([upTo]) => itemLevel <= upTo);
	return row ? { tier: row[1], grade: row[2], refine: row[3], itemLevel: row[4] } : null;
}

// --- Sidereal weapons ---------------------------------------------------------------------------

/** "evolution:elgic infusion" → [new elgic infusion, new refine level, item level, weapon slot honing level]. */
const SIDEREAL: Record<string, readonly [number, number, number, number]> = {
	'0:0': [1, 0, 1100, 0], '1:0': [1, 0, 1100, 0], '2:0': [1, 0, 1100, 0], '3:0': [1, 0, 1100, 0], '4:0': [1, 0, 1100, 0], '5:0': [1, 0, 1100, 0],
	'6:0': [2, 0, 1625, 0], '7:0': [2, 0, 1625, 0], '8:0': [2, 0, 1625, 11],
	'6:1': [2, 0, 1625, 9], '7:1': [2, 0, 1625, 9], '6:2': [2, 0, 1625, 9],
	'7:2': [3, 0, 1735, 12], '7:3': [3, 0, 1735, 14], '8:1': [3, 0, 1735, 14], '8:2': [3, 0, 1735, 18], '8:3': [3, 0, 1735, 20], '9:2': [3, 0, 1735, 22],
	'9:3': [4, 0, 1840, 25], '10:3': [4, 5, 1865, 25]
};
/** A Sidereal weapon at this item level or above gives its other pieces as a +25 weapon would. */
const SIDEREAL_AS_HONED_25 = 1800;
const HONED_25_ITEM_LEVEL = 1800;

function convertSidereal(s: SimSidereal): { piece: Part2Piece | null; honing: number | null; elgic: number | null; from: number } {
	const itemLevel = siderealItemLevel(s);
	const row = SIDEREAL[`${s.evolution}:${s.infusion}`];
	return {
		piece: row ? { tier: 4, grade: 'sidereal', refine: row[1], itemLevel: row[2] } : null,
		honing: row?.[3] ?? null,
		elgic: row?.[0] ?? null,
		from: itemLevel >= SIDEREAL_AS_HONED_25 ? HONED_25_ITEM_LEVEL : itemLevel
	};
}

// --- The 16 slots -------------------------------------------------------------------------------

export type Part2SlotId =
	| 'weapon' | 'vambraces' | 'head' | 'shoulder' | 'upper_body' | 'lower_body' | 'hand' | 'belt'
	| 'halidom' | 'sigil' | 'neck' | 'ear1' | 'ear2' | 'finger1' | 'finger2' | 'bracelet';

export interface Part2Slot {
	id: Part2SlotId;
	name: string;
	group: 'gear' | 'accessory';
	/** The part 1 piece whose item level sets this one. */
	source: HoningSlot;
	sourceItemLevel: number | null;
	piece: Part2Piece | null;
	/** Slot honing level; undefined for artifacts and accessories, which have none, null when it isn't known. */
	honing?: number | null;
	/** New Elgic Infusion level, on a Sidereal weapon. */
	elgic?: number | null;
}

/** In the order of the game's equipment window: armor, then the weapons; accessories, then the artifacts. */
export const SLOT_SOURCES: readonly { id: Part2SlotId; name: string; group: Part2Slot['group']; source: HoningSlot }[] = [
	{ id: 'head', name: 'Head', group: 'gear', source: 'head' },
	{ id: 'shoulder', name: 'Shoulder', group: 'gear', source: 'shoulder' },
	{ id: 'upper_body', name: 'Chest', group: 'gear', source: 'upper_body' },
	{ id: 'lower_body', name: 'Pants', group: 'gear', source: 'lower_body' },
	{ id: 'belt', name: 'Belt', group: 'gear', source: 'weapon' },
	{ id: 'hand', name: 'Gloves', group: 'gear', source: 'hand' },
	{ id: 'weapon', name: 'Weapon', group: 'gear', source: 'weapon' },
	{ id: 'vambraces', name: 'Vambraces', group: 'gear', source: 'weapon' },
	{ id: 'neck', name: 'Necklace', group: 'accessory', source: 'head' },
	{ id: 'ear1', name: 'Earring 1', group: 'accessory', source: 'shoulder' },
	{ id: 'ear2', name: 'Earring 2', group: 'accessory', source: 'upper_body' },
	{ id: 'finger1', name: 'Ring 1', group: 'accessory', source: 'lower_body' },
	{ id: 'finger2', name: 'Ring 2', group: 'accessory', source: 'hand' },
	{ id: 'bracelet', name: 'Bracelet', group: 'accessory', source: 'weapon' },
	{ id: 'sigil', name: 'Sigil', group: 'accessory', source: 'weapon' },
	{ id: 'halidom', name: 'Halidom', group: 'accessory', source: 'weapon' }
];

// --- Accessories → Magick Infusion Scrolls ------------------------------------------------------

export type ScrollResult =
	/** Grade 1 is the best. Holds for quality 67+; below that the accessory becomes Luminous Gem Shards. */
	| { kind: 'scroll'; grade: number }
	| { kind: 'shards' }
	| { kind: 'unclear' };

export type AccessoryRole = 'dps' | 'support';
/** Effects that count: two main lines per slot, and what the third may be. */
const VALID: Record<AccessoryRole, Record<AccessoryFamily, { main: readonly [string, string]; third: readonly string[] }>> = {
	dps: {
		neck: { main: ['add_dmg', 'outgoing_dmg'], third: ['atk_flat', 'weapon_flat'] },
		ear: { main: ['atk_pct', 'weapon_pct'], third: ['atk_flat', 'weapon_flat'] },
		finger: { main: ['crit_rate', 'crit_dmg'], third: ['atk_flat', 'weapon_flat'] }
	},
	support: {
		neck: { main: ['s_brand', 's_identity'], third: ['weapon_flat', 'max_hp'] },
		ear: { main: ['weapon_pct', 'weapon_flat'], third: ['max_hp', 's_shield', 's_heal'] },
		finger: { main: ['s_ally_atk', 's_ally_dmg'], third: ['weapon_flat', 'max_hp'] }
	}
};

/** A line's roll; `tier` null when bible's data doesn't tell. */
export interface RolledLine { key: string; tier: Tier | null }

/** The scroll for a T4 accessory of quality 67+, by its lines for one role. */
export function scrollFor(role: AccessoryRole, family: AccessoryFamily, grade: 'relic' | 'ancient', lines: readonly RolledLine[]): ScrollResult {
	const { main, third } = VALID[role][family];
	const [a, b] = main.map((key) => lines.find((l) => l.key === key));
	// The rules grade pairs of main lines only; what one of them alone becomes isn't stated.
	if (!a && !b) return { kind: 'shards' };
	if (!a || !b || !a.tier || !b.tier) return { kind: 'unclear' };
	const highs = [a, b].filter((l) => l.tier === 'high').length;
	if (grade === 'relic') return role === 'support' && family !== 'ear' && highs === 2 ? { kind: 'scroll', grade: 5 } : { kind: 'shards' };
	const extra = highs === 2 ? lines.find((l) => third.includes(l.key)) : undefined;
	const supportEar = role === 'support' && family === 'ear';
	if (highs === 2) {
		if (extra?.tier === 'high') return { kind: 'scroll', grade: supportEar ? (extra.key === 'max_hp' ? 2 : 3) : 1 };
		if (extra?.tier === 'mid') return { kind: 'scroll', grade: supportEar ? 4 : 2 };
		return { kind: 'scroll', grade: supportEar ? 5 : 3 };
	}
	if (supportEar || highs === 0) return { kind: 'scroll', grade: 6 };
	const other = a.tier === 'high' ? b.tier : a.tier;
	return { kind: 'scroll', grade: other === 'mid' ? 4 : 5 };
}

const LINES = [...ACCESSORY_LINES, ...SUPPORT_ACCESSORY_LINES];
/** [game] Max HP line at mid; more is a high roll, less a low one. */
const MAX_HP_MID = 3250;

function readLine(l: Loadout, slot: AccessorySlot, stat: ItemStat): RolledLine {
	if (stat.type === 2 && stat.index === 27) return { key: 'max_hp', tier: stat.value > MAX_HP_MID ? 'high' : stat.value === MAX_HP_MID ? 'mid' : 'low' };
	const line = LINES.find((x) => x.slots.includes(familyOf(slot)) && x.match(stat));
	if (!line) return { key: 'other', tier: null };
	// Combat effects carry no value in the item; the loadout's battle point does, for its own role.
	const part = line.combatEffect ? l.battlePoint.parts.find((p) => p.type === PartType.AccessoryCombatEffect && p.slot === slot) : undefined;
	const value = line.combatEffect ? (part ? partHigh(part) : null) : stat.value;
	return { key: line.key, tier: value === null ? null : (TIERS.find((t) => Math.abs(line.values[t] - value) < 0.5) ?? null) };
}

export interface Part2Scroll {
	slot: AccessorySlot;
	name: string;
	/** The lines that decided it, as the simulator names them. */
	lines: { name: string; tier: Tier | null }[];
	role: AccessoryRole;
	result: ScrollResult;
}

const lineName = (key: string) => (key === 'max_hp' ? 'Max HP' : (lineOf(key)?.name ?? 'Other'));

function convertAccessory(l: Loadout, slot: AccessorySlot): Part2Scroll | null {
	const item = l.items?.find((i) => i.slot === slot);
	if (!item) return null;
	const family = familyOf(slot);
	const lines = (item.data.stats ?? []).filter((s) => !s.base).map((s) => readLine(l, slot, s));
	const itemGrade = itemLook(item.id).grade;
	const grade = itemGrade === 6 ? 'ancient' : itemGrade === 5 ? 'relic' : null;
	const own: AccessoryRole = l.battlePoint.isSupport ? 'support' : 'dps';
	// Accessories are graded by their effects, not by who wears them: the better role counts.
	const order: AccessoryRole[] = own === 'dps' ? ['dps', 'support'] : ['support', 'dps'];
	const rank = (r: ScrollResult) => (r.kind === 'scroll' ? r.grade : r.kind === 'unclear' ? 7 : 8);
	const best = order
		.map((role) => ({ role, result: grade && item.data.type === 'tier4_accessory' ? scrollFor(role, family, grade, lines) : ({ kind: 'unclear' } as ScrollResult) }))
		.reduce((a, b) => (rank(b.result) < rank(a.result) ? b : a));
	return { slot, name: SLOT_SOURCES.find((s) => s.id === slot)!.name, lines: lines.map((x) => ({ name: lineName(x.key), tier: x.tier })), ...best };
}

// --- Ability stone → engraving slots ------------------------------------------------------------

const DPS_ENGRAVINGS = new Set([1255, 1288, 1249, 1238, 1254, 1168, 1253, 1245, 1300, 1121, 1298, 1299, 1111, 1107, 1110, 1141, 1118, 1247, 1303, 1295, 1296, 1297]);
const SUPPORT_ENGRAVINGS = new Set([1255, 1134, 1142, 1251, 1236, 1140, 1301, 1109, 1240, 1167, 1241]);

/** Every stone result the rules list, best first: levels of its two engravings → slots raised, and to which level. */
export const STONE_SLOTS: readonly { levels: readonly [number, number]; slots: number; level: number; extra?: boolean }[] = [
	{ levels: [4, 4], slots: 5, level: 7, extra: true },
	{ levels: [4, 3], slots: 5, level: 7 },
	{ levels: [3, 3], slots: 4, level: 7 },
	{ levels: [4, 2], slots: 3, level: 7 },
	{ levels: [4, 1], slots: 2, level: 7 },
	{ levels: [3, 2], slots: 2, level: 7 },
	{ levels: [3, 1], slots: 1, level: 5 },
	{ levels: [2, 2], slots: 1, level: 3 }
];

export interface Part2Stone {
	/** Engraving ids and their stone levels, higher first. */
	engravings: { id: number; level: number }[];
	/** Two engravings the role can use. */
	valid: boolean;
	/** Null: no slot is raised. */
	result: (typeof STONE_SLOTS)[number] | null;
}

function convertStone(l: Loadout): Part2Stone | null {
	const raw = l.items?.find((i) => i.slot === 'ability_stone')?.data.engravings;
	if (!Array.isArray(raw)) return null;
	const engravings = (raw as { id: number; nodes: number }[])
		// The third line is the reduction (800s), which doesn't count.
		.filter((e) => e.id < 800)
		.map((e) => ({ id: 1000 + e.id, level: STONE_LEVEL_NODES.findLastIndex((nodes) => e.nodes >= nodes) }))
		.sort((a, b) => b.level - a.level);
	const both = (set: Set<number>) => engravings.length === 2 && engravings.every((e) => set.has(e.id));
	const valid = both(DPS_ENGRAVINGS) || (l.battlePoint.isSupport && both(SUPPORT_ENGRAVINGS));
	const result = valid ? STONE_SLOTS.find((s) => s.levels[0] === engravings[0].level && s.levels[1] === engravings[1].level) : undefined;
	return { engravings, valid, result: result ?? null };
}

// --- Gems, karma --------------------------------------------------------------------------------

export interface Part2Gems {
	/** New T4 Brilliant gems by level, highest first. */
	brilliant: { level: number; count: number }[];
	/** T3 gems too low to be replaced. */
	removed: number;
}

export function convertGems(gems: readonly Pick<GemPart, 'tier' | 'level'>[]): Part2Gems {
	const levels = gems.map((g) => (g.tier === 'T3' ? g.level - 2 : g.level));
	const kept = levels.filter((lv) => lv > 0);
	return {
		brilliant: [...new Set(kept)].sort((a, b) => b - a).map((level) => ({ level, count: kept.filter((x) => x === level).length })),
		removed: levels.length - kept.length
	};
}

/** Karma levels from here up give Upgrade Material Exchange Tokens. */
const KARMA_TOKENS_FROM = 22;

// --- All of it ----------------------------------------------------------------------------------

export interface Part2Engraving {
	id: number;
	name: string;
	/** Relic level, 0–4 (5 books each); legendary books no longer count. */
	books: number;
	/** Slot upgrade level, 0–7. Slots belong to the position, so this is only one way to fill them. */
	slot: number;
}

export interface Part2Loadout {
	slots: Part2Slot[];
	/** Average of the 16 slots; null while any is unknown. */
	itemLevel: number | null;
	engravings: Part2Engraving[];
	scrolls: Part2Scroll[];
	/** The equipped bracelet becomes a Sigil scroll (its grade, 1–21, has no published table); false without rolled effects. */
	sigilScroll: boolean | null;
	stone: Part2Stone | null;
	gems: Part2Gems;
	/** Karma trees that give exchange tokens. */
	karma: { tree: 'Evolution' | 'Enlightenment' | 'Leap'; level: number; tokens: boolean }[];
}

export function convertLoadout(l: Loadout): Part2Loadout {
	const state = initSimState(l);
	const sidereal = state.sidereal ? convertSidereal(state.sidereal) : null;
	const from = (slot: HoningSlot) => (slot === 'weapon' && state.sidereal ? siderealItemLevel(state.sidereal) : state.gear[slot] ? gearItemLevel(state.gear[slot]) : null);
	const slots = SLOT_SOURCES.map((s): Part2Slot => {
		const sourceItemLevel = from(s.source);
		const base = { ...s, sourceItemLevel };
		if (s.id === 'weapon' && sidereal) return { ...base, piece: sidereal.piece, honing: sidereal.honing, elgic: sidereal.elgic };
		const level = s.source === 'weapon' && sidereal ? sidereal.from : sourceItemLevel;
		const piece = level === null ? null : convertItemLevel(level);
		if (s.group === 'accessory') return { ...base, piece };
		// The belt starts from scratch; Vambraces keep their own honing, not the weapon's.
		const honing = s.id === 'belt' ? 0 : s.id === 'vambraces' ? vambracesHoning(l, state.bracer?.honing) : (state.gear[s.source]?.honing ?? null);
		return { ...base, piece, honing };
	});
	const stone = convertStone(l);
	const order = (l.engravings ?? []).map((e) => e.id);
	const engravings = engravingStates(l)
		.toSorted((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
		.map((e, i): Part2Engraving => ({ id: e.id, name: e.name, books: Math.max(0, e.col), slot: stone?.result && i < stone.result.slots ? stone.result.level : 0 }));
	const rolled = l.items?.find((i) => i.slot === 'bracelet')?.data.stats?.some((s) => (s as { fixed?: boolean }).fixed === false);
	return {
		slots,
		itemLevel: slots.every((s) => s.piece) ? slots.reduce((sum, s) => sum + s.piece!.itemLevel, 0) / slots.length : null,
		engravings,
		scrolls: ACCESSORY_SLOTS.flatMap((slot) => convertAccessory(l, slot) ?? []),
		sigilScroll: l.items?.some((i) => i.slot === 'bracelet') ? !!rolled : null,
		stone,
		// Not state.gems: those don't carry the tier.
		gems: convertGems(gemParts(l)),
		karma: ([['Evolution', state.karma.evolution], ['Enlightenment', state.karma.enlightenment], ['Leap', state.karma.leap]] as const)
			.flatMap(([tree, level]) => (level === null ? [] : [{ tree, level, tokens: level >= KARMA_TOKENS_FROM }]))
	};
}

/** Null when Vambraces are equipped but unreadable; 0 without any. */
function vambracesHoning(l: Loadout, read: number | undefined): number | null {
	if (read !== undefined) return read;
	return l.items?.some((i) => i.slot === 'bracer' || i.slot === 'vambrace') ? null : 0;
}

export interface HoneFirst {
	source: HoningSlot;
	/** Honing level after the step. */
	honing: number;
	now: Part2Piece;
	next: Part2Piece;
	/** Slots this piece sets, and what one step adds to the average item level. */
	slots: number;
	gain: number;
}

const MAX_HONING = 25;

/** The loadout with one piece honed a level further. */
export const withHoning = (l: Loadout, slot: HoningSlot, honing: number): Loadout => ({
	...l,
	items: l.items?.map((i) => (i.slot === slot ? { ...i, data: { ...i.data, honing } } : i))
});

/** One more honing level per piece before the update: what its slots become, biggest item level gain first. */
export function honeFirst(l: Loadout): HoneFirst[] {
	const { gear, sidereal } = initSimState(l);
	return [...new Set(SLOT_SOURCES.map((s) => s.source))]
		.flatMap((source): HoneFirst[] => {
			const g = gear[source];
			if (!g || g.honing >= MAX_HONING || (source === 'weapon' && sidereal)) return [];
			const [now, next] = [g, { ...g, honing: g.honing + 1 }].map((x) => convertItemLevel(gearItemLevel(x)));
			if (!now || !next || next.itemLevel <= now.itemLevel) return [];
			const slots = SLOT_SOURCES.filter((s) => s.source === source).length;
			return [{ source, honing: g.honing + 1, now, next, slots, gain: ((next.itemLevel - now.itemLevel) * slots) / SLOT_SOURCES.length }];
		})
		.sort((a, b) => b.gain - a.gain);
}
