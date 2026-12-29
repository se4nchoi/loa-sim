<!-- A character's gear after the part 2 replacement (convert.ts), laid out like the game's equipment window and editable. -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { bracerLook, engravingIcon, iconUrl, itemLook, type ItemLook } from '../upgrade-planner/icons';
	import { SIDEREAL_ITEMS } from '../upgrade-planner/sidereal-data';
	import SimCard from '../upgrade-planner/sim/SimCard.svelte';
	import ItemIcon from '../upgrade-planner/sim/ItemIcon.svelte';
	import { btn, ROLL_COLORS } from '../upgrade-planner/sim/ui';
	import type { Loadout } from '../upgrade-planner/types';
	import { convertLoadout, type Part2Grade, type Part2Piece, type Part2Slot, type ScrollResult } from './convert';
	import PillStepper from './PillStepper.svelte';
	import RosterGems from './RosterGems.svelte';
	import { braceletRows, scrollContents, SCROLL_RULES } from './scrolls';
	import { averageItemLevel, gearAt, initBuild, loadBuild, MAX_BOOKS, MAX_HONING, MAX_ITEM_LEVEL, MAX_SLOT_LEVEL, MIN_ITEM_LEVEL, saveBuild, type Part2Build } from './sim';

	/** Mounted anew for each character. */
	let { loadout, character, onreload }: { loadout: Loadout; character: string; onreload: () => void } = $props();
	const out = $derived(convertLoadout(loadout));
	const base = $derived(initBuild(out));
	let build = $state<Part2Build>(untrack(() => loadBuild(character, base) ?? initBuild(out)));
	$effect(() => saveBuild(character, base, build));

	const itemLevel = $derived(averageItemLevel(build.slots));
	const levelGain = $derived(itemLevel !== null && out.itemLevel !== null ? itemLevel - out.itemLevel : 0);

	function maxGear() {
		for (const s of build.slots) {
			if (s.piece?.grade !== 'sidereal') s.piece = gearAt(MAX_ITEM_LEVEL);
			if (s.honing !== undefined) s.honing = MAX_HONING;
		}
	}
	function maxEngravings() {
		for (const e of build.engravings) { e.books = MAX_BOOKS; e.slot = MAX_SLOT_LEVEL; }
	}
	/** Puts one part of the build back to the converted character. */
	const reset = (part: keyof Part2Build) => { Object.assign(build, { [part]: initBuild(out)[part] }); };
	const same = (part: keyof Part2Build) => JSON.stringify(build[part]) === JSON.stringify(base[part]);

	/** Scroll icons run by kind, then grade. */
	const scrollIcon = (slot: string, grade: number) => iconUrl(`Use_15_${(slot === 'neck' ? 163 : slot.startsWith('ear') ? 169 : 175) + grade}`);

	const GRADES: Record<Part2Grade, { label: string; index: number; color: string }> = {
		common: { label: 'Common', index: 0, color: '#b8b8b8' },
		uncommon: { label: 'Uncommon', index: 1, color: '#8df901' },
		rare: { label: 'Rare', index: 2, color: '#4dafff' },
		epic: { label: 'Epic', index: 3, color: '#d76cf5' },
		legendary: { label: 'Legendary', index: 4, color: '#f99200' },
		relic: { label: 'Relic', index: 5, color: '#ff7a3d' },
		ancient: { label: 'Ancient', index: 6, color: '#e3c7a1' },
		sidereal: { label: 'Sidereal', index: 7, color: '#3cf2e6' }
	};
	const SOURCE_NAMES = { weapon: 'Weapon', head: 'Head', shoulder: 'Shoulder', upper_body: 'Chest', lower_body: 'Pants', hand: 'Gloves' } as const;

	const equipped = (slot: string): ItemLook => {
		const id = loadout.items?.find((i) => i.slot === slot)?.id;
		const sidereal = id === undefined ? undefined : SIDEREAL_ITEMS[id];
		return sidereal ? { ...itemLook(id), icon: iconUrl(sidereal.icon) } : itemLook(id);
	};
	/** New slots have one icon per grade from epic up; Vambraces and Belt also differ by class. */
	function icon(s: Part2Slot): string | undefined {
		if (!['vambraces', 'belt', 'sigil', 'halidom'].includes(s.id)) return equipped(s.id).icon;
		const grade = (['epic', 'legendary', 'relic', 'ancient'] as const).find((g) => g === s.piece?.grade) ?? 'epic';
		if (s.id === 'sigil' || s.id === 'halidom') return iconUrl(`acc_${(s.id === 'sigil' ? 500 : 400) + GRADES[grade].index - 2}`);
		if (s.id === 'vambraces') return bracerLook(loadout.classId, grade).icon;
		// Same numbering as Vambraces, but the CDN has no legendary belts.
		return bracerLook(loadout.classId, grade === 'legendary' ? 'epic' : grade).icon?.replaceAll('bracer', 'belt');
	}
	const pieceLabel = (p: Part2Piece, elgic?: number | null) => `${elgic ? `Elgic ${elgic}` : GRADES[p.grade].label}${p.grade !== 'sidereal' || p.refine ? ` · Refine ${p.refine}` : ''}`;
	const from = (s: Part2Slot) => `From ${SOURCE_NAMES[s.source]} ${s.sourceItemLevel ?? '?'}`;

	const role = $derived(loadout.battlePoint.isSupport ? 'support' : 'dps');
	const bracelet = $derived(braceletRows(loadout));
	const ROLL_NAMES = { high: 'High', mid: 'Mid', low: 'Low' } as const;
	/** Lines of one effect share its name: "Skill Power +0.80% +0.24%". */
	const contents = (grade: number) => {
		const { phase, lines } = scrollContents(grade, role);
		const names = [...new Set(lines.map((l) => l.name))];
		return { phase, effects: names.map((name) => ({ name, values: lines.filter((l) => l.name === name).map((l) => `+${l.pct.toFixed(2)}%`).join(' ') })) };
	};

	const scrollLabel = (r: ScrollResult) => (r.kind === 'scroll' ? `Grade ${r.grade}` : r.kind === 'shards' ? 'Gem Shards' : 'Unclear');
	const scrollTitle = (r: ScrollResult) => (r.kind === 'unclear' ? 'The published rules don’t cover these effects' : r.kind === 'shards' ? 'Luminous Gem Shards' : 'Grade 1 is the best of 6');
	const fmt = (n: number, digits = 0) => n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
