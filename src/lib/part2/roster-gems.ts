// The tradeable gems a roster has after part 2: they go to a storage all its characters share, where one gem works on
// several at once. Only equipped gems are known; the player corrects the counts. Bound gems stay with their character
// (Western notice, 2026-12-04), so they only fill its own slots. Event gems (6509xxxx) count as bound: all are named so
// but 65093021, a Lv. 8 with its own id. The notice offers special Lv. 8 gems (Paradise, growth packages) as an untradable
// Lv. 8 or a tradeable Lv. 7; which of those it is isn't confirmed, and an untradable Lv. 8 is what it does today.

import type { CharacterData } from '../bible-data';
import { characterKey } from '../saved-character';
import { ITEMS } from '../upgrade-planner/game-data';
import { gemParts, type GemPart } from '../upgrade-planner/simulate';
import type { Loadout } from '../upgrade-planner/types';
import { convertGems } from './convert';
import { GEM_SLOTS, MAX_GEM } from './sim';

/** Gems by level: index 1–12 (11 and 12 are Radiant), index 0 unused. */
export type GemCounts = number[];
export const noGems = (): GemCounts => Array<number>(MAX_GEM + 1).fill(0);

const isEvent = (g: Pick<GemPart, 'id' | 'regular'>) => g.id !== g.regular;
/** Bound gems have their own item ids. */
const isBound = (g: Pick<GemPart, 'id' | 'regular'>) => isEvent(g) || !!ITEMS[g.id]?.[1].endsWith('(Bound)');

/** The tradeable gems a character has equipped, or its bound ones, as they come out of the update. */
export function characterGems(l: Loadout, bound = false): GemCounts {
	const out = noGems();
	for (const g of convertGems(gemParts(l).filter((x) => isBound(x) === bound)).brilliant) out[g.level] += g.count;
	return out;
}

export const addGems = (lists: GemCounts[]): GemCounts => lists.reduce((sum, l) => sum.map((n, i) => n + l[i]), noGems());
export const countGems = (l: GemCounts) => l.reduce((a, b) => a + b, 0);

/** Gems of a level that fuse into one of the next: 3, but 2 Radiant ones (notice; the ratio below Lv. 10 is unchanged). */
const FUSE = (level: number) => (level > 10 ? 2 : 3);

/** What's left after fusing `gems` into the `wanted` levels; null when there aren't enough. Fuses only what is short. */
function fuseInto(gems: GemCounts, wanted: readonly number[]): GemCounts | null {
	const left = [...gems];
	for (const level of wanted) left[level]--;
	for (let level = MAX_GEM; level > 1; level--) {
		if (left[level] >= 0) continue;
		left[level - 1] += left[level] * FUSE(level - 1);
		left[level] = 0;
	}
	return left[1] < 0 ? null : left;
}

/**
 * The best gems for the 11 slots every character on the roster shares (0 is an empty slot), and what stays over, fused up.
 * An empty slot costs more than a level gains, so the slots fill first and only the rest is fused, always into the
 * lowest slot: a level is worth about the same everywhere up to Lv. 11 and less for Lv. 12 (loasplit.co.kr/guides/gem-value).
 * `bound`: the shown character's own bound gems. They fill slots as they are, and give way to roster gems of a higher level.
 * `used` is how many of them are left in the slots.
 */
export function fuseGems(gems: GemCounts, bound: GemCounts = noGems()): { best: number[]; spare: GemCounts; used: GemCounts } {
	const usedIn = (wanted: readonly number[]) => bound.map((n, level) => Math.min(n, wanted.filter((x) => x === level).length));
	/** What's left of the roster's gems once bound ones took the slots they fit. */
	const fill = (wanted: readonly number[]) => {
		const own = usedIn(wanted);
		return fuseInto(gems, wanted.filter((level) => own[level]-- <= 0));
	};
	let best = gems.flatMap((n, level) => Array<number>(n + bound[level]).fill(level)).reverse().slice(0, GEM_SLOTS);
	let spare = fill(best)!;
	for (;;) {
		const lowest = best.at(-1);
		if (lowest === undefined || best.length < GEM_SLOTS || lowest === MAX_GEM) break;
		// Best first, so raising the first gem of the lowest level keeps the order.
		const at = best.indexOf(lowest);
		const raised = best.with(at, lowest + 1);
		const left = fill(raised);
		if (!left) break;
		best = raised;
		spare = left;
	}
	for (let level = 1; level < MAX_GEM; level++) {
		spare[level + 1] += Math.floor(spare[level] / FUSE(level));
		spare[level] %= FUSE(level);
	}
	return { best: [...best, ...Array<number>(GEM_SLOTS - best.length).fill(0)], spare, used: usedIn(best) };
}

