<!-- The current ability stone and relic books, next to the engraving slots they become. -->
<script lang="ts">
	import { engravingIcon, itemLook } from '../upgrade-planner/icons';
	import { STONE_LEVEL_NODES } from '../upgrade-planner/stones';
	import ItemIcon from '../upgrade-planner/sim/ItemIcon.svelte';
	import SimCard from '../upgrade-planner/sim/SimCard.svelte';
	import { btn } from '../upgrade-planner/sim/ui';
	import type { Loadout } from '../upgrade-planner/types';
	import { slotLevel, STONE_SLOTS, type Part2Stone } from './convert';
	import { equippedLook } from './looks';
	import Part2Side from './Part2Side.svelte';
	import PillStepper from './PillStepper.svelte';
	import { MAX_BOOKS, type Part2Build } from './sim';

	let { loadout, build = $bindable(), base, stone, changed, onreset }: { loadout: Loadout; build: Part2Build; base: Part2Build; /** The equipped one. */ stone: Part2Stone | null; changed: boolean; onreset: () => void } = $props();

	const nodes = (level: number) => (level === 0 ? '5' : String(STONE_LEVEL_NODES[level]));
	const STONES = [
		...STONE_SLOTS.map((s, i) => ({ value: i, label: s.levels.map(nodes).join('/'), title: `Lv. ${s.levels.join(' + ')}` })),
		{ value: -1, label: 'Lower', title: 'Raises no slot' }
	];
	const result = $derived(STONE_SLOTS[build.stone]);
	/** Some stones aren't in the icon data; they get another stone's picture. */
	const look = $derived.by(() => { const own = equippedLook(loadout, 'ability_stone'); return own.icon ? own : itemLook(9104550); });

	function max() {
		build.stone = 0;
		for (const e of build.engravings) e.books = MAX_BOOKS;
	}
	const row = 'grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-x-5 sm:gap-x-7';
</script>

<SimCard title="Engravings" footnote="Part 2 removes the ability stone. Each of the 5 engraving slots gets a level from 0 to 7 instead, which strengthens whichever engraving is in it. Your best stone sets the starting levels, from the top slot down.">
	{#snippet actions()}
		<button type="button" class={btn} onclick={max}>Max</button>
		<button type="button" class="{btn} disabled:pointer-events-none disabled:opacity-40" disabled={!changed} onclick={onreset}>Reset</button>
	{/snippet}
	<div class={row}>
		<span class="self-center text-sm font-bold text-surface-300">Current</span>
		<Part2Side arrow={false}><span class="text-sm font-bold text-accent-200">Part 2</span></Part2Side>
	</div>
	<ul class="divide-y divide-neutral-950 border-t border-neutral-950">
		<li class={row}>
			<div class="min-w-0 py-3">
				<div class="flex items-center gap-2.5">
					<ItemIcon src={look.icon} grade={look.grade} size="size-9" />
					<span class="text-sm font-semibold">Ability stone</span>
				</div>
				<div role="radiogroup" aria-label="Ability stone nodes" class="mt-2 grid grid-cols-3 gap-1 sm:grid-cols-5 lg:max-xl:grid-cols-3">
					{#each STONES as s (s.value)}
						<button type="button" role="radio" aria-checked={build.stone === s.value} title={s.title} class="h-8 rounded-xs border text-xs {s.value === -1 ? 'max-sm:col-span-3 lg:max-xl:col-span-3' : ''} font-semibold tabular-nums transition {build.stone === s.value ? 'border-accent-700 bg-accent-700/25 text-surface-50' : 'border-surface-700 bg-surface-950 text-surface-400 hover:bg-surface-800 hover:text-surface-100'}" onclick={() => (build.stone = s.value)}>{s.label}</button>
					{/each}
				</div>
			</div>
			<Part2Side label="Ability stone in part 2" class="flex flex-col justify-center">
				<div class="text-sm font-bold">{result ? `${result.slots} slot${result.slots > 1 ? 's' : ''} at Lv. ${result.level}` : 'No slot raised'}</div>
				{#if result?.extra}<div class="text-xs text-surface-400">Plus extra items</div>{/if}
				{#if !result && stone && !stone.valid && build.stone === base.stone}<div class="text-xs text-surface-400">Not a valid engraving pair</div>{/if}
			</Part2Side>
		</li>
		{#each build.engravings as e, i (e.id)}
			{@const level = slotLevel(result, i)}
			<li class={row}>
				<div class="flex min-w-0 items-center gap-3 py-2.5">
					<img src={engravingIcon(e.id)} alt="" class="size-9 shrink-0 rounded-full" />
					<div class="min-w-0 flex-1">
						<div class="truncate text-sm font-semibold" title={e.name}>{e.name}</div>
						<div class="mt-1 flex items-center gap-2 text-xs"><span class="text-[#ff7a3d]">Relic</span><PillStepper class="w-20" bind:value={e.books} min={0} max={MAX_BOOKS} changed={e.books !== base.engravings[i].books} label={`${e.name} relic level`} /></div>
					</div>
				</div>
				<Part2Side label={`${e.name} in part 2`} class="flex flex-col justify-center">
					<div class="text-sm font-bold {level ? '' : 'text-surface-400'}">Slot Lv. {level}</div>
					<div class="text-xs text-[#ff7a3d]">Relic Lv. {e.books}</div>
				</Part2Side>
			</li>
		{/each}
	</ul>
</SimCard>
