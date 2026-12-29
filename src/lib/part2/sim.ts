// What can be changed on a converted loadout, and by how much. Pure; the page holds the state.

import type { Part2Grade, Part2Loadout, Part2Piece } from './convert';

/** T4 gear runs from Uncommon to Ancient, five refine levels of 5 item levels each. */
export const MIN_ITEM_LEVEL = 1675;
export const MAX_ITEM_LEVEL = 1825;
export const MAX_HONING = 25;
export const MAX_BOOKS = 4;
export const MAX_SLOT_LEVEL = 7;
export const GEM_SLOTS = 11;
/** The lowest gem level with a known CP value, and the highest (11 and 12 are Radiant). */
export const MIN_GEM = 7;
export const MAX_GEM = 12;

const GRADES: Part2Grade[] = ['uncommon', 'rare', 'epic', 'legendary', 'relic', 'ancient'];

/** T4 gear at an item level. A grade's Refine 5 equals the next grade's Refine 0 in level and stats; this names the latter. */
export function gearAt(itemLevel: number): Part2Piece {
	const level = Math.min(MAX_ITEM_LEVEL, Math.max(MIN_ITEM_LEVEL, MIN_ITEM_LEVEL + Math.round((itemLevel - MIN_ITEM_LEVEL) / 5) * 5));
	const steps = (level - MIN_ITEM_LEVEL) / 5;
	const grade = Math.min(GRADES.length - 1, Math.floor(steps / 5));
	return { tier: 4, grade: GRADES[grade], refine: steps - grade * 5, itemLevel: level };
}

export interface Part2Build extends Pick<Part2Loadout, 'slots' | 'engravings'> {
	/** Level per gem slot; 0 is empty. */
	gems: number[];
}

export function initBuild(out: Part2Loadout): Part2Build {
	const gems = out.gems.brilliant.flatMap((g) => Array<number>(g.count).fill(g.level)).slice(0, GEM_SLOTS);
	return {
		slots: out.slots.map((s) => ({ ...s })),
		engravings: out.engravings.map((e) => ({ ...e })),
		gems: [...gems, ...Array<number>(GEM_SLOTS - gems.length).fill(0)]
	};
}

/** Average of the 16 slots; null while any is unknown. */
export const averageItemLevel = (slots: Part2Loadout['slots']): number | null =>
	slots.every((s) => s.piece) ? slots.reduce((sum, s) => sum + s.piece!.itemLevel, 0) / slots.length : null;

/** A gem slot stepped from `current` towards `next`: levels without a CP value are skipped, down to empty. */
export const stepGem = (current: number, next: number) => (next > current ? Math.max(MIN_GEM, next) : next < MIN_GEM ? 0 : next);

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
