<!--
	Phone/tablet version of the summary: a slim bar that stays pinned under the site header while scrolling,
	with a toggle that expands the full summary (undo/redo, per-section changes).
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { formatCp } from '../format';
	import Delta from './Delta.svelte';
	import { roleSwitch } from '$lib/character/role-switch.svelte';
	import StickyRole from '$lib/character/StickyRole.svelte';

	let {
		current,
		simulated,
		children,
		top = 'top-12',
		nav,
		onbudget,
		support = false,
		estimate = false
	}: { /** Whole numbers with a ≈. */ estimate?: boolean; current: number; simulated: number; /** Support CP shows green, as everywhere else. */ support?: boolean; children: Snippet; top?: string; /** Section links, always shown under the CP line. */ nav?: Snippet<[string]>; onbudget?: () => void } = $props();

	// Collapsed by default so it doesn't cover the cards; the full summary opens on tap.
	let open = $state(false);
	// No scroll area of its own (that trapped swipes). It stays open while the page scrolls (its Reset lives there)
	// until Hide is tapped.
	const cpText = (cp: number) => (!estimate ? formatCp(cp) : cp ? `≈${Math.round(cp).toLocaleString('en-US')}` : '–');
	const delta = $derived((simulated / current - 1) * 100);
</script>

<div data-cp-bar class="sticky {top} z-40 -mx-4 mb-2 border-b border-neutral-800 bg-neutral-950/95 px-4 py-1.5 shadow-md shadow-black/40 backdrop-blur lg:hidden">
	<div class="flex items-center gap-1.5">
	<button
		type="button"
		class="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5 text-left hover:opacity-90"
		aria-expanded={open}
		aria-controls="mobile-summary"
		onclick={() => (open = !open)}
	>
		<span class="text-xs text-surface-400">CP</span>
		<!-- Very narrow phones drop the starting CP; the change still shows it. -->
		<span class="text-sm text-surface-300 tabular-nums max-[400px]:hidden">{cpText(current)}</span>
		<span class="text-surface-500 max-[400px]:hidden">→</span>
		<span class="text-base font-bold tabular-nums {support ? 'text-green-400' : 'text-red-400'}">{cpText(simulated)}</span>
		<!-- An estimate can be missing. With a role switch beside it, phones give the change its own line. -->
		{#if current && simulated}<Delta pct={delta} cp={simulated - current} class="text-xs font-semibold {roleSwitch.now ? 'max-sm:w-full' : ''}" />{/if}
	</button>
	<StickyRole class="h-7" />
	{#if onbudget}<button type="button" onclick={onbudget} class="h-7 shrink-0 rounded-xs border border-amber-300/70 bg-amber-500/5 px-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/15" aria-haspopup="dialog">Budget</button>{/if}
	<button type="button" class="flex h-7 shrink-0 items-center gap-1 rounded-xs border border-surface-600 bg-surface-800 px-2 text-xs font-semibold text-surface-100" aria-expanded={open} aria-controls="mobile-summary" onclick={() => open = !open}>
			<!-- Both words share one cell, so the button keeps the width of the longer one and nothing shifts. -->
			<span class="grid"><span class="col-start-1 row-start-1" class:invisible={!open}>Hide</span><span class="col-start-1 row-start-1" class:invisible={open}>Show</span></span>
			<svg class="size-3 transition {open ? 'rotate-180' : ''}" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M2 4l4 4 4-4z" /></svg>
	</button>
	</div>
	{#if nav}<nav aria-label="Simulator sections" class="-mx-4 mt-1.5">{@render nav('px-4 pb-0.5')}</nav>{/if}
	{#if open}
		<div id="mobile-summary" class="mt-2 pb-1">{@render children()}</div>
	{/if}
</div>
