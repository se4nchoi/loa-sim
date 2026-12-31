// Part 1 loadout (lostark.bible) → the part 2 loadout it is replaced with, by the published replacement rules.
//
// Rules: playlostark.com "Lost Ark Part 2: Changes to Gear, Growth, and Other Systems" (2026-12-04), and the KR notice
// it translates (lostark.game.onstove.com/News/Notice/Views/13608), checked against the release tables of 2026-12-23 (.../Views/13623). Where they differ the KR table wins: the Western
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
	ACCESSORY_SLOTS, familyOf, gearItemLevel, initSimState, lineOf, type AccessorySlot, type GemPart, type SimState
} from '../upgrade-planner/simulate';
import { STONE_LEVEL_NODES } from '../upgrade-planner/stones';
import { engravingStates } from '../upgrade-planner/upgrades';
import { ACCESSORY_LINES, TIERS, type AccessoryFamily, type Tier } from '../upgrade-planner/tables';
import { SUPPORT_ACCESSORY_LINES } from '../upgrade-planner/support';
import type { ItemStat, Loadout } from '../upgrade-planner/types';
import { averageItemLevel } from './sim';

export type Part2Grade = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'relic' | 'ancient' | 'sidereal';

/** What a piece of gear is replaced with. */
export interface Part2Piece {
	tier: number;
	grade: Part2Grade;
	refine: number;
	itemLevel: number;
}

/** The part 1 gear that is converted; editable on the page. */
export interface CurrentGear extends Pick<SimState, 'gear' | 'sidereal'> {
	/** Honing; 0 without Vambraces, null when bible's data doesn't tell. */
	vambraces: number | null;
	accessories: Partial<Record<AccessorySlot, CurrentAccessory>>;
	bracelet: BraceletStat[] | null;
}
export interface CurrentAccessory {
	/** Null when the rules don't cover it. */
	grade: 'relic' | 'ancient' | null;
	lines: RolledLine[];
}
/** `fixed` is false on the imbued effects. */
export type BraceletStat = ItemStat & { fixed?: boolean };

export function readCurrent(l: Loadout): CurrentGear {
	const { gear, sidereal, bracer } = initSimState(l);
	const bracelet = l.items?.find((i) => i.slot === 'bracelet');
	return {
		gear,
		sidereal,
		vambraces: vambracesHoning(l, bracer?.honing),
		accessories: Object.fromEntries(ACCESSORY_SLOTS.flatMap((slot) => {
			const read = readAccessory(l, slot);
			return read ? [[slot, read]] : [];
		})),
		bracelet: bracelet ? (bracelet.data.stats ?? []) : null
	};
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
	piece: Part2Piece | null;
	/** Slot honing level; undefined for artifacts and accessories, which have none, null when it isn't known. */
	honing?: number | null;
	/** New Elgic Infusion level, on a Sidereal weapon. */
	elgic?: number | null;
	/** % added to a special Ancient item's base stats. */
	special?: number;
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
	/** Grade 1 is the best. Holds for quality 67+; below that the accessory becomes silver. */
	| { kind: 'scroll'; grade: number }
	| { kind: 'silver' }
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
	// Every grade the rules list is a pair of main lines, so one alone has none. They don't spell that case out;
	// loadex.pages.dev/transfer reads it as silver too (2026-12-30).
	if (!a || !b) return { kind: 'silver' };
	if (!a.tier || !b.tier) return { kind: 'unclear' };
	const highs = [a, b].filter((l) => l.tier === 'high').length;
	if (grade === 'relic') return role === 'support' && family !== 'ear' && highs === 2 ? { kind: 'scroll', grade: 5 } : { kind: 'silver' };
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
	/** The accessory's lines, as the simulator names them; `counts` for the ones that decided the grade, as a `main` or a third effect. */
	lines: { name: string; tier: Tier | null; counts: boolean; main: boolean }[];
	role: AccessoryRole;
	result: ScrollResult;
}

