// A player's reply to their own report, from its page on the site: posted as a comment on the GitHub issue.
import { cleanReply } from '$lib/report';
import { forgetReport } from '$lib/server/issues';
import { allowReportShared, fileReply, ownsReport, reportingEnabled } from '$lib/server/report';
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ params, request, url, fetch, getClientAddress }) => {
	if (request.headers.get('origin') !== url.origin) error(403, 'Please send replies from loa-sim.');
	if (!reportingEnabled()) error(503, 'Replying from the site is off right now. Please use GitHub instead.');
	const raw = await request.json().catch(() => null);
	const n = Number(params.number);
	if (!ownsReport(n, raw?.key)) error(403, 'Only the browser that sent this report can reply here.');
	const cleaned = cleanReply(raw);
	if ('error' in cleaned) error(400, cleaned.error);
	if (!(await allowReportShared(`reply:${getClientAddress()}`))) error(429, 'That’s a few replies already; please try again in a few minutes.');
	try {
		await fileReply(n, cleaned.body, fetch);
	} catch (e) {
		error(502, `Couldn't send the reply (${e instanceof Error ? e.message : 'unknown error'}). Please try again or use GitHub.`);
	}
	forgetReport(n);
	return json({ ok: true });
};
