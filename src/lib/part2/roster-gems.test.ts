import { describe, expect, it } from 'vitest';
import soulshan from '../upgrade-planner/fixtures/na-soulshan.json';
import type { Loadout } from '../upgrade-planner/types';
import { addGems, characterGems, countGems, noGems } from './roster-gems';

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
