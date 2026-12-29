// Every gem a roster has after part 2: tradeable ones go to a storage all its characters share (each gem usable by
// several at once), bound ones stay with their character. Only equipped gems are known; the rest is added by hand.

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

export interface CharacterGems {
	tradeable: GemCounts;
	bound: GemCounts;
	/** T3 gems too low to be replaced. */
	removed: number;
}

export function characterGems(l: Loadout): CharacterGems {
	const parts = gemParts(l);
	const count = (gems: GemPart[]) => {
		const out = noGems();
		const converted = convertGems(gems);
		for (const g of converted.brilliant) out[g.level] += g.count;
		return { out, removed: converted.removed };
	};
	const tradeable = count(parts.filter((g) => !isBound(g))), bound = count(parts.filter(isBound));
	return { tradeable: tradeable.out, bound: bound.out, removed: tradeable.removed + bound.removed };
}

export const addGems = (lists: GemCounts[]): GemCounts => lists.reduce((sum, l) => sum.map((n, i) => n + l[i]), noGems());
export const countGems = (l: GemCounts) => l.reduce((a, b) => a + b, 0);

/** The highest gems one character can equip from the shared storage and its own bound gems. */
export function bestGems(tradeable: GemCounts, bound: GemCounts): number[] {
	const all = addGems([tradeable, bound]).flatMap((n, level) => Array<number>(n).fill(level)).reverse().slice(0, GEM_SLOTS);
	return [...all, ...Array<number>(GEM_SLOTS - all.length).fill(0)];
}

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
		if (Array.isArray(saved?.off) && Array.isArray(saved.adjust) && saved.adjust.length === MAX_GEM + 1 && saved.adjust.every(Number.isInteger)) return { off: saved.off.map(String), adjust: saved.adjust };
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
