// What can be changed before the conversion and after it, and by how much. Pure; the page holds the state.

import { initSimState, type SimCore } from '../upgrade-planner/simulate';
import type { Loadout } from '../upgrade-planner/types';
import { engravingName } from '../upgrade-planner/upgrades';
import { convertLoadout, convertSlots, readCurrent, slotLevel, STONE_SLOTS, type CurrentGear, type Part2Engraving, type Part2Loadout, type Part2Slot, type Part2SlotId } from './convert';
import { REFINE_ROLLS, type RefineEffect, type RefineLine } from './refine';
import { INFUSION_LINES, MAX_PHASE, type Infusion, type InfusionEffect, type InfusionSlot } from './scrolls';

export const MAX_HONING = 25;
export const MAX_ADVANCED = 40;
export const MAX_BOOKS = 4;
export const GEM_SLOTS = 11;
/** The game's gem window: 4, 3 and 4 in a row. */
export const GEM_ROWS = [[0, 4], [4, 7], [7, 11]] as const;
/** 11 and 12 are Radiant. */
export const MAX_GEM = 12;
export const MAX_REFINE = 5;
/** A Sidereal weapon's last Elgic tier. */
export const MAX_ELGIC = 4;
export const MAX_ENGRAVING_SLOT = 7;
/** Every refine level, up to the last (all gear of 182 KR characters). */
const REFINE_ITEM_LEVEL = 5;

/** Grades an item can be replaced with, lowest first, and their item level at refine 0. There is no upgrade from one grade to
 *  the next: the new item starts unrefined, while honing and infusion stay on the slot (KR notice 13623). */
export const NEW_ITEM_LEVEL = { relic: 1775, ancient: 1800 } as const;
export type NewGrade = keyof typeof NEW_ITEM_LEVEL;
export const NEW_GRADES = Object.keys(NEW_ITEM_LEVEL) as NewGrade[];
/** The grades above this item's. */
export const newGrades = (s: Part2Slot): NewGrade[] =>
	!s.piece || s.piece.grade === 'sidereal' || s.piece.grade === 'ancient' ? [] : s.piece.grade === 'relic' ? ['ancient'] : NEW_GRADES;

/** Base stat bonuses a special Ancient item can have, in % (KR items and lopec.kr's simulator, 2026-12-29). A Sidereal weapon can't
 *  have one. Refining a normal item with a special one passes the bonus on (KR notice 13623). */
export const SPECIAL_BONUSES = [3, 6, 10] as const;

/** What is upgraded after the update: levels on top of what the conversion gives. */
export interface Growth {
	/** Slots whose converted item is replaced; `refine` then counts from the new item's 0. */
	grade: Partial<Record<Part2SlotId, NewGrade>>;
	refine: Partial<Record<Part2SlotId, number>>;
	honing: Partial<Record<Part2SlotId, number>>;
	/** By line; a missing one is what the conversion gives (refine.ts). */
	refineLines: Partial<Record<Part2SlotId, (RefineLine | null)[]>>;
	/** Slots infused by hand, instead of what their scroll gives. */
	infusion: Partial<Record<InfusionSlot, Infusion>>;
	/** Special Ancient items' bonus in %; ignored on other grades. */
	special: Partial<Record<Part2SlotId, number>>;
	/** Which of the character's engravings (index in `engravings`) sits in each slot; empty for the order they came in. */
	engravingOrder: number[];
	/** Engravings changed to another one: index → engraving id. */
	engravingAs: Record<number, number>;
	/** Relic levels by engraving (index); below 0 only on a changed one, whose own books aren't known. */
	books: Record<number, number>;
	/** Slot levels by engraving slot; they stay when engravings swap. */
	/** Against the level the stone gives; below zero for a slot set lower. */
	engravingSlots: Record<number, number>;
	/** By gem slot. */
	gems: Record<number, number>;
}
export const noGrowth = (): Growth => ({ grade: {}, refine: {}, honing: {}, refineLines: {}, infusion: {}, special: {}, engravingOrder: [], engravingAs: {}, books: {}, engravingSlots: {}, gems: {} });

/** The current gear, stone, engraving books and Ark Grid. */
export interface Part2Build extends CurrentGear {
	/** Index in STONE_SLOTS; -1 raises no slot. */
	stone: number;
	engravings: Omit<Part2Engraving, 'slot'>[];
	/** Carries over; edited with the simulator's own card. */
	arkGrid: SimCore[];
	growth: Growth;
}

/** A copy, so edits don't reach the loadout. */
export function initBuild(l: Loadout): Part2Build {
	const { stone, engravings } = convertLoadout(l);
	return structuredClone({
		...readCurrent(l),
		stone: stone?.result ? STONE_SLOTS.indexOf(stone.result) : -1,
		engravings: engravings.map(({ id, name, books }) => ({ id, name, books })),
		arkGrid: initSimState(l).arkGrid,
		growth: noGrowth()
	});
}

