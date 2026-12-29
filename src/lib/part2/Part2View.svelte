<!-- A character's gear and what part 2 replaces it with (convert.ts). The current side is editable. -->
<script lang="ts">
	import { setContext, untrack } from 'svelte';
	import Segmented from '../upgrade-planner/sim/Segmented.svelte';
	import { roleOf as roleTables } from '../upgrade-planner/roles';
	import SimArkGrid from '../upgrade-planner/sim/SimArkGrid.svelte';
	import type { PreviewEdit } from '../upgrade-planner/sim/ui';
	import { initSimState, itemLevel, simulate, type SimState } from '../upgrade-planner/simulate';
	import { coreStates } from '../upgrade-planner/upgrades';
	import type { Loadout } from '../upgrade-planner/types';
	import { convertLoadout, convertSlots, roleOf } from './convert';
	import { part2Cp } from './cp';
	import EstimateNote from './EstimateNote.svelte';
	import Part2Cp from './Part2Cp.svelte';
	import Part2Engravings from './Part2Engravings.svelte';
	import Part2Equipment from './Part2Equipment.svelte';
	import Part2Overview from './Part2Overview.svelte';
	import Part2Scrolls from './Part2Scrolls.svelte';
	import RosterGems from './RosterGems.svelte';
	import { averageItemLevel, initBuild, loadBuild, saveBuild, type Part2Build } from './sim';

	/** Mounted anew for each character. */
	let { loadout, character, onreload }: { loadout: Loadout; character: string; onreload: () => void } = $props();
	const out = $derived(convertLoadout(loadout));
	const base = $derived(initBuild(loadout));
	let build = $state<Part2Build>(untrack(() => loadBuild(character, base) ?? initBuild(loadout)));
	$effect(() => saveBuild(character, base, build));

	const slots = $derived(convertSlots(build));
	const now = $derived(itemLevel(build) ?? loadout.itemLevel);
	const then = $derived(averageItemLevel(slots));
	const gain = $derived(then !== null && out.itemLevel !== null ? then - out.itemLevel : 0);

	/** Set by the roster gem card. */
	let gems = $state<number[]>([]);
	const cp = $derived(part2Cp(loadout, build, gems));
	const cpNow = $derived(loadout.combatPower?.score);
	const cpColor = $derived(roleOf(loadout) === 'support' ? 'text-green-400' : 'text-red-400');

	// The simulator's Ark Grid card, scored by part 2 CP.
	const sim = $derived(initSimState(loadout));
	const cores = $derived(coreStates(loadout));
	const gridSim: SimState = { ...untrack(() => sim), get arkGrid() { return build.arkGrid; }, set arkGrid(v) { build.arkGrid = v; } };
	const cpOf = (b: Part2Build) => { const r = part2Cp(loadout, b, gems); return 'cp' in r ? r.cp : 0; };
	const cpThen = $derived('cp' in cp ? cp.cp : 0);
	/** % CP over `from`; 0 without an estimate. */
	const pct = (to: number, from: number) => (from ? (to / from - 1) * 100 : 0);
	const preview: PreviewEdit = (mutate) => {
		const s = { ...sim, arkGrid: $state.snapshot(build.arkGrid) };
		mutate(s);
		return pct(cpOf({ ...build, arkGrid: s.arkGrid }), cpThen);
	};
	/** Part 2 CP can't tell most core options apart, so part 1 CP breaks ties. */
	const gridScore = () => {
		const b = $state.snapshot(build), s = { ...sim, arkGrid: b.arkGrid };
		return (edit: (s: SimState) => void) => { edit(s); return cpOf({ ...b, arkGrid: s.arkGrid }) + simulate(loadout, s, sim).cp * 1e-6; };
	};
	const gridDelta = $derived.by(() => { const from = cpOf({ ...build, arkGrid: base.arkGrid }); return { pct: pct(cpThen, from), cp: cpThen - from }; });
	setContext('loa-sim:role', () => roleTables(loadout));
	setContext('loa-sim:cp', () => cpThen);

	let tab = $state<'simulate' | 'overview'>('simulate');

	type Part = keyof Part2Build;
	/** Puts parts of the build back to the loaded character. */
	const reset = (...parts: Part[]) => { const start = initBuild(loadout); for (const p of parts) Object.assign(build, { [p]: start[p] }); };
	const same = (...parts: Part[]) => parts.every((p) => JSON.stringify(build[p]) === JSON.stringify(base[p]));
	const fmt = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
