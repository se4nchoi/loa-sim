// What can be changed before the conversion, and by how much. Pure; the page holds the state.

import { initSimState, type SimCore } from '../upgrade-planner/simulate';
import type { Loadout } from '../upgrade-planner/types';
import { convertLoadout, readCurrent, STONE_SLOTS, type CurrentGear, type Part2Engraving, type Part2Loadout } from './convert';

export const MAX_HONING = 25;
export const MAX_ADVANCED = 40;
export const MAX_BOOKS = 4;
export const GEM_SLOTS = 11;
/** 11 and 12 are Radiant. */
export const MAX_GEM = 12;

/** The current gear, stone, engraving books and Ark Grid. */
export interface Part2Build extends CurrentGear {
	/** Index in STONE_SLOTS; -1 raises no slot. */
	stone: number;
	engravings: Omit<Part2Engraving, 'slot'>[];
	/** Carries over; edited with the simulator's own card. */
	arkGrid: SimCore[];
}

/** A copy, so edits don't reach the loadout. */
export function initBuild(l: Loadout): Part2Build {
	const { stone, engravings } = convertLoadout(l);
	return structuredClone({
		...readCurrent(l),
		stone: stone?.result ? STONE_SLOTS.indexOf(stone.result) : -1,
		engravings: engravings.map(({ id, name, books }) => ({ id, name, books })),
		arkGrid: initSimState(l).arkGrid
	});
}

/** Average of the 16 slots; null while any is unknown. */
export const averageItemLevel = (slots: Part2Loadout['slots']): number | null =>
	slots.every((s) => s.piece) ? slots.reduce((sum, s) => sum + s.piece!.itemLevel, 0) / slots.length : null;

/** Edits kept for this browser session; dropped when the character converts differently (gear or rules changed). */
const storageKey = (character: string) => `loa-sim:part2:${character}`;
export function loadBuild(character: string, base: Part2Build): Part2Build | null {
	try {
		const saved = JSON.parse(sessionStorage.getItem(storageKey(character)) ?? 'null');
		return saved && JSON.stringify(saved.base) === JSON.stringify(base) ? saved.build : null;
	} catch {
		return null;
	}
}
export function saveBuild(character: string, base: Part2Build, build: Part2Build): void {
	try {
		sessionStorage.setItem(storageKey(character), JSON.stringify({ base, build }));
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
