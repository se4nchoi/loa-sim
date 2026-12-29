<!-- A character's gear after the part 2 replacement (convert.ts), next to what it comes from. -->
<script lang="ts">
	import { bracerLook, engravingIcon, iconUrl, itemLook } from '../upgrade-planner/icons';
	import { readBracer } from '../upgrade-planner/bracer';
	import { SIDEREAL_ITEMS } from '../upgrade-planner/sidereal-data';
	import SimCard from '../upgrade-planner/sim/SimCard.svelte';
	import ItemIcon from '../upgrade-planner/sim/ItemIcon.svelte';
	import { ROLL_COLORS } from '../upgrade-planner/sim/ui';
	import { ENGRAVING_ICONS } from '../upgrade-planner/game-data';
	import type { Loadout } from '../upgrade-planner/types';
	import { convertLoadout, nextHoning, STONE_SLOTS, type Part2Grade, type Part2Piece, type Part2Slot, type ScrollResult } from './convert';

	let { loadout }: { loadout: Loadout } = $props();
	const out = $derived(convertLoadout(loadout));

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

	const look = (slot: string) => {
		const id = loadout.items?.find((i) => i.slot === slot)?.id;
		const bracer = slot === 'vambraces' ? readBracer(loadout) : null;
		if (bracer) return bracerLook(loadout.classId, bracer.grade);
		const sidereal = id === undefined ? undefined : SIDEREAL_ITEMS[id];
		return sidereal ? { ...itemLook(id), icon: iconUrl(sidereal.icon) } : itemLook(id);
	};
	const pieceLabel = (p: Part2Piece, elgic?: number | null) =>
		`${elgic ? `Elgic ${elgic}` : GRADES[p.grade].label}${p.grade !== 'sidereal' || p.refine ? ` · Refine ${p.refine}` : ''}`;
	const scrollLabel = (r: ScrollResult) => (r.kind === 'scroll' ? `Grade ${r.grade}` : r.kind === 'shards' ? 'Gem Shards' : 'Unclear');
	const scrollTitle = (r: ScrollResult) => (r.kind === 'unclear' ? 'The published rules don’t cover these effects' : r.kind === 'shards' ? 'Luminous Gem Shards' : 'Grade 1 is the best of 6');
	const engravingName = (id: number) => ENGRAVING_ICONS[id]?.[1] ?? `Engraving ${id}`;
</script>

