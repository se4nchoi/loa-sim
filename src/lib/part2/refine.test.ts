import { describe, expect, it } from 'vitest';
import mira from '../upgrade-planner/fixtures/na-mira.json';
import type { Loadout } from '../upgrade-planner/types';
import { part2Cp } from './cp';
import { DEFAULT_REFINE_LINE, refineLines, refineValue, type RefineEffect } from './refine';
import { grownSlots, initBuild, type Part2Build } from './sim';

const l = mira as unknown as Loadout;
const TENS = Array<number>(11).fill(10);
const ELGIC_4 = { evolution: 10, infusion: 3 };
const run = (edit?: (b: Part2Build) => void) => { const b = initBuild(l); Object.assign(b.sidereal!, ELGIC_4); edit?.(b); const r = part2Cp(l, b, TENS); if (!('cp' in r)) throw new Error(r.missing); return r; };
const gain = (edit: (b: Part2Build) => void) => (run(edit).cp / run().cp - 1) * 100;

describe('refine effects', () => {
	it.each([
		// Lines on public KR characters.
		['head', 0, 'attack', 3, '+200'], ['head', 0, 'attack', 2, '+360'], ['head', 1, 'weapon', 0, '+0.30%'], ['neck', 1, 'weapon', 1, '+0.20%'],
		['head', 2, 'weapon', 0, '+0.40%'], ['ear1', 2, 'weapon', 1, '+0.26%'], ['head', 3, 'stat', 1, '+2,600'],
		['weapon', 0, 'weapon', 0, '+0.90%'], ['sigil', 2, 'weapon', 1, '+0.80%'], ['vambraces', 1, 'weapon', 2, '+0.54%'], ['weapon', 2, 'focus', 0, '+45'],
		['finger2', 2, 'focus', 2, '+9'], ['halidom', 0, 'stat', 2, '+7,020'], ['sigil', 1, 'attack', 0, '+1,800']
	] as [Parameters<typeof refineValue>[0], number, RefineEffect, number, string][])('%s line %i: %s %i is %s', (slot, i, effect, roll, text) => {
		expect(refineValue(slot, i, { effect, roll }, 'dps').text).toBe(text);
	});
	it('gives one line per refine level, only to Ancient items and Elgic 4 weapons', () => {
		const b = initBuild(l);
		Object.assign(b.sidereal!, ELGIC_4);
		for (const s of grownSlots(b)) {
			const lines = refineLines(s);
			expect(lines.length).toBe(s.piece!.grade === 'ancient' || s.elgic === 4 ? s.piece!.refine : 0);
			expect(lines.every((x) => x === DEFAULT_REFINE_LINE)).toBe(true);
		}
	});
	it('counts them, and better rolls more', () => {
		expect(run().parts.find((p) => p.id === 'refine')!.cp).toBeGreaterThan(0);
		const top = gain((b) => { b.growth.refineLines.weapon = Array.from({ length: 5 }, () => ({ effect: 'weapon', roll: 0 })); });
		expect(top).toBeGreaterThan(1);
		expect(gain((b) => { b.growth.refineLines.head = [null, null, null]; })).toBeLessThan(0);
	});
});

describe('against lopec.kr’s simulator (2026-12-29)', () => {
	it('an Elgic 4 weapon keeps its bonus below refine 5', () => {
		const unrefined = run((b) => { b.sidereal!.evolution = 9; });
		// Five refine levels and their lines are worth 5% there with top rolls; the bonus alone would be another 8%.
		expect((1 - unrefined.cp / run().cp) * 100).toBeGreaterThan(1.5);
		expect((1 - unrefined.cp / run().cp) * 100).toBeLessThan(5);
		expect(unrefined.gaps).toEqual([]);
	});
	it('a core loses the most below 17P and 14P', () => {
		// An Order Sun core with three astrogems, two, one or none.
		const lost = [3, 2, 0].map((n) => gain((b) => { b.arkGrid[0].gems = b.arkGrid[0].gems.slice(0, n); }));
		expect(lost[0]).toBeLessThan(-3);
		expect(lost[1]).toBeLessThan(lost[0]);
		expect(lost[2]).toBeLessThan(-8);
	});
});
