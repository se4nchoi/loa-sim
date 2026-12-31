import { describe, expect, it } from 'vitest';
import brushann from '../upgrade-planner/fixtures/na-brushann.json';
import soulshan from '../upgrade-planner/fixtures/na-soulshan.json';
import type { Loadout } from '../upgrade-planner/types';
import { roleOf } from './convert';
import { part2Cp } from './cp';
import { grownEngravings, grownGems, grownSlots, initBuild, MAX_GEM, MAX_HONING, MAX_REFINE, noGrowth, rebase, type Part2Build } from './sim';
import { bumpAll, maxSection, nextSteps, onlySection, raiseGrade, resetSection, sectionChanged, setBooks, setEngraving, setGrade, setOwnEngraving, settleEngravings, setSlotLevel, setSpecial, setStone, swapEngravings, SECTIONS } from './steps';

const GEMS = [10, 10, 10, 9, 9, 9, 9, 8, 8, 8, 7];
describe.each([['dealer', soulshan], ['support', brushann]])('%s', (_, json) => {
	const l = json as unknown as Loadout, role = roleOf(l), base = initBuild(l);
	const cp = (b: Part2Build) => { const r = part2Cp(l, b, GEMS); if (!('cp' in r)) throw new Error(r.missing); return r.cp; };
	const maxed = () => { const b = initBuild(l); maxSection(b, role, 'equipment'); maxSection(b, role, 'accessories'); return b; };

	it('suggests single levels that all gain CP, and applying one moves only its own', () => {
		const steps = nextSteps(base, GEMS, role);
		expect(new Set(steps.map((s) => s.key)).size).toBe(steps.length);
		for (const s of steps) {
			const b = initBuild(l);
			s.apply(b);
			expect(cp(b), s.key).toBeGreaterThan(cp(base));
			const after = new Map(nextSteps(b, GEMS, role).map((x) => [x.key, x.from]));
			if (after.has(s.key) && s.key !== 'gem') expect(after.get(s.key)).toBe(s.to);
			// A new item starts unrefined, and one more refine level can make a new one pointless.
			const [kind, slot] = s.key.split(':');
			const linked = kind === 'grade' ? `refine:${slot}` : kind === 'refine' ? `grade:${slot}` : '';
			if (kind === 'grade') expect(after.get(linked)).toBe('0');
			for (const other of steps) if (other.key !== s.key && other.key !== linked) expect(after.get(other.key), `${s.key} moved ${other.key}`).toBe(other.from);
		}
	});
	it('runs out of steps', () => {
		const b = initBuild(l);
		let n = 0;
		for (let s = nextSteps(b, GEMS, role); s.length; s = nextSteps(b, GEMS, role)) { s[0].apply(b); if (++n > 1000) throw new Error('endless'); }
		expect(grownGems(b, GEMS)).toEqual(Array(11).fill(MAX_GEM));
		expect(grownSlots(b).every((s) => s.honing === undefined || s.honing === MAX_HONING)).toBe(true);
	});
	it('sets all, refine and honing never below the conversion', () => {
		const b = maxed();
		expect(grownSlots(b).every((s) => s.piece!.refine === MAX_REFINE && s.piece!.itemLevel === 1825)).toBe(true);
		expect(grownSlots(b).every((s) => s.piece!.grade === 'sidereal' || s.special === 10)).toBe(true);
		expect(cp(b)).toBeGreaterThan(cp(base) * 1.2);
		for (const part of ['refine', 'phase'] as const) bumpAll(b, role, part, 'accessories', -20);
		for (const part of ['refine', 'honing'] as const) bumpAll(b, role, part, 'equipment', -30);
		expect(b.growth.refine).toEqual({});
		expect(Object.values(b.growth.infusion).every((x) => x.phase === 1)).toBe(true);
		expect(b.growth.honing).toEqual({});
	});
	it('replaces an item with an unrefined one of a higher grade, keeping honing and infusion', () => {
		const at = (b: Part2Build) => grownSlots(b).find((s) => s.id === 'head')!;
		const b = initBuild(l);
		bumpAll(b, role, 'refine', 'equipment', 1);
		bumpAll(b, role, 'honing', 'equipment', 1);
		const honing = at(b).honing;
		setGrade(b, 'head', 'ancient');
		expect(at(b)).toMatchObject({ honing, piece: { grade: 'ancient', refine: 0, itemLevel: 1800 } });
		bumpAll(b, role, 'refine', 'equipment', 5);
		expect(at(b).piece).toMatchObject({ refine: 5, itemLevel: 1825 });
		setGrade(b, 'head', null);
		expect(at(b).piece).toEqual(grownSlots(base).find((s) => s.id === 'head')!.piece);
		raiseGrade(b, 'equipment', 'ancient');
		raiseGrade(b, 'equipment', 'relic');
		expect(at(b).piece!.grade).toBe('ancient');
	});
	it('knows a changed section without its CP', () => {
		const b = initBuild(l);
		expect(SECTIONS.some(({ id }) => sectionChanged(b, base, id))).toBe(false);
		swapEngravings(b, 0, 1);
		expect(SECTIONS.filter(({ id }) => sectionChanged(b, base, id)).map(({ id }) => id)).toEqual(['engravings']);
		resetSection(b, base, 'engravings');
		expect(sectionChanged(b, base, 'engravings')).toBe(false);
	});
	it('lowers honing with one −1, also when the converted level rose after Max', () => {
		const b = initBuild(l);
		b.growth.honing.head = 25;
		bumpAll(b, roleOf(l), 'honing', 'equipment', -1);
		expect(grownSlots(b).find((s) => s.id === 'head')!.honing).toBe(24);
	});
	it('swaps two engravings with their relic levels; the slots keep theirs', () => {
		const b = initBuild(l), before = grownEngravings(b);
		swapEngravings(b, 0, 4);
		const after = grownEngravings(b);
		expect(after.map((e) => e.id)).toEqual([4, 1, 2, 3, 0].map((i) => before[i].id));
		expect(after.map((e) => e.slot)).toEqual(before.map((e) => e.slot));
		expect(after[0].books).toBe(before[4].books);
		// A level set after the swap follows the engraving back.
		setBooks(b, after[0].row, 4);
		swapEngravings(b, 0, 4);
		expect(b.growth.engravingOrder).toEqual([]);
		expect(grownEngravings(b)[4]).toMatchObject({ id: before[4].id, books: 4 });
	});
	it('changes an engraving at its relic level, which can then go down to 0', () => {
		const b = initBuild(l), own = grownEngravings(b)[0], to = 1118;
		setEngraving(b, 0, to);
		expect(grownEngravings(b)[0]).toMatchObject({ id: to, name: 'Grudge', books: own.books, minBooks: 0 });
		setBooks(b, 0, 0);
		expect(grownEngravings(b)[0].books).toBe(0);
		setEngraving(b, 0, own.id);
		expect(grownEngravings(b)).toEqual(grownEngravings(base));
	});
	it('makes only Ancient items special, not a Sidereal weapon', () => {
		const b = initBuild(l);
		raiseGrade(b, 'equipment', 'ancient');
		const plain = cp(b);
		b.growth.special.head = 10;
		// KR's #1 dealer gains 0.42% from it in lopec.kr's simulator, on a similar spread of items.
		expect((cp(b) / plain - 1) * 100).toBeGreaterThan(0.35);
		expect((cp(b) / plain - 1) * 100).toBeLessThan(0.5);
		setSpecial(b, 'equipment', 6);
		expect(grownSlots(b).filter((s) => s.special).length).toBe(8);
		setGrade(b, 'head', null);
		expect(grownSlots(b).find((s) => s.id === 'head')!.special).toBeUndefined();
		b.sidereal = { evolution: 10, infusion: 3, advanced: 40 };
		b.growth.special.weapon = 10;
		expect(grownSlots(b).find((s) => s.id === 'weapon')!.special).toBeUndefined();
	});
	it('splits and resets the changes by section', () => {
		const b = maxed();
		expect(Object.keys(onlySection(b, base, 'equipment').growth.infusion)).toEqual([]);
		expect(cp(onlySection(b, base, 'gems'))).toBeCloseTo(cp(base), 6);
		resetSection(b, base, 'accessories');
		expect(cp(b)).toBeCloseTo(cp(onlySection(maxed(), base, 'equipment')), 6);
		for (const { id } of SECTIONS) resetSection(b, base, id);
		expect(b.growth).toEqual(noGrowth());
	});
});

