import { describe, expect, it } from 'vitest';
import { entryState, nextRaid, RAIDS } from './raids';

const [belgardin] = RAIDS.map((r) => r.entries);

describe('raid entry', () => {
	it('needs the CP, with a margin for the estimate', () => {
		const at = (cp: number) => entryState(belgardin[1], cp);
		expect([3000, 3300, 3400, 3500, 3600].map(at)).toEqual(['locked', 'close', 'close', 'close', 'open']);
	});
	it('gives the next CP requirement across raids', () => {
		expect(nextRaid(0)).toMatchObject({ raid: 'Horizon Cathedral', difficulty: 'Normal' });
		expect(nextRaid(3400)).toMatchObject({ raid: 'Horizon Cathedral', difficulty: 'Master', cp: 3900 });
		expect(nextRaid(8329)).toMatchObject({ raid: 'Belgardin', difficulty: 'Nightmare' });
		expect(nextRaid(8800)).toBeNull();
	});
	it('gets harder with each difficulty', () => {
		for (const { entries } of RAIDS) expect(entries.map((e) => e.cp)).toEqual(entries.map((e) => e.cp).toSorted((a, b) => a - b));
	});
});
