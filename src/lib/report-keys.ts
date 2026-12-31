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

export function keepReportKey(n: number, key: string) {
	try {
		localStorage.setItem(KEY, JSON.stringify({ ...read(), [n]: key }));
	} catch {
		/* storage full or blocked: no replying to this one */
	}
}
