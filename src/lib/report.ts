// A player's bug report or feature request, sent from the Updates card's Report dialog to /api/report, which files
// it as a GitHub issue (so players don't need a GitHub account). Shared by the dialog and the server.

export const REPORT_KINDS = [
	{ value: 'bug', label: 'Bug' },
	{ value: 'feature', label: 'Feature request' },
	{ value: 'data', label: 'Wrong numbers' }
] as const;
export type ReportKind = (typeof REPORT_KINDS)[number]['value'];

export const REPORT_LIMITS = { title: 120, body: 4000, character: 60, contact: 100 } as const;
/** Shortest title and details a report can have (enough to rule out an empty or one-letter send). */
export const REPORT_MIN = { title: 3, body: 5, reply: 2 } as const;

/** One of the browser's snapshots of the reported character. */
export interface ReportSnapshot {
	source: (typeof SNAPSHOT_SOURCES)[number];
	/** The role it's shown as. */
	support: boolean;
	cp?: number;
	/** The game's score id: 1 DPS, 2 support. */
	cpId?: number;
	at?: number;
	/** The one being simulated. */
	shown?: boolean;
	/** lostark.bible listed it as the other role (withScoredRole). */
	corrected?: boolean;
}
export const SNAPSHOT_SOURCES = ['current', 'estimated', 'saved current', 'saved estimated', 'forced'] as const;
/** bible's two, a forced one and the kept ones (MAX_SNAPSHOTS). */
export const MAX_REPORT_SNAPSHOTS = 12;

function cleanSnapshots(raw: unknown): ReportSnapshot[] | undefined {
	if (!Array.isArray(raw)) return undefined;
	const number = (v: unknown, max: number) => (typeof v === 'number' && v >= 0 && v <= max ? v : undefined);
	const rows = raw.slice(0, MAX_REPORT_SNAPSHOTS).flatMap((v): ReportSnapshot[] => {
		const s = (v ?? {}) as Record<string, unknown>;
		const source = SNAPSHOT_SOURCES.find((x) => x === s.source);
		if (!source || typeof s.support !== 'boolean') return [];
		return [{
			source,
			support: s.support,
			cp: number(s.cp, 1e6),
			cpId: number(s.cpId, 99),
			at: number(s.at, 8.64e15),
			shown: s.shown === true || undefined,
			corrected: s.corrected === true || undefined
		}];
	});
	return rows.length ? rows : undefined;
}

export interface ReportInput {
	kind: ReportKind;
	title: string;
	body: string;
	/** Optional: the character it happened on ("NA/Soulshan"). */
	character?: string;
	/** Optional: how to reach the reporter (Discord name, Reddit user, …). Public on the issue. */
	contact?: string;
	/** The page the report was sent from (path only). */
	page?: string;
	/** What this browser has of that character. */
	snapshots?: ReportSnapshot[];
	/** Spam trap: a field people never see. Anything in it means a bot. */
	website?: string;
}

/** Trims and checks a reply; returns its text or a player-readable error. */
export function cleanReply(raw: unknown): { body: string } | { error: string } {
	const v = (raw as { body?: unknown } | null)?.body;
	const body = typeof v === 'string' ? v.trim().slice(0, REPORT_LIMITS.body) : '';
	return body.length < REPORT_MIN.reply ? { error: 'Write a reply first.' } : { body };
}

/** Trims and checks a report; returns the clean report or a player-readable error. */
export function cleanReport(raw: unknown): { report: ReportInput } | { error: string } {
	const r = (raw ?? {}) as Record<string, unknown>;
	const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
	const kind = REPORT_KINDS.find((k) => k.value === r.kind)?.value;
	if (!kind) return { error: 'Pick what kind of report this is.' };
	const title = text(r.title, REPORT_LIMITS.title);
	const body = text(r.body, REPORT_LIMITS.body);
	if (title.length < REPORT_MIN.title) return { error: 'Give it a short title.' };
	if (body.length < REPORT_MIN.body) return { error: 'Describe it in a few words more.' };
	const page = text(r.page, 200);
	return {
		report: {
			kind,
			title,
			body,
			character: text(r.character, REPORT_LIMITS.character) || undefined,
			contact: text(r.contact, REPORT_LIMITS.contact) || undefined,
			page: page.startsWith('/') ? page : undefined,
			snapshots: cleanSnapshots(r.snapshots),
			website: text(r.website, 200) || undefined
		}
	};
}
