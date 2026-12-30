// Which part 2 raids a character can enter. Pure.
//
// CP requirements: KR update of 2026-12-23 (cdn-lostark.game.onstove.com/uploadfiles/97f8fbe1de1f40a4ad8fd25d347c96f4.html), the same
// on mokoko.co.kr/guide/gold (2026-12-27) and loadex.pages.dev/transfer (2026-12-30). None tells supports apart.
// KR removed the item level requirement on 2026-12-30 (patch notes, inven.co.kr/board/lostark/4820/9784).
// No Western numbers were published by then.

import { CP_ERROR } from './cp';

export const DIFFICULTIES = ['Normal', 'Hard', 'Master', 'Nightmare'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export interface RaidEntry { raid: string; difficulty: Difficulty; cp: number }

const entries = (raid: string, ...cps: number[]): RaidEntry[] =>
	cps.map((cp, i) => ({ raid, difficulty: DIFFICULTIES[i], cp }));
export const RAIDS: readonly { name: string; entries: RaidEntry[] }[] = [
	{ name: 'Belgardin', entries: entries('Belgardin', 2000, 3400, 5700, 8800) },
	{ name: 'Serca', entries: entries('Serca', 1250, 2650, 4400, 6900) },
	{ name: 'Horizon Cathedral', entries: entries('Horizon Cathedral', 1000, 2350, 3900) }
];

/** `close`: the CP estimate is too near to tell. */
export type EntryState = 'open' | 'close' | 'locked';
export function entryState(entry: RaidEntry, cp: number): EntryState {
	// The estimate is at most CP_ERROR % off the real CP, either way.
	if (cp < entry.cp * (1 - CP_ERROR / 100)) return 'locked';
	return cp < entry.cp * (1 + CP_ERROR / 100) ? 'close' : 'open';
}

/** The lowest CP requirement still ahead; null once all are met. */
export const nextRaid = (cp: number): RaidEntry | null =>
	RAIDS.flatMap((r) => r.entries).filter((e) => e.cp > cp).toSorted((a, b) => a.cp - b.cp)[0] ?? null;