/** Lines an accessory can have that some rule looks at, and which role they are a main line for. */
export function lineChoices(family: AccessoryFamily): { key: string; name: string; main: AccessoryRole | null }[] {
	const keys = (['dps', 'support'] as const).flatMap((role) => [...VALID[role][family].main, ...VALID[role][family].third]);
	const extra = LINES.filter((x) => x.slots.includes(family)).map((x) => x.key);
	return [...new Set([...keys, ...extra])].map((key) => ({
		key,
		name: lineName(key),
		main: VALID.dps[family].main.includes(key) ? 'dps' : VALID.support[family].main.includes(key) ? 'support' : null
	}));
}
/** The lines that give a role's best scroll. */
export const bestLines = (family: AccessoryFamily, role: AccessoryRole): RolledLine[] =>
	[...VALID[role][family].main, role === 'support' ? 'max_hp' : VALID[role][family].third[0]].map((key) => ({ key, tier: 'high' }));

export const lineName = (key: string) => (key === 'max_hp' ? 'Max HP' : (lineOf(key)?.name ?? 'Other'));

function readAccessory(l: Loadout, slot: AccessorySlot): CurrentAccessory | null {
	const item = l.items?.find((i) => i.slot === slot);
	if (!item) return null;
	const grade = item.data.type === 'tier4_accessory' ? itemLook(item.id).grade : undefined;
	return {
		grade: grade === 6 ? 'ancient' : grade === 5 ? 'relic' : null,
		lines: (item.data.stats ?? []).filter((s) => !s.base).map((s) => readLine(l, slot, s))
	};
}

export function convertAccessory(slot: AccessorySlot, { grade, lines }: CurrentAccessory, own: AccessoryRole): Part2Scroll {
	const family = familyOf(slot);
	// Accessories are graded by their effects, not by who wears them: the better role counts.
	const order: AccessoryRole[] = own === 'dps' ? ['dps', 'support'] : ['support', 'dps'];
	const rank = (r: ScrollResult) => (r.kind === 'scroll' ? r.grade : r.kind === 'unclear' ? 7 : 8);
	const best = order
		.map((role) => ({ role, result: grade ? scrollFor(role, family, grade, lines) : ({ kind: 'unclear' } as ScrollResult) }))
		.reduce((a, b) => (rank(b.result) < rank(a.result) ? b : a));
	const { main, third } = VALID[best.role][family];
	const mains = lines.filter((x) => main.includes(x.key));
	// The third effect is only looked at when both main ones are high.
	const useThird = grade === 'ancient' && mains.length === 2 && mains.every((x) => x.tier === 'high');
	const counts = (x: RolledLine) => main.includes(x.key) || (useThird && third.includes(x.key) && (x.tier === 'high' || x.tier === 'mid'));
	return { slot, name: SLOT_SOURCES.find((s) => s.id === slot)!.name, lines: lines.map((x) => ({ name: lineName(x.key), tier: x.tier, counts: counts(x), main: main.includes(x.key) })), ...best };
}

// --- Ability stone → engraving slots ------------------------------------------------------------

const DPS_ENGRAVINGS = new Set([1255, 1288, 1249, 1238, 1254, 1168, 1253, 1245, 1300, 1121, 1298, 1299, 1111, 1107, 1110, 1141, 1118, 1247, 1303, 1295, 1296, 1297]);
export const SUPPORT_ENGRAVINGS = new Set([1255, 1134, 1142, 1251, 1236, 1140, 1301, 1109, 1240, 1167, 1241]);

/** Every stone result the rules list, best first: levels of its two engravings → slots raised, and to which level. */
export const STONE_SLOTS: readonly { levels: readonly [number, number]; slots: number; level: number; extra?: boolean }[] = [
	{ levels: [4, 4], slots: 5, level: 7, extra: true },
	{ levels: [4, 3], slots: 5, level: 7 },
	{ levels: [3, 3], slots: 4, level: 7 },
	{ levels: [4, 2], slots: 3, level: 7 },
	{ levels: [4, 1], slots: 2, level: 7 },
	{ levels: [3, 2], slots: 2, level: 7 },
	{ levels: [3, 1], slots: 1, level: 5 },
	{ levels: [2, 2], slots: 1, level: 3 },
	// Only in the release notes.
	{ levels: [4, 0], slots: 1, level: 3 }
];

