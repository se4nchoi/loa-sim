<!-- Every single level left to raise, the most CP first. The order holds while the pointer is on the list, so repeated
     clicks land on the same row. -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { formatPct } from '../upgrade-planner/format';
	import { useDrawerDrag } from '../upgrade-planner/sim/BottomDrawer.svelte';
	import { track } from '../stats';
	import type { AccessoryRole } from './convert';
	import type { Part2Build } from './sim';
	import { nextSteps, type Step } from './steps';

	let { build = $bindable(), gems, role, preview, cp, class: cls = '' }: {
		build: Part2Build; gems: readonly number[]; role: AccessoryRole;
		preview: (mutate: (b: Part2Build) => void) => number; cp: number; class?: string;
	} = $props();

	const drag = useDrawerDrag();
	const steps = $derived(nextSteps(build, gems, role).map((s) => ({ ...s, pct: preview(s.apply) })));
	const byKey = $derived(new Map(steps.map((s) => [s.key, s])));
	const sorted = $derived(steps.toSorted((a, b) => b.pct - a.pct).map((s) => s.key));
	let held = $state(false);
	let list = $state<HTMLUListElement>();
	let names = $state<Record<string, string>>({});
	let order = $state<string[]>([]);
	$effect.pre(() => {
		const next = sorted, all = steps;
		if (!held) order = next;
		untrack(() => { names = { ...names, ...Object.fromEntries(all.map((s) => [s.key, s.name])) }; });
	});
	function apply(s: Step) {
		held = true;
		s.apply(build);
		track({ event: 'part2_action', action: 'next_upgrade' }, 'part2:next_upgrade');
	}
</script>

<!-- Touch has no leaving: the next tap elsewhere ends the hold. -->
<svelte:window onpointerdown={(e) => { if (held && !list?.contains(e.target as Node)) held = false; }} />

<section aria-label="Next Upgrades" class="flex min-h-0 flex-col rounded-xs bg-surface-900 shadow-sm shadow-neutral-800 {cls}">
	<div use:drag class="flex items-center gap-2 border-b border-neutral-950 bg-black/10 px-3 py-2 font-bold">
		Next Upgrades
		<span class="cursor-help text-xs font-normal text-surface-500 hover:text-surface-200" title="Sorted by CP per level. Costs aren't counted." aria-label="Sorted by CP per level. Costs aren't counted.">ⓘ</span>
	</div>
	<ul bind:this={list} class="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1" onpointerleave={(e) => { if (e.pointerType === 'mouse') held = false; }}>
		{#each order as key (key)}
			{@const s = byKey.get(key)}
			<li>
				<button type="button" disabled={!s} onclick={() => s && apply(s)}
					class="grid h-9 w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto_3.25rem] items-center gap-x-2 px-3 text-left text-sm transition hover:bg-surface-800 active:bg-surface-700 disabled:pointer-events-none disabled:opacity-40 max-lg:h-11">
					<span class="truncate" title={names[key]}>{names[key]}</span>
					<span class="text-xs text-surface-300 tabular-nums">{s ? `${s.from} → ${s.to}` : 'Max'}</span>
					<span class="text-right text-xs font-semibold text-green-400 tabular-nums" title={s ? `+${Math.round((cp * s.pct) / 100)} CP` : undefined}>{s ? `${formatPct(s.pct)}%` : ''}</span>
				</button>
			</li>
		{/each}
	</ul>
</section>
