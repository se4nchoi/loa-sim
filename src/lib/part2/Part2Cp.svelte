<!-- How much of the estimated part 2 CP each part makes up (cp.ts). -->
<script lang="ts">
	import SimCard from '../upgrade-planner/sim/SimCard.svelte';
	import type { CpPart, Part2Cp } from './cp';

	let { cp }: { cp: Part2Cp } = $props();

	const NAMES: Record<CpPart, { name: string; title: string }> = {
		gear: { name: 'Item stats', title: 'Main stat and Weapon Power of the 16 items' },
		honing: { name: 'Honing', title: 'Slot honing levels' },
		gems: { name: 'Roster gems', title: 'The 11 part 2 gems' },
		engravings: { name: 'Engravings', title: 'The 5 engravings with their relic books' },
		stone: { name: 'Ability stone', title: 'The engraving slot levels your stone becomes' },
		arkGrid: { name: 'Ark Grid', title: 'Cores and astrogems, unchanged by the update' },
		scrolls: { name: 'Infusion scrolls', title: 'All accessory scrolls used, without the Sigil scroll' }
	};
	const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
</script>

<SimCard title="Part 2 CP by source" info="A community formula fitted to KR characters; the game doesn’t publish one. Item stats are the base and the other parts multiply it, so what they add together is split between them.">
	{#if 'cp' in cp}
		{@const top = Math.max(...cp.parts.map((p) => p.cp))}
		<ul class="grid grid-cols-1 gap-x-8 gap-y-1.5 text-sm tabular-nums lg:grid-cols-2">
			{#each cp.parts as p (p.id)}
				<li class="grid h-6 grid-cols-[7rem_minmax(0,1fr)_3.25rem_2.5rem] items-center gap-x-2.5" title={NAMES[p.id].title}>
					<span class="truncate text-surface-300">{NAMES[p.id].name}</span>
					<span aria-hidden="true" class="h-2 overflow-hidden rounded-full bg-surface-800"><span class="block h-full rounded-full bg-accent-500/70" style:width="{(p.cp / top) * 100}%"></span></span>
					<span class="text-right font-semibold">{fmt(p.cp)}</span>
					<span class="text-right text-surface-400">{((p.cp / cp.cp) * 100).toFixed(0)}%</span>
				</li>
			{/each}
		</ul>
		{#each cp.gaps as gap (gap)}<p class="mt-2 text-xs text-yellow-400">{gap}</p>{/each}
	{:else}
		<p class="text-sm text-surface-300">{cp.missing}</p>
	{/if}
</SimCard>
