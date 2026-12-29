<!-- The part 2 character, every part of it upgradable from what the conversion gives. Slots are laid out like the game's
     character window (KR game guide, 2026-12-23): armor and weapons left, accessories and artifacts right. -->
<script lang="ts">
	import { engravingIcon, iconUrl } from '../upgrade-planner/icons';
	import HScroll from '../upgrade-planner/sim/HScroll.svelte';
	import ItemIcon from '../upgrade-planner/sim/ItemIcon.svelte';
	import LinePicker from '../upgrade-planner/sim/LinePicker.svelte';
	import SimCard from '../upgrade-planner/sim/SimCard.svelte';
	import { btn, btnAccent, ROLL_COLORS, type PickOption, type SectionDelta } from '../upgrade-planner/sim/ui';
	import type { Loadout } from '../upgrade-planner/types';
	import { convertSlots, roleOf, slotLevel, STONE_SLOTS, type Part2Slot, type Part2SlotId } from './convert';
	import { GRADES, part2Icon } from './looks';
	import PillStepper from './PillStepper.svelte';
	import { hasRefineEffects, REFINE_ROLLS, refineEffects, refineLines, refineValue, type RefineLine } from './refine';
	import { emptyInfusion, INFUSION_CHOICES, infusionsOf, infusionValue, KR_AVERAGE, MAX_PHASE, scrollInfusions, type Infusion, type InfusionSlot } from './scrolls';
	import SetAll from './SetAll.svelte';
	import {
		canRefine, gemLook, grownEngravings, grownGems, grownSlots, MAX_BOOKS, MAX_ENGRAVING_SLOT, MAX_GEM, MAX_HONING, MAX_REFINE,
		NEW_GRADES, newGrades, startSlots, type NewGrade, type Part2Build
	} from './sim';
	import { ACCESSORIES, bumpAll, EQUIPMENT, grow, infuse, maxSection, raiseGrade, resetSection, setGrade, setRefineLines, type SectionId } from './steps';

	let { loadout, build = $bindable(), base, gems, sections, preview }: {
		loadout: Loadout; build: Part2Build; /** Before any edit. */ base: Part2Build; /** What each section's changes add. */ sections: Record<SectionId, SectionDelta>; /** The levels the roster's gems fill the 11 slots with. */ gems: readonly number[];
		/** % CP of an edit. */ preview: (mutate: (b: Part2Build) => void) => number;
	} = $props();

	const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
	const converted = $derived(new Map(convertSlots(build).map((s) => [s.id, s])));
	const start = $derived(new Map(startSlots(build).map((s) => [s.id, s])));
	const slots = $derived(new Map(grownSlots(build).map((s) => [s.id, s])));

	const role = $derived(roleOf(loadout));
	const EMPTY = emptyInfusion();
	const given = $derived(scrollInfusions(build, role));
	const infused = $derived(infusionsOf(build, role));
	const INFUSION_COLORS = [ROLL_COLORS.high, ROLL_COLORS.mid, ROLL_COLORS.low, '#3f9d4c', '#8a8a8a'];
	const INFUSION_ROLLS = [...REFINE_ROLLS, 'Lowest'];
	const NO_CP = { value: 'none', label: 'No CP effect', color: ROLL_COLORS.none };
	const infusionOptions = (slot: InfusionSlot, phase: number): PickOption[] => [
		...INFUSION_CHOICES.map((line, i) => {
			const v = infusionValue(slot, line, phase, role);
			return { value: String(i), label: `${v.name} ${v.text}`, color: INFUSION_COLORS[line.roll], group: v.name };
		}),
		{ ...NO_CP, group: 'Other' }
	];
	const hasAverage = (id: InfusionSlot): id is keyof typeof KR_AVERAGE => id in KR_AVERAGE;

	/** Items whose refine effects are open. */
	let opened = $state<Partial<Record<Part2SlotId, boolean>>>({});
	const refineOptions = (slot: Part2SlotId, i: number): PickOption[] => [
		...refineEffects(i).flatMap((effect) => REFINE_ROLLS.map((_, roll) => {
			const v = refineValue(slot, i, { effect, roll }, role);
			return { value: `${effect}:${roll}`, label: `${v.name} ${v.text}`, color: INFUSION_COLORS[roll], group: v.name };
		})),
		{ ...NO_CP, group: 'Other' }
	];
	const toLine = (value: string): RefineLine | null => { const [effect, roll] = value.split(':'); return value === 'none' ? null : { effect: effect as RefineLine['effect'], roll: Number(roll) }; };
	const setLine = (slot: Part2SlotId, at: number, value: string) => (b: Part2Build) => setRefineLines(b, slot, (line, i) => (i === at ? toLine(value) : line));

	type Gear = 'equipment' | 'accessories';
	const bump = (what: 'refine' | 'honing' | 'phase', section: Gear, name: string) => [-1, 1].map((by) => ({ label: by < 0 ? '−1' : '+1', title: `Every ${name} ${by < 0 ? '−1' : '+1'}`, run: () => bumpAll(build, role, what, section, by) }));
	const grades = (section: Gear) => NEW_GRADES.map((g) => ({ label: GRADES[g].label, title: `Every item to at least ${GRADES[g].label}`, color: GRADES[g].color, run: () => raiseGrade(build, section, g) }));
	const refineRolls = (ids: readonly Part2SlotId[]) => REFINE_ROLLS.map((label, roll) => ({
		label, title: `Every refine effect to ${label}`, color: INFUSION_COLORS[roll],
		run: () => { for (const id of ids) setRefineLines(build, id, (line) => ({ effect: line?.effect ?? 'attack', roll })); }
	}));
	const infusionRolls = INFUSION_ROLLS.map((label, roll) => ({
		label, title: `Every infusion effect to ${label}`, color: INFUSION_COLORS[roll],
		run: () => { for (const id of ACCESSORIES) infuse(build, role, id, (x) => { x.lines = x.lines.map((line) => ({ effect: line?.effect ?? 'power', roll })); }); }
	}));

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
	const setGems = (level: (now: number) => number) => { for (const [i, now] of gemLevels.entries()) grow(build.growth.gems, i, Math.min(MAX_GEM, level(now)) - (gems[i] ?? 0)); };
	const label = 'text-[11px] text-surface-400';
