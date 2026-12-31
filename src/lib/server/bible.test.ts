import { describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({ env: {} }));
const { loadCharacter, serverFetchEnabled } = await import('./bible');

// A minimal SvelteKit __data.json body: one page node with an ark passive loadout.
const body = (score: number) => ({
	type: 'data',
	nodes: [{ type: 'data', data: [{ loadouts: 1 }, [2], { type: 3, battlePoint: 4, combatPower: 5 }, 'ark_passive', { parts: 6, isSupport: 7 }, { id: 8, score: 9 }, [], false, 1, score] }]
});

describe('server character loader', () => {
	it('is on unless turned off', () => {
		expect(serverFetchEnabled()).toBe(true);
	});

	it('shares one request between simultaneous loads and caches the result', async () => {
		const fetchFn = vi.fn(async () => new Response(JSON.stringify(body(4000))));
		const [a, b] = await Promise.all([loadCharacter('NA', 'Same', fetchFn as never), loadCharacter('NA', 'same', fetchFn as never)]);
		expect(fetchFn).toHaveBeenCalledTimes(1);
		expect(a.loadout?.combatPower?.score).toBe(4000);
		expect(b).toBe(a);
		await loadCharacter('NA', 'Same', fetchFn as never);
		expect(fetchFn).toHaveBeenCalledTimes(1);
	});

	it('explains failures and does not cache them', async () => {
		const notFound = vi.fn(async () => new Response('nope', { status: 404 }));
		await expect(loadCharacter('NA', 'Ghost', notFound as never)).rejects.toThrow("Ghost (NA) wasn't found on lostark.bible");
		const garbage = vi.fn(async () => new Response('<html>'));
		await expect(loadCharacter('NA', 'Garbage', garbage as never)).rejects.toThrow('lostark.bible sent something unexpected');
		const ok = vi.fn(async () => new Response(JSON.stringify(body(1))));
		await expect(loadCharacter('NA', 'Garbage', ok as never)).resolves.toBeTruthy();
	});
	it('says how long to wait when lostark.bible limits requests', async () => {
		const limited = (headers?: HeadersInit) => vi.fn(async () => new Response('', { status: 429, headers })) as never;
		await expect(loadCharacter('NA', 'Busy', limited())).rejects.toThrow('Try again in a minute.');
		await expect(loadCharacter('NA', 'Busy', limited({ 'retry-after': '30' }))).rejects.toThrow('Try again in a minute.');
		await expect(loadCharacter('NA', 'Busy', limited({ 'retry-after': '150' }))).rejects.toThrow('Try again in 3 minutes.');
		await expect(loadCharacter('NA', 'Busy', vi.fn(async () => new Response('', { status: 500 })) as never)).rejects.toThrow('lostark.bible returned 500');
	});
	it('fetches a newer snapshot after a minute instead of extending the cache on repeated loads', async () => {
		vi.useFakeTimers();
		try {
			const fetchFn = vi.fn()
				.mockImplementationOnce(async () => new Response(JSON.stringify(body(4000))))
				.mockImplementationOnce(async () => new Response(JSON.stringify(body(4100))));
			await loadCharacter('NA', 'Updated', fetchFn as never);
			vi.advanceTimersByTime(59_000);
			expect((await loadCharacter('NA', 'Updated', fetchFn as never)).loadout?.combatPower?.score).toBe(4000);
			expect(fetchFn).toHaveBeenCalledTimes(1);
			vi.advanceTimersByTime(1_000);
			expect((await loadCharacter('NA', 'Updated', fetchFn as never)).loadout?.combatPower?.score).toBe(4100);
			expect(fetchFn).toHaveBeenCalledTimes(2);
		} finally { vi.useRealTimers(); }
	});
});
