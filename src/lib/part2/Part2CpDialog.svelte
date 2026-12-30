<!-- How much of the estimated part 2 CP each part makes up (cp.ts): a ring, and the same numbers as a list. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import DrawerHandle from '../upgrade-planner/sim/DrawerHandle.svelte';
	import ModalClose from '../upgrade-planner/sim/ModalClose.svelte';
	import { sheetDialog, sheetDrag } from '../upgrade-planner/sim/sheet-drag';
	import type { CpPart, Part2Cp } from './cp';

	let { cp, support, onclose }: { cp: Extract<Part2Cp, { cp: number }>; support: boolean; onclose: () => void } = $props();

	// Each part keeps its color. The order is checked for color blindness, neighbor to neighbor, on the dark card.
	const LOOK: Record<CpPart, { name: string; what: string; hue: string }> = {
		gear: { name: 'Item stats', what: 'Main stat and Weapon Power of the 16 items', hue: '#338ced' },
		refine: { name: 'Refine effects', what: 'The effect each refine level gives Ancient items', hue: '#e76624' },
		honing: { name: 'Honing', what: 'Slot honing levels', hue: '#00a888' },
		gems: { name: 'Roster gems', what: 'The 11 part 2 gems', hue: '#d28e05' },
		engravings: { name: 'Engravings', what: 'The 5 engravings with their relic books', hue: '#e24d8b' },
		stone: { name: 'Engraving slots', what: 'Slot levels, which your ability stone starts', hue: '#0aac23' },
		arkGrid: { name: 'Ark Grid', what: 'Cores and astrogems', hue: '#9887ef' },
		scrolls: { name: 'Magick Infusion', what: 'Phases and effects of the accessory and artifact slots', hue: '#eb6263' }
	};
	const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
	const share = (n: number) => `${((n / cp.cp) * 100).toFixed(1)}%`;

	const RADIUS = 80, WIDTH = 34, LENGTH = 2 * Math.PI * RADIUS;
	/** Ring pieces, clockwise from the top. */
	const arcs = $derived.by(() => {
		const parts = cp.parts.filter((p) => p.cp > 0);
		const total = parts.reduce((sum, p) => sum + p.cp, 0);
		let at = 0;
		return parts.map((p) => {
			const length = (p.cp / total) * LENGTH, start = at;
			at += length;
			// A 2px gap to the next one.
			return { id: p.id, length: Math.max(1, length - 2), start };
		});
	});
	let active = $state<CpPart | null>(null);
	const shown = $derived(cp.parts.find((p) => p.id === active));
	const leave = () => (active = null);

	let dialog: HTMLDialogElement;
	let card = $state<HTMLDivElement>();
	onMount(() => {
		dialog.showModal();
		dialog.focus();
	});
</script>

<dialog
	bind:this={dialog} use:sheetDialog={() => card}
	tabindex="-1"
	{onclose}
	onclick={(e) => {
		e.stopPropagation();
		if (e.target === dialog) dialog.close();
	}}
	aria-label="Part 2 CP by source"
	class="fixed top-[60px] m-0 max-h-none max-w-none bg-transparent p-0 text-surface-100 outline-none backdrop:bg-black/60 max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:w-full sm:left-1/2 sm:-translate-x-1/2"
>
	<div bind:this={card} class="flex max-h-[85dvh] w-[640px] max-w-[calc(100vw-1.5rem)] flex-col rounded-sm bg-surface-900 shadow-xl ring-1 shadow-black/40 ring-surface-700 max-sm:w-full max-sm:max-w-none max-sm:animate-[sheet-up_320ms_cubic-bezier(0.22,1,0.36,1)] max-sm:rounded-t-xl max-sm:rounded-b-none">
		<DrawerHandle sheet={() => card} close={() => dialog.close()} label="CP by source" />
		<div class="flex shrink-0 items-center gap-3 border-b border-neutral-950 px-4 py-3" use:sheetDrag={{ sheet: () => card, close: () => dialog.close(), enabled: () => matchMedia('(max-width: 639px)').matches }}>
			<h2 class="min-w-0 flex-1 font-semibold">Part 2 CP by source</h2>
			<ModalClose close={() => dialog.close()} label="Close CP by source" />
		</div>
		<div class="min-h-0 overflow-y-auto p-4">
			<div class="flex items-center gap-6 max-sm:flex-col max-sm:gap-4">
				<div class="relative size-56 shrink-0 max-sm:size-48">
					<svg viewBox="0 0 200 200" class="size-full -rotate-90" aria-hidden="true">
						{#each arcs as a (a.id)}
							<!-- svelte-ignore a11y_no_static_element_interactions -->
							<circle cx="100" cy="100" r={RADIUS} fill="none" stroke={LOOK[a.id].hue} stroke-width={WIDTH} stroke-dasharray="{a.length} {LENGTH - a.length}" stroke-dashoffset={-a.start}
								pointer-events="stroke" class="transition-opacity {active && active !== a.id ? 'opacity-30' : ''}" onpointerenter={() => (active = a.id)} onpointerleave={leave} />
						{/each}
					</svg>
					<div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center tabular-nums">
						{#if shown}
							<span class="text-xs text-surface-300">{LOOK[shown.id].name}</span>
							<span class="text-xl font-bold">{fmt(shown.cp)}</span>
							<span class="text-xs text-surface-300">{share(shown.cp)}</span>
						{:else}
							<span class="text-xs text-surface-300">CP</span>
							<span class="text-xl font-bold {support ? 'text-green-400' : 'text-red-400'}">≈{fmt(cp.cp)}</span>
							<span class="text-xs text-surface-300">100%</span>
						{/if}
					</div>
				</div>
				<ul class="w-full min-w-0 flex-1 text-sm tabular-nums">
					{#each cp.parts as p (p.id)}
						<li class="grid h-8 grid-cols-[0.75rem_minmax(0,1fr)_3.5rem_3.25rem] items-center gap-x-2.5 rounded-xs px-2 transition {active === p.id ? 'bg-surface-800' : ''}" title={LOOK[p.id].what} onpointerenter={() => (active = p.id)} onpointerleave={leave}>
							<span aria-hidden="true" class="size-3 rounded-xs" style:background-color={LOOK[p.id].hue}></span>
							<span class="truncate">{LOOK[p.id].name}</span>
							<span class="text-right font-semibold">{fmt(p.cp)}</span>
							<span class="text-right text-surface-300">{share(p.cp)}</span>
						</li>
					{/each}
				</ul>
			</div>
			{#each cp.gaps as gap (gap)}<p class="mt-3 text-xs text-yellow-400">{gap}</p>{/each}
		</div>
	</div>
</dialog>
