<!-- The part 2 character laid out like the game's character window (KR game guide, 2026-12-23): armor left, accessories
     right, weapons and artifacts below. Infusion, a window of its own in the game, shows on the accessories. -->
<script lang="ts">
	import { classIconUrl } from '../upgrade-planner/class-icons';
	import { className } from '../upgrade-planner/class-names';
	import { coreLook, engravingIcon, iconUrl } from '../upgrade-planner/icons';
	import ItemIcon from '../upgrade-planner/sim/ItemIcon.svelte';
	import { initSimState, ACCESSORY_SLOTS, optionLevel, simCoreInfo, simCorePoints } from '../upgrade-planner/simulate';
	import { ASTROGEM_OPTION_NAMES } from '../upgrade-planner/tables';
	import type { Loadout } from '../upgrade-planner/types';
	import { astrogemTotals, coreLabel, coreStates } from '../upgrade-planner/upgrades';
	import { convertAccessory, roleOf, slotLevel, STONE_SLOTS, type Part2Slot, type Part2SlotId } from './convert';
	import { GRADES, part2Icon } from './looks';
	import { scrollContents, sigilContents, sigilGrade, type ScrollContents } from './scrolls';
	import { averageItemLevel, GEM_SLOTS, gemLook, MAX_BOOKS, type Part2Build } from './sim';

	let { loadout, build, slots, gems }: { loadout: Loadout; build: Part2Build; /** What `build` turns into. */ slots: Part2Slot[]; /** The levels in the 11 slots, 0 for an empty one. */ gems: readonly number[] } = $props();

	const TABS = ['Equipment', 'Engravings', 'Gems', 'Ark Grid'] as const;
	let tab = $state<(typeof TABS)[number]>('Equipment');
	let tabButtons = $state<HTMLButtonElement[]>([]);
	function arrow(e: KeyboardEvent, i: number) {
		const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
		if (!step) return;
		e.preventDefault();
		const to = (i + step + TABS.length) % TABS.length;
		tab = TABS[to];
		tabButtons[to].focus();
	}

	// The game's order, top to bottom; the last row is weapons and artifacts.
	const LEFT: Part2SlotId[] = ['head', 'shoulder', 'upper_body', 'belt', 'lower_body', 'hand', 'weapon', 'vambraces'];
	const RIGHT: Part2SlotId[] = ['neck', 'ear1', 'ear2', 'finger1', 'finger2', 'bracelet', 'sigil', 'halidom'];
	const bySlot = $derived(new Map(slots.map((s) => [s.id, s])));
	const side = (ids: Part2SlotId[]) => ids.map((id) => bySlot.get(id)!);
	const average = (ids: Part2SlotId[]) => averageItemLevel(side(ids))?.toFixed(2) ?? '–';

	const role = $derived(roleOf(loadout));
	const infusions = $derived.by(() => {
		const out: Partial<Record<Part2SlotId, ScrollContents>> = {};
		for (const slot of ACCESSORY_SLOTS) {
			const a = build.accessories[slot];
			const result = a && convertAccessory(slot, a, role).result;
			if (result?.kind === 'scroll') out[slot] = scrollContents(result.grade, role);
		}
		const sigil = build.bracelet && sigilGrade(build.bracelet, role);
		if (sigil) out.sigil = sigilContents(sigil, role);
		return out;
	});

	const stone = $derived(STONE_SLOTS[build.stone]);
	/** Slot 1 at the top, then clockwise. */
	const PENTAGON = ['left-1/2 top-0', 'left-[84%] top-[27%]', 'left-[72%] top-[66%]', 'left-[28%] top-[66%]', 'left-[16%] top-[27%]'];
	const GEM_ROWS = [[0, 4], [4, 7], [7, 11]] as const;
	const filled = $derived(Array.from({ length: GEM_SLOTS }, (_, i) => gems[i] ?? 0));
	const equipped = $derived(initSimState(loadout));
	const cores = $derived(coreStates(loadout).map((c) => {
		const info = simCoreInfo(c.info, build.arkGrid.find((x) => x.id === c.id));
		return { id: c.id, info, label: coreLabel(info), points: simCorePoints(loadout, build, equipped, c.id) };
	}));
	/** The astrogem options that count for this role. */
	const options = $derived(Object.entries(astrogemTotals(loadout).levels).map(([id, level]) => ({
		name: ASTROGEM_OPTION_NAMES[Number(id)], level: level + optionLevel(build.arkGrid, Number(id)) - optionLevel(equipped.arkGrid, Number(id))
	})));
	const COLUMNS = [{ attr: 'order', name: 'Order', color: 'text-amber-300' }, { attr: 'chaos', name: 'Chaos', color: 'text-sky-300' }] as const;
