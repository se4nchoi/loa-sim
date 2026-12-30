<!-- Each current piece, adjustable, next to the part 2 pieces its item level sets. -->
<script lang="ts">
	import type { HoningSlot } from '../upgrade-planner/honing-data';
	import { bracerLook } from '../upgrade-planner/icons';
	import { gearItemLevel, initSimState } from '../upgrade-planner/simulate';
	import { setSiderealInfusion, siderealItemLevel, siderealMaxEvolution } from '../upgrade-planner/sidereal';
	import ItemIcon from '../upgrade-planner/sim/ItemIcon.svelte';
	import SimCard from '../upgrade-planner/sim/SimCard.svelte';
	import { btn } from '../upgrade-planner/sim/ui';
	import type { Loadout } from '../upgrade-planner/types';
	import type { CurrentGear, Part2Slot } from './convert';
	import { equippedLook, GRADES, part2Icon } from './looks';
	import Part2Level from './Part2Level.svelte';
	import Part2Side from './Part2Side.svelte';
	import PillStepper from './PillStepper.svelte';
	import { canRefine, MAX_ADVANCED, MAX_ELGIC, MAX_HONING, MAX_REFINE } from './sim';

	let { loadout, build = $bindable(), base, slots, refineWorth, changed, onreset }: {
		loadout: Loadout; build: CurrentGear; base: CurrentGear; /** What `build` turns into. */ slots: Part2Slot[]; /** % CP of an item's refine levels. */ refineWorth: (s: Part2Slot) => number | null; changed: boolean; onreset: () => void;
	} = $props();

	const ROWS: { slot: HoningSlot; name: string }[] = [
		{ slot: 'weapon', name: 'Weapon' }, { slot: 'head', name: 'Head' }, { slot: 'shoulder', name: 'Shoulder' },
		{ slot: 'upper_body', name: 'Chest' }, { slot: 'lower_body', name: 'Pants' }, { slot: 'hand', name: 'Gloves' }
	];

	function max() {
		for (const g of Object.values(build.gear)) { g.honing = MAX_HONING; g.advanced = MAX_ADVANCED; }
		if (build.sidereal) Object.assign(build.sidereal, { infusion: 3, evolution: siderealMaxEvolution(3), advanced: MAX_ADVANCED });
		if (build.vambraces !== null) build.vambraces = MAX_HONING;
	}
	const vambraces = $derived.by(() => {
		const { bracer } = initSimState(loadout);
		return bracer ? bracerLook(loadout.classId, bracer.grade) : null;
	});
	/** What a piece sets, itself first. */
	const results = (slot: HoningSlot) => slots.filter((s) => s.source === slot).sort((a, b) => Number(b.id === slot) - Number(a.id === slot));
	const stepper = 'w-28 max-sm:w-full';
</script>

