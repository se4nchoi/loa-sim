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
	import { bestLines, convertAccessory, lineChoices, lineName, roleOf, type BraceletStat, type CurrentGear, type RolledLine, type ScrollResult } from './convert';
	import { SILVER_ICON } from '../upgrade-planner/icons';
	import { equippedLook, scrollIcon, sigilScrollIcon } from './looks';
	import Part2Level from './Part2Level.svelte';
	import Part2Side from './Part2Side.svelte';
	import { braceletChoices, braceletKey, braceletRow, infusionValue, MAX_PHASE, SCROLL_RULES, scrollInfusion, sigilGrade, sigilInfusion, withRoll, type BraceletRoll, type Infusion, type InfusionSlot } from './scrolls';

	let { loadout, build = $bindable(), base, changed, onreset }: { loadout: Loadout; build: CurrentGear; base: CurrentGear; changed: boolean; onreset: () => void } = $props();

	const role = $derived(roleOf(loadout));
	const slots = $derived(ACCESSORY_SLOTS.filter((s) => build.accessories[s]));
	const TIER_OPTIONS = TIERS.toReversed().map((t) => ({ value: t, label: { high: 'High', mid: 'Mid', low: 'Low' }[t], color: ROLL_COLORS[t] }));
	const STAT_OPTIONS = [...TIER_OPTIONS, { value: 'normal' as const, label: 'Normal', color: ROLL_COLORS.normal }];
	const colorOf = (tier: BraceletRoll | null) => (tier ? ROLL_COLORS[tier] : ROLL_COLORS.none);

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

	const sameStat = (a: BraceletStat | undefined, b: BraceletStat) => a?.type === b.type && a.index === b.index && a.value === b.value;
	/** Tiers 1 to 4, best first ("2+" as 2); lower ones stay grey. */
	const TIER_COLORS = ['#ff8904', '#ed6aff', '#51a2ff', '#05df72'];
	const choices = $derived(braceletChoices(role));
	const braceletOptions = (i: number): PickOption[] => {
		const taken = new Set(build.bracelet!.filter((_, j) => j !== i).map(braceletKey));
		return choices.filter((c) => !taken.has(c.key)).map((c) => {
			// The line's own effect at its roll, an equipped one at the roll picking it brings back.
			const stat = [build.bracelet![i], ...(base.bracelet ?? [])].find((s) => braceletKey(s) === c.key) ?? c.stat;
			const { text } = braceletRow(stat, role);
			return { value: c.key, label: text, color: ROLL_COLORS.none, group: c.tier ? `Tier ${c.tier}` : 'No tier', groupColor: c.tier ? TIER_COLORS[parseInt(c.tier) - 1] : undefined };
		});
	};
	function pickBracelet(i: number, key: string) {
		// Picking back the equipped effect brings back its roll.
		const own = base.bracelet?.find((s) => braceletKey(s) === key);
		const stat = own ?? choices.find((c) => c.key === key)!.stat;
		build.bracelet![i] = { ...stat, fixed: build.bracelet![i].fixed };
	}

	/** The bracelet keeps its fixed stats, at a high roll, and gets the best imbued effects. */
	function max() {
		for (const s of slots) build.accessories[s]!.lines = bestLines(familyOf(s), role);
		if (!sigil) return;
		const fixed = new Set(build.bracelet!.filter((s) => s.fixed).map(braceletKey));
		const best = choices.filter((c) => !fixed.has(c.key));
		build.bracelet = build.bracelet!.map((s) => (s.fixed ? withRoll(s, 'high') : { ...best.shift()!.stat, fixed: s.fixed }));
	}

	/** Lines of one effect share its name: "Skill Power +0.80% +0.24%". */
	function effects(slot: InfusionSlot, { phase, lines }: Infusion) {
		const values = lines.flatMap((l) => (l ? [infusionValue(slot, l, phase, role)] : []));
		return [...new Set(values.map((v) => v.name))].map((name) => ({ name, values: values.filter((v) => v.name === name).map((v) => v.text).join(' ') }));
	}
	const sigil = $derived(build.bracelet && sigilGrade(build.bracelet, role));
	/** Setting a line back to its equipped roll restores the exact value. */
	function rollBracelet(i: number, tier: BraceletRoll) {
		const stat = build.bracelet![i];
		const own = base.bracelet?.find((s) => braceletKey(s) === braceletKey(stat));
		build.bracelet![i] = { ...(own && braceletRow(own, role).roll === tier ? own : withRoll(stat, tier)), fixed: stat.fixed };
	}
	const label = (r: ScrollResult) => (r.kind === 'scroll' ? `Grade ${r.grade}` : r.kind === 'silver' ? 'Silver' : 'Unclear');

	const row = 'grid grid-cols-1 gap-x-7 gap-y-6 @max-xl:py-3 @xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]';
	const side = 'h-8 shrink-0';

	interface Tag { text: string | null; title: string; roll: BraceletRoll | null }
	const rolled = (title: string, roll: BraceletRoll | null) => (roll ? `${title}, ${roll} roll` : title);
	const lineTag = ({ counts, main, tier }: { counts: boolean; main: boolean; tier: Tier | null }, result: ScrollResult): Tag =>
		counts
			? { text: main ? 'Main' : '3rd', title: rolled(main ? 'Main effect' : 'Third effect', tier), roll: tier }
			: { text: null, title: result.kind === 'unclear' ? 'Not counted' : 'Doesn’t change the grade', roll: null };
	const tierTag = (stat: BraceletStat): Tag => {
		const { tier, roll } = braceletRow(stat, role);
		return tier ? { text: `T${tier}`, title: rolled(`Tier ${tier}`, roll), roll } : { text: null, title: 'No tier', roll: null };
	};