</script>

{#snippet slotRow(s: Part2Slot, i: number)}
	{@const start = base.slots[i]}
	<li class="flex h-28 min-w-0 gap-2.5 max-sm:h-30 max-sm:gap-2">
		<ItemIcon src={icon(s)} grade={s.piece ? GRADES[s.piece.grade].index : undefined} size="size-11 max-sm:size-9" />
		<div class="min-w-0 flex-1">
			<div class="truncate text-xs leading-tight text-surface-300">{s.name}</div>
			<div class="truncate text-[11px] leading-tight text-surface-400">{s.piece ? pieceLabel(s.piece, s.elgic) : 'Unknown'}</div>
			<div class="truncate text-[11px] leading-tight text-surface-500">{from(s)}</div>
			{#if s.piece}
				{#if s.piece.grade === 'sidereal'}
					<div class="mt-1.5 flex h-7 w-28 items-center justify-center text-sm font-bold tabular-nums max-sm:h-8 max-sm:w-full" style:color={GRADES.sidereal.color}>{s.piece.itemLevel}</div>
				{:else}
					<PillStepper class="mt-1.5 w-28 max-sm:w-full" bind:value={() => s.piece!.itemLevel, (v) => (s.piece = gearAt(v))} min={MIN_ITEM_LEVEL} max={MAX_ITEM_LEVEL} step={5} color={GRADES[s.piece.grade].color} changed={s.piece.itemLevel !== start.piece?.itemLevel} label={`${s.name} item level`} />
				{/if}
			{/if}
			{#if typeof s.honing === 'number'}
				<PillStepper class="mt-1 w-28 max-sm:w-full" prefix="+" bind:value={() => s.honing!, (v) => (s.honing = v)} min={0} max={MAX_HONING} changed={s.honing !== start.honing} label={`${s.name} honing`} />
			{/if}
		</div>
	</li>
{/snippet}

{#snippet cardActions(part: keyof Part2Build, onmax: () => void)}
	<button type="button" class={btn} onclick={onmax}>Max</button>
	<button type="button" class="{btn} disabled:pointer-events-none disabled:opacity-40" disabled={same(part)} onclick={() => reset(part)}>Reset</button>
{/snippet}

{#snippet column(group: Part2Slot['group'], label: string)}
	<ul aria-label={label} class="flex min-w-0 flex-col gap-3">
		{#each build.slots as s, i (s.id)}
			{#if s.group === group}
				<!-- The last two sit apart in the game too: weapon and Vambraces, Sigil and Halidom. -->
				{#if s.id === 'weapon' || s.id === 'sigil'}<li aria-hidden="true" class="border-t border-neutral-950"></li>{/if}
				{@render slotRow(s, i)}
			{/if}
		{/each}
	</ul>
{/snippet}

<!-- Stays in view while editing; the cards' own sticky headers stop below it. Its page-colored backing hides what scrolls past. -->
<div style:--sim-sticky-top="6.5rem">
<div class="sticky top-12 z-30 -mx-1 mb-2 bg-neutral-950 px-1 py-2">
	<dl class="flex h-10 items-center gap-x-3 rounded-xs bg-surface-900 px-4 shadow-sm shadow-neutral-800 max-sm:px-3">
		<dt class="text-sm text-surface-400">Item level</dt>
		<dd class="flex flex-1 items-baseline gap-x-3 tabular-nums">
			<span class="text-xl font-bold">{itemLevel === null ? '–' : fmt(itemLevel, 2)}</span>
			{#if Math.abs(levelGain) > 0.001}<span class="text-sm font-semibold {levelGain > 0 ? 'text-green-400' : 'text-red-400'}" title="Since the update">{levelGain > 0 ? '+' : ''}{levelGain.toFixed(2)}</span>{/if}
			<span class="ml-auto text-xs text-surface-400">Now {fmt(loadout.itemLevel, 2)}</span>
		</dd>
	</dl>
</div>

<div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
	<div class="grid min-w-0 grid-cols-1 gap-4">
	<SimCard title="Equipment" info="Starts from equipped gear. The game converts the highest item level you own per slot.">
		{#snippet actions()}{@render cardActions('slots', maxGear)}{/snippet}
		<div class="grid grid-cols-2 gap-x-4 max-sm:gap-x-3">
			{@render column('gear', 'Weapon and armor')}
			{@render column('accessory', 'Accessories and artifacts')}
		</div>
	</SimCard>

		<SimCard title="Engravings" info="The stone’s nodes decide how many slots are raised and how far. Slots fill from the top, whichever engravings the stone has, and keep their level when you swap engravings. The game uses the best stone you own.">
			{#snippet actions()}{@render cardActions('engravings', maxEngravings)}{/snippet}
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

		{#if out.scrolls.length || out.sigilScroll !== null}
			<SimCard title="Infusion scrolls" info="Grades need quality 67 or higher, which lostark.bible doesn’t list. Below 67 an accessory becomes Luminous Gem Shards.">
				<div class="text-right text-xs text-surface-400">Quality 67+</div>
				<ul class="divide-y divide-neutral-950">
					{#each out.scrolls as s (s.slot)}
						<li class="flex gap-3 py-2.5">
							<ItemIcon src={s.result.kind === 'scroll' ? scrollIcon(s.slot, s.result.grade) : equipped(s.slot).icon} grade={s.result.kind === 'scroll' ? 6 : equipped(s.slot).grade} size="size-9" />
							<div class="min-w-0 flex-1">
								<div class="flex items-baseline justify-between gap-2">
									<span class="text-sm font-semibold">{s.name}</span>
									<span class="shrink-0 text-sm font-bold {s.result.kind === 'scroll' ? 'text-surface-50' : 'text-surface-400'}" title={scrollTitle(s.result)}>{scrollLabel(s.result)}</span>
								</div>
								<ul class="mt-0.5 text-xs">
									{#each s.lines as line, i (i)}
										<li class="flex justify-between gap-2 {line.counts ? '' : 'text-surface-500'}" title={line.counts ? undefined : 'Doesn’t affect the grade'}>
											<span class="truncate">{line.name}</span>
											{#if line.tier}<span class="shrink-0 font-semibold {line.counts ? 'brightness-150' : ''}" style:color={line.counts ? ROLL_COLORS[line.tier] : undefined}>{ROLL_NAMES[line.tier]}</span>{/if}
										</li>
									{/each}
								</ul>
								{#if s.result.kind === 'scroll'}
									{@const c = contents(s.result.grade)}
									<div class="mt-1.5 rounded-xs bg-surface-950/60 px-2 py-1 text-xs text-accent-200 tabular-nums">
										<div class="font-semibold">Infusion phase {c.phase}</div>
										{#each c.effects as e (e.name)}<div class="flex justify-between gap-2"><span>{e.name}</span><span>{e.values}</span></div>{/each}
									</div>
								{/if}
							</div>
						</li>
					{/each}
					{#if out.sigilScroll !== null}
						<li class="flex gap-3 py-2.5">
							<ItemIcon src={equipped('bracelet').icon} grade={equipped('bracelet').grade} size="size-9" />
							<div class="min-w-0 flex-1">
								<div class="flex items-baseline justify-between gap-2">
									<span class="text-sm font-semibold">Bracelet</span>
									{#if out.sigilScroll}
										<span class="shrink-0 cursor-help text-sm font-bold underline decoration-dotted underline-offset-2" title="Grade 1–21 from the effect tiers below; how they add up isn’t published. Only your best bracelet is replaced; the rest are dismantled.">Sigil scroll</span>
									{:else}
										<span class="shrink-0 text-sm text-surface-400" title="A bracelet without imbued effects gives no scroll">Dismantled</span>
									{/if}
								</div>
								<ul class="mt-0.5 text-xs">
									{#each bracelet as row, i (i)}
										<li class="flex justify-between gap-2 {row.tier ? '' : 'text-surface-500'}"><span class="truncate" title={row.text}>{row.text}</span><span class="shrink-0 font-semibold">{row.tier ? `Tier ${row.tier}` : 'No tier'}</span></li>
									{/each}
								</ul>
							</div>
						</li>
					{/if}
				</ul>
				<details class="group border-t border-neutral-950 pt-2 text-xs">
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
		{/if}
	</div>
</div>
</div>
