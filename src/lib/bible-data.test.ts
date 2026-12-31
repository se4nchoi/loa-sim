import { describe, expect, it } from 'vitest';
import { bibleDataUrl, parseCharacterInput, parsePastedData, pickLoadout, raidLoadouts } from './bible-data';
import type { Loadout } from './upgrade-planner/types';

describe('parseCharacterInput', () => {
	it('takes a plain name with the chosen region', () => {
		expect(parseCharacterInput('  Soulshan ', 'NA')).toEqual({ region: 'NA', name: 'Soulshan' });
	});

	it('takes a lostark.bible URL and uses its region', () => {
		expect(parseCharacterInput('https://lostark.bible/character/CE/Some%C3%A9name?tab=1', 'NA')).toEqual({
			region: 'CE',
			name: 'Someéname'
		});
		expect(parseCharacterInput('lostark.bible/character/na/Soulshan/__data.json', 'CE')).toEqual({
			region: 'NA',
			name: 'Soulshan'
		});
	});

	it('normalizes capitalization the way the game names characters, accents included', () => {
		expect(parseCharacterInput('sOULSHAN', 'NA')).toEqual({ region: 'NA', name: 'Soulshan' });
		expect(parseCharacterInput('élÁN', 'CE')).toEqual({ region: 'CE', name: 'Élán' });
		expect(parseCharacterInput('https://lostark.bible/character/NA/%C3%AFris', 'CE')).toEqual({ region: 'NA', name: 'Ïris' });
		expect(bibleDataUrl('NA', 'Élán')).toBe('https://lostark.bible/character/NA/%C3%89l%C3%A1n/__data.json?x-sveltekit-invalidated=011');
	});

	it('rejects junk', () => {
		expect(parseCharacterInput('', 'NA')).toBeNull();
		expect(parseCharacterInput('two words', 'NA')).toBeNull();
		expect(parseCharacterInput('https://lostark.bible/character/KR/x', 'NA')).toBeNull();
	});

	it('builds the data link', () => {
		expect(bibleDataUrl('NA', 'Soulshan')).toBe(
			'https://lostark.bible/character/NA/Soulshan/__data.json?x-sveltekit-invalidated=011'
		);
	});
});

