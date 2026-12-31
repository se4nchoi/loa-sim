<!-- A character's gear and what part 2 replaces it with (convert.ts), then that part 2 character to upgrade further. -->
<script lang="ts">
	import { setContext, untrack } from 'svelte';
	import { roleOf as roleTables } from '../upgrade-planner/roles';
	import BottomDrawer from '../upgrade-planner/sim/BottomDrawer.svelte';
	import HScroll from '../upgrade-planner/sim/HScroll.svelte';
	import MobileSummaryBar from '../upgrade-planner/sim/MobileSummaryBar.svelte';
	import SimArkGrid from '../upgrade-planner/sim/SimArkGrid.svelte';
	import type { PreviewEdit } from '../upgrade-planner/sim/ui';
	import { initSimState, itemLevel, simulate, type SimState } from '../upgrade-planner/simulate';
	import { coreStates } from '../upgrade-planner/upgrades';
	import type { Loadout } from '../upgrade-planner/types';
	import { track } from '../stats';
	import { part2Result } from '../part2-stats';
	import { convertLoadout, convertSlots, roleOf } from './convert';
	import { part2Cp } from './cp';
	import EstimateNote from './EstimateNote.svelte';
	import CpSourceButton from './CpSourceButton.svelte';
	import { roleSwitch } from '$lib/character/role-switch.svelte';
	import StickyRole from '$lib/character/StickyRole.svelte';
	import Part2CpDialog from './Part2CpDialog.svelte';
	import Part2Engravings from './Part2Engravings.svelte';
	import Part2Equipment from './Part2Equipment.svelte';
	import Part2Next from './Part2Next.svelte';
	import Part2Raids from './Part2Raids.svelte';
	import Part2Scrolls from './Part2Scrolls.svelte';
	import Part2Sim from './Part2Sim.svelte';
	import Part2Summary from './Part2Summary.svelte';
	import RosterGems from './RosterGems.svelte';
	import { averageItemLevel, grownSlots, initBuild, loadBuild, noGrowth, saveBuild, type Part2Build } from './sim';
	import { onlySection, resetSection, sectionChanged, SECTIONS, settleEngravings, type Part2Delta, type SectionId } from './steps';

	/** Mounted anew for each character. */
	let { view, loadout, character, onreload }: { view: 'conversion' | 'simulate'; loadout: Loadout; character: string; onreload: () => void } = $props();
	const out = $derived(convertLoadout(loadout));
	const base = $derived(initBuild(loadout));
	/** The saved edits, unless they're too damaged to calculate with. */
	function savedBuild(): Part2Build | null {
		const saved = loadBuild(character, base);
		try {
			if (!saved) return null;
			// Newer gear can bring back an engraving that the simulator had moved to another slot.
			settleEngravings(saved);
			part2Cp(loadout, saved, []);
			return saved;
		} catch {
			return null;
		}
	}
	let build = $state<Part2Build>(untrack(() => savedBuild() ?? initBuild(loadout)));
	$effect(() => saveBuild(character, base, build));

	const role = $derived(roleOf(loadout));
	const simulating = $derived(view === 'simulate');
	/** The conversion alone, without what the simulator tab upgrades. */
	const converted = $derived<Part2Build>({ ...build, arkGrid: base.arkGrid, growth: noGrowth() });
	const shown = $derived(simulating ? build : converted);

	const slots = $derived(convertSlots(build));
	const now = $derived(itemLevel(build) ?? loadout.itemLevel);
	const then = $derived(averageItemLevel(simulating ? grownSlots(build) : slots));
	/** Changes count from the loaded character here, and from the conversion in the simulator. */
	const from = $derived(simulating ? averageItemLevel(slots) : out.itemLevel);
	const gain = $derived(then !== null && from !== null ? then - from : 0);

	/** Set by the roster gem card. */
	let gems = $state<number[]>([]);
	const cp = $derived(part2Cp(loadout, shown, gems));
	const cpNow = $derived(loadout.combatPower?.score);
	const cpColor = $derived(role === 'support' ? 'text-green-400' : 'text-red-400');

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
	const previewBuild = (mutate: (b: Part2Build) => void) => { const b = $state.snapshot(build) as Part2Build; mutate(b); return pct(cpOf(b), cpThen); };
	const previewTransfer = (mutate: (b: Part2Build) => void) => { const b = $state.snapshot(converted) as Part2Build; mutate(b); return pct(cpOf(b), cpThen); };
	const cpGain = $derived(cpThen - cpOf(simulating ? converted : base));
	const convertedCp = $derived(cpOf(converted));
	/** Each section's changes on their own. */
	const sections = $derived.by(() => {
		const from = convertedCp;
		return Object.fromEntries(SECTIONS.map(({ id }) => {
			const cp = simulating ? cpOf(onlySection(build, { ...build, arkGrid: base.arkGrid }, id)) : from;
			return [id, { pct: pct(cp, from), cp: cp && from ? cp - from : 0, changed: simulating && sectionChanged(build, base, id) }];
		})) as Record<SectionId, Part2Delta>;
	});
	setContext('loa-sim:role', () => roleTables(loadout));
	setContext('loa-sim:cp', () => cpThen);

	// Undo / redo over what the simulator changes. Quick clicks on a stepper merge into one step.
	const MERGE_MS = 400;
	const edits = () => JSON.stringify({ growth: build.growth, arkGrid: build.arkGrid });
	let past = $state<string[]>([]), future = $state<string[]>([]);
	let last = untrack(edits), lastAt = 0;
	$effect(() => {
		const now = edits();
		untrack(() => {
			if (now === last) return;
			if (Date.now() - lastAt > MERGE_MS) past = [...past.slice(-99), last];
			// Merged clicks that end where they began leave nothing to undo.
			else if (past.at(-1) === now) past = past.slice(0, -1);
			future = [];
			lastAt = Date.now();
			last = now;
			track({ event: 'part2_action', action: 'sim_edit' }, 'part2:sim_edit');
		});
	});
	function restore(json: string) { Object.assign(build, JSON.parse(json)); settleEngravings(build); last = edits(); lastAt = 0; }
	function undo() { const to = past.at(-1); if (to === undefined) return; past = past.slice(0, -1); future = [...future, last]; restore(to); }
	function redo() { const to = future.at(-1); if (to === undefined) return; future = future.slice(0, -1); past = [...past, last]; restore(to); }
	function onkeydown(e: KeyboardEvent) {
		if (!simulating || !(e.ctrlKey || e.metaKey) || (e.target as HTMLElement)?.tagName === 'INPUT') return;
		const key = e.key.toLowerCase();
		if (key === 'z' && !e.shiftKey) (e.preventDefault(), undo());
		else if (key === 'y' || key === 'z') (e.preventDefault(), redo());
	}
	const resetSim = (section?: SectionId) => { for (const { id } of SECTIONS) if (!section || id === section) resetSection(build, base, id); };

	const transferEdits = () => JSON.stringify({ ...build, growth: null, arkGrid: null });
	const loadedTransfer = untrack(transferEdits);
	$effect(() => { if (transferEdits() !== loadedTransfer) track({ event: 'part2_action', action: 'transfer_edit' }, 'part2:transfer_edit'); });
	// The character as loaded, once per page visit.
	$effect(() => untrack(() => {
		if (loadout.forced) return;
		const cp = part2Cp(loadout, base, gems), result = 'cp' in cp ? part2Result(cp.cp, role === 'support' ? 'support' : 'dealer') : undefined;
		if (result) track({ event: 'part2_result', part2: result }, `part2:result:${character}`);
	}));

	let sourcesOpen = $state(false);
	function openSources() { sourcesOpen = true; track({ event: 'part2_action', action: 'cp_sources' }, 'part2:cp_sources'); }
	/** Phones: Next Upgrades sits in a drawer under the CP bar. */
	let drawerOpen = $state(false), drawerTop = $state(0), wide = $state(true);
	/** Where the cards' headers stick: under the site header and the phone bar. */
	let stickyTop = $state(48);
	$effect(() => {
		const mq = matchMedia('(min-width: 1024px)');
		const update = () => (wide = mq.matches);
		update();
		mq.addEventListener('change', update);
		return () => mq.removeEventListener('change', update);
	});
	$effect(() => {
		const bar = simulating && !wide ? document.querySelector<HTMLElement>('[data-cp-bar]') : null;
		stickyTop = 48;
		if (!bar) return;
		const measure = () => { stickyTop = 48 + bar.offsetHeight; drawerTop = bar.getBoundingClientRect().bottom; };
		measure();
		const resized = new ResizeObserver(measure);
		resized.observe(bar);
		return () => resized.disconnect();
	});
	function openDrawer() {
		const bar = document.querySelector<HTMLElement>('[data-cp-bar]');
		// Scrolled up to its pinned place first, so it stays visible above the drawer.
		if (bar) {
			const gap = bar.getBoundingClientRect().top - 48;
			if (gap > 1) window.scrollBy({ top: gap, behavior: 'instant' });
			drawerTop = bar.getBoundingClientRect().bottom;
		}
		drawerOpen = true;
	}

	type Part = keyof Part2Build;
	/** Puts parts of the build back to the loaded character. */
	const reset = (...parts: Part[]) => { const start = initBuild(loadout); for (const p of parts) Object.assign(build, { [p]: start[p] }); settleEngravings(build); };
	const same = (...parts: Part[]) => parts.every((p) => JSON.stringify(build[p]) === JSON.stringify(base[p]));
	const fmt = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
