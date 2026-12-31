<!-- The Part 2 simulator's totals: today, converted and simulated; undo, and what each section's changes add. -->
<script lang="ts">
	import Delta from '../upgrade-planner/sim/Delta.svelte';
	import { btn } from '../upgrade-planner/sim/ui';
	import CpSourceButton from './CpSourceButton.svelte';
	import StickyRole from '$lib/character/StickyRole.svelte';
	import { nextRaid } from './raids';
	import { SECTIONS, type Part2Delta, type SectionId } from './steps';

	interface Total { itemLevel: number | null; cp: number | null }
	let { current, converted, simulated, sections, support, canUndo, canRedo, onundo, onredo, onreset, onsources }: {
		current: Total; converted: Total; simulated: Total;
		sections: Record<SectionId, Part2Delta>;
		support: boolean;
		canUndo: boolean; canRedo: boolean;
		onundo: () => void; onredo: () => void;
		/** One section, or all of them. */
		onreset: (section?: SectionId) => void;
		/** Opens the CP by source. */
		onsources: () => void;
	} = $props();

	const cp = (v: number | null, estimate = true) => (v ? (estimate ? `≈${Math.round(v).toLocaleString('en-US')}` : v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })) : '–');
	const level = (v: number | null) => v?.toFixed(2) ?? '–';
	const gain = $derived(converted.cp && simulated.cp ? { cp: simulated.cp - converted.cp, pct: (simulated.cp / converted.cp - 1) * 100 } : null);
	const next = $derived(simulated.cp ? nextRaid(simulated.cp) : null);
	const cpColor = $derived(support ? 'text-green-400' : 'text-red-400');
</script>

<div class="flex flex-col divide-y divide-neutral-950 rounded-xs bg-surface-900 shadow-sm shadow-neutral-800">
	<div class="flex gap-1.5 p-2">
		<button type="button" class="{btn} flex-1 disabled:pointer-events-none disabled:opacity-40 max-lg:hidden" disabled={!canUndo} onclick={onundo} title="Undo (Ctrl+Z)">↶ Undo</button>
		<button type="button" class="{btn} flex-1 disabled:pointer-events-none disabled:opacity-40 max-lg:hidden" disabled={!canRedo} onclick={onredo} title="Redo (Ctrl+Y)">↷ Redo</button>
		<button type="button" class="{btn} flex-1" onclick={() => onreset()} aria-label="Reset everything">Reset</button>
	</div>
	<table class="mx-3 my-2 text-right tabular-nums">
		<thead class="text-[11px] text-surface-400"><tr><td></td><th class="font-normal">Item level</th><th class="font-normal"><span class="inline-flex items-center gap-1.5">CP{#if simulated.cp}<CpSourceButton onclick={onsources} />{/if}<StickyRole class="h-6 max-lg:hidden" /></span></th></tr></thead>
		<tbody>
			<tr class="text-sm text-surface-300"><th class="py-0.5 text-left text-xs font-normal text-surface-400">Current</th><td>{level(current.itemLevel)}</td><td>{cp(current.cp, false)}</td></tr>
			<tr class="text-sm text-surface-300"><th class="py-0.5 text-left text-xs font-normal text-surface-400">Transferred</th><td>{level(converted.itemLevel)}</td><td>{cp(converted.cp)}</td></tr>
			<tr class="font-bold"><th class="py-0.5 text-left text-xs font-normal text-surface-400">Simulated</th><td class="text-base">{level(simulated.itemLevel)}</td><td class="text-xl {cpColor}">{cp(simulated.cp)}</td></tr>
		</tbody>
	</table>
	<p class="flex h-8 items-center justify-between gap-2 px-3 text-xs tabular-nums">
		<span class="truncate text-surface-400">{next ? `${next.raid} ${next.difficulty}` : 'Next raid'}</span>
		<span class="shrink-0 font-semibold">{next ? `+${Math.ceil(next.cp - simulated.cp!).toLocaleString('en-US')} CP` : simulated.cp ? 'All open' : '–'}</span>
	</p>
	<!-- Every section keeps its row, so nothing below moves as changes come and go. -->
	<ul class="px-3 py-1.5 text-sm">
		{#each SECTIONS as { id, name } (id)}
			<li class="flex h-7 items-center gap-2">
				<span class={sections[id].changed ? 'text-surface-100' : 'text-surface-400'}>{name}</span>
				{#if sections[id].changed}
					<Delta pct={sections[id].pct} cp={sections[id].cp} class="ml-auto text-xs font-semibold tabular-nums" />
					<button type="button" class="-mr-1 flex size-6 cursor-pointer items-center justify-center rounded-xs text-surface-400 transition hover:bg-surface-700 hover:text-surface-50" aria-label="Reset {name}" title="Reset {name}" onclick={() => onreset(id)}>×</button>
				{:else}<span class="ml-auto pr-6 text-xs text-surface-500">–</span>{/if}
			</li>
		{/each}
		<li class="mt-1 flex h-7 items-center gap-2 border-t border-surface-800 pt-1 font-semibold">
			<span>Total</span>
			{#if gain && Math.abs(gain.pct) > 0.00005}<Delta pct={gain.pct} cp={gain.cp} class="ml-auto pr-6 text-xs tabular-nums" />{:else}<span class="ml-auto pr-6 text-xs font-normal text-surface-500">–</span>{/if}
		</li>
	</ul>
</div>
