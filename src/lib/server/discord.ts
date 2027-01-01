// Posts each player report in the loa-sim Discord's #reports forum, where it can be talked over (webhooks there open a
// post of their own). Set DISCORD_REPORTS_WEBHOOK to the channel's webhook URL: whoever has it can post, so keep it secret.

import { env } from '$env/dynamic/private';
import { REPORT_KINDS, type ReportInput } from '$lib/report';
import { snapshotLine } from './report';

/** Discord's limits are 100 for a post's name, and for its cards 4096 a text and 6000 in all. */
const MAX_NAME = 100;
const MAX_BODY = 3900;

/** Player text as they typed it: no link with a text of its own, and no pings or Discord tags. */
const plain = (text: string) => text.replace(/[\\[<]/g, '\\$&').replace(/@/g, '@\u200B');
/** Never through the middle of an emoji. */
const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).replace(/[\uD800-\uDBFF]$/, '')}…` : text);

export function discordPost(r: ReportInput, issueUrl: string) {
	const n = /\/issues\/(\d+)$/.exec(issueUrl)?.[1];
	const fields = [
		{ name: 'Type', value: REPORT_KINDS.find((k) => k.value === r.kind)?.label ?? r.kind, inline: true },
		...(r.character ? [{ name: 'Character', value: plain(r.character), inline: true }] : []),
		...(r.contact ? [{ name: 'Contact', value: plain(r.contact), inline: true }] : [])
	];
	return {
		thread_name: cut(n ? `#${n} ${r.title}` : r.title, MAX_NAME),
		allowed_mentions: { parse: [] },
		embeds: [
			{ title: n ? `GitHub issue #${n}` : 'GitHub issues', url: issueUrl, description: cut(plain(r.body), MAX_BODY), fields },
			...(r.snapshots?.length ? [{ title: 'Snapshots', description: r.snapshots.map(snapshotLine).join('\n') }] : [])
		]
	};
}

/** True once it's up. Never throws: the report is already on GitHub. */
export async function postToDiscord(r: ReportInput, issueUrl: string, fetchFn: typeof fetch): Promise<boolean> {
	const webhook = env.DISCORD_REPORTS_WEBHOOK?.trim();
	if (!webhook?.startsWith('https://discord.com/api/webhooks/')) return false;
	try {
		const res = await fetchFn(`${webhook}?wait=true`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', 'user-agent': 'loa-sim report dialog' },
			body: JSON.stringify(discordPost(r, issueUrl)),
			signal: AbortSignal.timeout(5_000)
		});
		if (!res.ok) console.error(`Discord returned ${res.status} for a report`);
		return res.ok;
	} catch {
		console.error('Discord could not be reached for a report');
		return false;
	}
}
