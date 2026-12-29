<!-- The part 2 character, every part of it upgradable from what the conversion gives. Slots are laid out like the game's
     character window (KR game guide, 2026-12-23): armor and weapons left, accessories and artifacts right. -->
<script lang="ts">
	import { engravingIcon, iconUrl } from '../upgrade-planner/icons';
	import ItemIcon from '../upgrade-planner/sim/ItemIcon.svelte';
	import LinePicker from '../upgrade-planner/sim/LinePicker.svelte';
	import SimCard from '../upgrade-planner/sim/SimCard.svelte';
	import { btn, ROLL_COLORS, type PickOption } from '../upgrade-planner/sim/ui';
	import type { Loadout } from '../upgrade-planner/types';
	import { convertSlots, roleOf, slotLevel, STONE_SLOTS, type Part2Slot, type Part2SlotId } from './convert';
	import { GRADES, part2Icon } from './looks';
	import PillStepper from './PillStepper.svelte';
	import { emptyInfusion, INFUSION_CHOICES, INFUSION_LINES, infusionsOf, infusionValue, KR_AVERAGE, MAX_PHASE, scrollInfusions, type Infusion, type InfusionSlot } from './scrolls';
	import {
		averageItemLevel, canRefine, gemLook, grownEngravings, grownGems, grownSlots, MAX_BOOKS, MAX_ENGRAVING_SLOT, MAX_GEM, MAX_HONING, MAX_REFINE, noGrowth,
		type Growth, type Part2Build
	} from './sim';

	let { loadout, build = $bindable(), gems, preview }: {
		loadout: Loadout; build: Part2Build; /** The levels the roster's gems fill the 11 slots with. */ gems: readonly number[];
		/** % CP of an edit. */ preview: (mutate: (b: Part2Build) => void) => number;
	} = $props();

	const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
	const reset = (...parts: (keyof Growth)[]) => { const none = noGrowth(); for (const p of parts) Object.assign(build.growth, { [p]: none[p] }); };
	const unchanged = (...parts: (keyof Growth)[]) => parts.every((p) => !Object.keys(build.growth[p]).length);
	/** Levels are kept as what's added to the conversion's. */
	function grow<K extends string | number>(added: Partial<Record<K, number>>, key: K, by: number) {
		if (by) added[key] = by;
		else delete added[key];
	}

	// The game's order, top to bottom.
	const LEFT: Part2SlotId[] = ['head', 'shoulder', 'upper_body', 'belt', 'lower_body', 'hand', 'weapon', 'vambraces'];
	const RIGHT: InfusionSlot[] = ['neck', 'ear1', 'ear2', 'finger1', 'finger2', 'bracelet', 'sigil', 'halidom'];
	const start = $derived(new Map(convertSlots(build).map((s) => [s.id, s])));
	const slots = $derived(new Map(grownSlots(build).map((s) => [s.id, s])));
	const average = (ids: Part2SlotId[]) => averageItemLevel(ids.map((id) => slots.get(id)!))?.toFixed(2) ?? '–';

	const role = $derived(roleOf(loadout));
	const EMPTY = emptyInfusion();
	const given = $derived(scrollInfusions(build, role));
	const infused = $derived(infusionsOf(build, role));
	function infuse(b: Part2Build, slot: InfusionSlot, edit: (x: Infusion) => void) {
		const next = structuredClone($state.snapshot(infused[slot] ?? EMPTY)) as Infusion;
		edit(next);
		if (same(next, given[slot] ?? EMPTY)) delete b.growth.infusion[slot];
		else b.growth.infusion[slot] = next;
	}
	const INFUSION_COLORS = [ROLL_COLORS.high, ROLL_COLORS.mid, ROLL_COLORS.low, '#3f9d4c', '#8a8a8a'];
	const NO_CP = { value: 'none', label: 'No CP effect', color: ROLL_COLORS.none };
	const infusionOptions = (slot: InfusionSlot, phase: number): PickOption[] => [
		...INFUSION_CHOICES.map((line, i) => {
			const v = infusionValue(slot, line, phase, role);
			return { value: String(i), label: `${v.name} ${v.text}`, color: INFUSION_COLORS[line.roll], group: v.name };
		}),
		{ ...NO_CP, group: 'Other' }
	];
	const hasAverage = (id: InfusionSlot): id is keyof typeof KR_AVERAGE => id in KR_AVERAGE;

	function max() {
		for (const s of start.values()) {
			if (canRefine(s)) grow(build.growth.refine, s.id, MAX_REFINE - s.piece!.refine);
			if (typeof s.honing === 'number') grow(build.growth.honing, s.id, MAX_HONING - s.honing);
		}
		for (const id of RIGHT) infuse(build, id, (x) => { x.phase = MAX_PHASE; x.lines = Array.from({ length: INFUSION_LINES }, () => ({ effect: 'power', roll: 0 })); });
	}

	const engravings = $derived(grownEngravings(build));
	const stone = $derived(STONE_SLOTS[build.stone]);
	function maxEngravings() {
		for (const [i, e] of build.engravings.entries()) {
			grow(build.growth.books, i, MAX_BOOKS - e.books);
			grow(build.growth.engravingSlots, i, MAX_ENGRAVING_SLOT - slotLevel(stone, i));
		}
	}

	const GEM_ROWS = [[0, 4], [4, 7], [7, 11]] as const;
	const gemLevels = $derived(grownGems(build, gems));
	const maxGems = () => { for (const i of gemLevels.keys()) grow(build.growth.gems, i, MAX_GEM - (gems[i] ?? 0)); };
	const label = 'text-[11px] text-surface-400';
