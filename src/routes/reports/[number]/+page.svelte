<script lang="ts">
	import { onMount } from 'svelte';
	import { REPORT_LIMITS, REPORT_MIN } from '$lib/report';
	import { keepSentReply, reportKey, sentReplies, type SentReply } from '$lib/report-keys';
	import { day, PLAYER_NAME, STATUS_TONE, type ReportEvent } from '$lib/reports';
	import { btnAccent } from '$lib/upgrade-planner/sim/ui';

	let { data } = $props();
	const r = $derived(data.report);
	const ACTION: Record<Exclude<ReportEvent['kind'], 'comment'>, string> = {
		assigned: 'is on it',
		done: 'marked it done',
		closed: 'closed it',
		reopened: 'reopened it'
	};

	/** Only the browser that sent the report has its key. */
	let key = $state<string>();
	let reply = $state('');
	let sending = $state(false);
	let error = $state<string | null>(null);
	let sent = $state<SentReply[]>([]);
	onMount(() => {
		key = reportKey(r.number);
		sent = sentReplies(r.number);
	});
	/** The clocks here and on GitHub can differ a little. */
	const listed = (s: SentReply) => r.timeline.some((e) => e.kind === 'comment' && e.text === s.text && Date.parse(e.at) > Date.parse(s.at) - 120_000);
	const timeline = $derived<ReportEvent[]>([...r.timeline, ...sent.filter((s) => !listed(s)).map((s) => ({ kind: 'comment' as const, by: PLAYER_NAME, dev: false, at: s.at, text: s.text }))]);

	async function send(e: SubmitEvent) {
		e.preventDefault();
		const text = reply.trim();
		if (sending || text.length < REPORT_MIN.reply) return;
		sending = true;
		error = null;
		try {
			const res = await fetch(`/api/report/${r.number}`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ key, body: text })
			});
			if (!res.ok) throw new Error((await res.json().catch(() => null))?.message ?? `Sending failed (${res.status})`);
			const mine = { n: r.number, at: new Date().toISOString(), text };
			keepSentReply(mine);
			sent.push(mine);
			reply = '';
		} catch (err) {
			error = err instanceof Error ? err.message : String(err);
		} finally {
			sending = false;
		}
	}
</script>

<svelte:head>
	<title>#{r.number} {r.title} · loa-sim</title>
</svelte:head>