</script>

{#snippet cardActions(onmax: () => void, section: SectionId)}
	<button type="button" class="{btnAccent} cursor-pointer" onclick={onmax}>Max</button>
	<button type="button" class="{btn} disabled:pointer-events-none disabled:opacity-40" disabled={Math.abs(sections[section].pct) < 0.00005} onclick={() => resetSection(build, base, section)}>Reset</button>
{/snippet}

{#snippet item(s: Part2Slot)}
	<div class="flex min-w-0 items-center gap-2.5">
		<ItemIcon src={part2Icon(loadout, s)} grade={s.piece ? GRADES[s.piece.grade].index : undefined} size="size-11 max-sm:size-10" />
		<div class="min-w-0 leading-tight">
			<div class="truncate text-xs text-surface-300">{s.name}</div>
			{#if s.piece}
				<div class="text-sm font-bold tabular-nums" style:color={GRADES[s.piece.grade].color}>{s.piece.itemLevel}</div>
				{@const from = converted.get(s.id)!}
				{@const choices = newGrades(from)}
				{#if choices.length}
					<!-- The native picker lies over the label: its own text is 16px on phones and would be cut off. -->
					<div class="relative -ml-1 flex h-5 w-fit items-center gap-1 rounded-xs border px-1 text-[11px] leading-none transition hover:border-surface-400 hover:bg-surface-800 hover:text-surface-50 has-focus-visible:border-surface-200 {s.piece.grade === from.piece!.grade ? 'border-surface-700 text-surface-300' : 'border-accent-500 text-surface-100'}">
						{GRADES[s.piece.grade].label}
						<svg class="size-2.5 text-surface-400" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M2 4l4 4 4-4z" /></svg>
						<select aria-label="{s.name} grade" title="A new item starts at refine 0. Honing and infusion stay." class="absolute inset-0 size-full cursor-pointer opacity-0"
							bind:value={() => s.piece!.grade, (g) => setGrade(build, s.id, g === from.piece!.grade ? null : (g as NewGrade))}>
							{#each [from.piece!.grade, ...choices] as g (g)}<option value={g}>{GRADES[g].label}</option>{/each}
						</select>
					</div>
				{:else}<div class="h-5 truncate text-[11px] leading-5 text-surface-400">{s.elgic ? `Elgic ${s.elgic}` : GRADES[s.piece.grade].label}</div>{/if}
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

<!-- One pip per refine level, in its roll's color; opens the lines. -->
{#snippet effects(s: Part2Slot)}
	{#if hasRefineEffects(s)}
		{@const lines = refineLines(s, build.growth.refineLines[s.id])}
		{@const open = !!opened[s.id]}
		<div class="col-span-full flex min-w-0 flex-col gap-1">
			<button type="button" aria-expanded={open} aria-label="{s.name} refine effects"
				class="flex h-8 w-full cursor-pointer items-center gap-2.5 rounded-xs border px-2.5 text-xs text-surface-300 transition hover:border-surface-500 hover:bg-surface-800 hover:text-surface-50 {build.growth.refineLines[s.id] ? 'border-accent-500/70' : 'border-surface-800'}"
				onclick={() => (opened[s.id] = !open)}>
				Refine effects
				<span class="ml-auto flex gap-1" aria-hidden="true">
					{#each { length: MAX_REFINE }, i (i)}<span class="h-2 w-4 rounded-full {i < lines.length ? '' : 'border border-surface-700'}" style:background-color={i < lines.length ? (lines[i] ? INFUSION_COLORS[lines[i].roll] : ROLL_COLORS.none) : undefined}></span>{/each}
				</span>
				<svg class="size-3 text-surface-400 transition-transform {open ? 'rotate-180' : ''}" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M2 4l4 4 4-4z" /></svg>
			</button>
			{#if open}
				{#each lines as line, i (i)}
					{@const v = line && refineValue(s.id, i, line, role)}
					<div class="flex"><LinePicker
						value={line ? `${line.effect}:${line.roll}` : 'none'}
						display={v && line ? { label: `${v.name} ${v.text}`, color: INFUSION_COLORS[line.roll] } : { ...NO_CP, textColor: '#8a8a8a' }}
						options={refineOptions(s.id, i)}
						label={`${s.name} refine effect ${i + 1}`}
						changed={line?.effect !== 'attack' || line.roll !== REFINE_ROLLS.length - 1}
						preview={(value) => preview(setLine(s.id, i, value))}
						onpick={(value) => setLine(s.id, i, value)(build)}
					/></div>
				{/each}
				{#if !lines.length}<p class="px-2.5 py-1 text-xs text-surface-400">One per refine level</p>{/if}
			{/if}
		</div>
	{/if}
{/snippet}

<div class="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
<div class="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-4">
<section id="part2-equipment" aria-label="Equipment" class="min-w-0 scroll-mt-(--sim-sticky-top)">
<SimCard title="Equipment" delta={sections.equipment}>
	{#snippet actions()}{@render cardActions(() => maxSection(build, role, 'equipment'), 'equipment')}{/snippet}
	{#snippet toolbar()}
		<HScroll class="gap-x-4 gap-y-1.5 sm:flex-wrap">
			<SetAll name="Grade" actions={grades('equipment')} />
			<SetAll name="Refine" actions={bump('refine', 'equipment', 'refine')} />
			<SetAll name="Honing" actions={bump('honing', 'equipment', 'honing')} />
			<SetAll name="Refine effects" actions={refineRolls(EQUIPMENT)} />
		</HScroll>
	{/snippet}
	<ul class="-my-2.5 divide-y divide-neutral-950">
		{#each EQUIPMENT as id (id)}
			{@const s = slots.get(id)!}
			<li class="grid grid-cols-[minmax(0,1fr)_5rem_5rem] items-center gap-x-3 gap-y-2 py-2.5">
				{@render item(s)}
				{@render refine(s)}
				{#if typeof s.honing === 'number'}
					{@const from = start.get(id)!.honing!}
					<div class={label}>Honing<PillStepper compact class="mt-0.5" prefix="+" bind:value={() => s.honing!, (v) => grow(build.growth.honing, id, v - from)} min={from} max={MAX_HONING} changed={s.honing !== from} label={`${s.name} honing`} /></div>
				{/if}
				{@render effects(s)}
			</li>
		{/each}
	</ul>
</SimCard>
</section>

<section id="part2-engravings" aria-label="Engravings" class="min-w-0 scroll-mt-(--sim-sticky-top) max-xl:order-3">
<SimCard title="Engravings" delta={sections.engravings}>
	{#snippet actions()}{@render cardActions(maxEngravings, 'engravings')}{/snippet}
	<ul class="-my-2.5 divide-y divide-neutral-950">
		{#each engravings as e, i (e.id)}
			{@const books = build.engravings[i].books}
			{@const slot = slotLevel(stone, i)}
			<li class="grid grid-cols-[minmax(0,1fr)_5rem_5rem] items-center gap-x-3 py-2.5">
				<div class="flex min-w-0 items-center gap-2.5"><img src={engravingIcon(e.id)} alt="" class="size-10 rounded-full" /><span class="min-w-0 truncate text-sm font-semibold max-sm:whitespace-normal" title={e.name}>{e.name}</span></div>
				<div class={label}>Relic Lv.<PillStepper compact class="mt-0.5" bind:value={() => e.books, (v) => grow(build.growth.books, i, v - books)} min={books} max={MAX_BOOKS} changed={e.books !== books} label={`${e.name} relic level`} /></div>
				<div class={label}>Slot Lv.<PillStepper compact class="mt-0.5" bind:value={() => e.slot, (v) => grow(build.growth.engravingSlots, i, v - slot)} min={slot} max={MAX_ENGRAVING_SLOT} changed={e.slot !== slot} label={`${e.name} slot level`} /></div>
			</li>
		{/each}
	</ul>
</SimCard>
</section>

<section id="part2-gems" aria-label="Gems" class="min-w-0 scroll-mt-(--sim-sticky-top) max-xl:order-4">
<SimCard title="Gems" delta={sections.gems}>
	{#snippet actions()}{@render cardActions(() => setGems(() => MAX_GEM), 'gems')}{/snippet}
	{#snippet toolbar()}
		<HScroll class="gap-x-4 gap-y-1.5 sm:flex-wrap">
			<SetAll name="Level" actions={[...[10, 11, 12].map((lv) => ({ label: `${lv}`, title: `Every gem to at least Lv. ${lv}`, run: () => setGems((now) => Math.max(now, lv)) })), ...[-1, 1].map((by) => ({ label: by < 0 ? '−1' : '+1', title: `Every gem ${by < 0 ? '−1' : '+1'}`, run: () => setGems((now) => now + by) }))]} />
		</HScroll>
	{/snippet}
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
</section>
</div>

<section id="part2-accessories" aria-label="Accessories" class="min-w-0 scroll-mt-(--sim-sticky-top) max-xl:order-2">
<SimCard title="Accessories" delta={sections.accessories}>
	{#snippet actions()}{@render cardActions(() => maxSection(build, role, 'accessories'), 'accessories')}{/snippet}
	{#snippet toolbar()}
		<HScroll class="gap-x-4 gap-y-1.5 sm:flex-wrap">
			<SetAll name="Grade" actions={grades('accessories')} />
			<SetAll name="Refine" actions={bump('refine', 'accessories', 'refine')} />
			<SetAll name="Phase" actions={bump('phase', 'accessories', 'infusion phase')} />
			<SetAll name="Infusion" actions={infusionRolls} />
			<SetAll name="Refine effects" actions={refineRolls(ACCESSORIES)} />
		</HScroll>
	{/snippet}
	<ul class="-my-2.5 divide-y divide-neutral-950">
		{#each ACCESSORIES as slot (slot)}
			{@const s = slots.get(slot)!}
			{@const x = infused[slot] ?? EMPTY}
			{@const from = given[slot] ?? EMPTY}
			<li class="grid grid-cols-[minmax(0,1fr)_5rem_5rem] items-center gap-x-3 gap-y-2 py-2.5">
				{@render item(s)}
				{@render refine(s)}
				<div class={label}>Phase<PillStepper compact class="mt-0.5" bind:value={() => x.phase, (v) => infuse(build, role, slot, (n) => (n.phase = v))} min={1} max={MAX_PHASE} changed={x.phase !== from.phase} label={`${s.name} infusion phase`} /></div>
				<div class="col-span-full flex min-w-0 flex-col gap-1">
					{#if hasAverage(slot)}
						{@const on = same(build.growth.infusion[slot], KR_AVERAGE[slot])}
						<button type="button" aria-pressed={on} title="{s.name}: infuse what KR characters average"
							class="mb-1 h-7 w-28 cursor-pointer rounded-full border text-xs font-semibold transition {on ? 'border-accent-500 bg-accent-500/15 text-accent-200 hover:bg-accent-500/25' : 'border-surface-700 text-surface-300 hover:border-accent-500 hover:bg-surface-800 hover:text-surface-50'}"
							onclick={() => { if (on) delete build.growth.infusion[slot]; else build.growth.infusion[slot] = structuredClone(KR_AVERAGE[slot]); }}>KR average</button>
					{/if}
					{#each x.lines as line, i (i)}
						{@const v = line && infusionValue(slot, line, x.phase, role)}
						{@const set = (value: string) => (n: Infusion) => { n.lines[i] = value === 'none' ? null : { ...INFUSION_CHOICES[Number(value)] }; }}
						<div class="flex"><LinePicker
							value={line ? String(INFUSION_CHOICES.findIndex((c) => c.effect === line.effect && c.roll === line.roll)) : 'none'}
							display={v ? { label: `${v.name} ${v.text}`, color: INFUSION_COLORS[line.roll] } : { ...NO_CP, textColor: '#8a8a8a' }}
							options={infusionOptions(slot, x.phase)}
							label={`${s.name} infusion line ${i + 1}`}
							changed={line?.effect !== from.lines[i]?.effect || line?.roll !== from.lines[i]?.roll}
							preview={(value) => preview((b) => infuse(b, role, slot, set(value)))}
							onpick={(value) => infuse(build, role, slot, set(value))}
						/></div>
					{/each}
				</div>
				{@render effects(s)}
			</li>
		{/each}
	</ul>
</SimCard>
</section>
</div>
