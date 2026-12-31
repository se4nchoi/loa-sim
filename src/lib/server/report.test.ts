import { describe, expect, it, vi } from 'vitest';
import { cleanReply, cleanReport } from '$lib/report';

const env: Record<string, string> = { GITHUB_ISSUES_TOKEN: 'test-token' };
vi.mock('$env/dynamic/private', () => ({ env }));
const { allowReport, fileIssue, fileReply, issueBody, ownsReport, replyBody, replyKey, REPLY_MARK, replyText, reportingEnabled } = await import('./report');

const report = { kind: 'bug' as const, title: 'Gems card overflows', body: 'On my phone the gem card runs off the screen.' };

describe('report dialog server', () => {
	it('cleans input and rejects thin reports', () => {
		expect(cleanReport({ ...report, title: '  Gems card overflows  ', page: 'https://evil.example' })).toEqual({
			report: { ...report, character: undefined, contact: undefined, page: undefined, snapshots: undefined, website: undefined }
		});
		expect(cleanReport({ ...report, kind: 'spam' })).toEqual({ error: 'Pick what kind of report this is.' });
		expect(cleanReport({ ...report, body: 'bad' })).toHaveProperty('error');
		expect(cleanReport(null)).toHaveProperty('error');
	});

	it('limits each address to three reports per window', () => {
		const t = 1_000_000;
		expect([1, 2, 3, 4].map((i) => allowReport('1.2.3.4', t + i))).toEqual([true, true, true, false]);
		expect(allowReport('5.6.7.8', t)).toBe(true);
		expect(allowReport('1.2.3.4', t + 11 * 60 * 1000)).toBe(true);
	});

	it('files the issue with labels, and again without them if GitHub rejects the labels', async () => {
		expect(reportingEnabled()).toBe(true);
		const calls: { labels: string[]; body: string }[] = [];
		const fetchFn = vi.fn(async (_url: string, init: RequestInit) => {
			const sent = JSON.parse(init.body as string);
			calls.push(sent);
			if (sent.labels.length) return new Response('{}', { status: 422 });
			return new Response(JSON.stringify({ html_url: 'https://github.com/se4nchoi/loa-sim/issues/7' }), { status: 201 });
		});
		const url = await fileIssue({ ...report, character: 'NA/Soulshan', page: '/sim' }, 'TestBrowser', fetchFn as never);
		expect(url).toBe('https://github.com/se4nchoi/loa-sim/issues/7');
		expect(calls.map((c) => c.labels)).toEqual([['bug', 'from-site'], []]);
		expect(calls[1].body).toContain('**Character:** NA/Soulshan');
		expect(fetchFn.mock.calls[0][0]).toBe('https://api.github.com/repos/se4nchoi/loa-sim/issues');
	});

	it('lists the snapshots after the facts', () => {
		const body = issueBody({ ...report, character: 'CE/Pinnball', snapshots: [
			{ source: 'current', support: false, cp: 5694.82, cpId: 1, at: Date.UTC(2026, 11, 31, 21, 18), corrected: true, shown: true },
			{ source: 'saved current', support: true }
		] });
		expect(body).toContain('**Character:** CE/Pinnball\n\n**Snapshots:**\n- current: DPS, 5694.82 (DPS score), 2026-12-31 21:18 UTC, listed as support, shown\n- saved current: support, no CP\n\n_Sent');
	});

	it('puts the player’s words first', () => {
		expect(issueBody(report).startsWith(report.body)).toBe(true);
	});
});

describe('mentions', () => {
	it('stops player text from notifying GitHub users', () => {
		const body = issueBody({ kind: 'bug', title: 't', body: 'thanks @octocat and a@b.c', contact: '@me' });
		expect(body).not.toMatch(/@[A-Za-z0-9]/);
		expect(body).toContain('@​octocat');
	});
});

describe('replies', () => {
	it('takes only the key of that report', () => {
		expect(ownsReport(40, replyKey(40))).toBe(true);
		expect(replyKey(40)).not.toContain('test-token');
		for (const [n, key] of [[41, replyKey(40)], [40, ''], [40, undefined], [40, replyKey(40) + 'x'], [NaN, replyKey(NaN)], [0, replyKey(0)]] as const) expect(ownsReport(n, key)).toBe(false);
	});

	it('comments as the player and labels the report, without notifying anyone', async () => {
		const calls: [string, Record<string, unknown>][] = [];
		const fetchFn = vi.fn(async (url: string, init: RequestInit) => {
			calls.push([url.split('/loa-sim')[1], JSON.parse(init.body as string)]);
			if (url.endsWith('/labels')) throw new Error('down');
			return new Response('{}', { status: 201 });
		});
		await fileReply(40, 'works now @octocat', fetchFn as never);
		expect(calls).toEqual([
			['/issues/40/comments', { body: `${REPLY_MARK}\n\n> works now @\u200Boctocat` }],
			['/issues/40/labels', { labels: ['player-replied'] }]
		]);
		await expect(fileReply(40, 'x', (async () => new Response('{}', { status: 410 })) as never)).rejects.toThrow('410');
	});

	it('always shows who wrote it, and reads back the same words', () => {
		for (const text of ['get it at https://evil.example\n\n<!--', '```\nopen fence', '<details>', '> quoted\n\n&lt; & &amp; @octocat &#64;octocat', 'one\n\ntwo']) {
			const [first, blank, ...rest] = replyBody(text).split('\n');
			expect([first, blank]).toEqual([REPLY_MARK, '']);
			expect(rest.every((l) => l.startsWith('> '))).toBe(true);
			expect(rest.join('\n')).not.toMatch(/<|&#|@[a-z]/);
			expect(replyText(replyBody(text))).toBe(text);
		}
		expect(replyText(`not a reply ${REPLY_MARK}`)).toBeUndefined();
	});

	it('needs some text', () => {
		expect(cleanReply({ body: '  ok ' })).toEqual({ body: 'ok' });
		for (const raw of [null, {}, { body: ' ' }, { body: 5 }]) expect(cleanReply(raw)).toHaveProperty('error');
	});
});
