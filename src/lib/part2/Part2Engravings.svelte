<!-- The current ability stone and relic books, next to the engraving slots they become. -->
<script lang="ts">
	import { engravingIcon, itemLook } from '../upgrade-planner/icons';
	import { STONE_LEVEL_NODES } from '../upgrade-planner/stones';
	import ItemIcon from '../upgrade-planner/sim/ItemIcon.svelte';
	import MenuPicker from '../upgrade-planner/sim/MenuPicker.svelte';
	import SimCard from '../upgrade-planner/sim/SimCard.svelte';
	import { btn } from '../upgrade-planner/sim/ui';
	import type { Loadout } from '../upgrade-planner/types';
	import { roleOf, slotLevel, STONE_SLOTS, type Part2Stone } from './convert';
	import { engravingOptions } from './engraving-options';
	import { setOwnEngraving, setStone } from './steps';
	import EngravingWheel from './EngravingWheel.svelte';
	import { equippedLook } from './looks';
	import Part2Side from './Part2Side.svelte';
	import PillStepper from './PillStepper.svelte';
	import { MAX_BOOKS, type Part2Build } from './sim';

	let { loadout, build = $bindable(), base, stone, changed, onreset, preview }: { loadout: Loadout; build: Part2Build; base: Part2Build; /** The equipped one. */ stone: Part2Stone | null; changed: boolean; onreset: () => void; preview: (mutate: (b: Part2Build) => void) => number } = $props();
	const role = $derived(roleOf(loadout));

	const nodes = (level: number) => (level === 0 ? '5' : String(STONE_LEVEL_NODES[level]));
	const STONES = [
		...STONE_SLOTS.map((s, i) => ({ value: i, label: s.levels.map(nodes).join('/'), title: `Lv. ${s.levels.join(' + ')}` })),
		{ value: -1, label: 'Lower', title: 'Raises no slot' }
	];
	const result = $derived(STONE_SLOTS[build.stone]);
	/** Some stones aren't in the icon data; they get another stone's picture. */
	const look = $derived.by(() => { const own = equippedLook(loadout, 'ability_stone'); return own.icon ? own : itemLook(9104550); });

	function max() {
		setStone(build, 0);
		for (const e of build.engravings) e.books = MAX_BOOKS;
	}
</script>

<SimCard title="Engravings" footnote="Part 2 replaces the stone with a level (0–7) on each engraving slot.">
	{#snippet actions()}
		<button type="button" class={btn} onclick={max}>Max</button>
		<button type="button" class="{btn} disabled:pointer-events-none disabled:opacity-40" disabled={!changed} onclick={onreset}>Reset</button>
	{/snippet}
	<div class="@container">
	<div class="grid grid-cols-1 gap-x-7 gap-y-7 @xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
		<div class="min-w-0">
			<div class="mb-2 text-sm font-bold text-surface-300">Current</div>
			<div class="flex items-center gap-2.5">
				<ItemIcon src={look.icon} grade={look.grade} size="size-9" />
				<span class="text-sm font-semibold">Ability stone</span>
			</div>
			<div role="radiogroup" aria-label="Ability stone nodes" class="mt-2 grid grid-cols-5 gap-1">
				{#each STONES as s (s.value)}
					<button type="button" role="radio" aria-checked={build.stone === s.value} title={s.title} class="h-8 cursor-pointer rounded-xs border text-xs font-semibold tabular-nums transition {build.stone === s.value ? 'border-accent-700 bg-accent-700/25 text-surface-50' : 'border-surface-700 bg-surface-950 text-surface-400 hover:bg-surface-800 hover:text-surface-100'}" onclick={() => setStone(build, s.value)}>{s.label}</button>
				{/each}
			</div>
			<ul class="mt-3 divide-y divide-neutral-950 border-t border-neutral-950">
				{#each build.engravings as e, i (i)}
					<li class="flex min-w-0 items-center gap-2.5 py-2">
						<img src={engravingIcon(e.id)} alt="" class="size-8 shrink-0 rounded-full" />
						<div class="min-w-0 flex-1">
							<MenuPicker full value={e.id} options={engravingOptions(role, [base.engravings[i].id, e.id], build.engravings.filter((x) => x !== e).map((x) => x.id))} label="Change {e.name}" changed={e.id !== base.engravings[i].id}
								onpick={(id) => setOwnEngraving(build, i, id)} preview={role === 'support' ? undefined : (id) => preview((b) => setOwnEngraving(b, i, id))}>
								{#snippet trigger()}<span class="min-w-0 truncate text-sm font-semibold" title={e.name}>{e.name}</span>{/snippet}
							</MenuPicker>
						</div>
						<span class="text-xs text-[#ff7a3d]">Relic</span><PillStepper class="w-20 shrink-0" bind:value={e.books} min={0} max={MAX_BOOKS} changed={e.books !== base.engravings[i].books} label={`${e.name} relic level`} />
					</li>
				{/each}
			</ul>
		</div>
		<Part2Side stack label="Engravings in part 2" class="flex flex-col">
			<div class="flex min-h-10 flex-wrap items-baseline justify-between gap-x-3">
				<span class="text-sm font-bold text-accent-200">Part 2</span>
				<span class="text-right"><span class="text-sm font-bold">{result ? `${result.slots} slot${result.slots > 1 ? 's' : ''} at Lv. ${result.level}` : 'No slot raised'}</span>
					{#if result?.extra}<span class="block text-xs text-surface-400">Plus extra items</span>
					{:else if !result && stone && !stone.valid && build.stone === base.stone}<span class="block text-xs text-surface-400">Not a valid engraving pair</span>{/if}</span>
			</div>
			<EngravingWheel class="my-auto" slots={build.engravings.map((e, i) => ({ id: e.id, name: e.name, books: e.books, level: slotLevel(result, i) }))} />
		</Part2Side>
	</div>
	</div>
</SimCard>
