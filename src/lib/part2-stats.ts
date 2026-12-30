// Bounded ranges for the Part 2 stats: only range keys, raid difficulties and action names leave the browser.
import { DIFFICULTIES, entryState, RAIDS } from './part2/raids';
import { isKey } from './fun-stats';

export const PART2_CP_BUCKETS = [
	['under2k', '<2,000'], ['2to3k', '2,000–2,999'], ['3to4k', '3,000–3,999'], ['4to5k', '4,000–4,999'], ['5to6k', '5,000–5,999'],
	['6to7k', '6,000–6,999'], ['7to9k', '7,000–8,999'], ['9to12k', '9,000–11,999'], ['over12k', '12,000+']
] as const;
/** Each counted once per page visit. */
export const PART2_ACTIONS = [
	['transfer_edit', 'Changed gear on Transfer'], ['roster_gems', 'Loaded roster gems'], ['cp_sources', 'Opened CP by source'],
	['sim_edit', 'Changed the Simulator'], ['next_upgrade', 'Used Next Upgrades'], ['max', 'Used Max in the Simulator']
] as const;
export type Part2CpBucket = typeof PART2_CP_BUCKETS[number][0];
export type Part2Action = typeof PART2_ACTIONS[number][0];
/** A character as transferred: its estimated CP range and the highest difficulty open in each raid. */
export interface Part2Result { role: 'dealer' | 'support'; cp: Part2CpBucket; raids: string[] }

export const RAID_BINS = ['None', ...DIFFICULTIES].map((d) => [d, d] as const);

export function part2Result(cp: number, role: Part2Result['role']): Part2Result | undefined {
	if (!Number.isFinite(cp) || cp <= 0) return;
	const bucket: Part2CpBucket = cp < 2000 ? 'under2k' : cp < 3000 ? '2to3k' : cp < 4000 ? '3to4k' : cp < 5000 ? '4to5k' : cp < 6000 ? '5to6k'
		: cp < 7000 ? '6to7k' : cp < 9000 ? '7to9k' : cp < 12000 ? '9to12k' : 'over12k';
	return { role, cp: bucket, raids: RAIDS.map((r) => `${r.name}:${r.entries.findLast((e) => entryState(e, cp) === 'open')?.difficulty ?? 'None'}`) };
}

export function cleanPart2Result(value: unknown): Part2Result | undefined {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return;
	const { role, cp, raids, ...rest } = value as Record<string, unknown>;
	if (Object.keys(rest).length || (role !== 'dealer' && role !== 'support') || !isKey(PART2_CP_BUCKETS, cp)) return;
	if (!Array.isArray(raids) || raids.length !== RAIDS.length) return;
	if (!RAIDS.every((r, i) => raids[i] === `${r.name}:None` || r.entries.some((e) => raids[i] === `${r.name}:${e.difficulty}`))) return;
	return { role, cp, raids: raids as string[] };
}