{#snippet name(by: string, dev: boolean)}
	<span class="font-semibold {dev ? 'text-accent-200' : 'text-surface-100'}">{by}</span>{#if dev}<span class="ml-1.5 rounded-xs border border-accent-500/60 px-1 text-[10px] font-semibold tracking-wide text-accent-200 uppercase">dev</span>{/if}
{/snippet}

<article class="mx-auto flex max-w-3xl flex-col gap-3">
	<a href="/reports" class="inline-flex h-9 items-center gap-2 self-start rounded-xs border border-surface-700 bg-surface-800 px-3 text-sm font-semibold text-surface-100 transition hover:border-surface-500 hover:bg-surface-700 active:bg-surface-600"><span class="text-lg leading-none" aria-hidden="true">←</span>Reports</a>
	<header class="flex flex-col gap-2 rounded-xs bg-surface-900 px-4 py-3 shadow-sm shadow-neutral-800">
		<h1 class="text-lg font-bold text-surface-50"><span class="mr-1.5 font-normal text-surface-500">#{r.number}</span>{r.title}</h1>
		<div class="flex flex-row flex-wrap items-center gap-x-3 gap-y-1 text-xs text-surface-400">
			<span class="rounded-xs border px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase {STATUS_TONE[r.status]}">{r.status}</span>
			{#if r.kind}<span>{r.kind}</span>{/if}
			{#if r.character}<span>{r.character}</span>{/if}
			<span class="ml-auto tabular-nums">{day(r.created)}</span>
		</div>
	</header>

	<ol class="flex flex-col gap-3">
		<li class="rounded-xs bg-surface-900 shadow-sm shadow-neutral-800">
			<div class="bg-black/10 px-4 py-2 text-xs">{@render name(r.author ?? PLAYER_NAME, r.author === null ? false : r.author === data.dev)}</div>
			{#if r.text !== undefined}
				<p class="px-4 py-3 text-sm whitespace-pre-wrap text-surface-200">{r.text}</p>
			{:else}
				<!-- GitHub's own rendering of the issue's Markdown (sanitized by GitHub). -->
				<div class="gh-body px-4 py-3 text-sm text-surface-200">{@html r.html}</div>
			{/if}
		</li>
		{#each timeline as e, i (i)}
			{#if e.kind === 'comment'}
				<li class="rounded-xs bg-surface-900 shadow-sm shadow-neutral-800 {e.dev ? 'border-l-2 border-accent-500/70' : ''}">
					<div class="flex flex-row items-center bg-black/10 px-4 py-2 text-xs">
						{@render name(e.by, e.dev)}
						<span class="ml-auto text-surface-500 tabular-nums">{day(e.at)}</span>
					</div>
					{#if e.text !== undefined}
						<p class="px-4 py-3 text-sm whitespace-pre-wrap text-surface-200 [overflow-wrap:anywhere]">{e.text}</p>
					{:else}
						<div class="gh-body px-4 py-3 text-sm text-surface-200">{@html e.html}</div>
					{/if}
				</li>
			{:else}
				<li class="flex flex-row items-center gap-2 px-4 text-xs text-surface-400">
					<span class="size-1.5 rounded-full {e.kind === 'done' ? 'bg-green-400' : e.kind === 'assigned' ? 'bg-accent-400' : 'bg-surface-500'}" aria-hidden="true"></span>
					<span>{@render name(e.by, e.dev)} {ACTION[e.kind]}</span>
					<span class="ml-auto tabular-nums text-surface-500">{day(e.at)}</span>
				</li>
			{/if}
		{/each}
	</ol>
	{#if key}
		<form class="flex flex-col gap-2 rounded-xs bg-surface-900 p-4 shadow-sm shadow-neutral-800" onsubmit={send}>
			<label class="flex flex-col gap-1 text-xs text-surface-400">
				<span>Reply <span class="text-surface-500">(shown publicly)</span></span>
				<textarea bind:value={reply} maxlength={REPORT_LIMITS.body} rows="3" required
					class="w-full resize-y rounded-xs border border-surface-600 bg-surface-800 px-3 py-2 text-sm text-surface-100 hover:border-surface-400 focus:border-accent-500 focus:outline-none"></textarea>
			</label>
			<div class="flex flex-row items-center justify-end gap-3">
				{#if error}<p role="alert" class="mr-auto text-xs text-red-400">{error}</p>{/if}
				<button type="submit" class="{btnAccent} shrink-0 disabled:opacity-50" disabled={sending || reply.trim().length < REPORT_MIN.reply}>{sending ? 'Sending…' : 'Send reply'}</button>
			</div>
		</form>
	{/if}
</article>

<style>
	.gh-body :global(p + p),
	.gh-body :global(ul),
	.gh-body :global(ol),
	.gh-body :global(pre),
	.gh-body :global(blockquote) { margin-top: 0.6rem; }
	.gh-body :global(ul) { list-style: disc; padding-left: 1.25rem; }
	.gh-body :global(ol) { list-style: decimal; padding-left: 1.25rem; }
	.gh-body :global(a) { color: var(--color-accent-300); text-decoration: underline; }
	.gh-body :global(code) { font-family: var(--font-mono); font-size: 0.85em; background: rgb(0 0 0 / 0.3); padding: 0.1em 0.3em; border-radius: 2px; }
	.gh-body :global(pre) { background: rgb(0 0 0 / 0.3); padding: 0.6rem; overflow-x: auto; border-radius: 2px; }
	.gh-body :global(pre code) { background: none; padding: 0; }
	.gh-body :global(blockquote) { border-left: 2px solid var(--color-surface-600); padding-left: 0.75rem; color: var(--color-surface-400); }
	.gh-body :global(img) { max-width: 100%; border-radius: 2px; }
	.gh-body :global(h1),
	.gh-body :global(h2),
	.gh-body :global(h3) { font-weight: 600; color: var(--color-surface-100); margin-top: 0.8rem; }
</style>
