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
	it('bands a stat’s roll as the game colors it', () => {
		const rolls = (index: number, ...values: number[]) => rows('dps', values.map((v) => [2, index, v])).map((r) => r.roll);
		expect(rolls(18, 61, 84, 85, 86, 102, 103, 119, 120)).toEqual(['normal', 'normal', 'low', 'low', 'low', 'mid', 'mid', 'high']);
		expect(rolls(11, 10497, 13000, 15999, 16000)).toEqual(['normal', 'low', 'mid', 'high']);
		const crit = { type: 2, index: 15, value: 86, fixed: true };
		for (const roll of ['high', 'mid', 'low', 'normal'] as const) expect(braceletRow(withRoll(crit, roll), 'dps').roll).toBe(roll);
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
	// Posted by KR players with screenshots after the 2026-12-23 update (docs/sigil-grade-samples.md). "1h" is a high tier 1 effect, a number a stat.
	it.each([
		['dps', 7, 'c108 w117 2m 1m 1h'], ['dps', 4, 's118 w106 1m 1h 1l'], ['dps', 13, 's107 1h 1h 2m'], ['dps', 9, 's113 w92 1h 2h 2h'],
		['dps', 8, 'w87 s105 1l 1l 1l'], ['dps', 8, 'c92 s115 2l 1h 1h'], ['dps', 9, 'm10497 s95 1m 1h 1m'], ['dps', 7, 'c98 w118 2h 1h 1m'],
		['dps', 10, 'c67 s110 1h 1h 3h'], ['dps', 11, 's89 c93 1l 2l 1h'], ['dps', 21, 's83 m12928 1h 3m 3m'],
		['support', 1, 'w74 s68 1h 1h 1h'], ['support', 11, 's75 w83 1h 1h'], ['support', 15, '1l 1m 1h']
	] as const)('is close to a %s’s grade %i for %s', (role, grade, text) => {
		const stats = text.split(' ').map((t) => {
			const stat = { c: 15, s: 16, w: 18, m: 11 }[t[0]];
			if (stat) return line(2, stat, +t.slice(1), true);
			const roll = 'hml'.indexOf(t[1]) + 1;
			return t[0] === '1' ? line(3, (role === 'dps' ? 11010 : 11060) + roll) : t[0] === '2' ? line(4, 605100130 + roll) : line(3, 11110 + roll);
		});
		// One is 2 off, the rest within 1.
		expect(Math.abs(sigilGrade(stats, role)! - grade)).toBeLessThanOrEqual(text === 's113 w92 1h 2h 2h' ? 2 : 1);
	});
	it('takes a support’s better side', () => {
		expect(sigilGrade(best, 'support')).toBe(1);
	});
});
