import { describe, expect, it } from 'vitest';
import soulshan from '../upgrade-planner/fixtures/na-soulshan.json';
import type { Loadout } from '../upgrade-planner/types';
import { addGems, bestGems, characterGems, countGems, noGems } from './roster-gems';

const l = soulshan as unknown as Loadout;
/** The fixture with its first gem swapped for another item id. */
const withGem = (id: number): Loadout => {
	const copy = structuredClone(l);
	const part = copy.battlePoint.parts.find((p) => p.type === l.battlePoint.parts.find((x) => typeof x.id === 'number' && String(x.id).startsWith('650'))!.type && String(p.id).startsWith('650'))!;
	part.id = id;
	return copy;
};

describe('characterGems', () => {
	it('counts every equipped gem once', () => {
		const g = characterGems(l);
		expect(countGems(g.tradeable) + countGems(g.bound) + g.removed).toBe(11);
	});
	it('keeps bound and event gems apart from tradeable ones', () => {
		const before = characterGems(l);
		for (const id of [65041082, 65091050]) {
			const g = characterGems(withGem(id));
			expect(countGems(g.bound)).toBe(countGems(before.bound) + 1);
			expect(countGems(g.tradeable)).toBe(countGems(before.tradeable) - 1);
		}
	});
});

describe('bestGems', () => {
	it('takes the highest from both, and leaves missing slots empty', () => {
		const shared = noGems(), own = noGems();
		shared[9] = 12; shared[12] = 1; own[10] = 2;
		expect(bestGems(shared, own)).toEqual([12, 10, 10, 9, 9, 9, 9, 9, 9, 9, 9]);
		expect(bestGems(own, noGems())).toEqual([10, 10, ...Array(9).fill(0)]);
		expect(countGems(addGems([shared, own]))).toBe(15);
	});
});
