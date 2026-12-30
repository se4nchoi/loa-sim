// Which part 2 raids a character can enter. Pure.
//
// Requirements: KR update of 2026-12-23 (cdn-lostark.game.onstove.com/uploadfiles/97f8fbe1de1f40a4ad8fd25d347c96f4.html), the same on mokoko.co.kr/guide/gold (2026-12-27) and loadex.pages.dev/transfer (2026-12-30).
// Neither tells supports apart. KR's director said the item level part goes away with the next week's patch
// (inven.co.kr/webzine/news/?news=324954, 2026-12-25); no Western numbers were published by 2026-12-30.

import { CP_ERROR } from './cp';

export const DIFFICULTIES = ['Normal', 'Hard', 'Master', 'Nightmare'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export interface RaidEntry { raid: string; difficulty: Difficulty; cp: number; itemLevel: number }

const entries = (raid: string, ...rows: [cp: number, itemLevel: number][]): RaidEntry[] =>
	rows.map(([cp, itemLevel], i) => ({ raid, difficulty: DIFFICULTIES[i], cp, itemLevel }));
export const RAIDS: readonly { name: string; entries: RaidEntry[] }[] = [
	{ name: 'Belgardin', entries: entries('Belgardin', [2000, 1715], [3400, 1740], [5700, 1765], [8800, 1790]) },
	{ name: 'Serca', entries: entries('Serca', [1250, 1700], [2650, 1715], [4400, 1740], [6900, 1765]) },
	{ name: 'Horizon Cathedral', entries: entries('Horizon Cathedral', [1000, 1700], [2350, 1715], [3900, 1740]) }
];

/** `close`: the CP estimate is too near to tell. `itemLevel`: only the item level is short. */
export type EntryState = 'open' | 'close' | 'itemLevel' | 'locked';
/** An unknown item level isn't held against the character. */
export function entryState(entry: RaidEntry, cp: number, itemLevel: number | null): EntryState {
	// The estimate is at most CP_ERROR % off the real CP, either way.
	if (cp < entry.cp * (1 - CP_ERROR / 100)) return 'locked';
	if (itemLevel !== null && itemLevel < entry.itemLevel) return 'itemLevel';
	return cp < entry.cp * (1 + CP_ERROR / 100) ? 'close' : 'open';
}

/** The lowest CP requirement still ahead; null once all are met. */
export const nextRaid = (cp: number): RaidEntry | null =>
	RAIDS.flatMap((r) => r.entries).filter((e) => e.cp > cp).toSorted((a, b) => a.cp - b.cp)[0] ?? null;
