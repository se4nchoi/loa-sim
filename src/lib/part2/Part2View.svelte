<!-- A character's gear after the part 2 replacement (convert.ts), laid out like the game's equipment window. -->
<script lang="ts">
	import { bracerLook, engravingIcon, iconUrl, itemLook, type ItemLook } from '../upgrade-planner/icons';
	import { SIDEREAL_ITEMS } from '../upgrade-planner/sidereal-data';
	import SimCard from '../upgrade-planner/sim/SimCard.svelte';
	import ItemIcon from '../upgrade-planner/sim/ItemIcon.svelte';
	import { ROLL_COLORS } from '../upgrade-planner/sim/ui';
	import type { Loadout } from '../upgrade-planner/types';
	import { convertLoadout, honeFirst, withHoning, type Part2Grade, type Part2Piece, type Part2Slot, type ScrollResult } from './convert';
	import { CP_ERROR, part2Cp } from './cp';

	let { loadout }: { loadout: Loadout } = $props();
	const out = $derived(convertLoadout(loadout));
	const cp = $derived(part2Cp(loadout, out));
	const cpNow = $derived(loadout.combatPower?.score);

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
	const SLOT_LEVELS = [1, 2, 3, 4, 5, 6, 7];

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

	const steps = $derived(
		honeFirst(loadout).map((step) => {
			const honed = withHoning(loadout, step.source, step.honing);
			const after = part2Cp(honed, convertLoadout(honed));
			return { ...step, cpPct: 'cp' in cp && 'cp' in after ? (after.cp / cp.cp - 1) * 100 : null };
		})
	);

	const scrollLabel = (r: ScrollResult) => (r.kind === 'scroll' ? `Grade ${r.grade}` : r.kind === 'shards' ? 'Gem Shards' : 'Unclear');
	const scrollTitle = (r: ScrollResult) => (r.kind === 'unclear' ? 'The published rules don’t cover these effects' : r.kind === 'shards' ? 'Luminous Gem Shards' : 'Grade 1 is the best of 6');
	const fmt = (n: number, digits = 0) => n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
</script>