{#snippet slotRow(s: Part2Slot)}
	{@const next = nextHoning(s)}
	<li class="flex min-h-14 items-center gap-3 py-2">
		<ItemIcon src={look(s.id).icon} grade={s.piece ? GRADES[s.piece.grade].index : undefined} size="size-9" />
		<div class="min-w-0 flex-1">
			<div class="text-sm font-semibold">{s.name}{#if s.honing}<span class="ml-1 text-accent-200">+{s.honing}</span>{:else if s.honing === 0}<span class="ml-1 font-normal text-surface-400">+0</span>{/if}</div>
			<div class="truncate text-xs text-surface-400 tabular-nums">{SOURCE_NAMES[s.source]} {s.sourceItemLevel ?? '?'}</div>
		</div>
		{#if s.piece}
			<div class="text-right">
				<div class="text-base leading-tight font-bold tabular-nums" style:color={GRADES[s.piece.grade].color}>{s.piece.itemLevel}</div>
				<div class="text-xs text-surface-300">{pieceLabel(s.piece, s.elgic)}</div>
			</div>
		{:else}
			<span class="text-sm text-surface-400">Unknown</span>
		{/if}
		<div class="w-14 shrink-0 text-right text-xs text-surface-400 tabular-nums">{#if next}<span style:color={GRADES[next.grade].color}>{next.itemLevel}</span>{:else}–{/if}</div>
	</li>
{/snippet}

{#snippet slotCard(title: string, group: Part2Slot['group'], info: string)}
	<SimCard {title} {info}>
		<div class="flex justify-end text-xs text-surface-400"><span title="Item level with one more honing level on the source piece before the update" class="cursor-help underline decoration-dotted underline-offset-2">+1 honing</span></div>
		<ul class="divide-y divide-neutral-950">{#each out.slots.filter((s) => s.group === group) as s (s.id)}{@render slotRow(s)}{/each}</ul>
	</SimCard>
{/snippet}

<div class="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
	{@render slotCard('Weapon & armor', 'gear', 'From equipped gear. The game uses the highest item level you own per slot.')}
	{@render slotCard('Artifacts & accessories', 'accessory', 'Item levels come from your weapon and armor, not from your current accessories.')}

	<div class="grid gap-4 lg:col-span-2 lg:grid-cols-2 xl:col-span-1 xl:grid-cols-1">
		{#if out.stone}
			{@const stone = out.stone}
			<SimCard title="Engraving slots" info="From the equipped ability stone. The game uses the best stone you own.">
				<div class="flex flex-wrap gap-x-4 gap-y-1 pb-3 text-sm">
					{#each stone.engravings as e (e.id)}
						<span class="flex items-center gap-1.5"><img src={engravingIcon(e.id)} alt="" class="size-5 rounded-full" />{engravingName(e.id)} <b class="tabular-nums">Lv. {e.level}</b></span>
					{/each}
				</div>
				<ul class="flex flex-col gap-0.5 text-sm">
					{#each STONE_SLOTS as row (row.levels.join())}
						{@const mine = row === stone.result}
						<li class="flex items-center justify-between rounded-xs border px-2 py-1 tabular-nums {mine ? 'border-accent-400/40 bg-surface-800 font-semibold text-surface-50' : 'border-transparent text-surface-400'}" aria-current={mine ? 'true' : undefined}>
							<span>Lv. {row.levels[0]} + {row.levels[1]}</span>
							<span>{row.slots} slot{row.slots > 1 ? 's' : ''} at Lv. {row.level}{row.extra ? ' + items' : ''}</span>
						</li>
					{/each}
				</ul>
				{#if !stone.result}<p class="pt-2 text-sm text-amber-300">{stone.valid ? 'No slot raised' : 'Not a valid engraving pair: no slot raised'}</p>{/if}
			</SimCard>
		{/if}

		{#if out.scrolls.length || out.sigilScroll !== null}
			<SimCard title="Magick Infusion Scrolls" info="Grades need quality 67 or higher, which lostark.bible doesn’t list. Below 67 an accessory becomes Luminous Gem Shards.">
				<div class="text-right text-xs text-surface-400">Quality 67+</div>
				<ul class="divide-y divide-neutral-950">
					{#each out.scrolls as s (s.slot)}
						<li class="flex items-center gap-3 py-2">
							<ItemIcon src={look(s.slot).icon} grade={look(s.slot).grade} size="size-9" />
							<div class="min-w-0 flex-1">
								<div class="text-sm font-semibold">{s.name}</div>
								<div class="flex flex-wrap gap-x-2 text-xs">{#each s.lines as line, i (i)}<span style:color={line.tier ? ROLL_COLORS[line.tier] : undefined} class={line.tier ? 'brightness-150' : 'text-surface-400'}>{line.name}</span>{/each}</div>
							</div>
							<span class="shrink-0 text-sm font-bold {s.result.kind === 'scroll' ? 'text-surface-50' : 'text-surface-400'}" title={scrollTitle(s.result)}>{scrollLabel(s.result)}</span>
						</li>
					{/each}
					{#if out.sigilScroll !== null}
						<li class="flex items-center gap-3 py-2">
							<ItemIcon src={look('bracelet').icon} grade={look('bracelet').grade} size="size-9" />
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

		<SimCard title="Gems & tokens">
			<dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
				<dt class="text-surface-400">Brilliant gems</dt>
				<dd class="text-right tabular-nums">{out.gems.brilliant.map((g) => `${g.count} × Lv. ${g.level}`).join(' · ') || '–'}{#if out.gems.removed}<span class="text-amber-300"> · {out.gems.removed} removed</span>{/if}</dd>
				{#each out.karma as k (k.tree)}
					<dt class="text-surface-400">{k.tree} karma {k.level}</dt>
					<dd class="text-right" title="Given from Lv. 22; amounts aren’t published">{k.tokens ? 'Exchange tokens' : 'No tokens'}</dd>
				{/each}
				<dt class="text-surface-400">Ark Grid, Paradise</dt>
				<dd class="text-right">No published rules</dd>
			</dl>
		</SimCard>
	</div>
</div>
