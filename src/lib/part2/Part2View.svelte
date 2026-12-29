<!-- A character's gear after the part 2 replacement (convert.ts), laid out like the game's equipment window and editable. -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { bracerLook, engravingIcon, iconUrl, itemLook, type ItemLook } from '../upgrade-planner/icons';
	import { SIDEREAL_ITEMS } from '../upgrade-planner/sidereal-data';
	import Delta from '../upgrade-planner/sim/Delta.svelte';
	import SimCard from '../upgrade-planner/sim/SimCard.svelte';
	import ItemIcon from '../upgrade-planner/sim/ItemIcon.svelte';
	import Stepper from '../upgrade-planner/sim/Stepper.svelte';
	import { btn, ROLL_COLORS } from '../upgrade-planner/sim/ui';
	import type { Loadout } from '../upgrade-planner/types';
	import { convertLoadout, type Part2Grade, type Part2Piece, type Part2Slot, type ScrollResult } from './convert';
	import { CP_ERROR, part2Cp } from './cp';
	import RosterGems from './RosterGems.svelte';
	import { averageItemLevel, gearAt, gemLook, initBuild, loadBuild, MAX_BOOKS, MAX_GEM, MAX_HONING, MAX_ITEM_LEVEL, MAX_SLOT_LEVEL, MIN_ITEM_LEVEL, saveBuild, stepGem, type Part2Build } from './sim';

	/** Mounted anew for each character. */
	let { loadout, character }: { loadout: Loadout; character: string } = $props();
	const out = $derived(convertLoadout(loadout));
	const base = $derived(initBuild(out));
	let build = $state<Part2Build>(untrack(() => loadBuild(character, base) ?? initBuild(out)));
	$effect(() => saveBuild(character, base, build));

	const itemLevel = $derived(averageItemLevel(build.slots));
	const cp = $derived(part2Cp(loadout, build));
	const baseCp = $derived(part2Cp(loadout, base));
	const cpNow = $derived(loadout.combatPower?.score);
	const cpGain = $derived('cp' in cp && 'cp' in baseCp ? { pct: (cp.cp / baseCp.cp - 1) * 100, cp: cp.cp - baseCp.cp } : null);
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

	const scrollLabel = (r: ScrollResult) => (r.kind === 'scroll' ? `Grade ${r.grade}` : r.kind === 'shards' ? 'Gem Shards' : 'Unclear');
	const scrollTitle = (r: ScrollResult) => (r.kind === 'unclear' ? 'The published rules don’t cover these effects' : r.kind === 'shards' ? 'Luminous Gem Shards' : 'Grade 1 is the best of 6');
	const fmt = (n: number, digits = 0) => n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
</script>

