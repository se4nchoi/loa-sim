<!--
	Combat Power simulator: edit honing, accessories, gems, engravings, ark grid, bracelet and karma, and see
	the character's CP update live. Usage on the character page:
		<Simulator loadout={loadout}>{#snippet sidebar()}…extra sidebar cards…{/snippet}</Simulator>
	The sidebar holds the Combat Power card and Next Upgrades (whose Apply buttons edit the simulation).
-->
<script lang="ts">
	import { setContext, untrack, type Snippet, tick } from 'svelte';
	import { className as classNameOf } from './class-names';
	import { applyUpgrade } from './apply-upgrade';
	import { track } from '$lib/stats';
	import type { PlanContext } from '$lib/plan-stats';
	import { insightCohort, cohortSkipReason, unpricedBudgetEdits, type InsightScope } from '$lib/stats-insights';
	import { samplingAttempt, type SkipReason } from '$lib/stats-sampling';
	import { autosaveSimulation, loadAutosave } from './saved-simulations';
	import { roleOf, simulationBaseline } from './roles';
	import { formatCp } from './format';
	import UpgradePlanner from './UpgradePlanner.svelte';
	import { loadStatValues, statValues } from '$lib/logs/stat-values-store.svelte';
	import { withGemGroups } from './dps';
	import SimBudget from './SimBudget.svelte';
	import { budgetChanges, budgetPriceUpgrades } from './sim-budget';
	import { inventoryMaterials } from './honing-cost';
	import { folded, toggleFold } from './sim/folded.svelte';
	import FoldChip from './sim/FoldChip.svelte';
	import BottomDrawer from './sim/BottomDrawer.svelte';
	import HScroll from './sim/HScroll.svelte';
	import { supportCombatPower } from './support';
	import { cpBrackets, cpStanding, followStandingRange, ownRange, type CpDistribution, type CpRole, type IlvlRange } from './cp-distribution';
	import SimAccessories from './sim/SimAccessories.svelte';
	import SimArkGrid from './sim/SimArkGrid.svelte';
	import SimBracelet from './sim/SimBracelet.svelte';
	import SimEngravings from './sim/SimEngravings.svelte';
	import SimGear from './sim/SimGear.svelte';
	import SimGems from './sim/SimGems.svelte';
	import SimKarma from './sim/SimKarma.svelte';
	import SimParadise from './sim/SimParadise.svelte';
	import SimSkins from './sim/SimSkins.svelte';
	import MobileSummaryBar from './sim/MobileSummaryBar.svelte';
	import SimSummary from './sim/SimSummary.svelte';
	import ShareSimulation from './ShareSimulation.svelte';
	import { dpsSelection } from './dps-selection.svelte';
	import CpBreakdownDialog from './sim/CpBreakdownDialog.svelte';
	import { cpBreakdown } from './cp-breakdown';
	import { PartType } from './cp';
	import { SECTIONS, type PreviewEdit, type SectionDelta, type SimSection } from './sim/ui';
	import { arkGridOverWillpower, gemParts, initSimState, itemLevel, mainStatIndex, simulate, type SimState } from './simulate';
	import type { Loadout } from './types';
	import { coreStates, type Upgrade } from './upgrades';

	let {
		dpsMode = false,
		loadout,
		planStats = $bindable(null),
		initialState,
		restoreInitial = false,
		workspaceKey,
  sim = $bindable(untrack(() => initialState ? structuredClone($state.snapshot(initialState)) : initSimState(loadout))),
		sidebar,
		characterName,
		characterKey,
		cpDistribution = null,
		edited = $bindable(false)
	}: {
		dpsMode?: boolean;
		loadout: Loadout;
		planStats?: PlanContext | null;
		initialState?: SimState;
		restoreInitial?: boolean;
		workspaceKey?: string;
		sim?: SimState;
		sidebar?: Snippet;
		characterName?: string;
		/** "na/soulshan": keys what is kept per character (bound honing mats). */
		characterKey?: string;
		cpDistribution?: CpDistribution | null;
		/** Whether the simulation differs from the loadout (read by the page, e.g. before a reload). */
		edited?: boolean;
	} = $props();

	const base = $derived(initSimState(loadout));
	const SECTION_TITLES = ['Equipment', 'Paradise', 'Accessories', 'Bracelet', 'Gems', 'Engravings', 'Karma', 'Skins', 'Ark Grid'];
	const sectionId = (title: string) => `sim-${title.toLowerCase().replaceAll(' ', '-')}`;
	/** The section under the sticky area (site header + phone CP bar): its chip lights up. */
	let activeSection = $state<string | null>(null);
	$effect(() => {
		const bar = document.querySelector<HTMLElement>('[data-cp-bar]');
		const root = document.documentElement;
		// Where sticky things end: card headers stick there, and the scroll spy reads sections against it. DPS mode's bar
		// (data-dps-bar) comes and goes with the scroll, so it's measured on each one.
		const stickyTop = () => 48 + (bar?.offsetHeight ?? 0) + (document.querySelector<HTMLElement>('[data-dps-bar]')?.offsetHeight ?? 0);
		let top = '';
		const sync = () => { const next = `${stickyTop()}px`; if (next !== top) root.style.setProperty('--sim-sticky-top', (top = next)); };
		const spy = () => {
			sync();
			const line = stickyTop() + 12;
			let current: string | null = null;
			for (const title of SECTION_TITLES) {
				const el = document.getElementById(sectionId(title));
				if (el && el.getBoundingClientRect().top <= line) current = sectionId(title);
			}
			if (current !== activeSection) activeSection = current;
		};
		sync();
		spy();
		const resized = new ResizeObserver(() => (sync(), spy()));
		if (bar) resized.observe(bar);
		const changed = bar ? new MutationObserver(() => (sync(), spy())) : null;
		changed?.observe(bar!, { childList: true, subtree: true });
		window.addEventListener('scroll', spy, { passive: true });
		window.addEventListener('resize', spy);
		return () => {
			resized.disconnect();
			changed?.disconnect();
			window.removeEventListener('scroll', spy);
			window.removeEventListener('resize', spy);
			root.style.removeProperty('--sim-sticky-top');
		};
	});
	// Keep the active chip in view inside its sideways row (both rows: phone bar and desktop sidebar).
	$effect(() => {
		if (!activeSection) return;
		for (const chip of document.querySelectorAll<HTMLElement>(`[data-section="${activeSection}"]`)) {
			const row = chip.parentElement;
			if (!row) continue;
			const left = chip.offsetLeft - row.offsetLeft;
			if (left < row.scrollLeft || left + chip.offsetWidth > row.scrollLeft + row.clientWidth)
				row.scrollTo({ left: Math.max(0, left - 16), behavior: 'smooth' });
		}
	});
	/** Desktop width: the sidebar's Next Upgrades exists only then (phones use the drawer), so it isn't computed twice. */
	let wide = $state(true);
	$effect(() => {
		const mq = matchMedia('(min-width: 1024px)');
		const update = () => (wide = mq.matches);
		update();
		mq.addEventListener('change', update);
		window.addEventListener('resize', update);
		return () => (mq.removeEventListener('change', update), window.removeEventListener('resize', update));
	});
	/** Phones: the Next Upgrades drawer (see BottomDrawer). */
	let drawerOpen = $state(false);
	let budgetOpen = $state(false);
	let breakdownOpen = $state(false);
	let budgetPricing = $state<Upgrade | null>(null);
	/** Dock the CP bar at the top first (scroll it up if it's still mid-page), so it shows above the drawer. */
	function openDrawer() {
		const bar = document.querySelector<HTMLElement>('[data-cp-bar]');
		if (bar) {
			const dockAt = parseFloat(getComputedStyle(bar).top) || 0;
			const gap = bar.getBoundingClientRect().top - dockAt;
			if (gap > 1) window.scrollBy({ top: gap, behavior: 'instant' });
		}
		drawerOpen = true;
	}
	/** Where the docked CP bar ends, so the drawer's top meets it; follows the bar as it grows (Show) or shrinks. */
	let drawerTop = $state(0);
	$effect(() => {
		if (!drawerOpen) return;
		const bar = document.querySelector<HTMLElement>('[data-cp-bar]');
		if (!bar) return;
		const measure = () => (drawerTop = bar.getBoundingClientRect().bottom);
		measure();
		// Size changes (fonts, rotation) and content changes (Show / Hide) both move the bar's bottom edge.
		const resized = new ResizeObserver(measure);
		resized.observe(bar);
		const changed = new MutationObserver(measure);
		changed.observe(bar, { childList: true, subtree: true });
		return () => (resized.disconnect(), changed.disconnect());
	});
	let autosaveNote = $state('');
	const EDIT_DELAY_MS = 250;
	let calculated = $state.raw<SimState>(untrack(() => $state.snapshot(sim)));
	let plannerState = $state.raw<SimState>(untrack(() => calculated));
	let scorePending = $state(false);
	let sliderEdit = false;
	setContext('loa-sim:defer-slider-score', () => { sliderEdit = true; });
	// Start over when a different character's loadout comes in.
	$effect.pre(() => {
		const currentLoadout = loadout, key = workspaceKey ?? characterKey ?? '', initial = initialState, fresh = restoreInitial;
		untrack(() => {
			const next = (fresh && initial ? structuredClone($state.snapshot(initial)) : loadAutosave(key, currentLoadout)) ?? (initial ? structuredClone($state.snapshot(initial)) : initSimState(currentLoadout));
			// Skill shares come from the character's imported logs, whichever build (workspace) is open.
			loadStatValues();
			const saved = characterKey ? statValues.byCharacter[characterKey] : undefined;
			if (saved?.skillShares) next.skillShares = withGemGroups(next.gems, saved.skillShares);
			if (saved?.skillCooldownUse) next.skillCooldownUse = withGemGroups(next.gems, saved.skillCooldownUse, 'max');
			sim = next;
			sliderEdit = false;
			scorePending = false;
			calculated = $state.snapshot(sim);
			plannerState = calculated;
		});
	});

	const snapshot = () => $state.snapshot(sim) as SimState;
	$effect(() => {
		const state = snapshot();
		const key = workspaceKey ?? characterKey;
		if (!key) return;
		try { untrack(() => autosaveSimulation(key, loadout, state)); autosaveNote = ''; }
		catch (e) { autosaveNote = e instanceof Error ? e.message : 'Changes could not be saved.'; }
	});
	$effect.pre(() => {
		const next = snapshot();
		const defer = sliderEdit;
		sliderEdit = false;
		const changed = untrack(() => JSON.stringify(next) !== JSON.stringify(calculated));
		scorePending = defer && changed;
		if (!changed) return;
		if (!defer) {
			calculated = next;
			return;
		}
		const timer = setTimeout(() => {
			calculated = next;
			scorePending = false;
		}, EDIT_DELAY_MS);
		return () => clearTimeout(timer);
	});
	// Let CP paint before the planner scores and prices its candidate list.
	$effect(() => {
		const next = calculated;
		if (scorePending || next === untrack(() => plannerState)) return;
		const timer = setTimeout(() => { plannerState = next; }, EDIT_DELAY_MS);
		return () => clearTimeout(timer);
	});
	const baseline = $derived(simulate(loadout, base, base));
	const result = $derived(simulate(loadout, calculated, base));
	// Supports: how each half of the score (Buff Power, Shield & Heal Power) moves.
	const split = $derived.by(() => {
		if (!loadout.battlePoint.isSupport) return null;
		const [a, b] = [supportCombatPower(baseline.parts), supportCombatPower(result.parts)];
		return {
			buff: { value: b.buff, pct: (b.buff / a.buff - 1) * 100 },
			shieldHeal: { value: b.shieldHeal, pct: (b.shieldHeal / a.shieldHeal - 1) * 100 }
		};
	});
	/** DPS mode, a dealer's picked run: its setup, the meter's baseline. Cards tag edits from it the meter won't count. */
	const dpsBase = $derived(dpsMode && characterKey && !loadout.battlePoint.isSupport ? (dpsSelection(characterKey)?.baseline ?? null) : null);
	const startingScore = $derived(simulationBaseline(loadout, baseline.cp));
	const current = $derived(startingScore.cp);
	// A consistent snapshot keeps its in-game score; inconsistent gear uses its calculated baseline.
	const simulated = $derived(current * (result.cp / baseline.cp));
	const plannerCp = $derived(current * (simulate(loadout, plannerState, base).cp / baseline.cp));
	const plannerPending = $derived(scorePending || plannerState !== calculated);
	$effect(() => {
		const c=insightCohort(loadout.classId,characterKey,loadout.itemLevel,loadout.battlePoint.isSupport);
		planStats = { state: calculated, baselineCp: current, targetCp: simulated,
			targetIlvl: itemLevel(calculated), consistent: !startingScore.mismatch && !arkGridOverWillpower(calculated.arkGrid),
			exclusion: startingScore.mismatch ? 'baseline-mismatch' : arkGridOverWillpower(calculated.arkGrid) ? 'over-willpower' : undefined,
			support: loadout.battlePoint.isSupport,base,startIlvl:loadout.itemLevel,contributions:sections,classId:c?.classId,region:c?.region };
	});

	/** Each section's effect on its own: only that section's edits applied to the starting state. */
	const sections = $derived.by(() => {
		const s = calculated;
		const out = {} as Record<SimSection, SectionDelta>;
		for (const [name, keys] of Object.entries(SECTIONS) as [SimSection, readonly (keyof SimState)[]][]) {
			const only = { ...base, ...Object.fromEntries(keys.map((k) => [k, s[k]])) } as SimState;
			const pct = (simulate(loadout, only, base).cp / baseline.cp - 1) * 100;
			out[name] = { pct, cp: (current * pct) / 100 };
		}
		return out;
	});

	/** CP change (percent of the current simulation) if `mutate` were applied on top of it. */
	const preview: PreviewEdit = (mutate) => {
		const s = structuredClone(calculated);
		mutate(s);
		return (simulate(loadout, s, base).cp / result.cp - 1) * 100;
	};

	// Pickers show a preview's raw CP next to its percent.
	setContext('loa-sim:cp', () => simulated);
	// Dealer or support battle point tables, for the cards (which lines / options / effects score).
	setContext('loa-sim:role', () => roleOf(loadout));
	const sampledOpportunities = new WeakMap<Loadout,Set<string>>();
	const skipReason = ():SkipReason|undefined => startingScore.mismatch ? 'baseline-mismatch'
		: arkGridOverWillpower(calculated.arkGrid) ? 'over-willpower'
		: JSON.stringify(calculated)!==JSON.stringify(snapshot()) ? 'unsettled'
		: cohortSkipReason(loadout.classId,characterKey,loadout.itemLevel);
	const cohort = () => skipReason() ? undefined : insightCohort(loadout.classId,characterKey,loadout.itemLevel,loadout.battlePoint.isSupport);
	setContext<InsightScope>('loa-sim:insights',{
		cohort,
		skipReason,
		unpricedBudgetEdits:()=>unpricedBudgetEdits(base,calculated),
		opportunityReady:()=>!edited && !sampledOpportunities.get(loadout)?.has('complete'),
		opportunity:(sample,reason)=>{
			if(edited) return;
			const seen=sampledOpportunities.get(loadout)??new Set<string>();
			const key=sample?.coverage??`skip:${reason??'observation-error'}`;
			if(seen.has(key))return;
			seen.add(key);sampledOpportunities.set(loadout,seen);
			track({event:sample?'opportunity_sampled':'sample_skipped',insight:sample,
				sampling:samplingAttempt('opportunity',sample?undefined:reason??'observation-error')});
		},
		emit:track
	});

	// Follow the settled equipment's bracket so standing and CP update together.
	const own = $derived(ownRange(itemLevel(calculated) ?? loadout.itemLevel));
	let range = $state<IlvlRange>(null);
	let rangeLoadout: Loadout | undefined;
	let previousOwn: IlvlRange = null;
	$effect.pre(() => {
		const next = own, currentLoadout = loadout;
		untrack(() => {
			range = currentLoadout !== rangeLoadout ? (next ? { ...next } : null) : followStandingRange(range, previousOwn, next);
			previousOwn = next ? { ...next } : null;
			rangeLoadout = currentLoadout;
		});
	});
	// Dealers and supports are ranked separately; the score's id says which one this is.
	const role = $derived<CpRole>(loadout.combatPower?.id === 2 || (!loadout.combatPower && loadout.battlePoint.isSupport) ? 2 : 1);
	const brackets = $derived(cpDistribution ? cpBrackets(cpDistribution, role) : []);
	const standing = $derived(cpDistribution ? cpStanding(cpDistribution, range, role) : null);
	const className = $derived(classNameOf(loadout.classId));

	const gems = $derived(gemParts(loadout));
	const cores = $derived(coreStates(loadout));
	const itemIds = $derived(Object.fromEntries((loadout.items ?? []).map((i) => [i.slot, i.id])));
	const mainStatName = $derived(({ 3: 'Strength', 4: 'Dexterity', 5: 'Intelligence' } as Record<number, string>)[mainStatIndex(loadout)]);

	/** Next Upgrades → Apply: make the suggested edit in the simulator. */
	function applySuggestion(u: Upgrade) {
		const s = snapshot();
		if (!applyUpgrade(loadout, s, base, u)) return false;
		const changed = JSON.stringify(s) !== JSON.stringify(snapshot());
		sim = s;
		return changed;
	}
	function openBudget() {
		if (!budgetOpen) track({ event: 'budget_opened' });
		budgetOpen = true;
	}

	function reset() {
		sim = initSimState(loadout);
	}

	// Undo / redo: snapshots of the edit state. Changes within HISTORY_MERGE_MS (a slider drag, quick clicks)
	// merge into one step.
	const HISTORY_MERGE_MS = 400;
	let past = $state<string[]>([]);
	let future = $state<string[]>([]);
	let last = untrack(() => JSON.stringify($state.snapshot(sim)));
	let lastAt = 0;
	let restoring = false;
	const startJson = $derived(JSON.stringify(initSimState(loadout)));
	$effect(() => {
		const now = JSON.stringify($state.snapshot(sim));
		edited = now !== startJson;
		untrack(() => {
			if (now === last) return;
			if (restoring) restoring = false;
			else {
				if (Date.now() - lastAt > HISTORY_MERGE_MS) past = [...past.slice(-99), last];
				future = [];
				lastAt = Date.now();
			}
			last = now;
		});
	});
	$effect.pre(() => {
		void loadout;
		untrack(() => {
			past = [];
			future = [];
			last = JSON.stringify($state.snapshot(sim));
		});
	});
	function restore(json: string) {
		restoring = true;
		sim = JSON.parse(json);
	}
	function undo() {
		const prev = past.at(-1);
		if (prev === undefined) return;
		past = past.slice(0, -1);
		future = [...future, last];
		restore(prev);
	}
	function redo() {
		const next = future.at(-1);
		if (next === undefined) return;
		future = future.slice(0, -1);
		past = [...past, last];
		restore(next);
	}
	function onkeydown(e: KeyboardEvent) {
		if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement)?.tagName === 'INPUT') return;
		if (e.key.toLowerCase() === 'z' && !e.shiftKey) (e.preventDefault(), undo());
		else if (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey)) (e.preventDefault(), redo());
	}
