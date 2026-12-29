import { describe, expect, it } from 'vitest';
import soulshan from '../upgrade-planner/fixtures/na-soulshan.json';
import type { Loadout } from '../upgrade-planner/types';
import { addGems, characterGems, countGems, fuseGems, gemChanges, levelCounts, noGems, rosterId, rosterMates } from './roster-gems';

const l = soulshan as unknown as Loadout;
/** The fixture with its first gem swapped for another item id. */
const withGem = (id: number): Loadout => {
	const copy = structuredClone(l);
	const part = copy.battlePoint.parts.find((p) => p.type === l.battlePoint.parts.find((x) => typeof x.id === 'number' && String(x.id).startsWith('650'))!.type && String(p.id).startsWith('650'))!;
	part.id = id;
	return copy;
};

describe('characterGems', () => {
	it('counts equipped tradeable gems, leaving out bound and event ones', () => {
		expect(countGems(characterGems(l))).toBe(11);
		for (const id of [65041082, 65091050]) expect(countGems(characterGems(withGem(id)))).toBe(10);
	});
	it('counts a T4 gem at its own level', () => {
		expect(characterGems(withGem(65041100))[10]).toBeGreaterThan(0);
	});
});

describe('addGems', () => {
	it('sums characters level by level', () => {
		const a = noGems(), b = noGems();
		a[9] = 12; a[12] = 1; b[9] = 2;
		const sum = addGems([a, b]);
		expect([sum[9], sum[12], countGems(sum)]).toEqual([14, 1, 15]);
	});
});

describe('fuseGems', () => {
	const of = (counts: Record<number, number>) => noGems().map((_, level) => counts[level] ?? 0);
	const kept = (spare: number[]) => Object.fromEntries(spare.flatMap((n, level) => (n ? [[level, n]] : [])));
	it('leaves missing slots empty rather than fusing', () => {
		expect(fuseGems(of({ 10: 3 })).best).toEqual([10, 10, 10, ...Array(8).fill(0)]);
		expect(fuseGems(of({ 10: 11 }))).toMatchObject({ best: Array(11).fill(10), spare: noGems() });
	});
	it('fuses the rest through several levels into the lowest slots', () => {
		// 9 Lv. 8 = 3 Lv. 9; 12 of those 13 = 4 Lv. 10; 16 Lv. 10 fill 9 slots and make 2 Lv. 11.
		const { best, spare } = fuseGems(of({ 10: 12, 9: 10, 8: 9 }));
		expect(best).toEqual([11, 11, ...Array(9).fill(10)]);
		expect(kept(spare)).toEqual({ 9: 1, 10: 1 });
	});
	it('makes Lv. 12 only once every slot is Lv. 11', () => {
		expect(fuseGems(of({ 10: 33 })).best).toEqual(Array(11).fill(11));
		expect(fuseGems(of({ 10: 36 })).best).toEqual([12, ...Array(10).fill(11)]);
		const all = fuseGems(of({ 10: 72 }));
		expect(all.best).toEqual(Array(11).fill(12));
		expect(kept(all.spare)).toEqual({ 12: 1 });
	});
	it('uses every gem: nothing is lost or made up', () => {
		const worth = (level: number) => (level === 0 ? 0 : level === 12 ? 2 * 3 ** 10 : 3 ** (level - 1));
		const total = (counts: number[]) => counts.reduce((sum, n, level) => sum + n * worth(level), 0);
		for (let seed = 1; seed < 200; seed++) {
			const gems = noGems().map((_, level) => (level > 0 && level < 11 ? (seed * (level + 7)) % 23 : 0));
			const { best, spare } = fuseGems(gems);
			expect(best.reduce((sum, level) => sum + worth(level), 0) + total(spare)).toBe(total(gems));
			expect(best).toEqual(best.toSorted((a, b) => b - a));
			expect(spare.every((n) => n >= 0)).toBe(true);
		}
	});
});

describe('rosterMates', () => {
	const c = (name: string, rid?: number, region = 'NA') => ({ name, region, header: rid === undefined ? null : { rid }, loadout: null });
	const saved = [c('Brushann', 61325), c('Mira', 19933), c('Soulshan', 61325), c('Abroad', 61325, 'CE'), c('Old')];
	const names = (key: string) => rosterMates(key, saved).map((x) => x.name);
	it('keeps other players’ characters out', () => {
		expect(names('na/mira')).toEqual(['Mira']);
		expect(names('na/soulshan')).toEqual(['Brushann', 'Soulshan']);
	});
	it('leaves a character without a roster id alone', () => {
		expect(rosterId(saved[4])).toBeNull();
		expect(names('na/old')).toEqual(['Old']);
	});
});

describe('gemChanges', () => {
	it('lists added and removed gems, highest first', () => {
		const before = levelCounts([10, 10, 9, 8]);
		expect(gemChanges(before, levelCounts([11, 10, 9, 8, 8]))).toEqual([{ level: 11, change: 1 }, { level: 10, change: -1 }, { level: 8, change: 1 }]);
		expect(gemChanges(before, before)).toEqual([]);
		// Empty slots aren't gems.
		expect(gemChanges(levelCounts([10, 0, 0]), levelCounts([10, 10, 0]))).toEqual([{ level: 10, change: 1 }]);
	});
});
