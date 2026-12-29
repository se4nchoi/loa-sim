import { describe, expect, it } from 'vitest';
import mira from '../upgrade-planner/fixtures/na-mira.json';
import soulshan from '../upgrade-planner/fixtures/na-soulshan.json';
import { itemLevel } from '../upgrade-planner/simulate';
import type { Loadout } from '../upgrade-planner/types';
import { bestLines, convertAccessory, convertLoadout, convertSlots, slotLevel, STONE_SLOTS, type Part2SlotId } from './convert';
import { averageItemLevel, gemLook, grownEngravings, grownGems, grownSlots, initBuild } from './sim';

const dealer = soulshan as unknown as Loadout;

describe('initBuild', () => {
	const out = convertLoadout(dealer);
	it('converts to the same as the loadout until edited', () => {
		const b = initBuild(dealer);
		expect(convertSlots(b)).toEqual(out.slots);
		expect(averageItemLevel(convertSlots(b))).toBe(out.itemLevel);
		expect(itemLevel(b)).toBeCloseTo(dealer.itemLevel, 2);
	});
	it('starts from the equipped stone (9/7: two slots at Lv. 7)', () => {
		const b = initBuild(dealer);
		expect(STONE_SLOTS[b.stone].levels).toEqual([3, 2]);
		expect(b.engravings.map((_, i) => slotLevel(STONE_SLOTS[b.stone], i))).toEqual(out.engravings.map((e) => e.slot));
	});
	it('doesn’t touch the loadout when edited', () => {
		const b = initBuild(dealer);
		b.gear.head!.honing = 0;
		b.bracelet!.length = 0;
		b.accessories.neck!.lines.length = 0;
		b.engravings[0].books = 0;
		expect(convertLoadout(dealer)).toEqual(out);
	});
});

describe('edited gear', () => {
	const at = (b: ReturnType<typeof initBuild>, id: Part2SlotId) => convertSlots(b).find((s) => s.id === id)!;
	it('moves the pieces its item level sets, and no others', () => {
		const b = initBuild(dealer);
		const before = convertSlots(b);
		b.gear.head!.honing = 25;
		const moved = convertSlots(b).filter((s, i) => s.piece!.itemLevel !== before[i].piece!.itemLevel);
		expect(moved.map((s) => s.id).sort()).toEqual(['head', 'neck']);
		expect(at(b, 'head')).toMatchObject({ honing: 25, piece: { grade: 'ancient', itemLevel: 1815 } });
	});
	it('follows a Sidereal weapon’s evolution', () => {
		const b = initBuild(mira as unknown as Loadout);
		b.sidereal!.evolution = 10;
		expect(at(b, 'weapon')).toMatchObject({ honing: 25, elgic: 4, piece: { itemLevel: 1865 } });
	});
	it('gives the best scroll for the best lines', () => {
		const grade = (role: 'dps' | 'support', slot: 'neck' | 'ear1' | 'finger1', family: 'neck' | 'ear' | 'finger') =>
			convertAccessory(slot, { grade: 'ancient', lines: bestLines(family, role) }, role).result;
		for (const [slot, family] of [['neck', 'neck'], ['ear1', 'ear'], ['finger1', 'finger']] as const) {
			expect(grade('dps', slot, family)).toEqual({ kind: 'scroll', grade: 1 });
			expect(grade('support', slot, family)).toEqual({ kind: 'scroll', grade: family === 'ear' ? 2 : 1 });
		}
	});
});

describe('growth', () => {
	const at = (b: ReturnType<typeof initBuild>, id: Part2SlotId) => grownSlots(b).find((s) => s.id === id)!;
	it('changes nothing until something is upgraded', () => {
		const b = initBuild(dealer);
		expect(grownSlots(b)).toEqual(convertSlots(b));
		expect(grownEngravings(b)).toMatchObject(convertLoadout(dealer).engravings);
	});
	it('adds to what the conversion gives, up to the caps', () => {
		const b = initBuild(dealer);
		const start = at(b, 'halidom').piece!;
		b.growth.refine.halidom = 1;
		expect(at(b, 'halidom').piece).toMatchObject({ refine: start.refine + 1, itemLevel: start.itemLevel + 5 });
		b.growth.refine.halidom = 5;
		expect(at(b, 'halidom').piece).toMatchObject({ refine: 5, itemLevel: 1825 });
		b.growth.honing.belt = 30;
		expect(at(b, 'belt').honing).toBe(25);
		b.growth.engravingSlots[4] = 9;
		expect(grownEngravings(b)[4].slot).toBe(7);
		b.growth.gems[0] = 3;
		expect(grownGems(b, [10, 8]).slice(0, 3)).toEqual([12, 8, 0]);
	});
	it('doesn’t refine a Sidereal weapon before Elgic 4', () => {
		const b = initBuild(mira as unknown as Loadout);
		Object.assign(b.sidereal!, { evolution: 8, infusion: 3 });
		b.growth.refine.weapon = 2;
		expect(at(b, 'weapon').piece).toMatchObject({ refine: 0, itemLevel: 1735 });
	});
});

describe('gemLook', () => {
	it('uses the market’s icons', () => {
		// Lv. 10 Brilliant, Lv. 11 and 12 Radiant, as the KR market lists them.
		expect([10, 11, 12].map((lv) => gemLook(lv).icon)).toEqual(['Use_13_55', 'Use_15_238', 'Use_15_239']);
	});
});