{#snippet slotRow(s: Part2Slot, i: number)}
	{@const start = base.slots[i]}
	<li class="flex h-25 min-w-0 gap-2.5 max-sm:gap-2" title={from(s)}>
		<ItemIcon src={icon(s)} grade={s.piece ? GRADES[s.piece.grade].index : undefined} size="size-11 max-sm:size-9" />
		<div class="min-w-0 flex-1">
			<div class="truncate text-xs leading-tight text-surface-300">{s.name}</div>
			<div class="truncate text-[11px] leading-tight text-surface-400">{s.piece ? pieceLabel(s.piece, s.elgic) : 'Unknown'}</div>
			{#if s.piece}
				<div class="mt-1 flex h-8 items-center gap-2 max-sm:justify-between max-sm:gap-1">
					<span class="w-10 text-base font-bold tabular-nums" style:color={GRADES[s.piece.grade].color}>{s.piece.itemLevel}</span>
					{#if s.piece.grade !== 'sidereal'}
						<Stepper buttonsOnly bind:value={() => s.piece!.itemLevel, (v) => (s.piece = gearAt(v))} min={MIN_ITEM_LEVEL} max={MAX_ITEM_LEVEL} step={5} changed={s.piece.itemLevel !== start.piece?.itemLevel} label={`${s.name} item level`} />
					{/if}
				</div>
			{/if}
			{#if s.honing !== undefined}
				<div class="mt-1 flex h-8 items-center gap-2 max-sm:justify-between max-sm:gap-1">
					<span class="w-10 text-sm font-semibold tabular-nums">{s.honing === null ? '?' : `+${s.honing}`}</span>
					{#if s.honing !== null}
						<Stepper buttonsOnly bind:value={() => s.honing!, (v) => (s.honing = v)} min={0} max={MAX_HONING} changed={s.honing !== start.honing} label={`${s.name} honing`} />
					{/if}
				</div>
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

<!-- Stays in view while editing; the cards' own sticky headers stop below it. -->
<div style:--sim-sticky-top="7.75rem">
<dl class="sticky top-12 z-30 mb-4 grid h-19 grid-cols-2 gap-px overflow-hidden rounded-xs bg-neutral-950 shadow-sm shadow-neutral-800 sm:max-w-xl">
	<div class="bg-surface-900 px-4 py-2 max-sm:px-3">
		<dt class="text-xs text-surface-400">Item level</dt>
		<dd class="tabular-nums">
			<div class="text-xl leading-tight font-bold">{itemLevel === null ? '–' : fmt(itemLevel, 2)}</div>
			<div class="flex gap-x-2 text-xs text-surface-400">{#if Math.abs(levelGain) <= 0.001}<span>Now {fmt(loadout.itemLevel, 2)}</span>{:else}<span title="Right after the update">From {fmt(out.itemLevel!, 2)}</span><span class="font-semibold {levelGain > 0 ? 'text-green-400' : 'text-red-400'}">{levelGain > 0 ? '+' : ''}{levelGain.toFixed(2)}</span>{/if}</div>
		</dd>
	</div>
	<div class="bg-surface-900 px-4 py-2 max-sm:px-3">
		<dt class="text-xs text-surface-400">Combat Power <span class="cursor-help text-surface-500 hover:text-surface-200" title="Community formula, within {CP_ERROR}% on 86 KR dealers. Without infusion scrolls.">±{CP_ERROR}% ⓘ</span></dt>
		<dd class="tabular-nums">
			{#if 'cp' in cp}
				<div class="text-xl leading-tight font-bold">≈{fmt(cp.cp)}</div>
			{:else}
				<div class="truncate text-sm leading-6 font-semibold text-surface-300" title="No {cp.missing}">No {cp.missing}</div>
			{/if}
			<div class="flex gap-x-2 text-xs text-surface-400">{#if cpGain && 'cp' in baseCp && Math.abs(cpGain.pct) > 0.00005}<span title="Right after the update">From {fmt(baseCp.cp)}</span><Delta pct={cpGain.pct} cp={cpGain.cp} narrowPctOnly class="font-semibold" />{:else if cpNow}<span>Now {fmt(cpNow)}</span>{/if}</div>
		</dd>
	</div>
</dl>

<div class="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_minmax(0,4fr)]">
	<SimCard title="Equipment" info="Starts from equipped gear. The game converts the highest item level you own per slot.">
		{#snippet actions()}{@render cardActions('slots', maxGear)}{/snippet}
		<div class="grid grid-cols-2 gap-x-4 max-sm:gap-x-3">
			{@render column('gear', 'Weapon and armor')}
			{@render column('accessory', 'Accessories and artifacts')}
		</div>
	</SimCard>

	<div class="grid gap-4">
		<SimCard title="Engravings" info="Slots start raised by the equipped ability stone; the game uses the best one you own. A slot keeps its level whichever engraving is in it.">
			{#snippet actions()}{@render cardActions('engravings', maxEngravings)}{/snippet}
			<ul class="divide-y divide-neutral-950">
				{#each build.engravings as e, i (e.id)}
					<li class="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
						<img src={engravingIcon(e.id)} alt="" class="size-9 shrink-0 rounded-full" />
						<div class="min-w-0 flex-1">
							<div class="truncate text-sm font-semibold">{e.name}</div>
							<div class="mt-1 grid grid-cols-2 gap-x-3 text-xs tabular-nums">
								<div class="flex items-center justify-between gap-1"><span class="text-[#ff7a3d]">Relic {e.books}</span><Stepper buttonsOnly bind:value={e.books} min={0} max={MAX_BOOKS} changed={e.books !== base.engravings[i].books} label={`${e.name} relic level`} /></div>
								<div class="flex items-center justify-between gap-1"><span class="text-accent-200">Slot {e.slot}</span><Stepper buttonsOnly bind:value={e.slot} min={0} max={MAX_SLOT_LEVEL} changed={e.slot !== base.engravings[i].slot} label={`${e.name} slot level`} /></div>
							</div>
						</div>
					</li>
				{/each}
			</ul>
		</SimCard>

		<SimCard title="Gems">
			{#snippet actions()}{@render cardActions('gems', () => build.gems.fill(MAX_GEM))}{/snippet}
			<div class="grid grid-cols-3 gap-x-2 gap-y-2.5">
				{#each build.gems as level, i (i)}
					<div class="flex items-center gap-1.5 max-sm:gap-1">
						<ItemIcon src={level ? iconUrl(gemLook(level).icon) : undefined} grade={level ? gemLook(level).grade : undefined} size="size-8" badge={level || undefined} title={level ? gemLook(level).name : 'Empty'} />
						<Stepper buttonsOnly bind:value={() => level, (v) => (build.gems[i] = stepGem(level, v))} min={0} max={MAX_GEM} changed={level !== base.gems[i]} label={`Gem ${i + 1} level`} />
					</div>
				{/each}
			</div>
			{#if out.gems.removed}<div class="mt-2.5 text-xs text-amber-300">{out.gems.removed} removed by the update</div>{/if}
		</SimCard>

		<RosterGems {character} onequip={(levels) => (build.gems = levels)} />
	</div>

	<div class="grid gap-4 lg:col-span-2 lg:grid-cols-2 xl:col-span-1 xl:grid-cols-1">
		<SimCard title="Karma">
			<dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
				{#each out.karma as k (k.tree)}
					<dt class="text-surface-400">{k.tree} {k.level}</dt>
					<dd class="text-right" title="Given from Lv. 22; amounts aren’t published">{k.tokens ? 'Exchange tokens' : 'No tokens'}</dd>
				{/each}
			</dl>
		</SimCard>

		{#if out.scrolls.length || out.sigilScroll !== null}
			<SimCard title="Infusion scrolls" info="Grades need quality 67 or higher, which lostark.bible doesn’t list. Below 67 an accessory becomes Luminous Gem Shards.">
				<div class="text-right text-xs text-surface-400">Quality 67+</div>
				<ul class="divide-y divide-neutral-950">
					{#each out.scrolls as s (s.slot)}
						<li class="flex items-center gap-3 py-2">
							<ItemIcon src={s.result.kind === 'scroll' ? scrollIcon(s.slot, s.result.grade) : equipped(s.slot).icon} grade={s.result.kind === 'scroll' ? 6 : equipped(s.slot).grade} size="size-9" />
							<div class="min-w-0 flex-1">
								<div class="text-sm font-semibold">{s.name}</div>
								<div class="flex flex-wrap gap-x-2 text-xs">{#each s.lines as line, i (i)}<span style:color={line.tier ? ROLL_COLORS[line.tier] : undefined} class={line.tier ? 'brightness-150' : 'text-surface-400'}>{line.name}</span>{/each}</div>
							</div>
							<span class="shrink-0 text-sm font-bold {s.result.kind === 'scroll' ? 'text-surface-50' : 'text-surface-400'}" title={scrollTitle(s.result)}>{scrollLabel(s.result)}</span>
						</li>
					{/each}
					{#if out.sigilScroll !== null}
						<li class="flex items-center gap-3 py-2">
							<ItemIcon src={equipped('bracelet').icon} grade={equipped('bracelet').grade} size="size-9" />
							<div class="min-w-0 flex-1 text-sm font-semibold">Bracelet</div>
							{#if out.sigilScroll}
								<span class="shrink-0 cursor-help text-sm font-bold underline decoration-dotted underline-offset-2" title="Grade 1–21, but the grade table isn’t published. Only your best bracelet is replaced; the rest are dismantled.">Sigil scroll</span>
							{:else}
								<span class="shrink-0 text-sm text-surface-400" title="A bracelet without imbued effects gives no scroll">Dismantled</span>
							{/if}
						</li>
					{/if}
				</ul>
			</SimCard>
		{/if}
	</div>
</div>
</div>