</script>

<svelte:window {onkeydown} />

{#snippet summary()}
	<Part2Summary current={{ itemLevel: now, cp: cpNow ?? null }} converted={{ itemLevel: averageItemLevel(slots), cp: convertedCp }} simulated={{ itemLevel: then, cp: cpThen }}
		{sections} support={role === 'support'} canUndo={past.length > 0} canRedo={future.length > 0} onundo={undo} onredo={redo} onreset={resetSim} onsources={openSources} />
{/snippet}
{#snippet jump(pad: string)}
	{@const icon = 'h-7 w-9 shrink-0 cursor-pointer rounded-xs border border-surface-700 bg-surface-800 text-sm font-semibold text-surface-200 transition hover:bg-surface-700 hover:text-surface-50 disabled:pointer-events-none disabled:opacity-40'}
	<div class="{pad} flex gap-1.5">
		<button type="button" class={icon} disabled={!past.length} onclick={undo} aria-label="Undo">↶</button>
		<button type="button" class={icon} disabled={!future.length} onclick={redo} aria-label="Redo">↷</button>
		<HScroll class="gap-1.5">
		{#each SECTIONS as { id, name } (id)}
			<button type="button" class="h-7 shrink-0 cursor-pointer rounded-xs border border-surface-700 bg-surface-800 px-2.5 text-xs font-semibold whitespace-nowrap text-surface-200 transition hover:bg-surface-700 hover:text-surface-50"
				onclick={() => document.getElementById(`part2-${id.toLowerCase()}`)?.scrollIntoView({ behavior: 'smooth' })}>{name}</button>
		{/each}
		</HScroll>
	</div>
{/snippet}

{#if sourcesOpen && 'cp' in cp}<Part2CpDialog {cp} support={role === 'support'} onclose={() => (sourcesOpen = false)} />{/if}

<EstimateNote />
{#if 'missing' in cp}<p class="mt-3 text-sm text-yellow-400">No CP estimate: {cp.missing}</p>{/if}

<!-- Stays in view while editing; the cards' own sticky headers stop below it. Its page-colored backing hides what scrolls past. -->
<div class={simulating ? '' : '[--sim-sticky-top:6.5rem] max-sm:[--sim-sticky-top:8.5rem]'} style:--sim-sticky-top={simulating ? `${stickyTop}px` : undefined}>
{#if !simulating}
<div class="sticky top-12 z-30 -mx-1 mb-2 bg-neutral-950 px-1 py-2">
	<dl class="grid h-10 grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-3 rounded-xs bg-surface-900 px-4 shadow-sm shadow-neutral-800 max-sm:h-18 {roleSwitch.now ? 'max-sm:grid-cols-[auto_minmax(0,1fr)_auto] max-sm:gap-x-2' : 'max-sm:grid-cols-[auto_minmax(0,1fr)]'} max-sm:px-3 max-sm:py-1.5">
		<dt class="text-sm text-surface-400">{#if roleSwitch.now}<span class="max-sm:hidden">Item level</span><span class="sm:hidden">ilvl</span>{:else}Item level{/if}</dt>
		<dd class="flex items-baseline gap-x-2.5 tabular-nums max-sm:gap-x-2">
			<span class="text-sm text-surface-300" title="Current">{fmt(now)}</span>
			<span aria-hidden="true" class="text-surface-500">→</span>
			<span class="text-xl font-bold max-sm:text-lg" title="Part 2">{then === null ? '–' : fmt(then)}</span>
			{#if Math.abs(gain) > 0.001}<span class="ml-auto text-sm font-semibold {gain > 0 ? 'text-green-400' : 'text-red-400'}" title="From your changes">{gain > 0 ? '+' : ''}{gain.toFixed(2)}</span>{/if}
		</dd>
		<!-- Phones: beside both rows, one role above the other. -->
		{#if roleSwitch.now}<dd class="sm:hidden max-sm:col-start-3 max-sm:row-span-2 max-sm:row-start-1"><StickyRole class="h-14 grid-cols-1! w-10" /></dd>{/if}
		<dt class="text-sm text-surface-400 sm:border-l sm:border-surface-700 sm:pl-4">CP</dt>
		<dd class="flex items-baseline gap-x-2.5 tabular-nums {roleSwitch.now ? 'max-sm:gap-x-1' : 'max-sm:gap-x-2'}">
			<span class="text-sm {cpColor}" title="Current">{cpNow ? fmt(cpNow) : '–'}</span>
			<span aria-hidden="true" class="text-surface-500">→</span>
			{#if 'cp' in cp}
				<span class="text-xl font-bold max-sm:text-lg {cpColor}" title="Part 2">≈{Math.round(cp.cp).toLocaleString('en-US')}</span>
				<CpSourceButton onclick={openSources} />
				<StickyRole class="h-6 max-sm:hidden" />
				{#if Math.abs(cpGain) >= 0.5}<span class="ml-auto text-sm font-semibold {cpGain > 0 ? 'text-green-400' : 'text-red-400'}" title="From your changes">{cpGain > 0 ? '+' : ''}{Math.round(cpGain).toLocaleString('en-US')}</span>{/if}
			{:else}
				<span class="text-xl font-bold max-sm:text-lg" title={cp.missing}>–</span>
				<StickyRole class="h-6 max-sm:hidden" />
			{/if}
		</dd>
	</dl>
</div>

<Part2Raids cp={cpThen} class="mb-4" />
{/if}

{#if simulating}
	<div class="mt-3"></div>
	<MobileSummaryBar estimate current={convertedCp} simulated={cpThen} support={role === 'support'} nav={jump}>{@render summary()}</MobileSummaryBar>
	<div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
		<div class="grid min-w-0 grid-cols-1 gap-4">
			<Part2Raids cp={cpThen} />
			<Part2Sim {loadout} bind:build {base} {gems} {sections} preview={previewBuild} />
			{#if cores.length}
				<section id="part2-arkgrid" aria-label="Ark Grid" class="min-w-0 scroll-mt-(--sim-sticky-top)"><SimArkGrid bind:sim={() => gridSim, () => {}} base={{ ...sim, arkGrid: base.arkGrid }} {cores} {loadout} {preview} delta={sections.arkGrid} score={gridScore} /></section>
			{/if}
		</div>
		<!-- The totals stay in view; the list below them scrolls on short screens. -->
		<div class="flex flex-col gap-4 max-lg:hidden lg:sticky lg:top-16 lg:h-[calc(100vh-5rem)]">
			<div class="shrink-0">{@render summary()}</div>
			{#if wide}<Part2Next class="flex-1" bind:build {gems} {role} preview={previewBuild} cp={cpThen} />{/if}
		</div>
	</div>

	<div class="h-16 lg:hidden" aria-hidden="true"></div>
	{#if !drawerOpen}
		<button type="button" aria-haspopup="dialog" onclick={openDrawer}
			class="fixed inset-x-3 bottom-3 z-30 flex h-12 cursor-pointer items-center justify-between rounded-xs border border-accent-500/50 bg-surface-900/95 px-4 text-sm font-bold text-surface-50 shadow-lg shadow-black/60 backdrop-blur transition hover:bg-surface-800 lg:hidden">
			Next Upgrades
			<svg viewBox="0 0 16 16" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10l4-4 4 4" /></svg>
		</button>
	{/if}
	<BottomDrawer bind:open={drawerOpen} label="Next Upgrades" top={drawerTop}>
		<Part2Next class="flex-1 rounded-none shadow-none" bind:build {gems} {role} preview={previewBuild} cp={cpThen} />
	</BottomDrawer>
{/if}

<!-- Hidden, not removed: the roster gem card supplies the simulator's gems. -->
<div class={simulating ? 'hidden' : ''}>
<div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
	<div class="grid min-w-0 grid-cols-1 gap-4">
		<Part2Equipment {loadout} bind:build {base} {slots} changed={!same('gear', 'sidereal', 'vambraces')} onreset={() => reset('gear', 'sidereal', 'vambraces')} />

		<Part2Engravings {loadout} bind:build {base} stone={out.stone} changed={!same('stone', 'engravings')} onreset={() => reset('stone', 'engravings')} preview={previewTransfer} />
	</div>

	<div class="grid min-w-0 grid-cols-1 gap-4">
		{#if out.scrolls.length || build.bracelet}
			<Part2Scrolls {loadout} bind:build {base} changed={!same('accessories', 'bracelet')} onreset={() => reset('accessories', 'bracelet')} />
		{/if}

		<RosterGems {character} {onreload} bind:best={gems} />
	</div>
</div>
</div>
</div>
