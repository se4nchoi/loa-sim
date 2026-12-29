// The tradeable gems a roster has after part 2: they go to a storage all its characters share, where one gem works on
// several at once. Only equipped gems are known; the player corrects the counts. Bound gems aren't counted.

import { ITEMS } from '../upgrade-planner/game-data';
import { gemParts, type GemPart } from '../upgrade-planner/simulate';
import type { Loadout } from '../upgrade-planner/types';
import { convertGems } from './convert';
import { GEM_SLOTS, MAX_GEM } from './sim';

/** Gems by level: index 1–12 (11 and 12 are Radiant), index 0 unused. */
export type GemCounts = number[];
export const noGems = (): GemCounts => Array<number>(MAX_GEM + 1).fill(0);

/** Bound gems have their own item ids; event gems aren't in the item table, and can't be traded either. */
const isBound = (g: Pick<GemPart, 'id' | 'regular'>) => g.id !== g.regular || !!ITEMS[g.id]?.[1].endsWith('(Bound)');

/** The tradeable gems a character has equipped, as they come out of the update. */
export function characterGems(l: Loadout): GemCounts {
	const out = noGems();
	for (const g of convertGems(gemParts(l).filter((x) => !isBound(x))).brilliant) out[g.level] += g.count;
	return out;
}

export const addGems = (lists: GemCounts[]): GemCounts => lists.reduce((sum, l) => sum.map((n, i) => n + l[i]), noGems());
export const countGems = (l: GemCounts) => l.reduce((a, b) => a + b, 0);

/** The highest gems, one per slot (0 is empty), which every character on the roster can use; and what stays over. */
export function bestGems(gems: GemCounts): { best: number[]; spare: GemCounts } {
	const best = gems.flatMap((n, level) => Array<number>(n).fill(level)).reverse().slice(0, GEM_SLOTS);
	const spare = [...gems];
	for (const level of best) spare[level]--;
	return { best: [...best, ...Array<number>(GEM_SLOTS - best.length).fill(0)], spare };
}

/** Radiant gems only come with part 2, so the roster can't have any yet. */
export const MAX_CURRENT_GEM = 10;

/** What the player changed: characters left out, and tradeable gems added or removed per level. */
export interface RosterGemEdits {
	off: string[];
	adjust: GemCounts;
}
export const noEdits = (): RosterGemEdits => ({ off: [], adjust: noGems() });

const storageKey = (region: string) => `loa-sim:part2-gems:${region.toLowerCase()}`;
export function loadGemEdits(region: string): RosterGemEdits {
	try {
		const saved = JSON.parse(localStorage.getItem(storageKey(region)) ?? 'null');
		if (Array.isArray(saved?.off) && Array.isArray(saved.adjust) && saved.adjust.length === MAX_GEM + 1 && saved.adjust.every(Number.isInteger)) return { off: saved.off.map(String), adjust: saved.adjust.map((n: number, level: number) => (level > MAX_CURRENT_GEM ? 0 : n)) };
	} catch {
		// Unreadable: start over.
	}
	return noEdits();
}
export function saveGemEdits(region: string, edits: RosterGemEdits): void {
	try {
		if (!edits.off.length && !edits.adjust.some(Boolean)) localStorage.removeItem(storageKey(region));
		else localStorage.setItem(storageKey(region), JSON.stringify(edits));
	} catch {
		// Storage blocked or full: the edits last until the page closes.
	}
}