describe('slot levels', () => {
	it('go below what the stone gives, and climb one level at a time from there', () => {
		const b = initBuild(soulshan as unknown as Loadout);
		expect(grownEngravings(b)[0].slot).toBe(7);
		setSlotLevel(b, 0, 2);
		expect(grownEngravings(b)[0].slot).toBe(2);
		nextSteps(b, GEMS, 'dps').find((s) => s.key === 'slot:0')!.apply(b);
		expect(grownEngravings(b)[0].slot).toBe(3);
		setSlotLevel(b, 0, 7);
		expect(b.growth.engravingSlots).toEqual({});
		setSlotLevel(b, 0, 5);
		setSlotLevel(b, 4, 2);
		setStone(b, -1);
		expect(grownEngravings(b).map((e) => e.slot)).toEqual([0, 0, 0, 0, 2]);
	});
});

describe("the character's own engravings", () => {
	const ids = (b: Part2Build) => grownEngravings(b).map((e) => e.id);
	const start = () => initBuild(soulshan as unknown as Loadout);
	/** Two dealer engravings the character doesn't have. */
	const [x, y] = [1118, 1299, 1254, 1295, 1288, 1249, 1141].filter((id) => !start().engravings.some((e) => e.id === id));

	it('changes one at the same relic level', () => {
		const b = start(), { books } = b.engravings[0];
		setOwnEngraving(b, 0, x);
		expect(b.engravings[0]).toMatchObject({ id: x, books });
		expect(ids(b)[0]).toBe(x);
	});

	it('never leaves the same engraving in two slots', () => {
		const b = start(), [first, second] = b.engravings.map((e) => e.id);
		setEngraving(b, 1, x);
		setOwnEngraving(b, 0, x);
		expect(ids(b).slice(0, 2)).toEqual([x, second]);
		// The simulator takes the one Transfer freed, then Transfer puts it back.
		setEngraving(b, 1, first);
		b.engravings[0] = start().engravings[0];
		settleEngravings(b);
		expect(ids(b)).toEqual(start().engravings.map((e) => e.id));
	});

	it("keeps the simulator's other changes", () => {
		const b = start();
		setEngraving(b, 1, y);
		setOwnEngraving(b, 0, x);
		expect(ids(b).slice(0, 2)).toEqual([x, y]);
	});
});

it('settles an engraving that newer gear brings back while another slot holds it', () => {
	const l = soulshan as unknown as Loadout, plan = initBuild(l), now = initBuild(l), [a] = plan.engravings.map((e) => e.id);
	const free = [1118, 1109, 1141, 1249, 1299, 1247].find((id) => !plan.engravings.some((e) => e.id === id))!;
	setOwnEngraving(plan, 0, free);
	setEngraving(plan, 1, a);
	now.gear.head!.honing += 1;
	const moved = rebase(plan, initBuild(l), now);
	settleEngravings(moved);
	const ids = grownEngravings(moved).map((e) => e.id);
	expect(new Set(ids).size).toBe(ids.length);
	expect(ids).toContain(a);
});
