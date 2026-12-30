<!-- Part 2 raids the estimated CP and item level can enter, folded under the estimate label (raids.ts). -->
<script lang="ts">
	import { entryState, nextRaid, RAIDS, type EntryState } from './raids';

	/** `cp` is 0 without an estimate. */
	let { cp, itemLevel }: { cp: number; itemLevel: number | null } = $props();

	const LOOK: Record<EntryState, { cell: string; text: string; label: string }> = {
		open: { cell: 'border-green-400/40 bg-green-400/10', text: 'text-green-400', label: 'Open' },
		close: { cell: 'border-yellow-400/60', text: 'text-yellow-400', label: 'Close' },
		itemLevel: { cell: 'border-yellow-400/60', text: 'text-yellow-400', label: 'Item level' },
		locked: { cell: 'border-surface-700', text: 'text-surface-300', label: '' }
	};
	const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
	const next = $derived(cp ? nextRaid(cp) : null);
</script>

<details class="group mt-2 w-fit max-w-full rounded-xs border border-surface-700 bg-surface-900 text-xs text-surface-200 open:w-full">
	<summary class="flex min-h-8 cursor-pointer list-none flex-wrap items-center gap-x-2.5 px-3 py-1 tabular-nums transition select-none hover:bg-surface-800 [&::-webkit-details-marker]:hidden">
		<span class="font-semibold text-surface-50">Raid entry</span>
		{#if next}<span>Next: {next.raid} {next.difficulty} <span class="font-semibold text-surface-50">+{fmt(Math.ceil(next.cp - cp))} CP</span></span>{/if}
		<span aria-hidden="true" class="text-surface-400 transition-transform group-open:rotate-90 group-hover:text-surface-100">▸</span>
	</summary>
	<ul class="grid grid-cols-1 gap-4 border-t border-surface-700 p-3 tabular-nums lg:grid-cols-3">
		{#each RAIDS as { name, entries } (name)}
			<li class="min-w-0">
				<h3 class="mb-1.5 text-sm font-semibold text-surface-50">{name}</h3>
				<ul class="grid grid-cols-4 gap-1.5">
					{#each entries as entry (entry.difficulty)}
						{@const state = cp ? entryState(entry, cp, itemLevel) : 'locked'}
						<li class="flex min-w-0 flex-col items-center rounded-xs border px-1 py-2 text-center {LOOK[state].cell}">
							<img src="/raids/{entry.difficulty.toLowerCase()}.png" alt="" width="90" height="91" loading="lazy" class="mb-1.5 h-auto w-12 {state === 'locked' ? 'opacity-50 grayscale' : ''}" />
							<span class="max-w-full truncate font-semibold text-surface-100">{entry.difficulty}</span>
							<span class="text-sm font-semibold {state === 'locked' ? 'text-surface-200' : 'text-surface-50'}">{fmt(entry.cp)}</span>
							<span class="text-[11px] text-surface-300">{entry.itemLevel}</span>
							<span class="max-w-full truncate text-[11px] font-semibold {LOOK[state].text}">{state === 'locked' && cp ? `−${fmt(Math.ceil(entry.cp - cp))} CP` : LOOK[state].label || '–'}</span>
						</li>
					{/each}
				</ul>
			</li>
		{/each}
	</ul>
</details>