/** The level of the slot at `index`: raised slots are the top ones, whatever the stone's engravings were (182 KR characters). */
export const slotLevel = (result: (typeof STONE_SLOTS)[number] | null | undefined, index: number) => (result && index < result.slots ? result.level : 0);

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
	const valid = both(DPS_ENGRAVINGS) || ((l.battlePoint.isSupport || !!l.forced) && both(SUPPORT_ENGRAVINGS));
	const result = valid ? STONE_SLOTS.find((s) => s.levels[0] === engravings[0].level && s.levels[1] === engravings[1].level) : undefined;
	return { engravings, valid, result: result ?? null };
}

// --- Gems ---------------------------------------------------------------------------------------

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

// --- All of it ----------------------------------------------------------------------------------

export interface Part2Engraving {
	id: number;
	name: string;
	/** Relic level, 0–4 (5 books each); legendary books no longer count. */
	books: number;
	/** Slot upgrade level, 0–7. */
	slot: number;
}

export interface Part2Loadout {
	slots: Part2Slot[];
	/** Average of the 16 slots; null while any is unknown. */
	itemLevel: number | null;
	engravings: Part2Engraving[];
	scrolls: Part2Scroll[];
	stone: Part2Stone | null;
}

/** Slot honing from T4 Aegir gear: what Serca gear has at the new item level. The notice only says growth is fitted to
 *  part 2; of 871 pieces at 1680–1770 on 181 KR characters (2026-12-29) none had an Aegir level (+19 or more at 1725),
 *  and Serca's was the most common. Levels between two steps go up with the item level (assumed). */
const AEGIR_HONING_FROM = 1675;
const aegirHoning = (piece: Part2Piece | null) => (piece ? Math.max(0, (piece.itemLevel - AEGIR_HONING_FROM) / 5) : null);

/** The 16 slots the current gear turns into. */
export function convertSlots(current: Pick<CurrentGear, 'gear' | 'sidereal' | 'vambraces'>): Part2Slot[] {
	const { gear } = current;
	const sidereal = current.sidereal ? convertSidereal(current.sidereal) : null;
	return SLOT_SOURCES.map((s): Part2Slot => {
		const g = gear[s.source];
		if (s.id === 'weapon' && sidereal) return { ...s, piece: sidereal.piece, honing: sidereal.honing, elgic: sidereal.elgic };
		const level = s.source === 'weapon' && sidereal ? sidereal.from : g ? gearItemLevel(g) : null;
		const piece = level === null ? null : convertItemLevel(level);
		if (s.group === 'accessory') return { ...s, piece };
		// The belt starts from scratch; Vambraces keep their own honing, not the weapon's.
		const honing = s.id === 'belt' ? 0 : s.id === 'vambraces' ? current.vambraces : g?.set === 'aegir' ? aegirHoning(piece) : (g?.honing ?? null);
		return { ...s, piece, honing };
	});
}

export const roleOf = (l: Loadout): AccessoryRole => (l.battlePoint.isSupport ? 'support' : 'dps');
/** Only a bracelet with imbued effects becomes a Sigil scroll. */
export const isImbued = (stats: readonly BraceletStat[]) => stats.some((s) => s.fixed === false);

export function convertLoadout(l: Loadout): Part2Loadout {
	const current = readCurrent(l);
	const slots = convertSlots(current);
	const stone = convertStone(l);
	const order = (l.engravings ?? []).map((e) => e.id);
	const engravings = engravingStates(l)
		.toSorted((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
		.map((e, i): Part2Engraving => ({ id: e.id, name: e.name, books: Math.max(0, e.col), slot: slotLevel(stone?.result, i) }));
	return {
		slots,
		itemLevel: averageItemLevel(slots),
		engravings,
		scrolls: ACCESSORY_SLOTS.flatMap((slot) => { const a = current.accessories[slot]; return a ? [convertAccessory(slot, a, roleOf(l))] : []; }),
		stone
	};
}

/** Null when Vambraces are equipped but unreadable; 0 without any. */
function vambracesHoning(l: Loadout, read: number | undefined): number | null {
	if (read !== undefined) return read;
	return l.items?.some((i) => i.slot === 'bracer' || i.slot === 'vambrace') ? null : 0;
}
