<!-- A character's gear and what part 2 replaces it with (convert.ts). The current side is editable. -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { engravingIcon } from '../upgrade-planner/icons';
	import { itemLevel } from '../upgrade-planner/simulate';
	import SimCard from '../upgrade-planner/sim/SimCard.svelte';
	import { btn } from '../upgrade-planner/sim/ui';
	import type { Loadout } from '../upgrade-planner/types';
	import { convertLoadout, convertSlots } from './convert';
	import Part2Equipment from './Part2Equipment.svelte';
	import Part2Scrolls from './Part2Scrolls.svelte';
	import PillStepper from './PillStepper.svelte';
	import RosterGems from './RosterGems.svelte';
	import { averageItemLevel, initBuild, loadBuild, MAX_BOOKS, MAX_SLOT_LEVEL, saveBuild, type Part2Build } from './sim';

	/** Mounted anew for each character. */
	let { loadout, character, onreload }: { loadout: Loadout; character: string; onreload: () => void } = $props();
	const out = $derived(convertLoadout(loadout));
	const base = $derived(initBuild(loadout));
	let build = $state<Part2Build>(untrack(() => loadBuild(character, base) ?? initBuild(loadout)));
	$effect(() => saveBuild(character, base, build));

	const slots = $derived(convertSlots(build));
	const now = $derived(itemLevel(build) ?? loadout.itemLevel);
	const then = $derived(averageItemLevel(slots));
	const gain = $derived(then !== null && out.itemLevel !== null ? then - out.itemLevel : 0);

	function maxEngravings() {
		for (const e of build.engravings) { e.books = MAX_BOOKS; e.slot = MAX_SLOT_LEVEL; }
	}
	type Part = keyof Part2Build;
	/** Puts parts of the build back to the loaded character. */
	const reset = (...parts: Part[]) => { const start = initBuild(loadout); for (const p of parts) Object.assign(build, { [p]: start[p] }); };
	const same = (...parts: Part[]) => parts.every((p) => JSON.stringify(build[p]) === JSON.stringify(base[p]));
	const fmt = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
</script>

<!-- Stays in view while editing; the cards' own sticky headers stop below it. Its page-colored backing hides what scrolls past. -->
<div style:--sim-sticky-top="6.5rem">
<div class="sticky top-12 z-30 -mx-1 mb-2 bg-neutral-950 px-1 py-2">
	<dl class="flex h-10 items-center gap-x-3 rounded-xs bg-surface-900 px-4 shadow-sm shadow-neutral-800 max-sm:px-3">
		<dt class="text-sm text-surface-400">Item level</dt>
		<dd class="flex flex-1 items-baseline gap-x-2.5 tabular-nums max-sm:gap-x-2">
			<span class="text-sm text-surface-300" title="Current">{fmt(now)}</span>
			<span aria-hidden="true" class="text-surface-500">→</span>
			<span class="text-xl font-bold max-sm:text-lg" title="Part 2">{then === null ? '–' : fmt(then)}</span>
			{#if Math.abs(gain) > 0.001}<span class="ml-auto text-sm font-semibold {gain > 0 ? 'text-green-400' : 'text-red-400'}" title="From your changes">{gain > 0 ? '+' : ''}{gain.toFixed(2)}</span>{/if}
		</dd>
	</dl>
</div>

<div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
	<div class="grid min-w-0 grid-cols-1 gap-4">
		<Part2Equipment {loadout} bind:build {base} {slots} changed={!same('gear', 'sidereal', 'vambraces')} onreset={() => reset('gear', 'sidereal', 'vambraces')} />

		<SimCard title="Engravings" info="The stone’s nodes decide how many slots are raised and how far. Slots fill from the top, whichever engravings the stone has, and keep their level when you swap engravings. The game uses the best stone you own.">
			{#snippet actions()}
				<button type="button" class={btn} onclick={maxEngravings}>Max</button>
				<button type="button" class="{btn} disabled:pointer-events-none disabled:opacity-40" disabled={same('engravings')} onclick={() => reset('engravings')}>Reset</button>
			{/snippet}
			{#if out.stone}
				<div class="mb-1 flex flex-wrap justify-between gap-x-3 border-b border-neutral-950 pb-2 text-xs">
					<span class="text-surface-400">Stone Lv. {out.stone.engravings.map((e) => e.level).join(' + ')}</span>
					<span class="font-semibold text-accent-200">{out.stone.result ? `${out.stone.result.slots} slot${out.stone.result.slots > 1 ? 's' : ''} at Lv. ${out.stone.result.level}` : out.stone.valid ? 'No slot raised' : 'No valid engraving pair'}</span>
				</div>
			{/if}
			<ul class="divide-y divide-neutral-950">
				{#each build.engravings as e, i (e.id)}
					<li class="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
						<img src={engravingIcon(e.id)} alt="" class="size-9 shrink-0 rounded-full" />
						<div class="min-w-0 flex-1">
							<div class="truncate text-sm font-semibold">{e.name}</div>
							<div class="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs">
								<div class="flex items-center gap-2"><span class="text-[#ff7a3d]">Relic</span><PillStepper class="w-20" bind:value={e.books} min={0} max={MAX_BOOKS} changed={e.books !== base.engravings[i].books} label={`${e.name} relic level`} /></div>
								<div class="flex items-center gap-2"><span class="text-accent-200">Slot</span><PillStepper class="w-20" bind:value={e.slot} min={0} max={MAX_SLOT_LEVEL} changed={e.slot !== base.engravings[i].slot} label={`${e.name} slot level`} /></div>
							</div>
						</div>
					</li>
				{/each}
			</ul>
		</SimCard>
	</div>

	<div class="grid min-w-0 grid-cols-1 gap-4">
		<RosterGems {character} {onreload} />

		{#if out.scrolls.length || build.bracelet}
			<Part2Scrolls {loadout} bind:build {base} changed={!same('accessories', 'bracelet')} onreset={() => reset('accessories', 'bracelet')} />
		{/if}
	</div>
</div>
</div>
