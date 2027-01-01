// Files a player's report as a GitHub issue with the site's own token, so players don't need a GitHub account.
// Set GITHUB_ISSUES_TOKEN (a fine-grained token with Issues: read and write on the repo) and optionally
// GITHUB_ISSUES_REPO (default se4nchoi/loa-sim). Without a token, reporting is off and players are pointed to
// GitHub directly. Each address can send a few reports per window (per server instance: a speed bump, not a wall).

import { env } from '$env/dynamic/private';
import { REPORT_KINDS, type ReportInput, type ReportSnapshot } from '$lib/report';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { postgresConfigured, postgresQuery } from './postgres';

const WINDOW_MS = 10 * 60 * 1000;
const PER_WINDOW = 3;
const sent = new Map<string, number[]>();

export const reportingEnabled = () => !!env.GITHUB_ISSUES_TOKEN;
const repo = () => env.GITHUB_ISSUES_REPO || 'se4nchoi/loa-sim';

/** True if `who` may send another report now (and counts it). */
export function allowReport(who: string, now = Date.now()): boolean {
	const recent = (sent.get(who) ?? []).filter((t) => now - t < WINDOW_MS);
	if (recent.length >= PER_WINDOW) {
		sent.set(who, recent);
		return false;
	}
	recent.push(now);
	sent.set(who, recent);
	return true;
}

/**
 * The same allowance, counted in Postgres when it's configured so it holds across server instances (the in-memory
 * count resets with each one). Falls back to the in-memory count when storage is missing or down.
 */
export async function allowReportShared(who: string, now = Date.now()): Promise<boolean> {
	if (!postgresConfigured()) return allowReport(who, now);
	try {
		const key = createHash('sha256').update(`report:${who}`).digest('hex');
		const rows = await postgresQuery(`INSERT INTO loa_share_limits(subject_hash,hits,expires_at)
			VALUES($1,1,$2::timestamptz+interval '10 minutes')
			ON CONFLICT(subject_hash) DO UPDATE SET
				hits=CASE WHEN loa_share_limits.expires_at <= $2::timestamptz THEN 1 ELSE least(11,loa_share_limits.hits+1) END,
				expires_at=CASE WHEN loa_share_limits.expires_at <= $2::timestamptz THEN $2::timestamptz+interval '10 minutes' ELSE loa_share_limits.expires_at END
			RETURNING hits`, [key, new Date(now).toISOString()], 4_000);
		return Number(rows[0]?.hits) <= PER_WINDOW;
	} catch {
		return allowReport(who, now);
	}
}

/** Player text goes out under the site's GitHub account: "@name" must not notify anyone. */
export const noMentions = (text: string) => text.replace(/@(?=[A-Za-z0-9])/g, '@​');

const LABELS: Record<ReportInput['kind'], string> = { bug: 'bug', feature: 'enhancement', data: 'bug' };

const roleName = (support: boolean) => (support ? 'support' : 'DPS');
/** e.g. "- current: DPS, 5694.82 (DPS score), 2026-12-31 21:18 UTC, listed as support, shown" */
export function snapshotLine(s: ReportSnapshot): string {
	const score = s.cpId === 1 || s.cpId === 2 ? `${roleName(s.cpId === 2)} score` : s.cpId === undefined ? 'no score id' : `score id ${s.cpId}`;
	return `- ${s.source}: ${[
		roleName(s.support),
		s.cp === undefined ? 'no CP' : `${s.cp.toFixed(2)} (${score})`,
		s.at !== undefined && `${new Date(s.at).toISOString().slice(0, 16).replace('T', ' ')} UTC`,
		s.corrected && `listed as ${roleName(!s.support)}`,
		s.shown && 'shown'
	].filter(Boolean).join(', ')}`;
}

