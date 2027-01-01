import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_REPORT_SNAPSHOTS, REPORT_LIMITS } from '$lib/report';

const HOOK = 'https://discord.com/api/webhooks/1/test';
const env: Record<string, string> = {};
vi.mock('$env/dynamic/private', () => ({ env }));
const { discordPost, postToDiscord } = await import('./discord');

const ISSUE = 'https://github.com/se4nchoi/loa-sim/issues/44';
const report = { kind: 'bug' as const, title: 'Gems card overflows', body: 'On my phone.' };

beforeEach(() => {
	env.DISCORD_REPORTS_WEBHOOK = HOOK;
	vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('reports on Discord', () => {
	it('opens a post named after the report, linked to its issue', async () => {
		const fetchFn = vi.fn(async (_url: string, _init: RequestInit) => new Response('{}'));
		expect(await postToDiscord({ ...report, character: 'NA / Soulshan' }, ISSUE, fetchFn as never)).toBe(true);
		const [url, init] = fetchFn.mock.calls[0];
		expect(url).toBe(`${HOOK}?wait=true`);
		const sent = JSON.parse(init.body as string);
		expect(sent.thread_name).toBe('#44 Gems card overflows');
		expect(sent.embeds).toEqual([{ title: 'GitHub issue #44', url: ISSUE, description: 'On my phone.', fields: [
			{ name: 'Type', value: 'Bug', inline: true }, { name: 'Character', value: 'NA / Soulshan', inline: true }
		] }]);
	});

	it('pings nobody and shows disguised links as typed', () => {
		const post = discordPost({ ...report, body: '@everyone <@123> [free gold](https://evil.example) \\[x](https://evil.example)' }, ISSUE);
		expect(post.allowed_mentions).toEqual({ parse: [] });
		expect(post.embeds[0].description).toBe('@\u200Beveryone \\<@\u200B123> \\[free gold](https://evil.example) \\\\\\[x](https://evil.example)');
	});

	it('stays within Discord’s limits for the longest report', () => {
		const post = discordPost({
			kind: 'feature', title: 't'.repeat(REPORT_LIMITS.title), body: '['.repeat(REPORT_LIMITS.body),
			character: '['.repeat(REPORT_LIMITS.character), contact: '['.repeat(REPORT_LIMITS.contact),
			snapshots: Array.from({ length: MAX_REPORT_SNAPSHOTS }, () => ({ source: 'saved estimated' as const, support: true, cp: 999999.99, cpId: 99, at: Date.UTC(2026, 11, 31), corrected: true, shown: true }))
		}, ISSUE);
		expect(post.thread_name.length).toBeLessThanOrEqual(100);
		const texts = post.embeds.flatMap((e) => [e.title, e.description, ...('fields' in e ? (e.fields ?? []) : []).flatMap((f) => [f.name, f.value])]);
		expect(Math.max(...texts.map((t) => t.length))).toBeLessThanOrEqual(4096);
		expect(texts.join('').length).toBeLessThanOrEqual(6000);
	});

	it('doesn’t cut an emoji in half', () => {
		// After "#44 ", the 99th character is the first half of the emoji.
		expect(discordPost({ ...report, title: `${'t'.repeat(94)}😀 and more` }, ISSUE).thread_name).toBe(`#44 ${'t'.repeat(94)}…`);
	});

	it('never fails the report: off, refused or unreachable', async () => {
		expect(await postToDiscord(report, ISSUE, (async () => new Response('', { status: 404 })) as never)).toBe(false);
		expect(await postToDiscord(report, ISSUE, (async () => { throw new Error(HOOK); }) as never)).toBe(false);
		expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(HOOK);
		const fetchFn = vi.fn();
		for (const hook of ['', 'https://evil.example/']) {
			env.DISCORD_REPORTS_WEBHOOK = hook;
			expect(await postToDiscord(report, ISSUE, fetchFn as never)).toBe(false);
		}
		expect(fetchFn).not.toHaveBeenCalled();
	});
});
