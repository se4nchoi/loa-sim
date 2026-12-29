import { describe, expect, it } from 'vitest';
import brushann from '../upgrade-planner/fixtures/na-brushann.json';
import mira from '../upgrade-planner/fixtures/na-mira.json';
import yktra from '../upgrade-planner/fixtures/ce-yktra.json';
import type { Loadout } from '../upgrade-planner/types';
import { convertLoadout, withHoning } from './convert';
import { part2Cp, slotStat } from './cp';

const dealer = yktra as unknown as Loadout;
const cpOf = (l: Loadout) => part2Cp(l, convertLoadout(l));
const value = (l: Loadout) => { const r = cpOf(l); return 'cp' in r ? r.cp : NaN; };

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
	it('rises with honing and a better stone', () => {
		const base = value(dealer);
		const weapon = dealer.items!.find((i) => i.slot === 'weapon')!.data.honing as number;
		expect(value(withHoning(dealer, 'weapon', weapon + 1))).toBeGreaterThan(base);
		const stone = structuredClone(dealer);
		for (const e of stone.items!.find((i) => i.slot === 'ability_stone')!.data.engravings as { nodes: number }[]) e.nodes = 10;
		expect(value(stone)).toBeGreaterThan(base);
	});
	it('says what is missing instead of guessing', () => {
		expect(cpOf(brushann as unknown as Loadout)).toEqual({ missing: 'support values' });
		expect(cpOf(mira as unknown as Loadout)).toEqual({ missing: 'Sidereal weapon stats' });
		expect(cpOf({ ...dealer, items: [] })).toHaveProperty('missing');
	});
});
