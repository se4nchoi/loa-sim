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
	it('counts equipped tradeable gems, leaving out bound and event ones', () => {
		expect(countGems(characterGems(l))).toBe(11);
		for (const id of [65041082, 65091050]) expect(countGems(characterGems(withGem(id)))).toBe(10);
	});
	it('counts a T4 gem at its own level', () => {
		expect(characterGems(withGem(65041100))[10]).toBeGreaterThan(0);
	});
});

describe('bestGems', () => {
	it('takes the highest, and leaves missing slots empty', () => {
		const gems = noGems();
		gems[9] = 12; gems[12] = 1;
		expect(bestGems(gems)).toEqual([12, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9]);
		const few = noGems();
		few[10] = 2;
		expect(bestGems(few)).toEqual([10, 10, ...Array(9).fill(0)]);
		expect(countGems(addGems([gems, few]))).toBe(15);
	});
});
