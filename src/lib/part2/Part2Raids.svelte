<!-- Part 2 raids the estimated CP and item level can enter (raids.ts). -->
<script lang="ts">
	import SimCard from '../upgrade-planner/sim/SimCard.svelte';
	import { entryState, nextRaid, RAIDS, type EntryState } from './raids';

	/** `cp` is 0 without an estimate. */
	let { cp, itemLevel }: { cp: number; itemLevel: number | null } = $props();

	const LOOK: Record<EntryState, { cell: string; text: string; label: string }> = {
		open: { cell: 'border-green-400/40 bg-green-400/10', text: 'text-green-400', label: 'Open' },
		close: { cell: 'border-yellow-400/40', text: 'text-yellow-400', label: 'Close' },
		itemLevel: { cell: 'border-yellow-400/40', text: 'text-yellow-400', label: 'Item level' },
		locked: { cell: 'border-surface-800', text: 'text-surface-400', label: '' }
	};
	const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
	const next = $derived(cp ? nextRaid(cp) : null);
</script>

<SimCard title="Raid entry">
	{#snippet actions()}
		{#if next}<span class="leading-6 text-surface-300 tabular-nums">Next: {next.raid} {next.difficulty} <span class="font-semibold text-surface-100">+{fmt(Math.ceil(next.cp - cp))} CP</span></span>{/if}
	{/snippet}
	<ul class="grid grid-cols-1 gap-3 tabular-nums">
		{#each RAIDS as { name, entries } (name)}
			<li class="grid grid-cols-1 items-center gap-x-4 gap-y-1.5 sm:grid-cols-[9rem_minmax(0,1fr)]">
				<span class="text-sm font-semibold">{name}</span>
				<ul class="grid grid-cols-4 gap-1.5">
					{#each entries as entry (entry.difficulty)}
						{@const state = cp ? entryState(entry, cp, itemLevel) : 'locked'}
						<li class="flex min-w-0 flex-col rounded-xs border px-2 py-1.5 max-sm:px-1.5 {LOOK[state].cell}">
							<span class="truncate text-xs text-surface-300">{entry.difficulty}</span>
							<span class="text-sm font-semibold {state === 'locked' ? 'text-surface-300' : 'text-surface-50'}">{fmt(entry.cp)}</span>
							<span class="text-[11px] text-surface-400">{entry.itemLevel}</span>
							<span class="truncate text-[11px] font-semibold {LOOK[state].text}">{state === 'locked' && cp ? `−${fmt(Math.ceil(entry.cp - cp))} CP` : LOOK[state].label || '–'}</span>
						</li>
					{/each}
				</ul>
			</li>
		{/each}
	</ul>
</SimCard>
