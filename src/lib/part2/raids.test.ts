import { describe, expect, it } from 'vitest';
import { entryState, nextRaid, RAIDS } from './raids';

const [belgardin, serca] = RAIDS.map((r) => r.entries);

describe('raid entry', () => {
	it('needs the CP, with a margin for the estimate', () => {
		const at = (cp: number) => entryState(belgardin[1], cp, 1800);
		expect([3000, 3300, 3400, 3500, 3600].map(at)).toEqual(['locked', 'close', 'close', 'close', 'open']);
	});
	it('tells when only the item level is short', () => {
		expect(entryState(serca[3], 8000, 1764.9)).toBe('itemLevel');
		expect(entryState(serca[3], 8000, 1765)).toBe('open');
		expect(entryState(serca[3], 5000, 1700)).toBe('locked');
		expect(entryState(serca[3], 8000, null)).toBe('open');
	});
	it('gives the next CP requirement across raids', () => {
		expect(nextRaid(0)).toMatchObject({ raid: 'Horizon Cathedral', difficulty: 'Normal' });
		expect(nextRaid(3400)).toMatchObject({ raid: 'Horizon Cathedral', difficulty: 'Master', cp: 3900 });
		expect(nextRaid(8329)).toMatchObject({ raid: 'Belgardin', difficulty: 'Nightmare' });
		expect(nextRaid(8800)).toBeNull();
	});
	it('gets harder with each difficulty', () => {
		for (const { entries } of RAIDS) for (const key of ['cp', 'itemLevel'] as const)
			expect(entries.map((e) => e[key])).toEqual(entries.map((e) => e[key]).toSorted((a, b) => a - b));
	});
});