/** Tier 4 gear; a Sidereal weapon only from Elgic 4, the tiers before turn into the next one instead. */
export const canRefine = (s: Part2Slot) => s.piece?.tier === 4 && (s.piece.grade !== 'sidereal' || s.elgic === MAX_ELGIC);

/** The 16 slots with the items replaced, before any refining or honing. */
export function startSlots(build: Part2Build): Part2Slot[] {
	return convertSlots(build).map((s) => {
		const grade = build.growth.grade[s.id];
		return grade && newGrades(s).includes(grade) ? { ...s, piece: { tier: 4, grade, refine: 0, itemLevel: NEW_ITEM_LEVEL[grade] } } : s;
	});
}
/** The 16 slots with what was refined and honed since the conversion. */
export function grownSlots(build: Part2Build): Part2Slot[] {
	const { refine, honing } = build.growth;
	return startSlots(build).map((s) => {
		const grown = { ...s };
		if (canRefine(s) && refine[s.id]) {
			const level = Math.min(MAX_REFINE, s.piece!.refine + refine[s.id]!);
			grown.piece = { ...s.piece!, refine: level, itemLevel: s.piece!.itemLevel + (level - s.piece!.refine) * REFINE_ITEM_LEVEL };
		}
		if (typeof s.honing === 'number' && honing[s.id]) grown.honing = Math.min(MAX_HONING, s.honing + honing[s.id]!);
		const special = build.growth.special[s.id];
		if (special && grown.piece?.grade === 'ancient') grown.special = special;
		return grown;
	});
}
export interface GrownEngraving extends Part2Engraving {
	/** Its index in the character's engravings. */
	row: number;
	/** The lowest relic level it can be set to. */
	minBooks: number;
}
/** By slot: the engraving in it, its relic level and the slot's level. */
export function grownEngravings(build: Part2Build): GrownEngraving[] {
	const { engravingOrder: order, engravingAs, books, engravingSlots } = build.growth;
	return build.engravings.map((_, slot) => {
		const row = order.length === build.engravings.length ? order[slot] : slot;
		const own = build.engravings[row], id = engravingAs[row] ?? own.id;
		return {
			id, row, name: id === own.id ? own.name : engravingName(id),
			books: Math.min(MAX_BOOKS, Math.max(0, own.books + (books[row] ?? 0))),
			minBooks: id === own.id ? own.books : 0,
			slot: Math.max(0, Math.min(MAX_ENGRAVING_SLOT, slotLevel(STONE_SLOTS[build.stone], slot) + (engravingSlots[slot] ?? 0)))
		};
	});
}
/** `gems`: the 11 levels the roster's gems fill. */
export const grownGems = (build: Part2Build, gems: readonly number[]) =>
	Array.from({ length: GEM_SLOTS }, (_, i) => Math.min(MAX_GEM, (gems[i] ?? 0) + (build.growth.gems[i] ?? 0)));

/** Average of the 16 slots; null while any is unknown. */
export const averageItemLevel = (slots: Part2Loadout['slots']): number | null =>
	slots.every((s) => s.piece) ? slots.reduce((sum, s) => sum + s.piece!.itemLevel, 0) / slots.length : null;

const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
/** An object's entries that pass; {} for anything else. */
const only = <T>(v: unknown, ok: (x: unknown) => boolean) => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter(([, x]) => ok(x))) as T;
const REFINE_EFFECTS: readonly RefineEffect[] = ['attack', 'weapon', 'stat', 'focus'];
const INFUSION_EFFECTS: readonly InfusionEffect[] = ['power', 'damage', 'attack', 'stat'];
const INFUSION_ROLL_COUNT = 5;
const isLine = (effects: readonly string[], rolls: number) => (v: unknown) => {
	const line = v as { effect?: string; roll?: number } | null;
	return line === null || (typeof line === 'object' && effects.includes(line.effect ?? '') && isInt(line.roll, 0, rolls - 1));
};
/** Saved growth with only values the page can make, so a damaged or older save can't break it. */
export function cleanGrowth(v: unknown, engravings: number): Growth {
	const g = (v && typeof v === 'object' ? v : {}) as Record<keyof Growth, unknown>;
	const order = Array.isArray(g.engravingOrder) ? (g.engravingOrder as number[]) : [];
	return {
		grade: only(g.grade, (x) => NEW_GRADES.includes(x as NewGrade)),
		refine: only(g.refine, (x) => isInt(x, 1, MAX_REFINE)),
		honing: only(g.honing, (x) => isInt(x, 1, MAX_HONING)),
		refineLines: only(g.refineLines, (x) => Array.isArray(x) && x.length <= MAX_REFINE && x.every(isLine(REFINE_EFFECTS, REFINE_ROLLS.length))),
		infusion: only(g.infusion, (x) => {
			const i = x as Infusion | null;
			return isInt(i?.phase, 1, MAX_PHASE) && Array.isArray(i?.lines) && i.lines.length <= INFUSION_LINES && i.lines.every(isLine(INFUSION_EFFECTS, INFUSION_ROLL_COUNT));
		}),
		special: only(g.special, (x) => SPECIAL_BONUSES.includes(x as 3)),
		engravingOrder: order.length === engravings && order.toSorted((a, b) => a - b).every((x, i) => x === i) ? order : [],
		engravingAs: only(g.engravingAs, (x) => isInt(x, 1000, 1999)),
		books: only(g.books, (x) => isInt(x, -MAX_BOOKS, MAX_BOOKS)),
		engravingSlots: only(g.engravingSlots, (x) => isInt(x, -MAX_ENGRAVING_SLOT, MAX_ENGRAVING_SLOT)),
		gems: only(g.gems, (x) => isInt(x, 1, MAX_GEM))
	};
}

