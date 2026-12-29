import { describe, expect, it } from 'vitest';
import soulshan from '../upgrade-planner/fixtures/na-soulshan.json';
import type { Loadout } from '../upgrade-planner/types';
import { braceletRows, scrollContents } from './scrolls';

const pcts = (grade: number, role: 'dps' | 'support') => scrollContents(grade, role).lines.map((l) => l.pct);

describe('scrollContents', () => {
	it('gives the lines seen on KR accessories', () => {
		expect(scrollContents(4, 'dps')).toEqual({ phase: 5, lines: [{ name: 'Skill Power', pct: 0.8 }, { name: 'Skill Power', pct: 0.24 }, { name: 'Skill Damage', pct: 0.12 }] });
		expect(pcts(3, 'dps')).toEqual([0.7, 0.7, 0.7]);
		expect(pcts(5, 'dps')).toEqual([0.48, 0.19, 0.1]);
		expect(pcts(4, 'support')).toEqual([0.27, 0.08, 0.04]);
	});
});

describe('braceletRows', () => {
	const withStats = (isSupport: boolean, stats: { type: number; index: number; value: number }[]) => {
		const l = structuredClone(soulshan) as unknown as Loadout;
		l.battlePoint.isSupport = isSupport;
		l.items = [{ slot: 'bracelet', id: 213400033, data: { type: 'bracelet', stats } }] as unknown as Loadout['items'];
		return braceletRows(l);
	};
	it('puts each line in its published tier', () => {
		expect(withStats(false, [
			{ type: 2, index: 15, value: 86 }, { type: 4, index: 605100173, value: 0 }, { type: 3, index: 11043, value: 5 }, { type: 3, index: 11061, value: 5 }, { type: 2, index: 76, value: 680 }, { type: 2, index: 11, value: 12000 }
		]).map((r) => r.tier)).toEqual(['2+', '2', '1', '4', '2', '5']);
	});
	it('uses the support list for supports', () => {
		const rows = withStats(true, [{ type: 3, index: 11081, value: 5 }, { type: 54, index: 0, value: 400 }, { type: 3, index: 11123, value: 5 }, { type: 2, index: 15, value: 90 }]);
		expect(rows.map((r) => r.tier)).toEqual(['1', '2', '3+', null]);
		expect(rows[1].text).toBe('Ally Atk. Power Enhancement Effect +4%');
	});
	it('has text for every line it is given', () => {
		expect(braceletRows(soulshan as unknown as Loadout).every((r) => r.text && !r.text.startsWith('Other'))).toBe(true);
	});
});
