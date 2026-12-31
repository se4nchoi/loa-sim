import { beforeEach, describe, expect, it } from 'vitest';
import { cleanReport } from './report';
import { reportSnapshots, typedCharacter } from './report-snapshots';
import { listSavedCharacters, saveCharacter, setForced } from './saved-character';
import { asRole } from './upgrade-planner/as-role';
import { raidLoadouts } from './bible-data';
import { sameBaseline } from './upgrade-planner/saved-simulations';
import brushann from './upgrade-planner/fixtures/na-brushann.json';
import yktra from './upgrade-planner/fixtures/ce-yktra.json';
import type { Loadout } from './upgrade-planner/types';

const store = new Map<string, string>();
Object.assign(globalThis, {
	localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) },
	sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} }
});
beforeEach(() => store.clear());

const raid = (json: unknown, lastUpdated: number) => ({ ...(json as Loadout), type: 'ark_passive', classification: 'most_recent_raid', lastUpdated }) as Loadout;
const mislabelled = (l: Loadout) => ({ ...asRole(l, !l.battlePoint.isSupport), forced: undefined, combatPower: l.combatPower }) as Loadout;
const save = (listed: Loadout[]) => saveCharacter({ name: 'Pinnball', region: 'CE', header: null, ...raidLoadouts(listed) });

describe('snapshots in a report', () => {
	it('finds the character however it was typed', () => {
		save([raid(yktra, 1)]);
		for (const typed of ['CE / Pinnball', 'ce/pinnball', ' Pinnball ', 'CE Pinnball']) expect(typedCharacter(typed)?.name, typed).toBe('Pinnball');
		for (const typed of ['', 'NA/Pinnball', 'my main', 'Pinn']) expect(typedCharacter(typed), typed).toBeUndefined();
		saveCharacter({ name: 'Pinnball', region: 'NA', header: null, ...raidLoadouts([raid(yktra, 1)]) });
		expect(typedCharacter('Pinnball')).toBeUndefined();
		expect(typedCharacter('NA/Pinnball')?.region).toBe('NA');
	});

	it('does not list an imported forced build as a snapshot of bible’s', () => {
		const forced = asRole(yktra as unknown as Loadout, true);
		saveCharacter({ name: 'Pinnball', region: 'CE', header: null, loadout: forced, loadouts: { current: forced }, loadoutKind: 'current' });
		expect(reportSnapshots(listSavedCharacters()[0]).map((s) => s.source)).toEqual(['forced']);
	});

	it('does not change which saved plans belong to a build', () => {
		const l = yktra as unknown as Loadout;
		expect(sameBaseline(l, { ...l, roleCorrected: true })).toBe(true);
		expect(sameBaseline(l, { ...l, itemLevel: 1 })).toBe(false);
	});

	it('says what each one is, and which had its role corrected', () => {
		const dps = raid(yktra, 2), support = raid(brushann, 1);
		save([mislabelled(dps), mislabelled(support)]);
		expect(reportSnapshots(listSavedCharacters()[0])).toEqual([
			{ source: 'current', support: false, cp: dps.combatPower!.score, cpId: 1, at: 2, shown: true, corrected: true },
			{ source: 'saved current', support: true, cp: support.combatPower!.score, cpId: 2, at: 1, shown: undefined, corrected: true }
		]);
	});

	it('names a forced role as such', () => {
		save([raid(yktra, 1)]);
		const c = setForced('ce/pinnball', asRole(yktra as unknown as Loadout, true))!;
		expect(reportSnapshots(c).map((s) => [s.source, s.support, s.shown])).toEqual([['forced', true, true], ['current', false, undefined]]);
	});

	it('keeps only well-formed rows on the server', () => {
		const good = { source: 'current', support: true, cp: 5694.82, cpId: 1, at: 1 };
		const clean = (snapshots: unknown) => {
			const r = cleanReport({ kind: 'bug', title: 'title', body: 'details', snapshots });
			return 'report' in r ? r.report.snapshots : r.error;
		};
		expect(clean([good, { ...good, source: '@octocat' }, { ...good, support: 'x' }, null, { ...good, cp: 'x', at: 1e99, note: 'hi' }]))
			.toEqual([{ ...good }, { source: 'current', support: true, cpId: 1 }]);
		expect(clean('nope')).toBeUndefined();
		expect(clean(Array(50).fill(good))).toHaveLength(12);
	});
});