/** A plan moved onto the character's newer gear: it keeps aiming for the same levels, so what was done since leaves it.
 *  Changes to the current gear give way to the real gear. */
export function rebase(planned: Part2Build, wasBase: Part2Build, base: Part2Build): Part2Build {
	const old = planned.growth, next: Part2Build = { ...structuredClone(base), growth: { ...noGrowth(), refineLines: old.refineLines, infusion: old.infusion, special: old.special, gems: old.gems } };
	const { growth } = next, above = (to: number, from: number) => Math.max(0, to - from);

	const goal = grownSlots(planned);
	for (const s of convertSlots(base)) {
		const grade = old.grade[s.id];
		if (grade && newGrades(s).includes(grade)) growth.grade[s.id] = grade;
	}
	startSlots(next).forEach((s, i) => {
		const to = goal[i];
		// By item level, as a better item starts over at refine 0.
		const refine = canRefine(s) && old.refine[s.id] && to.piece ? Math.ceil(above(to.piece.itemLevel, s.piece!.itemLevel) / REFINE_ITEM_LEVEL) : 0;
		if (refine) growth.refine[s.id] = Math.min(refine, MAX_REFINE - s.piece!.refine);
		const honing = old.honing[s.id] && typeof s.honing === 'number' && typeof to.honing === 'number' ? above(to.honing, s.honing) : 0;
		if (honing) growth.honing[s.id] = honing;
	});

	const goalSlots = grownEngravings(planned);
	base.engravings.forEach((_, slot) => {
		const by = goalSlots[slot] && old.engravingSlots[slot] ? goalSlots[slot].slot - slotLevel(STONE_SLOTS[base.stone], slot) : 0;
		// A raised slot stays a goal; one set lower stays lower.
		if (by && by > 0 === old.engravingSlots[slot] > 0) growth.engravingSlots[slot] = by;
	});
	// The rest goes by the engraving's place, so it only fits the same engravings.
	const ids = (b: Part2Build) => b.engravings.map((e) => e.id).join();
	if (ids(wasBase) === ids(base)) {
		growth.engravingOrder = old.engravingOrder;
		growth.engravingAs = old.engravingAs;
		for (const e of goalSlots) {
			const books = old.books[e.row], own = base.engravings[e.row].books;
			if (books && (e.row in old.engravingAs ? e.books !== own : e.books > own)) growth.books[e.row] = e.books - own;
		}
	}
	if (JSON.stringify(wasBase.arkGrid) === JSON.stringify(base.arkGrid)) next.arkGrid = structuredClone(planned.arkGrid);
	return next;
}

/** Edits kept in this browser; moved along when the character converts differently (gear or rules changed). */
const storageKey = (character: string) => `loa-sim:part2:${character}`;
export function loadBuild(character: string, base: Part2Build): Part2Build | null {
	try {
		const saved = JSON.parse(localStorage.getItem(storageKey(character)) ?? 'null');
		const converted = (b: Part2Build) => JSON.stringify({ ...b, growth: null });
		if (!saved?.build) return null;
		const read: Part2Build = { ...base, ...saved.build, growth: cleanGrowth(saved.build.growth, saved.build.engravings.length) };
		const build = converted(saved.base) === converted(base) ? read : rebase(read, saved.base, base);
		if (build.engravings.length !== base.engravings.length || !Array.isArray(build.arkGrid)) return null;
		// Throws on gear that can't be read, which drops the save.
		grownSlots(build);
		grownEngravings(build);
		return build;
	} catch {
		return null;
	}
}
export function saveBuild(character: string, base: Part2Build, build: Part2Build): void {
	try {
		localStorage.setItem(storageKey(character), JSON.stringify({ base, build }));
	} catch {
		// Storage blocked or full: the edits last until the page closes.
	}
}

/** Icon name and grade of a new gem: 1–10 Brilliant, 11–12 Radiant. */
export const gemLook = (level: number) => ({
	icon: level > 10 ? `Use_15_${227 + level}` : `Use_13_${45 + level}`,
	grade: level >= 10 ? 6 : level >= 8 ? 5 : level >= 5 ? 4 : level >= 3 ? 3 : 2,
	name: `Lv. ${level} ${level > 10 ? 'Radiant' : 'Brilliant'} Gem`
});
