import { describe, expect, it } from 'vitest';
import soulshan from '../upgrade-planner/fixtures/na-soulshan.json';
import type { Loadout } from '../upgrade-planner/types';
import { addGems, boundSlots, characterGems, countGems, fuseGems, gemChanges, noGems, rosterId, rosterMates, signedInMates } from './roster-gems';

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
	it('gives bound gems on their own, with event ones', () => {
		expect(countGems(characterGems(l, true))).toBe(0);
		expect(characterGems(withGem(65041082), true)[8]).toBe(1);
		expect(countGems(characterGems(withGem(65091050), true))).toBe(1);
		// A Lv. 8 with its own id, seen on Blessingblade (NA).
		expect(characterGems(withGem(65093021), true)[8]).toBe(1);
		expect(countGems(characterGems(withGem(65093021)))).toBe(10);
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
	it('fills slots with bound gems until higher roster gems replace them', () => {
		const bound = of({ 8: 2, 7: 9 });
		// Nothing on the roster: all bound, none fused.
		expect(fuseGems(noGems(), bound)).toMatchObject({ best: [8, 8, ...Array(9).fill(7)], spare: noGems(), used: bound });
		// Higher ones push out the lowest bound gems; lower ones only by fusing up.
		expect(fuseGems(of({ 10: 3 }), bound)).toMatchObject({ best: [10, 10, 10, 8, 8, ...Array(6).fill(7)], used: of({ 8: 2, 7: 6 }) });
		expect(fuseGems(of({ 7: 3 }), bound)).toMatchObject({ best: [8, 8, 8, ...Array(8).fill(7)], used: of({ 8: 2, 7: 8 }), spare: noGems() });
		expect(fuseGems(of({ 9: 11 }), bound)).toMatchObject({ best: Array(11).fill(9), used: noGems() });
		expect(fuseGems(of({ 5: 2 }), bound).spare).toEqual(of({ 5: 2 }));
	});
	it('marks as many slots bound as hold bound gems', () => {
		const { best, used } = fuseGems(of({ 9: 2, 8: 5 }), of({ 8: 4 }));
		expect(best).toEqual([9, 9, ...Array(9).fill(8)]);
		expect(boundSlots(best, used)).toEqual([...Array(7).fill(false), ...Array(4).fill(true)]);
		// An empty slot is never bound.
		expect(boundSlots([8, 0, 0], of({ 8: 1 }))).toEqual([true, false, false]);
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

describe('signedInMates', () => {
	const c = (name: string, roster?: number, region = 'NA'): { name: string; region: string; roster?: number } => ({ name, region, roster });
	const list = [c('Soulshan', 0), c('Brushann', 0), c('Elsewhere', 1), c('Abroad', 2, 'CE')];
	const names = (key: string, from = list, hidden: string[] = [], saved: Parameters<typeof signedInMates>[2] = []) =>
		signedInMates(key, from, saved, new Set(hidden)).map((x) => x.name);
	it('keeps the player’s other rosters out', () => {
		expect(names('na/soulshan')).toEqual(['Soulshan', 'Brushann']);
		expect(names('na/elsewhere')).toEqual(['Elsewhere']);
	});
	it('leaves hidden characters out, except the open one', () => {
		expect(names('na/soulshan', list, ['na/brushann'])).toEqual(['Soulshan']);
		expect(names('na/brushann', list, ['na/brushann'])).toEqual(['Soulshan', 'Brushann']);
	});
	it('tells rosters apart by the loaded characters when the list doesn’t', () => {
		const old = list.map(({ name, region }) => ({ name, region }));
		const saved = [['Soulshan', 1], ['Elsewhere', 2]].map(([name, rid]) => ({ name, region: 'NA', header: { rid }, loadout: null })) as Parameters<typeof signedInMates>[2];
		expect(names('na/soulshan', old, [], saved)).toEqual(['Soulshan', 'Brushann']);
	});
});

describe('gemChanges', () => {
	it('lists added and removed gems, highest first', () => {
		const of = (counts: Record<number, number>) => noGems().map((_, level) => counts[level] ?? 0);
		const before = of({ 10: 2, 9: 1, 8: 1 });
		expect(gemChanges(before, of({ 10: 7, 8: 1 }))).toEqual([{ level: 10, change: 5 }, { level: 9, change: -1 }]);
		expect(gemChanges(before, before)).toEqual([]);
	});
});
