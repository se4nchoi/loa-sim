import { describe, expect, it } from 'vitest';
import brushann from '../upgrade-planner/fixtures/na-brushann.json';
import mira from '../upgrade-planner/fixtures/na-mira.json';
import yktra from '../upgrade-planner/fixtures/ce-yktra.json';
import type { Loadout } from '../upgrade-planner/types';
import { part2Cp, slotStat, type Part2Cp } from './cp';
import { KR_AVERAGE, sigilInfusion } from './scrolls';
import { initBuild, type Part2Build } from './sim';

const dealer = yktra as unknown as Loadout, support = brushann as unknown as Loadout, sidereal = mira as unknown as Loadout;
const TENS = Array<number>(11).fill(10);
const run = (l: Loadout, edit?: (b: Part2Build) => void, gems = TENS) => { const b = initBuild(l); edit?.(b); return part2Cp(l, b, gems); };
const ok = (r: Part2Cp) => { if (!('cp' in r)) throw new Error(r.missing); return r; };
const part = (r: Part2Cp, id: string) => ok(r).parts.find((p) => p.id === id)!.cp;

describe('part 2 item stats', () => {
	it.each([
		// Real KR tooltips. The last is a Sidereal weapon.
		['head', 1700, 103845], ['head', 1815, 197512], ['hand', 1810, 230035], ['weapon', 1800, 130516], ['halidom', 1770, 106078],
		['sigil', 1825, 141351], ['belt', 1790, 149782], ['neck', 1820, 231453], ['ear1', 1785, 165074], ['bracelet', 1680, 99338], ['weapon', 1865, 187707]
	] as const)('%s %i = %i', (id, lv, stat) => {
		expect(Math.abs(slotStat(id, lv) / stat - 1)).toBeLessThan(3e-5);
	});
});

describe('part 2 CP', () => {
	it.each([['dealer', dealer], ['support', support], ['Sidereal dealer', sidereal]] as const)('splits a %s into parts that add up', (_, l) => {
		const r = ok(run(l));
		expect(r.cp).toBeGreaterThan(3000);
		expect(r.parts.reduce((s, p) => s + p.cp, 0)).toBeCloseTo(r.cp, 6);
		expect(r.parts.every((p) => p.cp >= 0)).toBe(true);
	});
	it('follows gems', () => {
		// Published: 11 gems at Lv. 10 give +87.87%, at Lv. 12 +107.69%.
		const none = ok(run(dealer, undefined, Array(11).fill(0))).cp;
		expect(ok(run(dealer)).cp / none).toBeCloseTo(1.8787, 3);
		expect(ok(run(dealer, undefined, Array(11).fill(12))).cp / none).toBeCloseTo(2.077, 2);
		expect(part(run(dealer, undefined, Array(11).fill(0)), 'gems')).toBe(0);
	});
	it('follows the stone', () => {
		const none = run(dealer, (b) => { b.stone = -1; }), best = run(dealer, (b) => { b.stone = 0; });
		expect(part(none, 'stone')).toBe(0);
		expect(ok(best).cp).toBeGreaterThan(ok(none).cp);
	});
	it('counts the Sigil scroll', () => {
		expect(ok(run(dealer)).cp).toBeGreaterThan(ok(run(dealer, (b) => { b.bracelet = null; })).cp * 1.02);
	});
	it('gives an engraving its published values', () => {
		// Grudge at relic Lv. 4: 21%, and 26.25% in a slot at Lv. 7.
		const grudge = (stone: number) => ok(run(dealer, (b) => { b.engravings = [{ id: 1118, name: 'Grudge', books: 4 }]; b.stone = stone; })).cp;
		expect(grudge(0) / grudge(-1)).toBeCloseTo(1.2625 / 1.21, 6);
	});
	it('follows refining, honing and infusion after the update', () => {
		for (const l of [dealer, support]) {
			const own = ok(run(l)).cp;
			const gain = (edit: Parameters<typeof run>[1]) => (ok(run(l, edit)).cp / own - 1) * 100;
			expect(gain((b) => { b.growth.refine.halidom = 1; })).toBeGreaterThan(0);
			expect(gain((b) => { b.growth.honing.belt = 10; })).toBeGreaterThan(0);
			expect(gain((b) => { b.growth.infusion.sigil = { phase: 1, lines: [null, null, null] }; })).toBeLessThan(0);
			expect(gain((b) => { b.growth.infusion.halidom = { phase: 11, lines: [null, null, null] }; })).toBeCloseTo(2.33, 0);
		}
	});
	it('counts the KR average as what KR characters got from it', () => {
		// Averaged over the Sigil grades those characters had, as the lines add up with the Sigil's.
		const grades = Array.from({ length: 12 }, (_, i) => 8 + i);
		const gain = (slot: 'bracelet' | 'halidom') => grades.reduce((sum, g) => {
			const cp = (edit?: (b: Part2Build) => void) => ok(run(dealer, (b) => { b.growth.infusion.sigil = sigilInfusion(g); edit?.(b); })).cp;
			return sum + (cp((b) => { b.growth.infusion[slot] = KR_AVERAGE[slot]; }) / cp() - 1) * 100;
		}, 0) / grades.length;
		expect(Math.abs(gain('halidom') - 2.02)).toBeLessThan(0.15);
		expect(Math.abs(gain('bracelet') - 0.75)).toBeLessThan(0.1);
	});
	it('follows the Ark Grid', () => {
		for (const l of [dealer, support]) {
			const own = ok(run(l)).cp;
			const cut = ok(run(l, (b) => { for (const c of b.arkGrid) for (const g of c.gems) g.opts = []; }));
			expect(cut.cp).toBeLessThan(own);
			// Without astrogems every core falls below 10P and does nothing.
			expect(part(run(l, (b) => { for (const c of b.arkGrid) c.gems = []; }), 'arkGrid')).toBe(0);
			expect(ok(run(l, (b) => { for (const c of b.arkGrid) c.grade = 'relic'; })).cp).toBeLessThanOrEqual(own);
		}
	});
	it('names what it can’t count', () => {
		const swap = (id: number, name: string) => run(dealer, (b) => { b.engravings[4] = { id, name, books: 4 }; });
		expect(ok(swap(1303, 'Precise Dagger')).gaps).toEqual(['Precise Dagger counted as a typical engraving']);
		expect(ok(swap(1109, 'Spirit Absorption')).gaps).toEqual(['Without Spirit Absorption']);
		expect(ok(run(sidereal, (b) => { Object.assign(b.sidereal!, { evolution: 8, infusion: 3 }); })).gaps).toEqual(['Without the Elgic 3 weapon’s bonus']);
		expect(run(dealer, (b) => { delete b.gear.head; })).toHaveProperty('missing');
		expect(run(sidereal, (b) => { Object.assign(b.sidereal!, { evolution: 7, infusion: 1 }); })).toHaveProperty('missing');
	});
});