describe('parsePastedData', () => {
	// Minimal devalue-flattened body in the shape bible's __data.json uses.
	const body = {
		type: 'data',
		nodes: [
			{ type: 'skip' },
			{ type: 'data', data: [{ header: 1 }, { ilvl: 2 }, 1784.17] },
			{
				type: 'data',
				data: [{ loadouts: 1 }, [2], { type: 3, battlePoint: 4 }, 'ark_passive', { parts: 5, isSupport: 6 }, [], false]
			}
		]
	};

	it('decodes header and the ark passive loadout', () => {
		const d = parsePastedData(JSON.stringify(body), 'Soulshan', 'NA');
		expect(d.header).toEqual({ ilvl: 1784.17 });
		expect(d.loadout).toEqual({ type: 'ark_passive', battlePoint: { parts: [], isSupport: false } });
	});

	it('explains truncated or wrong pastes', () => {
		expect(() => parsePastedData('{"type":"data","nod', 'x', 'NA')).toThrow(/isn't complete/);
		expect(() => parsePastedData('{"hello":1}', 'x', 'NA')).toThrow(/doesn't look like/);
		expect(() => parsePastedData(JSON.stringify({ type: 'data', nodes: [] }), 'x', 'NA')).toThrow(/No character/);
	});
});

const lo = (isSupport: boolean, score: number | null) =>
	({ type: 'ark_passive', classId: 'bard', itemLevel: 1750, battlePoint: { isSupport, parts: [] }, combatPower: score === null ? null : { id: isSupport ? 2 : 1, score } }) as unknown as Loadout;

describe('pickLoadout', () => {
	it('takes the loadout the game scored (a DPS-build support is a dealer)', () => {
		expect(pickLoadout([lo(true, null), lo(false, 4200)])!.battlePoint.isSupport).toBe(false);
		expect(pickLoadout([lo(true, 3300), lo(false, null)])!.battlePoint.isSupport).toBe(true);
	});

	it('prefers the raid snapshot over a chaos dungeon one, then the newest', () => {
		const chaos = { ...lo(false, 3472), classification: 'most_recent_chaos_dungeon', lastUpdated: 2 };
		const raid = { ...lo(false, 5784), classification: 'most_recent_raid', lastUpdated: 1 };
		expect(pickLoadout([chaos, raid])!.combatPower!.score).toBe(5784);
		const older = { ...lo(false, 1000), lastUpdated: 1 };
		const newer = { ...lo(false, 2000), lastUpdated: 2 };
		expect(pickLoadout([older, newer])!.combatPower!.score).toBe(2000);
	});

	it('falls back to the first ark passive loadout', () => {
		expect(pickLoadout([lo(true, null), lo(false, null)])!.battlePoint.isSupport).toBe(true);
		expect(pickLoadout([])).toBeNull();
	});
});

describe('raidLoadouts', () => {
	const raid = { ...lo(false, 3967.86), classification: 'most_recent_raid', lastUpdated: 2 };
	const merged = { ...lo(false, 9476.77), classification: 'raid_merged', lastUpdated: 1 };
	const chaos = { ...lo(false, 1182), classification: 'most_recent_chaos_dungeon', lastUpdated: 3 };

	it("simulates bible's estimated raid loadout when there is one, and keeps the latest snapshot", () => {
		const r = raidLoadouts([raid, chaos, merged]);
		expect(r.loadoutKind).toBe('estimated');
		expect(r.loadout).toBe(merged);
		expect(r.loadouts).toEqual({ current: raid, estimated: merged });
	});

	it('uses the latest raid snapshot otherwise', () => {
		const r = raidLoadouts([chaos, raid]);
		expect(r.loadoutKind).toBe('current');
		expect(r.loadout).toBe(raid);
		expect(r.loadouts).toEqual({ current: raid });
	});

	it('skips an estimate for the other role, so a support is not simulated as a dealer', () => {
		const support = { ...lo(true, 4008.26), classification: 'most_recent_raid', lastUpdated: 2 };
		const dealerEstimate = { ...lo(false, 4500), classification: 'raid_merged', lastUpdated: 1 };
		const supportEstimate = { ...lo(true, 4100), classification: 'raid_merged', lastUpdated: 1 };
		expect(raidLoadouts([support, dealerEstimate])).toEqual({ loadout: support, loadouts: { current: support }, loadoutKind: 'current', otherRole: { estimated: dealerEstimate } });
		expect(raidLoadouts([support, dealerEstimate, supportEstimate]).loadout).toBe(supportEstimate);
		expect(raidLoadouts([raid, supportEstimate, merged]).loadout).toBe(merged);
	});

	it('without a raid snapshot, takes the scored estimate whatever its role', () => {
		const unscored = { ...lo(false, null), classification: 'raid_merged' };
		const supportEstimate = { ...lo(true, 4100), classification: 'raid_merged' };
		expect(raidLoadouts([chaos, unscored, supportEstimate]).loadout).toBe(supportEstimate);
	});

	it('keeps the raid role when the raid snapshot has no score yet', () => {
		const support = { ...lo(true, null), classification: 'most_recent_raid', lastUpdated: 2 };
		const dealerEstimate = { ...lo(false, 4500), classification: 'raid_merged' };
		expect(raidLoadouts([chaos, support, dealerEstimate])).toEqual({ loadout: support, loadouts: { current: support }, loadoutKind: 'current', otherRole: { estimated: dealerEstimate } });
		const supportChaos = { ...lo(true, 3000), classification: 'most_recent_chaos_dungeon', lastUpdated: 1 };
		expect(raidLoadouts([chaos, support, supportChaos, dealerEstimate]).loadout).toBe(support);
	});

	it('takes the view the score belongs to when both roles carry it', () => {
		const support = { ...lo(true, 4008.26), classification: 'most_recent_raid' };
		const dealerView = { ...lo(false, 1), combatPower: support.combatPower, classification: 'most_recent_raid' } as Loadout;
		expect(raidLoadouts([dealerView, support]).loadout).toBe(support);
	});

	it('still simulates a DPS-build support as a dealer', () => {
		const supportView = { ...lo(true, null), classification: 'most_recent_raid' };
		const supportEstimate = { ...lo(true, 4100), classification: 'raid_merged' };
		expect(raidLoadouts([supportView, raid, supportEstimate, merged]).loadout).toBe(merged);
	});

	it("keeps the other role's raid snapshot when it's a build of its own, not the same raid seen as the other role", () => {
		const support = { ...lo(true, 4008.26), classification: 'most_recent_raid' };
		const unscored = { ...lo(false, null), classification: 'most_recent_raid' };
		const otherGear = { ...unscored, items: [{ id: 1, slot: 'weapon', data: {} }] } as unknown as Loadout;
		expect(raidLoadouts([support, raid])).toMatchObject({ loadout: support, otherRole: { current: raid } });
		expect(raidLoadouts([support, otherGear]).otherRole).toEqual({ current: otherGear });
		expect(raidLoadouts([support, unscored]).otherRole).toBeUndefined();
	});

	it('keeps both views of a raid when nothing says which role is right', () => {
		const views = [true, false].map((s) => ({ ...lo(s, null), classification: 'most_recent_raid' }));
		const r = raidLoadouts(views);
		expect(r.otherRole?.current?.battlePoint.isSupport).toBe(!r.loadout!.battlePoint.isSupport);
	});

	it('never takes the merged estimate as the latest snapshot', () => {
		expect(pickLoadout([merged, chaos])!.classification).toBe('most_recent_chaos_dungeon');
	});
});

