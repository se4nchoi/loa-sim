import { beforeEach, describe, expect, it } from 'vitest';
import { characterKey, listSavedCharacters, saveCharacter, eraseSnapshot, setLoadoutKind, setSnapshot } from './saved-character';
import { raidLoadouts } from './bible-data';
import { listSnapshots } from './snapshot-history';
import type { Loadout } from './upgrade-planner/types';

// A small in-memory localStorage for the node test environment.
const store = new Map<string, string>();
Object.assign(globalThis, {
	localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) },
	sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} }
});

const lo = (score: number) => ({ type: 'ark_passive', classId: 'blade', itemLevel: 1805, battlePoint: { isSupport: false, parts: [{ type: 1, value: 10000 }] }, combatPower: { id: 1, score } }) as unknown as Loadout;

describe('setLoadoutKind', () => {
	beforeEach(() => store.clear());
 it('ignores malformed storage roots and repairs a broken selected loadout from a valid saved baseline', () => {
  for (const value of [{}, null, [null, {}, 'bad']]) {
   store.set('loa-sim:characters', JSON.stringify(value));
   expect(() => listSavedCharacters()).not.toThrow();
   expect(listSavedCharacters()).toEqual([]);
  }
  store.set('loa-sim:characters', JSON.stringify([{
   name: 'Old', region: 'NA', savedAt: 1, header: null,
   snapshotId: 'broken-selection', loadoutKind: 'estimated',
   loadout: { battlePoint: { parts: null } }, loadouts: { current: lo(1234), estimated: {} }
  }]));
  expect(listSavedCharacters()[0].loadout?.combatPower?.score).toBe(1234);
  expect(listSavedCharacters()[0].loadouts?.estimated).toBeUndefined();
  expect(listSavedCharacters()[0].snapshotId).toBeUndefined();
  expect(listSavedCharacters()[0].loadoutKind).toBe('current');
 });

	it('switches a saved character between its loadouts and keeps when it was loaded', () => {
		const current = lo(3967.86);
		const estimated = lo(9476.77);
		saveCharacter({ name: 'Legendarymember', region: 'NA', header: null, loadout: estimated, loadouts: { current, estimated }, loadoutKind: 'estimated' });
		const savedAt = listSavedCharacters()[0].savedAt;
		const key = characterKey({ region: 'NA', name: 'Legendarymember' });
		const switched = setLoadoutKind(key, 'current')!;
		expect(switched.loadoutKind).toBe('current');
		expect(switched.loadout?.combatPower?.score).toBe(3967.86);
		expect(listSavedCharacters()[0]).toMatchObject({ loadoutKind: 'current', savedAt });
	});

	it('does nothing for a loadout the character does not have', () => {
		saveCharacter({ name: 'Old', region: 'NA', header: null, loadout: lo(1) });
		expect(setLoadoutKind('na/old', 'estimated')).toBeNull();
	});
});

describe('saveCharacter shows what bible lists now', () => {
	beforeEach(() => store.clear());
	const base = { name: 'Shanzkii', region: 'NA', header: null };
	const key = 'na/shanzkii';
	const view = (isSupport: boolean, classification: string, score: number | null, lastUpdated = 1) => ({ ...lo(1), classification, lastUpdated,
		battlePoint: { isSupport, parts: [{ type: 1, value: 10000 }] }, combatPower: score === null ? null : { id: isSupport ? 2 : 1, score } }) as unknown as Loadout;
	const load = (...all: Loadout[]) => {
		saveCharacter({ ...base, ...raidLoadouts(all) });
		return listSavedCharacters()[0];
	};
	const kept = () => listSnapshots(key).map((s) => s.loadout.combatPower?.score);

	it('drops an estimate bible no longer lists, even one with more CP, and keeps it in the history', () => {
		load(view(false, 'most_recent_raid', 3550), view(false, 'raid_merged', 3600));
		const c = load(view(false, 'most_recent_raid', 3509, 2));
		expect(c.loadouts?.estimated).toBeUndefined();
		expect(c.loadout?.combatPower?.score).toBe(3509);
		expect(kept()).toContain(3600);
	});

	it('follows a player switching between DPS and support, with both builds to pick', () => {
		expect(load(view(true, 'most_recent_raid', 3300, 1)).loadout?.battlePoint.isSupport).toBe(true);
		expect(load(view(false, 'most_recent_raid', 4500, 2)).loadout?.battlePoint.isSupport).toBe(false);
		expect(load(view(true, 'most_recent_raid', 3350, 3)).loadout?.combatPower?.score).toBe(3350);
		const dps = listSnapshots(key).find((s) => !s.loadout.battlePoint.isSupport)!;
		expect(setSnapshot(key, dps.id)?.loadout?.combatPower?.score).toBe(4500);
	});

	it("keeps bible's estimate for the other role in the history without loading it", () => {
		const c = load(view(true, 'most_recent_raid', 3300), view(false, 'raid_merged', 4600));
		expect(c.loadout?.combatPower?.score).toBe(3300);
		expect(c).not.toHaveProperty('otherRole');
		expect(kept().sort()).toEqual([3300, 4600]);
	});

	it("keeps the other role's raid snapshot in the history without loading it", () => {
		const c = load(view(true, 'most_recent_raid', 3300, 2), view(false, 'most_recent_raid', 4500, 1));
		expect(c.loadout?.combatPower?.score).toBe(3300);
		expect(kept().sort()).toEqual([3300, 4500]);
	});

	it('repairs a character saved with an estimate for the other role, or one bible had dropped', () => {
		const support = view(true, 'most_recent_raid', 3300), dealer = view(false, 'most_recent_raid', 3300), estimated = view(false, 'raid_merged', 4500);
		for (const [current, estimatedAt] of [[support, 9], [dealer, 1]] as const) {
			store.clear();
			store.set('loa-sim:characters', JSON.stringify([{ ...base, savedAt: 9, estimatedAt, loadout: estimated, loadouts: { current, estimated }, loadoutKind: 'estimated' }]));
			const c = listSavedCharacters()[0];
			expect(c).toMatchObject({ loadoutKind: 'current', loadout: { classification: 'most_recent_raid' } });
			expect(c.loadouts?.estimated).toBeUndefined();
			// Moved to the history even though it was only stored with the character, and gone for good once erased.
			expect(kept()).toEqual([4500]);
			eraseSnapshot(key, listSnapshots(key)[0].id);
			listSavedCharacters();
			expect(kept()).toEqual([]);
		}
	});

	it('keeps a support a support when neither raid view is scored', () => {
		const c = load(view(false, 'most_recent_raid', null), view(true, 'most_recent_raid', null), view(true, 'raid_merged', 4100));
		expect(c.loadout?.combatPower?.score).toBe(4100);
		expect(c.loadouts?.current?.battlePoint.isSupport).toBe(true);
	});
});
