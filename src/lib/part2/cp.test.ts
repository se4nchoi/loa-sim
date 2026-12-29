import { describe, expect, it } from 'vitest';
import brushann from '../upgrade-planner/fixtures/na-brushann.json';
import mira from '../upgrade-planner/fixtures/na-mira.json';
import yktra from '../upgrade-planner/fixtures/ce-yktra.json';
import type { Loadout } from '../upgrade-planner/types';
import { convertLoadout } from './convert';
import { part2Cp, slotStat } from './cp';
import { gearAt, initBuild, type Part2Build } from './sim';

const dealer = yktra as unknown as Loadout;
const build = (l: Loadout, edit?: (b: Part2Build) => void) => { const b = initBuild(convertLoadout(l)); edit?.(b); return b; };
const cpOf = (l: Loadout, edit?: (b: Part2Build) => void) => part2Cp(l, build(l, edit));
const value = (l: Loadout, edit?: (b: Part2Build) => void) => { const r = cpOf(l, edit); return 'cp' in r ? r.cp : NaN; };

describe('part 2 item stats', () => {
	it.each([
		// Real KR tooltips, 2026-12-29.
		['head', 1700, 103845], ['head', 1815, 197512], ['hand', 1810, 230035], ['weapon', 1800, 130516], ['halidom', 1770, 106078],
		['sigil', 1825, 141351], ['belt', 1790, 149782], ['neck', 1820, 231453], ['ear1', 1785, 165074], ['bracelet', 1680, 99338]
	] as const)('%s %i = %i', (id, lv, stat) => {
		expect(Math.abs(slotStat(id, lv) / stat - 1)).toBeLessThan(3e-5);
	});
});

describe('part 2 CP', () => {
	it('estimates a full dealer', () => {
		// 5,706 before; the value is pinned so a table edit shows up.
		expect(value(dealer)).toBeCloseTo(5918.02, 1);
	});
	it('rises with every kind of edit', () => {
		const base = value(dealer);
		const slot = (b: Part2Build, id: string) => b.slots.find((s) => s.id === id)!;
		expect(value(dealer, (b) => { slot(b, 'belt').honing = 10; })).toBeGreaterThan(base);
		expect(value(dealer, (b) => { slot(b, 'sigil').piece = gearAt(1825); })).toBeGreaterThan(base);
		expect(value(dealer, (b) => { slot(b, 'neck').piece = gearAt(1825); })).toBeGreaterThan(base);
		expect(value(dealer, (b) => { b.engravings[4].slot = 7; })).toBeGreaterThan(base);
		// Published: 11 gems from Lv. 10 to Lv. 12 give +10.55%.
		expect(value(dealer, (b) => { b.gems.fill(12); }) / value(dealer, (b) => { b.gems.fill(10); })).toBeCloseTo(1.1055, 3);
		expect(value(dealer, (b) => { b.gems.fill(10); }) / value(dealer, (b) => { b.gems.fill(0); })).toBeCloseTo(1.8787, 3);
	});
	it('has a value for everything at its maximum', () => {
		const max = value(dealer, (b) => {
			for (const s of b.slots) { s.piece = gearAt(1825); if (s.honing !== undefined) s.honing = 25; }
			for (const e of b.engravings) { e.books = 4; e.slot = 7; }
			b.gems.fill(12);
		});
		expect(max).toBeGreaterThan(10000);
	});
	it('says what is missing instead of guessing', () => {
		expect(cpOf(brushann as unknown as Loadout)).toEqual({ missing: 'support values' });
		expect(cpOf(mira as unknown as Loadout)).toEqual({ missing: 'Sidereal weapon stats' });
		expect(cpOf({ ...dealer, items: [] })).toHaveProperty('missing');
	});
});
