// Keys to the reports this browser sent: with one, its page lets the player reply.

import { storedRecord } from '$lib/stored-loadout';

const KEY = 'loa-sim:report-keys';

function read(): Record<string, string> {
	try {
		const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
		return storedRecord(v) ? Object.fromEntries(Object.entries(v).filter((e): e is [string, string] => typeof e[1] === 'string')) : {};
	} catch {
		return {};
	}
}

export const reportKey = (n: number): string | undefined => read()[n];

/** False when the browser can't keep it: no replying to that report then. */
export function keepReportKey(n: number, key: string): boolean {
	try {
		localStorage.setItem(KEY, JSON.stringify({ ...read(), [n]: key }));
		return true;
	} catch {
		return false;
	}
}

const SENT = 'loa-sim:report-replies';
export interface SentReply { n: number; at: string; text: string }

/** Replies sent in this visit: a report's page can be a cached copy without them for a few minutes. */
export function sentReplies(n: number): SentReply[] {
	try {
		const v = JSON.parse(sessionStorage.getItem(SENT) ?? '[]');
		return Array.isArray(v) ? v.filter((r) => storedRecord(r) && r.n === n && typeof r.at === 'string' && typeof r.text === 'string') : [];
	} catch {
		return [];
	}
}

export function keepSentReply(reply: SentReply) {
	try {
		const v = JSON.parse(sessionStorage.getItem(SENT) ?? '[]');
		sessionStorage.setItem(SENT, JSON.stringify([...(Array.isArray(v) ? v : []), reply].slice(-20)));
	} catch {
		/* shown until the page is left */
	}
}
