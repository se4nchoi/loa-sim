// What can be changed before the conversion and after it, and by how much. Pure; the page holds the state.

import { initSimState, type SimCore } from '../upgrade-planner/simulate';
import type { Loadout } from '../upgrade-planner/types';
import { engravingName } from '../upgrade-planner/upgrades';
import { convertLoadout, convertSlots, readCurrent, slotLevel, STONE_SLOTS, type CurrentGear, type Part2Engraving, type Part2Loadout, type Part2Slot, type Part2SlotId } from './convert';
import type { RefineLine } from './refine';
import type { Infusion, InfusionSlot } from './scrolls';

export const MAX_HONING = 25;
export const MAX_ADVANCED = 40;
export const MAX_BOOKS = 4;
export const GEM_SLOTS = 11;
/** 11 and 12 are Radiant. */
export const MAX_GEM = 12;
export const MAX_REFINE = 5;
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
export const canRefine = (s: Part2Slot) => s.piece?.tier === 4 && (s.piece.grade !== 'sidereal' || s.elgic === 4);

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
			slot: Math.min(MAX_ENGRAVING_SLOT, slotLevel(STONE_SLOTS[build.stone], slot) + (engravingSlots[slot] ?? 0))
		};
	});
}
/** `gems`: the 11 levels the roster's gems fill. */
export const grownGems = (build: Part2Build, gems: readonly number[]) =>
	Array.from({ length: GEM_SLOTS }, (_, i) => Math.min(MAX_GEM, (gems[i] ?? 0) + (build.growth.gems[i] ?? 0)));

/** Average of the 16 slots; null while any is unknown. */
export const averageItemLevel = (slots: Part2Loadout['slots']): number | null =>
	slots.every((s) => s.piece) ? slots.reduce((sum, s) => sum + s.piece!.itemLevel, 0) / slots.length : null;

/** Edits kept in this browser; dropped when the character converts differently (gear or rules changed). */
const storageKey = (character: string) => `loa-sim:part2:${character}`;
export function loadBuild(character: string, base: Part2Build): Part2Build | null {
	try {
		const saved = JSON.parse(localStorage.getItem(storageKey(character)) ?? 'null');
		const converted = (b: Part2Build) => JSON.stringify({ ...b, growth: null });
		// Edits saved before a kind of upgrade was added lack its field.
		return saved && converted(saved.base) === converted(base) ? { ...saved.build, growth: { ...noGrowth(), ...saved.build.growth } } : null;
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