/** The issue text: the player's words, then what they added, marked as sent from the site. */
export function issueBody(r: ReportInput, userAgent = ''): string {
	const kind = REPORT_KINDS.find((k) => k.value === r.kind)?.label ?? r.kind;
	const facts = [
		`**Type:** ${kind}`,
		r.character && `**Character:** ${noMentions(r.character)}`,
		r.contact && `**Contact:** ${noMentions(r.contact)}`,
		r.page && `**Page:** ${r.page}`,
		userAgent && `**Browser:** ${userAgent.slice(0, 200)}`
	].filter(Boolean);
	const snapshots = r.snapshots?.length ? `\n\n**Snapshots:**\n${r.snapshots.map(snapshotLine).join('\n')}` : '';
	return `${noMentions(r.body)}\n\n---\n${facts.join('\n')}${snapshots}\n\n_Sent from the loa-sim Report dialog._`;
}

/**
 * The key to a report, given to the browser that sent it so only that one can reply as the player. Signed with the
 * GitHub token, so nothing is stored; a new token ends replies to earlier reports.
 */
export const replyKey = (n: number) => createHmac('sha256', env.GITHUB_ISSUES_TOKEN ?? '').update(`loa-sim report ${repo()}#${n}`).digest('base64url');

export function ownsReport(n: number, key: unknown): boolean {
	if (!reportingEnabled() || !Number.isSafeInteger(n) || n < 1 || typeof key !== 'string') return false;
	const given = Buffer.from(key), real = Buffer.from(replyKey(n));
	return given.length === real.length && timingSafeEqual(given, real);
}

/** Opens a player's reply on GitHub: comments go out under the site's account, which is the developer's. */
export const REPLY_MARK = '**Reply from the player**, sent from loa-sim:';
/**
 * The mark comes first and the player's words are quoted, with HTML escaped: an open comment tag or code fence in them
 * could otherwise hide who wrote it.
 */
export const replyBody = (text: string) =>
	`${REPLY_MARK}\n\n${noMentions(text.replace(/&/g, '&amp;').replace(/</g, '&lt;')).split(/\r?\n/).map((l) => `> ${l}`).join('\n')}`;
/** The player's words from such a comment; undefined for any other. */
export function replyText(body: string | undefined): string | undefined {
	if (!body?.startsWith(REPLY_MARK)) return undefined;
	return body.slice(REPLY_MARK.length).trim().split(/\r?\n/).map((l) => l.replace(/^> ?/, '')).join('\n')
		.replace(/@\u200B/g, '@').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
}
/** On reports a player replied to: GitHub doesn't notify the developer of comments from their own account. */
export const REPLY_LABEL = 'player-replied';

const github = (path: string, body: unknown, fetchFn: typeof fetch) =>
	fetchFn(`https://api.github.com/repos/${repo()}${path}`, {
		method: 'POST',
		headers: {
			authorization: `Bearer ${env.GITHUB_ISSUES_TOKEN}`,
			accept: 'application/vnd.github+json',
			'x-github-api-version': '2022-11-28',
			'user-agent': 'loa-sim report dialog'
		},
		body: JSON.stringify(body),
		signal: AbortSignal.timeout(15_000)
	});

/** Posts a player's reply on their report. */
export async function fileReply(n: number, body: string, fetchFn: typeof fetch): Promise<void> {
	const res = await github(`/issues/${n}/comments`, { body: replyBody(body) }, fetchFn);
	if (!res.ok) throw new Error(`GitHub returned ${res.status}`);
	// The reply is up either way.
	await github(`/issues/${n}/labels`, { labels: [REPLY_LABEL] }, fetchFn).catch(() => null);
}

/** Creates the issue; returns its URL. Throws a player-readable message on failure. */
export async function fileIssue(r: ReportInput, userAgent: string, fetchFn: typeof fetch): Promise<string> {
	const create = (labels: string[]) =>
		github('/issues', { title: noMentions(r.title), body: issueBody(r, userAgent), labels }, fetchFn);
	let res = await create([LABELS[r.kind], 'from-site']);
	// A token that can't set labels (or a label GitHub rejects) still gets the report through.
	if (res.status === 422) res = await create([]);
	if (!res.ok) throw new Error(`GitHub returned ${res.status}`);
	const issue = (await res.json()) as { html_url?: string };
	return issue.html_url ?? `https://github.com/${repo()}/issues`;
}
