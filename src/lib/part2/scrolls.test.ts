import { describe, expect, it } from 'vitest';
import { braceletChoices, braceletRow, scrollContents } from './scrolls';

const pcts = (grade: number, role: 'dps' | 'support') => scrollContents(grade, role).lines.map((l) => l.pct);

describe('scrollContents', () => {
	it('gives the lines seen on KR accessories', () => {
		expect(scrollContents(4, 'dps')).toEqual({ phase: 5, lines: [{ name: 'Skill Power', pct: 0.8 }, { name: 'Skill Power', pct: 0.24 }, { name: 'Skill Damage', pct: 0.12 }] });
		expect(pcts(3, 'dps')).toEqual([0.7, 0.7, 0.7]);
		expect(pcts(5, 'dps')).toEqual([0.48, 0.19, 0.1]);
		expect(pcts(4, 'support')).toEqual([0.27, 0.08, 0.04]);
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
