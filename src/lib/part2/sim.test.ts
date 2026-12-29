import { describe, expect, it } from 'vitest';
import soulshan from '../upgrade-planner/fixtures/na-soulshan.json';
import type { Loadout } from '../upgrade-planner/types';
import { convertItemLevel, convertLoadout } from './convert';
import { averageItemLevel, gearAt, gemLook, initBuild, stepGem } from './sim';

describe('gearAt', () => {
	it('names every converted T4 piece as the official table does', () => {
		for (let lv = 1601; lv <= 1800; lv++) {
			const piece = convertItemLevel(lv)!;
			expect(gearAt(piece.itemLevel)).toEqual(piece);
		}
	});
	it('stops at Uncommon and at Ancient Refine 5', () => {
		expect(gearAt(100)).toMatchObject({ grade: 'uncommon', refine: 0, itemLevel: 1675 });
		expect(gearAt(9999)).toMatchObject({ grade: 'ancient', refine: 5, itemLevel: 1825 });
	});
});

describe('initBuild', () => {
	const out = convertLoadout(soulshan as unknown as Loadout);
	it('starts at the converted loadout, with 11 gem slots', () => {
		const b = initBuild(out);
		expect(averageItemLevel(b.slots)).toBe(out.itemLevel);
		expect(b.gems).toHaveLength(11);
		expect(initBuild({ ...out, gems: { brilliant: [{ level: 8, count: 2 }], removed: 0 } }).gems).toEqual([8, 8, ...Array(9).fill(0)]);
	});
	it('doesn’t touch the converted loadout when edited', () => {
		const b = initBuild(out);
		b.slots[0].piece = gearAt(1825);
		b.engravings[0].slot = 0;
		expect(initBuild(out).slots[0].piece).toEqual(out.slots[0].piece);
		expect(out.engravings[0].slot).toBe(7);
	});
});

describe('stepGem', () => {
	it('goes empty, 7 … 12, and lifts a lower gem to 7', () => {
		expect(stepGem(0, 1)).toBe(7);
		expect(stepGem(5, 6)).toBe(7);
		expect(stepGem(9, 10)).toBe(10);
		expect(stepGem(8, 7)).toBe(7);
		expect(stepGem(7, 6)).toBe(0);
	});
});

describe('gemLook', () => {
	it('uses the market’s icons', () => {
		// Lv. 10 Brilliant, Lv. 11 and 12 Radiant, as the KR market lists them.
		expect([10, 11, 12].map((lv) => gemLook(lv).icon)).toEqual(['Use_13_55', 'Use_15_238', 'Use_15_239']);
	});
});