</script>

<!-- How a line counts, with its roll's color. -->
{#snippet tag({ text, title, roll }: Tag)}
	<span class="flex h-6 w-10.5 shrink-0 items-center justify-center rounded-xs text-xs font-bold {text ? 'border-r-3 bg-accent-500/20 text-accent-100' : 'text-surface-500'}" style:border-color={text ? colorOf(roll) : undefined} {title}>{text ?? '–'}</span>
{/snippet}

{#snippet head(slot: string, name: string)}
	<div class="flex items-center gap-2.5">
		<ItemIcon src={equippedLook(loadout, slot).icon} grade={equippedLook(loadout, slot).grade} size="size-8" />
		<span class="text-sm font-semibold">{name}</span>
	</div>
{/snippet}

{#snippet gives(slot: InfusionSlot, title: string, scroll: Infusion)}
	<div class="mb-1 flex flex-wrap items-start justify-between gap-x-2"><span class="text-sm font-bold">{title}</span><Part2Level name="Phase" value={scroll.phase} max={MAX_PHASE} /></div>
	{#each effects(slot, scroll) as e (e.name)}<div class="flex flex-wrap justify-between gap-x-2 text-accent-200"><span>{e.name}</span><span>{e.values}</span></div>{/each}
{/snippet}

<SimCard title="Magick Infusion Scrolls" footnote="Each phase adds 15% to a scroll’s phase 1 effects. Grade 1 is best. Accessories below quality 67 become silver. Only your best bracelet becomes a scroll. The new Bracelet and Halidom start empty.">
	{#snippet actions()}
		<button type="button" class={btn} onclick={max}>Max</button>
		<button type="button" class="{btn} disabled:pointer-events-none disabled:opacity-40" disabled={!changed} onclick={onreset}>Reset</button>
	{/snippet}
	<div class="@container">
	<div class="grid grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-x-7 @max-xl:hidden">
		<span class="self-center text-sm font-bold text-surface-300">Current</span>
		<Part2Side arrow={false}><div class="flex items-baseline justify-between"><span class="text-sm font-bold text-accent-200">Part 2</span><span class="text-xs text-surface-300">Quality 67+</span></div></Part2Side>
	</div>
	<ul class="divide-y divide-neutral-950 @xl:border-t @xl:border-neutral-950">
		{#each slots as slot (slot)}
			{@const s = convertAccessory(slot, build.accessories[slot]!, role)}
			<li class={row}>
				<div class="flex min-w-0 flex-col gap-1 @xl:py-3">
					{@render head(slot, s.name)}
					{#each build.accessories[slot]!.lines as line, i (i)}
						{@const { counts } = s.lines[i]}
						<div class="flex items-center gap-1.5 transition-opacity {counts ? '' : 'opacity-50 focus-within:opacity-100 hover:opacity-100'}">
							<LinePicker value={line.key} display={{ label: lineName(line.key), color: colorOf(line.tier) }} options={options(slot, i)} label={`${s.name} line ${i + 1}`} changed={!sameLine(base.accessories[slot]?.lines[i], line)} onpick={(key) => (build.accessories[slot]!.lines[i] = { key, tier: line.tier ?? 'high' })} />
							<div class="{side} flex justify-end"><Segmented value={line.tier} options={TIER_OPTIONS} disabled={line.key === 'other'} label={`${s.name} line ${i + 1} roll`} onselect={(tier) => (build.accessories[slot]!.lines[i] = { key: line.key, tier })} size="h-8 min-w-9 px-1.5 text-xs" /></div>
							{@render tag(lineTag(s.lines[i], s.result))}
						</div>
					{/each}
				</div>
				<Part2Side stack label={`${s.name} in part 2`} class="flex items-center gap-2.5">
					{#if s.result.kind !== 'unclear'}<ItemIcon src={s.result.kind === 'scroll' ? scrollIcon(slot, s.result.grade) : SILVER_ICON} grade={s.result.kind === 'scroll' ? 6 : undefined} size="size-11" />{/if}
					<div class="min-h-17 min-w-0 flex-1 text-xs tabular-nums">
						{#if s.result.kind === 'scroll'}
							{@render gives(slot, label(s.result), scrollInfusion(s.result.grade))}
						{:else}
							<div class="text-sm font-bold">{label(s.result)}</div>
							<div class="text-surface-400">{s.result.kind === 'silver' ? 'Fewer than two graded effects' : 'Not covered by the published rules'}</div>
						{/if}
					</div>
				</Part2Side>
			</li>
		{/each}
		{#if build.bracelet}
			<li class={row}>
				<div class="flex min-w-0 flex-col gap-1 @xl:py-3">
					{@render head('bracelet', 'Bracelet')}
					{#each build.bracelet as stat, i (i)}
						{@const line = braceletRow(stat, role)}
						<div class="flex items-center gap-1.5 transition-opacity {line.tier ? '' : 'opacity-50 focus-within:opacity-100 hover:opacity-100'}">
							<LinePicker value={braceletKey(stat)} display={{ label: line.text, color: colorOf(line.roll) }} options={braceletOptions(i)} label={`Bracelet line ${i + 1}`} changed={!sameStat(base.bracelet?.[i], stat)} onpick={(key) => pickBracelet(i, key)} />
							<div class="{side} flex justify-end"><Segmented value={line.roll} options={line.fourRolls ? STAT_OPTIONS : TIER_OPTIONS} disabled={!line.tier} label={`Bracelet line ${i + 1} roll`} onselect={(tier) => rollBracelet(i, tier)} size="h-8 text-xs {line.fourRolls ? 'px-1' : 'min-w-9 px-1.5'}" /></div>
							{@render tag(tierTag(stat))}
						</div>
					{/each}
				</div>
				<Part2Side stack label="Bracelet in part 2" class="flex items-center gap-2.5 text-xs tabular-nums">
					{#if sigil}<ItemIcon src={sigilScrollIcon(sigil)} grade={6} size="size-11" />{/if}
					<div class="min-w-0 flex-1">
					{#if sigil}
						{@render gives('sigil', `≈ Grade ${sigil} of 21`, sigilInfusion(sigil))}
					{:else}
						<div class="text-sm font-bold">Dismantled</div>
						<div class="text-surface-400">No imbued effects</div>
					{/if}
					</div>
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
					<tr><td class="py-1">{rule.rolls}</td><td class="py-1 font-semibold">{rule.grade}</td>{#if role === 'support'}<td class="py-1">{rule.supportEarring}</td>{/if}<td class="py-1 text-right">{scrollInfusion(rule.grade).phase}</td></tr>
				{/each}
			</tbody>
		</table>
	</details>
</SimCard>
