import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/environment', () => ({ dev: true }));
const { completeSignIn, parseRosters, startSignIn } = await import('./bible-oauth');

describe('parseRosters', () => {
	it('reads rosters with region and characters, highest item level first', () => {
		const chars = parseRosters([
			{ region: 'NA', world: 'Inanna', characters: [
				{ name: 'soulshan', class: 'soul_eater', ilvl: 1784.17, lastUpdate: '2026-10-07T12:00:00Z' },
				{ name: 'Brushann', class: 'yinyangshi', ilvl: 1750.83, lastUpdate: 1791400000 }
			] },
			{ region: 'ce', characters: [{ name: 'Euro', ilvl: 1790 }] }
		]);
		expect(chars.map((c) => `${c.region}/${c.name}`)).toEqual(['CE/Euro', 'NA/Soulshan', 'NA/Brushann']);
		expect(chars.map((c) => c.roster)).toEqual([1, 0, 0]);
		expect(chars[1]).toMatchObject({ classId: 'soul_eater', ilvl: 1784.17, lastUpdate: Date.parse('2026-10-07T12:00:00Z') });
		expect(chars[2].lastUpdate).toBe(1791400000 * 1000); // seconds → ms
	});

	it('accepts { rosters: [...] } and per-character regions; skips unknown regions and nameless entries', () => {
		const chars = parseRosters({ rosters: [{ characters: [{ name: 'A', region: 'NA' }, { name: 'B', region: 'KR' }, { region: 'NA' }] }] });
		expect(chars.map((c) => c.name)).toEqual(['A']);
	});

	it('copes with an empty or odd response', () => {
		expect(parseRosters(null)).toEqual([]);
		expect(parseRosters({})).toEqual([]);
	});

	it('reads the real response shape (2026-10-08: no combat power), and combat power if it ever appears', () => {
		const real = parseRosters([{ region: 'NA', world: 'Inanna', characters: [{ name: 'Soulshan', class: 'soul_eater', ilvl: 1784.1666, lastUpdate: 1791460974 }] }]);
		expect(real).toEqual([{ name: 'Soulshan', region: 'NA', roster: 0, classId: 'soul_eater', ilvl: 1784.1666, lastUpdate: 1791460974000, cp: undefined }]);
		const withCp = parseRosters([{ region: 'NA', characters: [{ name: 'Bard', ilvl: 1780, combatPower: { id: 2, score: 4100.5 } }] }]);
		expect(withCp[0].cp).toEqual({ score: 4100.5, support: true });
	});
});

const storage = () => {
	const values = new Map<string, string>();
	return { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => void values.set(k, v), removeItem: (k: string) => void values.delete(k) };
};
afterEach(() => vi.unstubAllGlobals());

/** Signs in from a page and comes back with the code. */
async function roundTrip(back?: string) {
	const location = { origin: 'http://localhost:5173', href: '' };
	vi.stubGlobal('location', location);
	vi.stubGlobal('sessionStorage', storage());
	vi.stubGlobal('localStorage', storage());
	vi.stubGlobal('history', { state: null, replaceState: () => {} });
	vi.stubGlobal('fetch', async () => Response.json({ access_token: 'test', expires_in: 60 }));
	await startSignIn(back);
	const sent = new URL(location.href).searchParams;
	return completeSignIn(new URL(`${sent.get('redirect_uri')}?code=test&state=${sent.get('state')}`));
}

describe('sign-in', () => {
	it('goes on to the page it started from', async () => {
		expect(await roundTrip('/part2?c=na/soulshan')).toEqual({ back: '/part2?c=na/soulshan' });
	});
	it('has nowhere to go on to from the Characters page', async () => {
		expect((await roundTrip() || {}).back).toBeUndefined();
	});
	it('has nothing to finish without a callback', async () => {
		expect(await completeSignIn(new URL('http://localhost:5173/'))).toBe(false);
	});
});