</script>

<EstimateNote />

<!-- Stays in view while editing; the cards' own sticky headers stop below it. Its page-colored backing hides what scrolls past. -->
<div class="[--sim-sticky-top:6.5rem] max-sm:[--sim-sticky-top:8.5rem]">
<div class="sticky top-12 z-30 -mx-1 mb-2 bg-neutral-950 px-1 py-2">
	<dl class="grid h-10 grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-3 rounded-xs bg-surface-900 px-4 shadow-sm shadow-neutral-800 max-sm:h-18 max-sm:grid-cols-[auto_minmax(0,1fr)] max-sm:px-3 max-sm:py-1.5">
		<dt class="text-sm text-surface-400">Item level</dt>
		<dd class="flex items-baseline gap-x-2.5 tabular-nums max-sm:gap-x-2">
			<span class="text-sm text-surface-300" title="Current">{fmt(now)}</span>
			<span aria-hidden="true" class="text-surface-500">→</span>
			<span class="text-xl font-bold max-sm:text-lg" title="Part 2">{then === null ? '–' : fmt(then)}</span>
			{#if Math.abs(gain) > 0.001}<span class="ml-auto text-sm font-semibold {gain > 0 ? 'text-green-400' : 'text-red-400'}" title="From your changes">{gain > 0 ? '+' : ''}{gain.toFixed(2)}</span>{/if}
		</dd>
		<dt class="text-sm text-surface-400 sm:border-l sm:border-surface-700 sm:pl-4">CP</dt>
		<dd class="flex items-baseline gap-x-2.5 tabular-nums max-sm:gap-x-2">
			<span class="text-sm {cpColor}" title="Current">{cpNow ? fmt(cpNow) : '–'}</span>
			<span aria-hidden="true" class="text-surface-500">→</span>
			{#if 'cp' in cp}
				<span class="text-xl font-bold max-sm:text-lg {cpColor}" title="Part 2">≈{Math.round(cp.cp).toLocaleString('en-US')}</span>
			{:else}
				<span class="text-xl font-bold max-sm:text-lg" title={cp.missing}>–</span>
			{/if}
		</dd>
	</dl>
</div>

<div class="mb-4 w-fit"><Segmented label="View" value={tab} options={[{ value: 'simulate', label: 'Simulate' }, { value: 'overview', label: 'Overview' }]} onselect={(v) => (tab = v)} size="h-8 min-w-24 px-3 text-sm" /></div>

{#if tab === 'overview'}<Part2Overview {loadout} {build} {slots} {gems} />{/if}

<!-- Hidden, not removed: the roster gem card supplies the overview's gems. -->
<div class={tab === 'simulate' ? '' : 'hidden'}>
<div class="mb-4"><Part2Cp {cp} /></div>

<div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
	<div class="grid min-w-0 grid-cols-1 gap-4">
		<Part2Equipment {loadout} bind:build {base} {slots} changed={!same('gear', 'sidereal', 'vambraces')} onreset={() => reset('gear', 'sidereal', 'vambraces')} />

		<Part2Engravings {loadout} bind:build {base} stone={out.stone} changed={!same('stone', 'engravings')} onreset={() => reset('stone', 'engravings')} />
	</div>

	<div class="grid min-w-0 grid-cols-1 gap-4">
		{#if out.scrolls.length || build.bracelet}
			<Part2Scrolls {loadout} bind:build {base} changed={!same('accessories', 'bracelet')} onreset={() => reset('accessories', 'bracelet')} />
		{/if}

		<RosterGems {character} {onreload} bind:best={gems} />
	</div>
</div>
{#if cores.length}
	<div class="mt-4"><SimArkGrid bind:sim={() => gridSim, () => {}} base={{ ...sim, arkGrid: base.arkGrid }} {cores} {loadout} {preview} delta={gridDelta} score={gridScore} /></div>
{/if}
</div>
</div>