/** Which of the `best` slots hold one of the character's bound gems: the last ones of their level. */
export const boundSlots = (best: readonly number[], used: GemCounts): boolean[] =>
	best.map((level, i) => level > 0 && best.slice(i + 1).filter((x) => x === level).length < used[level]);

/** What changed per level, highest first; empty when nothing did. */
export const gemChanges = (before: GemCounts, after: GemCounts) =>
	after.map((n, level) => ({ level, change: n - before[level] })).filter((x) => x.level > 0 && x.change !== 0).reverse();

/** Radiant gems only come with part 2, so the roster can't have any yet. */
export const MAX_CURRENT_GEM = 10;

/** bible's id for a character's roster; null when a load didn't have it. */
export const rosterId = (c: Pick<CharacterData, 'region' | 'header'>): string | null =>
	typeof c.header?.rid === 'number' ? `${c.region.toLowerCase()}:${c.header.rid}` : null;

/** The characters on the same roster as `character`, itself included. Without a roster id it stands alone. */
export function rosterMates<T extends CharacterData>(character: string, saved: T[]): T[] {
	const own = saved.find((c) => characterKey(c) === character);
	const id = own && rosterId(own);
	return saved.filter((c) => c === own || (id && rosterId(c) === id));
}

/** The same from the signed-in player's list, which can hold several rosters. Hidden characters are left out, except `character` itself. */
export function signedInMates<T extends { region: string; name: string; roster?: number }>(character: string, list: T[], saved: CharacterData[], hidden: ReadonlySet<string>): T[] {
	const own = list.find((c) => characterKey(c) === character);
	const ids = new Map(saved.map((c) => [characterKey(c), rosterId(c)]));
	const id = ids.get(character);
	return list.filter((c) => {
		const key = characterKey(c);
		if (key === character) return true;
		if (!own || c.region !== own.region || c.roster !== own.roster || hidden.has(key)) return false;
		const other = ids.get(key);
		return !id || !other || other === id;
	});
}

/** What the player changed: characters left out, and tradeable gems added or removed per level. */
export interface RosterGemEdits {
	off: string[];
	adjust: GemCounts;
}
export const noEdits = (): RosterGemEdits => ({ off: [], adjust: noGems() });

/** `roster`: its id, or the character's key when that's unknown. */
const MAX_ADJUST = 999;
const storageKey = (roster: string) => `loa-sim:part2-gems:${roster}`;
export function loadGemEdits(roster: string): RosterGemEdits {
	try {
		const saved = JSON.parse(localStorage.getItem(storageKey(roster)) ?? 'null');
		if (Array.isArray(saved?.off) && Array.isArray(saved.adjust) && saved.adjust.length === MAX_GEM + 1 && saved.adjust.every(Number.isInteger)) return { off: saved.off.map(String), adjust: saved.adjust.map((n: number, level: number) => (level > MAX_CURRENT_GEM ? 0 : Math.min(MAX_ADJUST, Math.max(-MAX_ADJUST, n)))) };
	} catch {
		// Unreadable: start over.
	}
	return noEdits();
}
export function saveGemEdits(roster: string, edits: RosterGemEdits): void {
	try {
		if (!edits.off.length && !edits.adjust.some(Boolean)) localStorage.removeItem(storageKey(roster));
		else localStorage.setItem(storageKey(roster), JSON.stringify(edits));
	} catch {
		// Storage blocked or full: the edits last until the page closes.
	}
}
