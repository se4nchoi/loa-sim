// Files a player's report as a GitHub issue with the site's own token, so players don't need a GitHub account.
// Set GITHUB_ISSUES_TOKEN (a fine-grained token with Issues: read and write on the repo) and optionally
// GITHUB_ISSUES_REPO (default se4nchoi/loa-sim). Without a token, reporting is off and players are pointed to
// GitHub directly. Each address can send a few reports per window (per server instance: a speed bump, not a wall).

import { env } from '$env/dynamic/private';
import { REPORT_KINDS, type ReportInput, type ReportSnapshot } from '$lib/report';
import { createHash } from 'node:crypto';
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
