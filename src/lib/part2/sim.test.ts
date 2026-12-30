import { describe, expect, it } from 'vitest';
import mira from '../upgrade-planner/fixtures/na-mira.json';
import soulshan from '../upgrade-planner/fixtures/na-soulshan.json';
import { itemLevel } from '../upgrade-planner/simulate';
import type { Loadout } from '../upgrade-planner/types';
import { bestLines, convertAccessory, convertLoadout, convertSlots, slotLevel, STONE_SLOTS, type Part2SlotId } from './convert';
import { averageItemLevel, cleanGrowth, noGrowth, gemLook, grownEngravings, grownGems, grownSlots, initBuild, rebase } from './sim';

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

describe('a plan on newer gear', () => {
	const at = (b: ReturnType<typeof initBuild>, id: Part2SlotId) => grownSlots(b).find((s) => s.id === id)!;
	const was = initBuild(dealer);
	it('keeps its goals, less what was done since', () => {
		const plan = initBuild(dealer), now = initBuild(dealer);
		plan.gear.head!.honing = 20;
		plan.growth.honing = { weapon: 2, upper_body: 1 };
		plan.growth.infusion = { halidom: { phase: 5, lines: [null, null, null] } };
		now.gear.upper_body!.honing += 1;
		const moved = rebase(plan, was, now);
		expect(moved.gear).toEqual(now.gear);
		expect(at(moved, 'upper_body').honing).toBe(at({ ...was, growth: plan.growth }, 'upper_body').honing);
		expect(moved.growth.honing.upper_body).toBeUndefined();
		expect(at(moved, 'weapon').honing).toBe(Math.min(25, at(was, 'weapon').honing! + 2));
		expect(moved.growth.infusion).toEqual(plan.growth.infusion);
	});
	it('keeps the item level it aimed for when the item got better', () => {
		const plan = initBuild(dealer), now = initBuild(dealer);
		for (const s of ['head', 'neck'] as const) plan.growth.refine[s] = 5;
		now.gear.head!.honing = 25;
		const goal = at(plan, 'head').piece!.itemLevel, moved = rebase(plan, was, now);
		expect(at(moved, 'head').piece!.itemLevel).toBeGreaterThanOrEqual(goal);
		expect(moved.growth.refine.head ?? 0).toBeLessThanOrEqual(5);
	});
	it('drops engraving changes only when the engravings changed', () => {
		const plan = initBuild(dealer), now = initBuild(dealer);
		plan.growth.engravingOrder = [1, 0, 2, 3, 4];
		plan.growth.engravingAs = { 2: 1118 };
		now.gear.head!.honing += 1;
		expect(rebase(plan, was, now).growth).toMatchObject({ engravingOrder: [1, 0, 2, 3, 4], engravingAs: { 2: 1118 } });
		now.engravings.reverse();
		expect(rebase(plan, was, now).growth).toMatchObject({ engravingOrder: [], engravingAs: {} });
	});
	it('moves slot levels to another stone: a goal or a lowered level stays, unless the stone already passes it', () => {
		const stone = (levels: string) => STONE_SLOTS.findIndex((s) => s.levels.join() === levels);
		const moved = (by: number, from: string, to: string) => {
			const old = { ...initBuild(dealer), stone: stone(from) }, plan = structuredClone(old);
			plan.growth.engravingSlots = { 0: by };
			return grownEngravings(rebase(plan, old, { ...initBuild(dealer), stone: stone(to) }))[0].slot;
		};
		expect(moved(-3, '3,2', '2,2')).toBe(3);
		expect(moved(-3, '3,2', '3,1')).toBe(4);
		expect(moved(1, '3,1', '3,2')).toBe(7);
		expect(moved(3, '2,2', '3,1')).toBe(6);
	});
	it('changes nothing on the same gear', () => {
		const plan = initBuild(dealer);
		plan.growth.refine = { head: 1 };
		plan.growth.engravingSlots = { 0: -3, 4: 2 };
		expect(rebase(plan, was, was)).toEqual(plan);
	});
});

describe('saved edits', () => {
	it('keeps what the page makes', () => {
		const growth = { ...noGrowth(), grade: { head: 'ancient' as const }, refine: { head: 5 }, honing: { weapon: 3 }, special: { head: 10 }, books: { 0: -1 }, engravingSlots: { 0: -7, 3: 2 }, gems: { 3: 2 }, engravingOrder: [4, 1, 2, 3, 0],
			engravingAs: { 0: 1118 }, refineLines: { head: [null, { effect: 'weapon' as const, roll: 0 }] }, infusion: { neck: { phase: 11, lines: [{ effect: 'power' as const, roll: 4 }, null, null] } } };
		expect(cleanGrowth(growth, 5)).toEqual(growth);
		expect(cleanGrowth({ refine: { head: 1 } }, 5)).toEqual({ ...noGrowth(), refine: { head: 1 } });
	});
	it.each([null, 5, 'x', [], { honing: { weapon: -30 }, refine: { head: 99 }, gems: { 0: 0.5 }, special: { head: 1000 }, grade: { head: 'mythic' }, engravingOrder: [9, 9, 9, 9, 9], engravingAs: { 0: 'a' },
		books: { 0: null }, engravingSlots: { 0: 1e9 }, refineLines: { head: [{ effect: 'x', roll: 0 }] }, infusion: { neck: { phase: 0 }, ear1: null } }])('drops what it can’t read: %j', (v) => {
		expect(cleanGrowth(v, 5)).toEqual(noGrowth());
	});
});
