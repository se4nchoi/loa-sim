<!-- Each current accessory, adjustable, next to the infusion scroll it becomes; then the bracelet. -->
<script lang="ts">
	import { ACCESSORY_SLOTS, familyOf, type AccessorySlot } from '../upgrade-planner/simulate';
	import { TIERS, type Tier } from '../upgrade-planner/tables';
	import type { Loadout } from '../upgrade-planner/types';
	import ItemIcon from '../upgrade-planner/sim/ItemIcon.svelte';
	import LinePicker from '../upgrade-planner/sim/LinePicker.svelte';
	import Segmented from '../upgrade-planner/sim/Segmented.svelte';
	import SimCard from '../upgrade-planner/sim/SimCard.svelte';
	import { btn, ROLL_COLORS, type PickOption } from '../upgrade-planner/sim/ui';
	import { bestLines, convertAccessory, isImbued, lineChoices, lineName, roleOf, type CurrentGear, type RolledLine, type ScrollResult } from './convert';
	import { equippedLook, scrollIcon } from './looks';
	import Part2Side from './Part2Side.svelte';
	import { braceletChoices, braceletKey, braceletRow, SCROLL_RULES, scrollContents } from './scrolls';

	let { loadout, build = $bindable(), base, changed, onreset }: { loadout: Loadout; build: CurrentGear; base: CurrentGear; changed: boolean; onreset: () => void } = $props();

	const role = $derived(roleOf(loadout));
	const slots = $derived(ACCESSORY_SLOTS.filter((s) => build.accessories[s]));
	const TIER_OPTIONS = TIERS.toReversed().map((t) => ({ value: t, label: { high: 'High', mid: 'Mid', low: 'Low' }[t], color: ROLL_COLORS[t] }));
	const colorOf = (tier: Tier | null) => (tier ? ROLL_COLORS[tier] : ROLL_COLORS.none);

	/** An accessory can't have the same line twice. */
	function options(slot: AccessorySlot, i: number): PickOption[] {
		const lines = build.accessories[slot]!.lines;
		const taken = new Set(lines.filter((x, j) => j !== i).map((x) => x.key));
		const groups = { dps: 'DPS main', support: 'Support main', none: 'Third effect' };
		const order = role === 'dps' ? ['dps', 'support', null] : ['support', 'dps', null];
		return lineChoices(familyOf(slot))
			.filter((c) => !taken.has(c.key))
			.sort((a, b) => order.indexOf(a.main) - order.indexOf(b.main))
			.map((c) => ({ value: c.key, label: c.name, color: colorOf(lines[i].tier), group: groups[c.main ?? 'none'] }));
	}
	const sameLine = (a: RolledLine | undefined, b: RolledLine) => a?.key === b.key && a.tier === b.tier;
	const max = () => slots.forEach((s) => (build.accessories[s]!.lines = bestLines(familyOf(s), role)));

	const choices = $derived(braceletChoices(role));
	const braceletOptions = (i: number): PickOption[] => {
		const taken = new Set(build.bracelet!.filter((_, j) => j !== i).map(braceletKey));
		return choices.filter((c) => !taken.has(c.key)).map((c) => ({ value: c.key, label: c.text, color: ROLL_COLORS.none, group: c.tier ? `Tier ${c.tier}` : 'No tier' }));
	};
	function pickBracelet(i: number, key: string) {
		// Picking back the equipped effect brings back its roll.
		const own = base.bracelet?.find((s) => braceletKey(s) === key);
		const stat = own ?? choices.find((c) => c.key === key)!.stat;
		build.bracelet![i] = { ...stat, fixed: build.bracelet![i].fixed };
	}

	/** Lines of one effect share its name: "Skill Power +0.80% +0.24%". */
	const effects = (grade: number) => {
		const { lines } = scrollContents(grade, role);
		return [...new Set(lines.map((l) => l.name))].map((name) => ({ name, values: lines.filter((l) => l.name === name).map((l) => `+${l.pct.toFixed(2)}%`).join(' ') }));
	};
	const label = (r: ScrollResult) => (r.kind === 'scroll' ? `Grade ${r.grade}` : r.kind === 'silver' ? 'Silver' : 'Unclear');
	const title = (r: ScrollResult) => (r.kind === 'unclear' ? 'The published rules don’t cover these effects' : r.kind === 'silver' ? 'An accessory without two graded effects becomes silver' : 'Grade 1 is the best of 6. Holds for quality 67+');

	const row = 'grid grid-cols-1 gap-x-7 gap-y-6 @max-lg:py-3 @lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]';
	const side = 'h-8 w-29 shrink-0';
</script>