</script>

{#snippet slot(s: Part2Slot, right: boolean)}
	{@const infusion = infusions[s.id]}
	<li class="flex min-h-13 min-w-0 flex-wrap content-start items-center gap-x-2.5 gap-y-1 max-sm:gap-x-2 lg:flex-nowrap {right ? 'flex-row-reverse text-right' : ''} {s.id === 'weapon' || s.id === 'sigil' ? 'mt-3 border-t border-surface-700/70 pt-3' : ''}">
		<ItemIcon src={part2Icon(loadout, s)} grade={s.piece ? GRADES[s.piece.grade].index : undefined} size="size-11 max-sm:size-10" />
		<div class="min-w-0 flex-1 leading-tight {right ? 'lg:w-28 lg:flex-none' : ''}">
			<div class="truncate text-xs text-surface-300">{s.name}</div>
			{#if s.piece}
				<div class="text-sm font-bold tabular-nums"><span style:color={GRADES[s.piece.grade].color}>{s.piece.itemLevel}</span>{#if typeof s.honing === 'number'}<span class="ml-1.5">+{s.honing}</span>{/if}</div>
				<div class="truncate text-[11px] text-surface-400">{s.elgic ? `Elgic ${s.elgic} · ` : ''}Refine {s.piece.refine}{#if infusion}&nbsp;· <span class="text-accent-200">Phase {infusion.phase}</span>{/if}</div>
			{:else}
				<div class="text-sm font-bold">–</div>
			{/if}
		</div>
		{#if infusion}
			<ul class="basis-full text-[11px] leading-tight text-accent-200 tabular-nums lg:w-40 lg:basis-auto" aria-label="{s.name} infusion">
				{#each infusion.lines as line, i (i)}<li class="flex justify-end gap-2 lg:justify-between"><span>{line.name}</span><span class="font-semibold">+{line.pct.toFixed(2)}%</span></li>{/each}
			</ul>
		{/if}
	</li>
{/snippet}

<section aria-label="Part 2 character" class="rounded-xs bg-surface-900 shadow-sm shadow-neutral-800">
	<div role="tablist" aria-label="Part 2 character" class="grid grid-cols-4 border-b border-neutral-950">
		{#each TABS as t, i (t)}
			<button bind:this={tabButtons[i]} type="button" role="tab" id="part2-tab-{i}" aria-controls="part2-panel-{i}" aria-selected={tab === t} tabindex={tab === t ? 0 : -1}
				class="h-11 cursor-pointer border-b-2 text-sm font-semibold transition max-sm:text-xs {tab === t ? 'border-amber-300/70 bg-linear-to-t from-amber-300/10 to-transparent text-surface-50' : 'border-transparent text-surface-400 hover:bg-surface-800/60 hover:text-surface-100'}"
				onclick={() => (tab = t)} onkeydown={(e) => arrow(e, i)}>{t}</button>
		{/each}
	</div>
	<!-- All panels share one cell, so switching tabs doesn't change the height. -->
	<div class="grid px-4 py-4 *:col-start-1 *:row-start-1 *:min-w-0 max-sm:px-3">
		<div role="tabpanel" id="part2-panel-0" aria-labelledby="part2-tab-0" class={tab === 'Equipment' ? '' : 'invisible'}>
			<!-- Both sides share rows, so an accessory's effects keep its neighbour in line. -->
			<div class="mx-auto grid max-w-5xl grid-cols-2 gap-x-3 gap-y-2 md:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,1fr)]">
				<ul class="row-span-8 grid min-w-0 grid-rows-subgrid" aria-label="Weapons and armor">{#each side(LEFT) as s (s.id)}{@render slot(s, false)}{/each}</ul>
				<div class="flex flex-col items-center justify-center gap-3 text-center max-md:col-span-2 max-md:row-start-1 max-md:mb-2 max-md:flex-row md:row-span-8">
					{#if classIconUrl(loadout.classId)}<img src={classIconUrl(loadout.classId)} alt="" class="size-40 opacity-80 max-md:size-12" />{/if}
					<div class="text-lg font-bold max-md:hidden">{className(loadout.classId)}</div>
					<dl class="grid grid-cols-[auto_auto] gap-x-3 text-left text-xs whitespace-nowrap tabular-nums">
						<dt class="text-surface-400">Weapons, armor</dt><dd class="text-right font-semibold">{average(LEFT)}</dd>
						<dt class="text-surface-400">Accessories, artifacts</dt><dd class="text-right font-semibold">{average(RIGHT)}</dd>
					</dl>
				</div>
				<ul class="row-span-8 grid min-w-0 grid-rows-subgrid" aria-label="Accessories and artifacts">{#each side(RIGHT) as s (s.id)}{@render slot(s, true)}{/each}</ul>
			</div>
		</div>

		<div role="tabpanel" id="part2-panel-1" aria-labelledby="part2-tab-1" class="flex items-center justify-center max-sm:items-start {tab === 'Engravings' ? '' : 'invisible'}">
			<ul class="relative aspect-square w-full max-w-md">
				<li aria-hidden="true" class="absolute top-[14%] left-1/2 size-[66%] -translate-x-1/2 rounded-full border border-surface-700/70"></li>
				{#each build.engravings as e, i (e.id)}
					{@const level = slotLevel(stone, i)}
					<li class="absolute flex w-28 -translate-x-1/2 flex-col items-center text-center max-sm:w-24 {PENTAGON[i]}">
						<span class="w-full truncate text-xs font-semibold text-[#ff7a3d]" title={e.name}>{e.name}</span>
						<img src={engravingIcon(e.id)} alt="" class="mt-1 size-14 rounded-full ring-2 ring-surface-700 max-sm:size-12" />
						<span class="mt-1 flex gap-1" role="img" aria-label="Relic Lv. {e.books}" title="Relic Lv. {e.books}">
							{#each { length: MAX_BOOKS }, n (n)}<span class="size-2 rotate-45 {n < e.books ? 'bg-[#ff7a3d]' : 'bg-surface-700'}"></span>{/each}
						</span>
						<span class="mt-1 text-xs font-bold {level ? 'text-sky-300' : 'text-surface-400'}">Slot Lv. {level}</span>
					</li>
				{/each}
			</ul>
		</div>

		<div role="tabpanel" id="part2-panel-2" aria-labelledby="part2-tab-2" class="flex flex-col items-center justify-center gap-6 max-sm:justify-start max-sm:pt-4 {tab === 'Gems' ? '' : 'invisible'}">
			{#each GEM_ROWS as [from, to] (from)}
				<ul class="flex gap-4 max-sm:gap-3">
					{#each filled.slice(from, to) as lv, i (i)}
						<li class="flex flex-col items-center gap-1 text-xs font-semibold tabular-nums {to - from === 4 && i === 2 ? 'ml-16 max-sm:ml-6' : ''}">
							<ItemIcon src={lv ? iconUrl(gemLook(lv).icon) : undefined} grade={lv ? gemLook(lv).grade : undefined} size="size-14 max-sm:size-12" title={lv ? gemLook(lv).name : 'Empty'} />
							{lv ? `Lv. ${lv}` : '–'}
						</li>
					{/each}
				</ul>
			{/each}
		</div>

		<div role="tabpanel" id="part2-panel-3" aria-labelledby="part2-tab-3" class="flex items-center justify-center max-sm:items-start {tab === 'Ark Grid' ? '' : 'invisible'}">
			{#if cores.length}
				<div class="grid w-full max-w-2xl grid-cols-2 gap-x-6 max-sm:gap-x-3">
					{#each COLUMNS as col (col.attr)}
						<ul class="flex min-w-0 flex-col gap-4">
							<li class="text-sm font-bold {col.color}">{col.name}</li>
							{#each cores.filter((c) => c.info.attr === col.attr) as c (c.id)}
								{@const look = coreLook(c.info)}
								<li class="flex min-w-0 items-center gap-2.5">
									<ItemIcon src={look.icon} grade={look.grade} size="size-12 max-sm:size-10" />
									<div class="min-w-0 leading-tight"><div class="text-xs text-surface-300">{c.label}</div><div class="text-sm font-bold tabular-nums">{c.points}P</div></div>
								</li>
							{/each}
						</ul>
					{/each}
					<dl class="col-span-2 mt-6 grid gap-x-6 gap-y-2 border-t border-surface-700/70 pt-4 text-sm sm:grid-cols-3">
						{#each options as o (o.name)}<div class="flex justify-between gap-2"><dt class="text-surface-300">{o.name}</dt><dd class="font-bold tabular-nums">Lv. {o.level}</dd></div>{/each}
					</dl>
				</div>
			{:else}
				<p class="text-sm text-surface-400">No cores</p>
			{/if}
		</div>
	</div>
</section>