</script>

{#snippet cardActions(onmax: () => void, parts: (keyof Growth)[])}
	<button type="button" class={btn} onclick={onmax}>Max</button>
	<button type="button" class="{btn} disabled:pointer-events-none disabled:opacity-40" disabled={unchanged(...parts)} onclick={() => reset(...parts)}>Reset</button>
{/snippet}

{#snippet item(s: Part2Slot)}
	<div class="flex min-w-0 items-center gap-2.5">
		<ItemIcon src={part2Icon(loadout, s)} grade={s.piece ? GRADES[s.piece.grade].index : undefined} size="size-11 max-sm:size-10" />
		<div class="min-w-0 leading-tight">
			<div class="truncate text-xs text-surface-300">{s.name}</div>
			{#if s.piece}
				<div class="text-sm font-bold tabular-nums" style:color={GRADES[s.piece.grade].color}>{s.piece.itemLevel}</div>
				<div class="truncate text-[11px] text-surface-400">{s.elgic ? `Elgic ${s.elgic}` : GRADES[s.piece.grade].label}</div>
			{:else}
				<div class="text-sm font-bold">–</div>
			{/if}
		</div>
	</div>
{/snippet}

{#snippet refine(s: Part2Slot)}
	{@const from = start.get(s.id)!}
	{#if canRefine(s)}
		<div class={label}>Refine<PillStepper compact class="mt-0.5" bind:value={() => s.piece!.refine, (v) => grow(build.growth.refine, s.id, v - from.piece!.refine)} min={from.piece!.refine} max={MAX_REFINE} changed={s.piece!.refine !== from.piece!.refine} label={`${s.name} refine`} /></div>
	{:else}<div></div>{/if}
{/snippet}

<SimCard title="Equipment">
	{#snippet actions()}{@render cardActions(max, ['refine', 'honing', 'infusion'])}{/snippet}
	<div class="grid grid-cols-1 gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
		{#each [{ name: 'Weapons, armor', ids: LEFT }, { name: 'Accessories, artifacts', ids: RIGHT }] as side (side.name)}
			<section aria-label={side.name} class="flex min-w-0 flex-col">
				<div class="flex justify-between border-b border-neutral-950 pb-2 text-sm font-bold"><h3 class="text-surface-300">{side.name}</h3><span class="tabular-nums">{average(side.ids)}</span></div>
				<ul class="flex flex-1 flex-col justify-between divide-y divide-neutral-950">
					{#each side.ids as id (id)}
						{@const s = slots.get(id)!}
						{#if side.ids === LEFT}
							<li class="grid flex-1 grid-cols-[minmax(0,1fr)_5rem_5rem] items-center gap-x-3 py-2.5">
								{@render item(s)}
								{@render refine(s)}
								{#if typeof s.honing === 'number'}
									{@const from = start.get(id)!.honing!}
									<div class={label}>Honing<PillStepper compact class="mt-0.5" prefix="+" bind:value={() => s.honing!, (v) => grow(build.growth.honing, id, v - from)} min={from} max={MAX_HONING} changed={s.honing !== from} label={`${s.name} honing`} /></div>
								{/if}
							</li>
						{:else}
							{@const slot = id as InfusionSlot}
							{@const x = infused[slot] ?? EMPTY}
							{@const from = given[slot] ?? EMPTY}
							<li class="grid grid-cols-[minmax(0,1fr)_5rem_5rem] items-center gap-x-3 gap-y-2 py-2.5 sm:grid-cols-[8.5rem_5rem_minmax(0,1fr)]">
								<div class="flex min-w-0 flex-col gap-1.5 sm:row-span-2">
									{@render item(s)}
									{#if hasAverage(slot)}
										{@const on = same(build.growth.infusion[slot], KR_AVERAGE[slot])}
										<button type="button" aria-pressed={on} title="{s.name}: infuse what KR characters average"
											class="h-7 w-28 cursor-pointer rounded-full border text-xs font-semibold transition {on ? 'border-accent-500 bg-accent-500/15 text-accent-200 hover:bg-accent-500/25' : 'border-surface-700 text-surface-300 hover:border-accent-500 hover:bg-surface-800 hover:text-surface-50'}"
											onclick={() => { if (on) delete build.growth.infusion[slot]; else build.growth.infusion[slot] = structuredClone(KR_AVERAGE[slot]); }}>KR average</button>
									{/if}
								</div>
								{@render refine(s)}
								<div class="{label} sm:col-start-2 sm:row-start-2">Phase<PillStepper compact class="mt-0.5" bind:value={() => x.phase, (v) => infuse(build, slot, (n) => (n.phase = v))} min={1} max={MAX_PHASE} changed={x.phase !== from.phase} label={`${s.name} infusion phase`} /></div>
								<div class="flex min-w-0 flex-col gap-1 max-sm:col-span-3 sm:col-start-3 sm:row-span-2 sm:row-start-1">
									{#each x.lines as line, i (i)}
										{@const v = line && infusionValue(slot, line, x.phase, role)}
										{@const set = (value: string) => (n: Infusion) => { n.lines[i] = value === 'none' ? null : { ...INFUSION_CHOICES[Number(value)] }; }}
										<div class="flex"><LinePicker
											value={line ? String(INFUSION_CHOICES.findIndex((c) => c.effect === line.effect && c.roll === line.roll)) : 'none'}
											display={v ? { label: `${v.name} ${v.text}`, color: INFUSION_COLORS[line.roll] } : { ...NO_CP, textColor: '#8a8a8a' }}
											options={infusionOptions(slot, x.phase)}
											label={`${s.name} infusion line ${i + 1}`}
											changed={line?.effect !== from.lines[i]?.effect || line?.roll !== from.lines[i]?.roll}
											preview={(value) => preview((b) => infuse(b, slot, set(value)))}
											onpick={(value) => infuse(build, slot, set(value))}
										/></div>
									{/each}
								</div>
							</li>
						{/if}
					{/each}
				</ul>
			</section>
		{/each}
	</div>
</SimCard>

<div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
	<SimCard title="Engravings">
		{#snippet actions()}{@render cardActions(maxEngravings, ['books', 'engravingSlots'])}{/snippet}
		<ul class="divide-y divide-neutral-950">
			{#each engravings as e, i (e.id)}
				{@const books = build.engravings[i].books}
				{@const slot = slotLevel(stone, i)}
				<li class="grid grid-cols-[minmax(0,1fr)_5rem_5rem] items-center gap-x-3 py-2.5 first:pt-0 last:pb-0">
					<div class="flex min-w-0 items-center gap-2.5"><img src={engravingIcon(e.id)} alt="" class="size-10 rounded-full" /><span class="min-w-0 truncate text-sm font-semibold max-sm:whitespace-normal" title={e.name}>{e.name}</span></div>
					<div class={label}>Relic Lv.<PillStepper compact class="mt-0.5" bind:value={() => e.books, (v) => grow(build.growth.books, i, v - books)} min={books} max={MAX_BOOKS} changed={e.books !== books} label={`${e.name} relic level`} /></div>
					<div class={label}>Slot Lv.<PillStepper compact class="mt-0.5" bind:value={() => e.slot, (v) => grow(build.growth.engravingSlots, i, v - slot)} min={slot} max={MAX_ENGRAVING_SLOT} changed={e.slot !== slot} label={`${e.name} slot level`} /></div>
				</li>
			{/each}
		</ul>
	</SimCard>

	<SimCard title="Gems">
		{#snippet actions()}{@render cardActions(maxGems, ['gems'])}{/snippet}
		<div class="flex flex-col items-center gap-4 py-2">
			{#each GEM_ROWS as [from, to] (from)}
				<ul class="flex gap-3 max-sm:gap-1.5">
					{#each gemLevels.slice(from, to) as lv, j (j)}
						{@const i = from + j}
						{@const own = gems[i] ?? 0}
						<li class="flex w-19 flex-col items-center gap-1.5">
							<ItemIcon src={lv ? iconUrl(gemLook(lv).icon) : undefined} grade={lv ? gemLook(lv).grade : undefined} size="size-12" title={lv ? gemLook(lv).name : 'Empty'} />
							<PillStepper compact class="w-full" bind:value={() => lv, (v) => grow(build.growth.gems, i, v - own)} min={own} max={MAX_GEM} changed={lv !== own} label={`Gem ${i + 1} level`} />
						</li>
					{/each}
				</ul>
			{/each}
		</div>
	</SimCard>
</div>
