import { describe, expect, it } from 'vitest';
import brushann from '../upgrade-planner/fixtures/na-brushann.json';
import soulshan from '../upgrade-planner/fixtures/na-soulshan.json';
import type { Loadout } from '../upgrade-planner/types';
import { roleOf } from './convert';
import { part2Cp } from './cp';
import { grownGems, grownSlots, initBuild, MAX_GEM, MAX_HONING, MAX_REFINE, noGrowth, type Part2Build } from './sim';
import { bumpAll, maxSection, nextSteps, onlySection, raiseGrade, resetSection, setGrade, SECTIONS } from './steps';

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