{#snippet item(icon: string | undefined, grade: number | undefined, name: string, itemLevel: number | null)}
	<div class="flex items-center gap-2.5 max-sm:gap-2">
		<ItemIcon src={icon} {grade} size="size-10 max-sm:size-9" />
		<div class="min-w-0">
			<div class="truncate text-xs text-surface-300">{name}</div>
			{#if itemLevel !== null}<div class="text-sm font-bold tabular-nums">{itemLevel}</div>{/if}
		</div>
	</div>
{/snippet}

{#snippet field(label: string)}<span class="text-[11px] text-surface-400">{label}</span>{/snippet}

<SimCard title="Equipment" footnote="Each refine level adds 5 item level, and on Ancient items an effect. % CP is over refine 0.">
	{#snippet actions()}
		<button type="button" class={btn} onclick={max}>Max</button>
		<button type="button" class="{btn} disabled:pointer-events-none disabled:opacity-40" disabled={!changed} onclick={onreset}>Reset</button>
	{/snippet}
	{@const cols = 'grid grid-cols-[7rem_minmax(0,1fr)] gap-x-5 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-x-7 lg:max-xl:grid-cols-[7.5rem_minmax(0,1fr)]'}
	<div class={cols}>
		<span class="self-center text-sm font-bold text-surface-300">Current</span>
		<Part2Side arrow={false}><span class="text-sm font-bold text-accent-200">Part 2</span></Part2Side>
	</div>
	<ul class="divide-y divide-neutral-950 border-t border-neutral-950">
		{#each ROWS as row (row.slot)}
			{@const g = build.gear[row.slot]}
			{@const b = base.gear[row.slot]}
			{@const w = row.slot === 'weapon' ? build.sidereal : null}
			<li class={cols}>
				<div class="flex min-w-0 flex-col gap-1.5 py-3">
					{#if w && base.sidereal}
						{@const look = equippedLook(loadout, 'weapon', w.infusion - base.sidereal.infusion)}
						{@render item(look.icon, 7, row.name, siderealItemLevel(w))}
						{@render field('Evolution')}
						<PillStepper class={stepper} prefix="+" bind:value={w.evolution} min={w.infusion === 3 ? 7 : w.infusion ? 6 : 1} max={siderealMaxEvolution(w.infusion)} changed={w.evolution !== base.sidereal.evolution} label="Weapon evolution" />
						{@render field('Elgic')}
						<PillStepper class={stepper} bind:value={() => w.infusion, (v) => setSiderealInfusion(w, v)} min={0} max={3} changed={w.infusion !== base.sidereal.infusion} label="Weapon Elgic Infusion" />
					{:else if g && b}
						{@const look = equippedLook(loadout, row.slot)}
						{@render item(look.icon, look.grade, row.name, gearItemLevel(g))}
						<PillStepper class={stepper} prefix="+" bind:value={g.honing} min={0} max={MAX_HONING} changed={g.honing !== b.honing} label={`${row.name} honing`} />
						{#if g.set === 'aegir'}
							{@render field('Advanced')}
							<PillStepper class={stepper} bind:value={g.advanced} min={0} max={MAX_ADVANCED} step={5} changed={g.advanced !== b.advanced} label={`${row.name} advanced honing`} />
						{/if}
					{:else}
						{@const look = equippedLook(loadout, row.slot)}
						{@render item(look.icon, look.grade, row.name, null)}
						<span class="text-xs text-surface-400">Not T4 Aegir or Serca</span>
					{/if}
					{#if row.slot === 'weapon'}
						<div class="mt-1.5 flex flex-col gap-1.5">
							{@render item(vambraces?.icon, vambraces?.grade, 'Vambraces', null)}
							{#if build.vambraces === null}
								<span class="text-xs text-surface-400">Honing unknown</span>
							{:else}
								<PillStepper class={stepper} prefix="+" bind:value={() => build.vambraces!, (v) => (build.vambraces = v)} min={0} max={MAX_HONING} changed={build.vambraces !== base.vambraces} label="Vambraces honing" />
							{/if}
						</div>
					{/if}
				</div>
				<Part2Side label={`${row.name} in part 2`}>
				<ul class="grid min-w-0 grid-cols-1 content-start gap-x-4 gap-y-3 sm:grid-cols-2 lg:max-xl:grid-cols-1">
					{#each results(row.slot) as s (s.id)}
						<li class="flex min-w-0 gap-2.5 max-sm:gap-2">
							<ItemIcon src={part2Icon(loadout, s)} grade={s.piece ? GRADES[s.piece.grade].index : undefined} size="size-10 max-sm:size-9" />
							<div class="min-w-0 flex-1">
								<div class="truncate text-xs leading-tight text-surface-300">{s.name}{#if s.piece}<span class="ml-1.5 text-[11px] text-surface-400">{GRADES[s.piece.grade].label}</span>{/if}</div>
								{#if s.piece}
									<div class="text-sm leading-tight font-bold tabular-nums"><span style:color={GRADES[s.piece.grade].color}>{s.piece.itemLevel}</span>{#if typeof s.honing === 'number'}<span class="ml-2">+{s.honing}</span>{/if}</div>
									<div class="flex flex-wrap items-baseline gap-x-2.5 text-xs text-surface-300 tabular-nums">
										{#if s.elgic}<Part2Level name="Elgic" value={s.elgic} max={MAX_ELGIC} />{/if}
										{#if canRefine(s)}<Part2Level name="Refine" value={s.piece.refine} max={MAX_REFINE} cp={refineWorth(s)} />
										{:else if s.piece.grade !== 'sidereal' || s.piece.refine}<Part2Level name="Refine" value={s.piece.refine} />{/if}
									</div>
								{:else}
									<div class="text-xs text-surface-400">Not in the official table</div>
								{/if}
							</div>
						</li>
					{/each}
				</ul>
				</Part2Side>
			</li>
		{/each}
	</ul>
</SimCard>
