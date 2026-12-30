import { describe, expect, it } from 'vitest';
import { braceletChoices, braceletRow, infusionValue, scrollInfusion, sigilGrade, sigilInfusion, withRoll, type Infusion, type InfusionSlot } from './scrolls';

type Role = 'dps' | 'support';
const values = (slot: InfusionSlot, x: Infusion, role: Role) => x.lines.flatMap((l) => (l ? [infusionValue(slot, l, x.phase, role).value] : []));
const pcts = (grade: number, role: Role) => values('neck', scrollInfusion(grade), role);

describe('accessory scrolls', () => {
	it('gives the lines seen on KR accessories', () => {
		expect(scrollInfusion(4)).toEqual({ phase: 5, lines: [{ effect: 'power', roll: 0 }, { effect: 'power', roll: 3 }, { effect: 'damage', roll: 4 }] });
		expect(pcts(4, 'dps')).toEqual([0.8, 0.24, 0.12]);
		expect(pcts(2, 'dps')).toHaveLength(2);
		expect(pcts(3, 'dps')).toEqual([0.7, 0.7, 0.7]);
		expect(pcts(5, 'dps')).toEqual([0.48, 0.19, 0.1]);
		expect(pcts(4, 'support')).toEqual([0.27, 0.08, 0.04]);
	});
});

describe('infusionValue', () => {
	it('gives the flat lines seen on KR characters', () => {
		const at = (slot: InfusionSlot, effect: 'attack' | 'stat', roll: number, phase: number) => infusionValue(slot, { effect, roll }, phase, 'dps').value;
		expect([at('bracelet', 'attack', 0, 4), at('bracelet', 'attack', 2, 2), at('neck', 'stat', 0, 3), at('bracelet', 'stat', 3, 6)]).toEqual([1566, 322, 7371, 1977]);
		expect([at('halidom', 'attack', 0, 2), at('halidom', 'attack', 4, 2), at('halidom', 'stat', 1, 3), at('sigil', 'stat', 4, 3)]).toEqual([3737, 598, 11050, 3315]);
	});
});

describe('bracelet lines', () => {
	const rows = (role: 'dps' | 'support', stats: [number, number, number][]) => stats.map(([type, index, value]) => braceletRow({ type, index, value }, role));
	it('puts each line in its published tier', () => {
		expect(rows('dps', [[2, 15, 86], [4, 605100173, 0], [3, 11043, 5], [3, 11061, 5], [2, 76, 680], [2, 11, 12000]]).map((r) => r.tier)).toEqual(['2+', '2', '1', '4', '2', '5']);
	});
	it('uses the support list for supports', () => {
		const list = rows('support', [[3, 11081, 5], [54, 0, 400], [3, 11123, 5], [2, 15, 90]]);
		expect(list.map((r) => r.tier)).toEqual(['1', '2', '3+', null]);
		expect(list[1].text).toBe('Ally Atk. Power Enhancement Effect +4%');
	});
	it('offers every tiered line once, best first', () => {
		for (const role of ['dps', 'support'] as const) {
			const list = braceletChoices(role);
			expect(new Set(list.map((c) => c.key)).size).toBe(list.length);
			expect(list.every((c) => !c.text.startsWith('Other'))).toBe(true);
			expect([...new Set(list.map((c) => c.tier))]).toEqual(role === 'dps' ? ['1', '2+', '2', '3+', '3', '4', '5', null] : ['1', '2', '3+', '3', '4', null]);
		}
	});
});

describe('Sigil scroll', () => {
	const line = (type: number, index: number, value = 0, fixed = false) => ({ type, index, value, fixed });
	const best = [line(2, 15, 120, true), line(2, 16, 120, true), line(3, 11011), line(3, 11021), line(3, 11041)];
	it('gives the lines seen in KR Sigil slots', () => {
		const pcts = (grade: number, role: 'dps' | 'support') => [sigilInfusion(grade).phase, ...values('sigil', sigilInfusion(grade), role)];
		expect(pcts(8, 'dps')).toEqual([11, 3.75, 2.77, 2.77]);
		expect(pcts(13, 'dps')).toEqual([7, 2.85, 1.06, 0.62]);
		expect(pcts(14, 'dps')).toEqual([6, 1.94, 1.94, 0.7]);
		expect(pcts(10, 'support')).toEqual([10, 1.17, 0.42, 0.86]);
		expect(pcts(19, 'support')).toEqual([2, 0.2, 0.17, 0.12]);
	});
	it('runs from grade 1 to 21, and needs imbued effects', () => {
		expect(sigilGrade(best, 'dps')).toBe(1);
		expect(sigilGrade([line(2, 27, 1)], 'dps')).toBe(21);
		expect(sigilGrade(best.slice(0, 2), 'dps')).toBeNull();
	});
	it('gets worse with lower rolls', () => {
		const low = best.map((s) => withRoll(s, 'low'));
		expect(low.map((s) => braceletRow(s, 'dps').roll)).toEqual(Array(5).fill('low'));
		expect(sigilGrade(low, 'dps')).toBeGreaterThan(sigilGrade(best, 'dps')!);
	});
	it('takes a support’s better side', () => {
		expect(sigilGrade(best, 'support')).toBe(1);
	});
});