{#snippet head(slot: string, name: string)}
	<div class="flex items-center gap-2.5">
		<ItemIcon src={equippedLook(loadout, slot).icon} grade={equippedLook(loadout, slot).grade} size="size-8" />
		<span class="text-sm font-semibold">{name}</span>
	</div>
{/snippet}

<SimCard title="Infusion scrolls" info="Grades need quality 67 or higher, which lostark.bible doesn’t list. Below 67 an accessory becomes silver.">
	{#snippet actions()}
		<button type="button" class={btn} onclick={max}>Max</button>
		<button type="button" class="{btn} disabled:pointer-events-none disabled:opacity-40" disabled={!changed} onclick={onreset}>Reset</button>
	{/snippet}
	<div class="@container">
	<div class="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-x-7 @max-lg:hidden">
		<span class="self-center text-sm font-bold text-surface-300">Current</span>
		<Part2Side arrow={false}><div class="flex items-baseline justify-between"><span class="text-sm font-bold text-accent-200">Part 2</span><span class="text-xs text-surface-300">Quality 67+</span></div></Part2Side>
	</div>
	<ul class="divide-y divide-neutral-950 @lg:border-t @lg:border-neutral-950">
		{#each slots as slot (slot)}
			{@const s = convertAccessory(slot, build.accessories[slot]!, role)}
			<li class={row}>
				<div class="flex min-w-0 flex-col gap-1 @lg:py-3">
					{@render head(slot, s.name)}
					{#each build.accessories[slot]!.lines as line, i (i)}
						{@const counts = s.lines[i].counts}
						<div class="flex items-center gap-2 transition-opacity {counts ? '' : 'opacity-50 focus-within:opacity-100 hover:opacity-100'}" title={counts ? undefined : 'Doesn’t affect the grade'}>
							<LinePicker value={line.key} display={{ label: lineName(line.key), color: colorOf(line.tier) }} options={options(slot, i)} label={`${s.name} line ${i + 1}`} changed={!sameLine(base.accessories[slot]?.lines[i], line)} onpick={(key) => (build.accessories[slot]!.lines[i] = { key, tier: line.tier ?? 'high' })} />
							<div class="{side} flex justify-end"><Segmented value={line.tier} options={TIER_OPTIONS} disabled={line.key === 'other'} label={`${s.name} line ${i + 1} roll`} onselect={(tier) => (build.accessories[slot]!.lines[i] = { key: line.key, tier })} size="h-8 min-w-9 px-1.5 text-xs" /></div>
						</div>
					{/each}
				</div>
				<Part2Side stack label={`${s.name} in part 2`} class="flex items-center gap-2.5">
					<ItemIcon src={s.result.kind === 'scroll' ? scrollIcon(slot, s.result.grade) : undefined} grade={s.result.kind === 'scroll' ? 6 : undefined} size="size-11" />
					<div class="min-h-17 min-w-0 flex-1 text-xs tabular-nums">
						<div class="text-sm font-bold" title={title(s.result)}>{label(s.result)}</div>
						{#if s.result.kind === 'scroll'}
							<div class="text-surface-400">Infusion phase {scrollContents(s.result.grade, role).phase}</div>
							{#each effects(s.result.grade) as e (e.name)}<div class="flex flex-wrap justify-between gap-x-2 text-accent-200"><span>{e.name}</span><span>{e.values}</span></div>{/each}
						{/if}
					</div>
				</Part2Side>
			</li>
		{/each}
		{#if build.bracelet}
			<li class={row}>
				<div class="flex min-w-0 flex-col gap-1 @lg:py-3">
					{@render head('bracelet', 'Bracelet')}
					{#each build.bracelet as stat, i (i)}
						{@const line = braceletRow(stat, role)}
						<div class="flex items-center gap-2">
							<LinePicker value={braceletKey(stat)} display={{ label: line.text, color: ROLL_COLORS.none }} options={braceletOptions(i)} label={`Bracelet line ${i + 1}`} changed={braceletKey(stat) !== (base.bracelet?.[i] && braceletKey(base.bracelet[i]))} onpick={(key) => pickBracelet(i, key)} />
							<span class="w-12 shrink-0 text-right text-xs font-semibold {line.tier ? '' : 'text-surface-500'}">{line.tier ? `Tier ${line.tier}` : 'No tier'}</span>
						</div>
					{/each}
				</div>
				<Part2Side stack label="Bracelet in part 2" class="flex flex-col justify-center text-xs">
					{#if isImbued(build.bracelet)}
						<div class="text-sm font-bold">Sigil scroll</div>
						<div class="mt-0.5 text-surface-400"><span class="cursor-help underline decoration-dotted underline-offset-2" title="The tiers decide the grade; how they add up isn’t published. Only your best bracelet is replaced; the rest are dismantled.">Grade 1–21</span></div>
					{:else}
						<div class="text-sm font-bold" title="A bracelet without imbued effects gives no scroll">Dismantled</div>
					{/if}
				</Part2Side>
			</li>
		{/if}
	</ul>
	</div>
	<details class="border-t border-neutral-950 pt-2 text-xs">
		<summary class="cursor-pointer font-semibold text-surface-300 transition hover:text-surface-50">Grade rules</summary>
		<table class="mt-2 w-full tabular-nums">
			<thead class="text-left text-surface-400"><tr><th class="py-1 font-normal">Rolls</th><th class="py-1 font-normal">Grade</th>{#if role === 'support'}<th class="py-1 font-normal">Support earring</th>{/if}<th class="py-1 text-right font-normal">Phase</th></tr></thead>
			<tbody class="divide-y divide-neutral-950">
				{#each SCROLL_RULES as rule (rule.grade)}
					<tr><td class="py-1">{rule.rolls}</td><td class="py-1 font-semibold">{rule.grade}</td>{#if role === 'support'}<td class="py-1">{rule.supportEarring}</td>{/if}<td class="py-1 text-right">{scrollContents(rule.grade, role).phase}</td></tr>
				{/each}
			</tbody>
		</table>
	</details>
</SimCard>
