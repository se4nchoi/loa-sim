import { describe, expect, it } from 'vitest';
import { initBuild } from '../part2/sim';
import { part2Cp } from '../part2/cp';
import { isStoredLoadout } from '../stored-loadout';
import { raidLoadouts } from '../bible-data';
import { asRole, withScoredRole } from './as-role';
import { baselineParts, PartType } from './cp';
import drkuul from './fixtures/ce-drkuuljulian.json';
import yktra from './fixtures/ce-yktra.json';
import brushann from './fixtures/na-brushann.json';
import mira from './fixtures/na-mira.json';
import soulshan from './fixtures/na-soulshan.json';
import { roleOf } from './roles';
import { gemParts, initSimState, simulate } from './simulate';
import type { Loadout } from './types';

const GEMS = [10, 10, 10, 9, 9, 9, 9, 8, 8, 8, 7];
describe.each(Object.entries({ brushann, soulshan, mira, yktra, drkuul }))('%s', (_, json) => {
	const l = json as unknown as Loadout, own = l.battlePoint.isSupport;

	it("rebuilds bible's parts in its own role", () => {
		const totals = (x: Loadout) => x.battlePoint.parts.reduce<Record<number, number>>((m, p) => ({ ...m, [p.type]: (m[p.type] ?? 0) + (p.value ?? p.max ?? 0) }), {});
		const real = totals(l), rebuilt = totals(asRole(l, own));
		for (const type of new Set([...Object.keys(real), ...Object.keys(rebuilt)]).values())
			expect(Math.abs((real[+type] ?? 0) - (rebuilt[+type] ?? 0)), `part ${type}`).toBeLessThan(1);
		expect(asRole(l, own).combatPower!.score).toBeCloseTo(roleOf(l).score(baselineParts(l)), 1);
	});

	it('scores far lower as the other role, and simulates from there', () => {
		const other = asRole(l, !own), base = initSimState(other);
		expect(other.battlePoint.isSupport).toBe(!own);
		expect(isStoredLoadout(other)).toBe(true);
		expect(other.combatPower!.score).toBeGreaterThan(0);
		expect(other.combatPower!.score).toBeLessThan(l.combatPower!.score / 2);
		expect(simulate(other, base, base).cp).toBeCloseTo(other.combatPower!.score, 6);
		const part2 = [l, other].map((x) => part2Cp(x, initBuild(x), GEMS));
		expect('cp' in part2[1] && 'cp' in part2[0] && part2[1].cp < part2[0].cp).toBe(true);
	});

	it('keeps a T3 gem T3', () => {
		const old = structuredClone(l), gem = old.battlePoint.parts.find((p) => p.type === PartType.Gem)!;
		Object.assign(gem, { id: 65022100, value: roleOf(l).gemT3[9] });
		const other = asRole(old, !own);
		expect(gemParts(other)[0]).toMatchObject({ tier: 'T3', level: 10 });
		expect(gemParts(other)[0].part.value).toBe(roleOf(other).gemT3[9]);
		expect(gemParts(other)[1].tier).toBe('T4');
	});

	it('gets its role back when bible lists it as the other one', () => {
		const mislabelled = { ...asRole(l, !own), forced: undefined, combatPower: l.combatPower };
		const fixed = withScoredRole(mislabelled), base = initSimState(fixed);
		expect(fixed.battlePoint.isSupport).toBe(own);
		expect(fixed.forced).toBeUndefined();
		expect(fixed.combatPower).toEqual(l.combatPower);
		expect(Math.abs(roleOf(fixed).score(baselineParts(fixed)) - l.combatPower!.score)).toBeLessThan(1);
		expect(simulate(fixed, base, base).cp).toBeCloseTo(l.combatPower!.score, 1);
	});

	it('keeps its role when the gear does not give the score', () => {
		const off = { ...asRole(l, !own), combatPower: { ...l.combatPower!, score: l.combatPower!.score * 1.5 } };
		expect(withScoredRole(off)).toBe(off);
		expect(withScoredRole(l)).toBe(l);
		const wrongId = { ...l, combatPower: { id: own ? 1 : 2, score: roleOf(l).score(baselineParts(l)) } };
		expect(withScoredRole(wrongId)).toBe(wrongId);
		const odd = { ...off, items: [{ id: 1, slot: 'neck' }] } as unknown as Loadout;
		expect(withScoredRole(odd)).toBe(odd);
	});

	it("reads the same gear, so switching back loses nothing", () => {
		expect(asRole(asRole(l, !own), own).items).toEqual(l.items);
		expect(initBuild(asRole(l, !own))).toMatchObject({ gear: initBuild(l).gear, engravings: initBuild(l).engravings });
	});
});

it('a DPS and a support raid listed as each other load as what they are', () => {
	const dps = yktra as unknown as Loadout, support = brushann as unknown as Loadout;
	const swapped = (l: Loadout) => ({ ...asRole(l, !l.battlePoint.isSupport), forced: undefined, type: 'ark_passive', classification: 'most_recent_raid', combatPower: l.combatPower });
	const r = raidLoadouts([swapped(dps), swapped(support)]);
	const both = [r.loadout!, r.otherRole!.current!].map((l) => [l.battlePoint.isSupport, l.combatPower!.score]);
	expect(both).toEqual([[false, dps.combatPower!.score], [true, support.combatPower!.score]]);
});

it('one raid seen as both roles is one build; a mislabelled raid beside a right one is its own', () => {
	const support = { ...(brushann as unknown as Loadout), type: 'ark_passive' }, dps = { ...(yktra as unknown as Loadout), type: 'ark_passive' };
	const as = (l: Loadout, classification: string) => ({ ...l, classification });
	const swapped = (l: Loadout) => ({ ...asRole(l, !l.battlePoint.isSupport), forced: undefined, combatPower: l.combatPower });
	const views = raidLoadouts([as(support, 'most_recent_raid'), as(swapped(support), 'raid_merged'), as(support, 'raid_merged')]);
	expect(views.loadouts!.estimated!.battlePoint.isSupport).toBe(true);
	expect(views.otherRole).toBeUndefined();
	const beside = raidLoadouts([as(dps, 'most_recent_raid'), as(swapped(support), 'most_recent_raid')]);
	const shown = [beside.loadout!, beside.otherRole?.current].map((l) => l && [l.battlePoint.isSupport, l.combatPower!.score]);
	expect(shown[0]).toEqual([false, dps.combatPower!.score]);
	expect(beside.loadouts!.current).toMatchObject({ classId: dps.classId });
	expect(shown[1]).toEqual([true, support.combatPower!.score]);
});