</script>

<svelte:window {onkeydown} />

{#snippet jumpChips(pad: string)}
	<!-- One row, scrolled sideways (no scrollbar; the mouse wheel scrolls it too), like the character chips. The padding
	     sits outside the scroller, so chips are clipped short of the edges instead of running into them. -->
	<div class={pad}>
	<HScroll class="gap-1.5">
		{#each SECTION_TITLES.filter((t) => t !== 'Paradise' || base.paradise) as title}
			<a
				href={`#${sectionId(title)}`}
				onclick={async (e) => {
					// Smooth scroll in place: no instant jump (it read as a flash) and no history entry per tap.
					const target = document.getElementById(sectionId(title));
					if (!target) return;
					e.preventDefault();
					if (drawerOpen) {
						drawerOpen = false; // a section tap from the drawer closes it, then goes there
						await tick();
					}
					target.scrollIntoView({ behavior: 'smooth', block: 'start' });
				}}
				data-section={sectionId(title)}
				aria-current={activeSection === sectionId(title) ? 'location' : undefined}
				class="shrink-0 rounded-xs border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors {activeSection === sectionId(title)
					? 'border-accent-500 bg-accent-700/40 text-surface-50'
					: 'border-surface-700 bg-surface-800 text-surface-200 hover:bg-surface-700 hover:text-surface-50'}">{title}</a
			>
		{/each}
	</HScroll>
	</div>
{/snippet}

{#snippet summary()}
	<SimSummary
		{current}
		{simulated}
		ilvlBefore={itemLevel(base)}
		ilvlAfter={itemLevel(sim)}
		{split}
		{sections}
		{standing}
		{brackets}
		ownRange={own}
		bind:range
		{className}
		onreset={reset}
		onundo={undo}
		onredo={redo}
		canUndo={past.length > 0}
		canRedo={future.length > 0}
		onbudget={openBudget}
		onbreakdown={() => breakdownOpen = true}
	>
		{#snippet share()}
			{#if characterKey}<ShareSimulation {characterKey} {loadout} state={sim} dps={dpsMode ? dpsSelection(characterKey)?.share : undefined} />{/if}
		{/snippet}
	</SimSummary>
{/snippet}

{#if autosaveNote}<p class="mb-3 text-sm text-amber-300" role="status">{autosaveNote}</p>{/if}

<!-- Phones/tablets: pinned under the header while scrolling, expandable. -->
<!-- lostark.bible's CP can be its highest-CP setup (e.g. another spec's Ark Grid cores), not this loadout: a note on
     where the two numbers come from, not a warning. -->
{#if startingScore.mismatch}
	<p class="mb-3 text-xs text-surface-400" role="status" title="lostark.bible shows the highest CP it has recorded for the character, which can be another setup (another spec's Ark Grid cores, for one). The simulator starts from this loadout's own CP.">
		This loadout: <span class="text-surface-200 tabular-nums">{formatCp(baseline.cp)} CP</span> · lostark.bible's highest: <span class="tabular-nums">{formatCp(startingScore.reported!)} CP</span>
	</p>
{/if}
<MobileSummaryBar {current} {simulated} support={loadout.battlePoint.isSupport} nav={jumpChips} onbudget={openBudget}>{@render summary()}</MobileSummaryBar>
<div class="grid grid-cols-[1fr_320px] items-start gap-2 max-lg:grid-cols-1">
	<!-- Two columns on wide screens; a single column only when the screen is narrow. -->
	<div class="flex min-w-0 flex-col gap-2">
		<div class="grid grid-cols-2 items-start gap-2 max-xl:grid-cols-1">
			<div class="flex min-w-0 flex-col gap-2">
				<section id="sim-equipment" aria-label="Equipment" class="scroll-mt-28 max-lg:scroll-mt-32"><SimGear bind:sim {base} {itemIds} classId={loadout.classId} delta={sections.gear} /></section>
				{#if base.paradise}<section id="sim-paradise" aria-label="Paradise" class="scroll-mt-28 max-lg:scroll-mt-32"><SimParadise bind:sim {base} {preview} {dpsBase} delta={sections.paradise} /></section>{/if}
				<section id="sim-accessories" aria-label="Accessories" class="scroll-mt-28 max-lg:scroll-mt-32"><SimAccessories bind:sim {base} {itemIds} {mainStatName} {preview} delta={sections.accessories} /></section>
				<section id="sim-bracelet" aria-label="Bracelet" class="scroll-mt-28 max-lg:scroll-mt-32"><SimBracelet bind:sim {base} {loadout} itemId={itemIds.bracelet} {mainStatName} {preview} {dpsBase} delta={sections.bracelet} /></section>
			</div>
			<div class="flex min-w-0 flex-col gap-2">
				<section id="sim-gems" aria-label="Gems" class="scroll-mt-28 max-lg:scroll-mt-32"><SimGems bind:sim {base} {gems} delta={sections.gems} /></section>
				<section id="sim-engravings" aria-label="Engravings" class="scroll-mt-28 max-lg:scroll-mt-32"><SimEngravings bind:sim {base} {preview} delta={sections.engravings} /></section>
				<section id="sim-karma" aria-label="Karma" class="scroll-mt-28 max-lg:scroll-mt-32"><SimKarma bind:sim {base} {dpsBase} delta={sections.karma} /></section>
				<section id="sim-skins" aria-label="Skins" class="scroll-mt-28 max-lg:scroll-mt-32"><SimSkins bind:sim {base} {itemIds} {mainStatName} delta={sections.skins} /></section>
			</div>
		</div>
		<section id="sim-ark-grid" aria-label="Ark Grid" class="scroll-mt-28 max-lg:scroll-mt-32"><SimArkGrid bind:sim {base} {cores} {loadout} {preview} delta={sections.arkGrid} /></section>
	</div>
	<!-- Keep CP visible while the lower sidebar can scroll on shorter screens. -->
	<div class="flex flex-col gap-2 lg:sticky lg:top-[calc(var(--sim-sticky-top,48px)+1rem)] lg:max-h-[calc(100vh-var(--sim-sticky-top,48px)-2rem)] lg:self-start lg:transition-[top]">
		<div class="shrink-0 max-lg:hidden">{@render summary()}</div>
		<div class="flex min-h-0 flex-1 flex-col gap-2 lg:overflow-y-auto">
		<!-- Same card shape as Next Upgrades: a fixed header strip, the links fold away beneath it. -->
		<nav aria-label="Simulator cards" class="flex shrink-0 flex-col max-lg:hidden divide-y divide-neutral-950 rounded-xs bg-surface-900 shadow-sm shadow-neutral-800">
			<button
				type="button"
				class="group flex flex-row items-center gap-2 p-2 text-left text-xs text-surface-400 hover:text-surface-100"
				aria-expanded={!folded.nav}
				onclick={() => toggleFold('nav')}
			>
				Jump to<span class="ml-auto"><FoldChip open={!folded.nav} /></span>
			</button>
			<div hidden={folded.nav}>{@render jumpChips("p-2")}</div>
		</nav>
		{#if wide}<UpgradePlanner {dpsMode} class="lg:min-h-56 lg:flex-1" {loadout} {characterKey} {characterName} simState={plannerState} simBase={base} currentCp={plannerCp} pending={plannerPending} onapply={applySuggestion} pricingRequest={budgetPricing} onpricingclose={() => budgetPricing = null} />{/if}
		{@render sidebar?.()}
		</div>
	</div>
</div>

<!-- Phones: Next Upgrades lives in a bottom drawer, opened from a pinned button (the page would otherwise put it
     below every card). The CP bar on top stays visible above the drawer's backdrop. -->
<div class="h-16 lg:hidden" aria-hidden="true"></div>
{#if !drawerOpen}
	<button
		type="button"
		class="fixed inset-x-3 bottom-3 z-30 flex h-12 flex-row items-center justify-between rounded-xs border border-accent-500/50 bg-surface-900/95 px-4 text-sm font-bold text-surface-50 shadow-lg shadow-black/60 backdrop-blur lg:hidden"
		aria-haspopup="dialog"
		onclick={openDrawer}
	>
		Next Upgrades
		<svg viewBox="0 0 16 16" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10l4-4 4 4" /></svg>
	</button>
{/if}
<BottomDrawer bind:open={drawerOpen} label="Next Upgrades" top={drawerTop}>
	<UpgradePlanner {dpsMode} scroll class="min-h-0 flex-1 rounded-none shadow-none" limit={1000} {loadout} {characterKey} {characterName} simState={plannerState} simBase={base} currentCp={plannerCp} pending={plannerPending} onapply={applySuggestion} />
</BottomDrawer>

{#if budgetOpen}
	{#if !wide}<UpgradePlanner {dpsMode} class="hidden" {loadout} {characterKey} {characterName} simState={plannerState} simBase={base} currentCp={plannerCp} pending={plannerPending} onapply={applySuggestion} pricingRequest={budgetPricing} onpricingclose={() => budgetPricing = null} />{/if}
	<SimBudget isSupport={loadout.battlePoint.isSupport} changes={budgetChanges(loadout, base, calculated)} inventoryIds={inventoryMaterials(sim.gear, !!sim.bracer)} priceUpgrades={budgetPriceUpgrades(loadout, base, calculated)} onprice={(u) => budgetPricing = u} {current} {simulated} {characterKey} {characterName} onclose={() => { budgetOpen = false; budgetPricing = null; }} />
{/if}

{#if breakdownOpen}
	<CpBreakdownDialog
		breakdown={cpBreakdown(result.parts, loadout.battlePoint.isSupport, simulated, baseline.parts)}
		{current}
		mainStat={result.mainStat}
		{mainStatName}
		weaponPower={result.weaponPower}
		attackPct={Number(result.parts.find((p) => p.type === PartType.BaseAttack)?.attackPowerMultiplier) || 0}
		support={loadout.battlePoint.isSupport}
		onclose={() => breakdownOpen = false}
	/>
{/if}