{#snippet slotRow(s: Part2Slot)}
	<li class="flex min-w-0 items-center gap-2.5 max-sm:gap-2" title={from(s)}>
		<ItemIcon src={icon(s)} grade={s.piece ? GRADES[s.piece.grade].index : undefined} size="size-11 max-sm:size-10" badge={s.honing === undefined ? undefined : s.honing === null ? '?' : `+${s.honing}`} />
		<div class="min-w-0 leading-tight">
			<div class="truncate text-xs text-surface-300">{s.name}</div>
			{#if s.piece}
				<div class="text-base leading-tight font-bold tabular-nums" style:color={GRADES[s.piece.grade].color}>{s.piece.itemLevel}</div>
				<div class="truncate text-[11px] text-surface-400">{pieceLabel(s.piece, s.elgic)}</div>
			{:else}
				<div class="text-sm text-surface-400">Unknown</div>
			{/if}
		</div>
	</li>
{/snippet}

{#snippet column(group: Part2Slot['group'], label: string)}
	{@const slots = out.slots.filter((s) => s.group === group)}
	<ul aria-label={label} class="flex min-w-0 flex-col gap-3">
		{#each slots as s, i (s.id)}
			<!-- The last two sit apart in the game too: weapon and Vambraces, Sigil and Halidom. -->
			{#if i === 6}<li aria-hidden="true" class="border-t border-neutral-950"></li>{/if}
			{@render slotRow(s)}
		{/each}
	</ul>
{/snippet}

<dl class="mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-xs bg-neutral-950 shadow-sm shadow-neutral-800 sm:max-w-xl">
	<div class="bg-surface-900 px-4 py-3 max-sm:px-3">
		<dt class="text-xs text-surface-400">Item level</dt>
		<dd class="flex flex-wrap items-baseline gap-x-2 tabular-nums">
			<span class="text-sm text-surface-400 max-sm:basis-full">{fmt(loadout.itemLevel, 2)} →</span>
			<span class="text-2xl font-bold">{out.itemLevel === null ? '–' : fmt(out.itemLevel, 2)}</span>
		</dd>
	</div>
	<div class="bg-surface-900 px-4 py-3 max-sm:px-3">
		<dt class="text-xs text-surface-400">Combat Power <span class="cursor-help text-surface-500 hover:text-surface-200" title="Community formula, within {CP_ERROR}% on 86 KR dealers. Before any infusion scroll, with a +0 belt.">ⓘ</span></dt>
		<dd class="flex flex-wrap items-baseline gap-x-2 tabular-nums">
			<span class="text-sm text-surface-400 max-sm:basis-full">{cpNow ? `${fmt(cpNow)} →` : ''}</span>
			{#if 'cp' in cp}
				<span class="text-2xl font-bold">≈{fmt(cp.cp)}</span><span class="text-xs text-surface-400">±{CP_ERROR}%</span>
			{:else}
				<span class="text-sm font-semibold text-surface-300">No {cp.missing}</span>
			{/if}
		</dd>
	</div>
</dl>

<div class="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_minmax(0,4fr)]">
	<SimCard title="Equipment" info="From equipped gear. The game uses the highest item level you own per slot.">
		<div class="grid grid-cols-2 gap-x-4 max-sm:gap-x-3">
			{@render column('gear', 'Weapon and armor')}
			{@render column('accessory', 'Accessories and artifacts')}
		</div>
	</SimCard>

	<div class="grid gap-4">
		<SimCard title="Engravings" info="Slots are raised by the equipped ability stone; the game uses the best one you own. A slot keeps its level whichever engraving is in it.">
			<ul class="divide-y divide-neutral-950">
				{#each out.engravings as e (e.id)}
					<li class="flex items-center gap-3 py-2 first:pt-0">
						<img src={engravingIcon(e.id)} alt="" class="size-8 shrink-0 rounded-full" />
						<div class="min-w-0 flex-1">
							<div class="truncate text-sm font-semibold">{e.name}</div>
							<div class="text-xs text-[#ff7a3d]">Relic Lv. {e.books}</div>
						</div>
						<div class="shrink-0 text-right">
							<div class="text-xs tabular-nums {e.slot ? 'font-semibold text-accent-200' : 'text-surface-400'}">Slot Lv. {e.slot}</div>
							<div class="mt-1 flex gap-0.5" aria-hidden="true">{#each SLOT_LEVELS as n (n)}<span class="h-1 w-2.5 rounded-full {n <= e.slot ? 'bg-accent-400' : 'bg-surface-700'}"></span>{/each}</div>
						</div>
					</li>
				{/each}
			</ul>
			{#if out.stone}
				<div class="flex flex-wrap items-center justify-between gap-x-4 border-t border-neutral-950 pt-2 text-xs text-surface-400">
					<span>Stone Lv. {out.stone.engravings.map((e) => e.level).join(' + ')}</span>
					<span class="tabular-nums">{out.stone.result ? `${out.stone.result.slots} slot${out.stone.result.slots > 1 ? 's' : ''} at Lv. ${out.stone.result.level}` : out.stone.valid ? 'No slot raised' : 'Not a valid pair: no slot raised'}</span>
				</div>
			{/if}
		</SimCard>

		<SimCard title="Gems & tokens">
			<dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
				<dt class="text-surface-400">Brilliant gems</dt>
				<dd class="text-right tabular-nums">{out.gems.brilliant.map((g) => `${g.count} × Lv. ${g.level}`).join(' · ') || '–'}{#if out.gems.removed}<span class="text-amber-300"> · {out.gems.removed} removed</span>{/if}</dd>
				{#each out.karma as k (k.tree)}
					<dt class="text-surface-400">{k.tree} karma {k.level}</dt>
					<dd class="text-right" title="Given from Lv. 22; amounts aren’t published">{k.tokens ? 'Exchange tokens' : 'No tokens'}</dd>
				{/each}
			</dl>
		</SimCard>
	</div>

	<div class="grid gap-4 lg:col-span-2 lg:grid-cols-2 xl:col-span-1 xl:grid-cols-1">
		{#if steps.length}
			<SimCard title="Hone before part 2" info="One more honing level on each piece, by item level gained across the slots it sets.">
				<ul class="divide-y divide-neutral-950 text-sm">
					{#each steps as s (s.source)}
						<li class="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
							<ItemIcon src={equipped(s.source).icon} grade={GRADES[s.next.grade].index} size="size-9" />
							<div class="min-w-0 flex-1">
								<div class="font-semibold">{SOURCE_NAMES[s.source]} +{s.honing}</div>
								<div class="text-xs text-surface-400 tabular-nums">{s.slots} slots {s.now.itemLevel} → <span style:color={GRADES[s.next.grade].color}>{s.next.itemLevel}</span></div>
							</div>
							<div class="shrink-0 text-right tabular-nums">
								<div class="font-semibold">+{s.gain.toFixed(2)} <span class="text-xs font-normal text-surface-400">ilvl</span></div>
								{#if s.cpPct !== null}<div class="text-xs text-surface-300">+{s.cpPct.toFixed(2)}% CP</div>{/if}
							</div>
						</li>
					{/each}
				</ul>
			</SimCard>
		{/if}

		{#if out.scrolls.length || out.sigilScroll !== null}
			<SimCard title="Infusion scrolls" info="Grades need quality 67 or higher, which lostark.bible doesn’t list. Below 67 an accessory becomes Luminous Gem Shards.">
				<div class="text-right text-xs text-surface-400">Quality 67+</div>
				<ul class="divide-y divide-neutral-950">
					{#each out.scrolls as s (s.slot)}
						<li class="flex items-center gap-3 py-2">
							<ItemIcon src={equipped(s.slot).icon} grade={equipped(s.slot).grade} size="size-9" />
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
