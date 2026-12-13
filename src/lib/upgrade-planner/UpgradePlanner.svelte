<!--
	"Next Upgrades" sidebar card: the best one-step upgrades for the loadout. With `onapply` (the simulator passes
	it), each row gets an Apply button that makes the edit in the simulator.
		<UpgradePlanner loadout={loadout} onapply={(u) => …} />
-->
<script lang="ts">
	import { formatCp, formatPct } from './format';
	import { useDrawerDrag } from './sim/BottomDrawer.svelte';
	import GoldCost from './GoldCost.svelte';
	import MaterialPrices from './MaterialPrices.svelte';
	import { autoHoningCosts, inventoryMaterials, materialsFor } from './honing-cost';
	import { autoLoadMarketPrices } from './market-auto';
	import { bookCost, bookPricesFor, materialPricesFor, costsForCharacter, byGold, formatGold, gold, goldPerPct, loadGold, manualGoldCost, missingPriceCount, setRankMode, supportsGoldCost } from './gold-costs.svelte';
	import Segmented from './sim/Segmented.svelte';
	import { getContext, onMount } from 'svelte';
	import { completeUpgradeCost, decisionSample, opportunitySample, insightObservation, observe, type InsightScope } from '$lib/stats-insights';
	import { efficiencyBucket } from '$lib/fun-stats';
	import { track } from '$lib/stats';
	import { liveUpgrades } from './live-upgrades';
	import { rollsFor, setAccRolls } from './acc-rolls.svelte';
	import { arkGridOverWillpower, initSimState, type SimState } from './simulate';
	import { roleOf } from './roles';
	import type { Loadout } from './types';
	import UpgradeDialog from './UpgradeDialog.svelte';
	import UpgradeTitle from './UpgradeTitle.svelte';
	import { btn } from './sim/ui';
	import { CATEGORY_LABELS, topDistinct, type Upgrade } from './upgrades';

	let {
		loadout,
		limit = 5,
		onapply,
		simState,
		simBase,
		currentCp,
		pending = false,
		characterKey = '',
		characterName,
		class: cls = '',
		scroll = false,
		pricingRequest = null,
		onpricingclose
	}: { pricingRequest?: Upgrade | null; onpricingclose?: () => void; /** Scroll the list inside the card at every width (the phone drawer); otherwise only on desktop. */ scroll?: boolean; class?: string; characterKey?: string; characterName?: string; loadout: Loadout; limit?: number; simState?: SimState; simBase?: SimState; currentCp?: number; pending?: boolean; /** Returns false when it couldn't be applied. */ onapply?: (u: Upgrade) => boolean } = $props();

	/** Brief feedback on the row just applied. */
	let flash = $state<{ key: string; ok: boolean } | null>(null);
	let flashTimer: ReturnType<typeof setTimeout>;
	const insights=getContext<InsightScope|undefined>('loa-sim:insights');
	let root=$state<HTMLDivElement>();
	let visible=$state(false);
	onMount(()=>{
		if(typeof IntersectionObserver==='undefined')return;
		const observer=new IntersectionObserver(entries=>visible=entries.some(entry=>entry.isIntersecting),{threshold:0.1});
		if(root)observer.observe(root);
		return()=>observer.disconnect();
	});
	function apply(u: Upgrade) {
		if (pending) return;
		// Capture ranking before Apply changes the state; one receipt includes action and sampling outcome.
		const observation=insightObservation('decision',()=>{const cohort=insights?.cohort();return cohort?decisionSample(cohort,u,gold.mode,upgrades,costs,auto,materialPrices):undefined;},
			()=>insights?.skipReason()??(insights?'no-positive-gain':'no-context'));
		const efficiency=observe(()=>efficiencyBucket(completeUpgradeCost(u,costs,auto,materialPrices),u.gainPct));
		const ok = onapply?.(u) ?? false;
		if(ok)observe(()=>track({event:'upgrade_applied',category:u.category,...observation,...(efficiency?{efficiency}:{})}));
		flash = { key: u.key, ok };
		clearTimeout(flashTimer);
		flashTimer = setTimeout(() => (flash = null), 1200);
	}

	// The simulator supplies a deferred state and its matching CP.
	const simNow = $derived(simState ? $state.snapshot(simState) : initSimState(loadout));
	const upgrades = $derived.by(() => {
		const list = liveUpgrades(loadout, simNow, simBase ?? initSimState(loadout), rollsFor(characterKey));
		// A planned accessory may already be equipped in the edited state; keep its shared price editable.
		if (pricingRequest && !list.some((u) => u.key === pricingRequest.key)) list.push({ ...pricingRequest, gainPct: 0 });
		return list;
	});
	const goldUpgrades = $derived(upgrades.filter(supportsGoldCost));
	const characterCosts = $derived(costsForCharacter(characterKey));
	const materialPrices = $derived(materialPricesFor(characterKey));
	const bookPrices = $derived(bookPricesFor(characterKey));
	/** This character's bound honing mats. */
	const bound = $derived(gold.bound[characterKey] ?? {});
	// Equipment honing always uses material prices, ignoring previously entered totals.
	const auto = $derived(gold.mode === 'gold' ? autoHoningCosts(upgrades.map((u) => u.key), simNow.gear, materialPrices, bound, simNow.karma) : {});
	const costs = $derived({
		...Object.fromEntries(upgrades.flatMap((u) => (u.knownCost === undefined ? [] : [[u.key, u.knownCost]]))),
		...Object.fromEntries(Object.entries(auto).map(([k, c]) => [k, c.expected])),
		...Object.fromEntries(upgrades.flatMap((u) => {
			const cost = manualGoldCost(u, characterCosts);
			return cost === undefined ? [] : [[u.key, cost]];
		})),
		// Book rows: price per book × books, over any total typed on the row before book prices existed.
		...Object.fromEntries(upgrades.flatMap((u) => (bookCost(u, bookPrices) === undefined ? [] : [[u.key, bookCost(u, bookPrices)!]])))
	});
	const materials = $derived(materialsFor(upgrades.map((u) => u.key), simNow.gear));
	/** Nothing priced yet: every material counts as 0 (bound). */
	/** No character-bound mats entered for this character: honing is priced as if every mat were bought. */
	const noBound = $derived(materials.every((id) => !bound[id]));
	const unsetPrices = $derived(materials.every((id) => materialPrices[id] === undefined && bound[id] === undefined));
	/** Materials the listed honing steps use that have no price and no bound stock: they count as 0 gold. */
	const unpricedMaterials = $derived(materials.filter((id) => materialPrices[id] === undefined && bound[id] === undefined).length);
	let pricesOpen = $state(false);
	const cp = $derived(currentCp ?? loadout.combatPower?.score ?? roleOf(loadout).score(loadout.battlePoint.parts));
	let dialogOpen = $state(false);
	const drawerDrag = useDrawerDrag();
	/** Upgrade to scroll to when All Upgrades opens from a row click. */
	let focusKey = $state<string | null>(null);
	$effect(() => {
		if (!pricingRequest) return;
		setRankMode('gold');
		focusKey = pricingRequest.key;
		dialogOpen = true;
	});

	onMount(loadGold);
	// Gold mode without material prices ranks honing as nearly free; fetch market prices once it needs them.
	$effect(() => {
		if (gold.loaded && gold.mode === 'gold') void autoLoadMarketPrices(characterKey);
	});
	/** Most CP first, or (with gold costs entered) least gold per 1% CP first. */
	// In gold mode, unpriced rows (biggest gain first) fill the card so costs can be added right here.
	const priced = $derived(gold.mode === 'gold' ? topDistinct(byGold(upgrades, costs), limit) : []);
	const shown = $derived(
		gold.mode === 'gold'
			? [...priced, ...topDistinct(upgrades.filter((u) => !supportsGoldCost(u) || costs[u.key] === undefined), limit - priced.length)]
			: topDistinct(upgrades, limit)
	);
	const unpriced = $derived(missingPriceCount(goldUpgrades, costs));
	$effect(()=>{
		observe(()=>{
			if(pending || !visible || gold.mode!=='gold' || !insights?.opportunityReady())return;
			const observation=insightObservation('opportunity',()=>{const cohort=insights.cohort();return cohort?opportunitySample(cohort,upgrades,costs,auto,materialPrices):undefined;},
				()=>insights.skipReason()??(upgrades.some(u=>Number.isFinite(u.gainPct)&&u.gainPct>0)?'no-priced-candidate':'no-positive-gain'));
			insights.opportunity(observation.insight,observation.sampling.reason);
		});
	});
</script>

<div bind:this={root} aria-busy={pending} class="flex min-h-0 flex-col rounded-xs bg-surface-900 shadow-sm shadow-neutral-800 {cls}">
	<!-- In the phone drawer this row is also a drag-to-close zone (its toggle buttons still tap). -->
	<div class="sim-modal-header flex shrink-0 flex-row items-center gap-2 bg-surface-900 px-3 py-2 font-semibold" use:drawerDrag>
		<div class="flex flex-row items-start">Next Upgrades</div>
		<div class="ml-auto">
			<Segmented
				value={gold.mode}
				options={[
					{ value: 'cp', label: 'Most CP', title: 'Biggest Combat Power gain first' },
					{ value: 'gold', label: 'Per gold', title: 'Least gold per 1% Combat Power first (enter gold costs on the rows)' }
				]}
				onselect={setRankMode}
				label="Rank upgrades by"
				size="h-6 px-2 text-xs"
			/>
		</div>
	</div>
	{#if arkGridOverWillpower(simNow.arkGrid)}
		<p class="shrink-0 border-b border-neutral-950 px-2.5 py-1.5 text-xs text-amber-300" title="An astrogem doesn't fit its core's Willpower, so Ark Grid steps can't be worked out from here">
			Ark Grid upgrades are left out: a core needs more Willpower than it has.
		</p>
	{/if}
	{#if upgrades.length === 0}
		<p class="p-2 text-sm text-surface-300">No one-step upgrades found for this loadout.</p>
	{:else}
		<!-- Kept above the list so they stay in reach when the list scrolls; they split the card's width. -->
		<div class="grid shrink-0 gap-1.5 px-2 py-1.5 {gold.mode === 'gold' && materials.length ? 'grid-cols-2' : 'grid-cols-1'}">
			{#if gold.mode === 'gold' && materials.length}
				<button
					type="button"
					class="flex h-7 min-w-0 items-center justify-center gap-1 truncate rounded-xs border px-2 text-xs font-semibold transition {unpricedMaterials
						? 'border-dashed border-amber-400/60 text-amber-300 hover:bg-amber-500/10'
						: 'border-surface-700 bg-surface-800 text-surface-100 hover:border-surface-500 hover:bg-surface-700'}"
					aria-haspopup="dialog"
					onclick={() => (pricesOpen = true)}
					title={unpricedMaterials && !unsetPrices
						? `${unpricedMaterials} material${unpricedMaterials === 1 ? ' has' : 's have'} no price and count${unpricedMaterials === 1 ? 's' : ''} as 0 gold in honing costs`
						: noBound
							? `No character-bound mats set for ${characterName ?? 'this character'}: honing costs assume every mat is bought`
							: 'Honing material prices (character-bound and market)'}
				>
					{#if noBound}
						<!-- Red badge: honing costs are inflated until this character's bound mats are entered. -->
						<span class="flex size-4 shrink-0 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white" aria-hidden="true">!</span>
					{/if}
					{#if unpricedMaterials && !unsetPrices}
						<!-- Short enough for half the card's width, like "N missing prices" beside it. -->
						{unpricedMaterials} unpriced material{unpricedMaterials === 1 ? '' : 's'}
					{:else}
						Material prices<span class="font-normal opacity-70">{unsetPrices ? '· all 0' : ''}</span>
					{/if}
				</button>
			{/if}
			<button
				type="button"
				class="flex h-7 min-w-0 items-center justify-center gap-1 truncate rounded-xs border border-surface-700 bg-surface-800 px-2 text-xs font-semibold text-surface-100 transition hover:border-surface-500 hover:bg-surface-700"
				aria-haspopup="dialog"
				onclick={() => (dialogOpen = true)}
				title={gold.mode === 'gold' && unpriced ? `All Upgrades (${upgrades.length}): ${unpriced} have no gold cost yet` : undefined}
			>
				{#if gold.mode === 'gold' && unpriced}<span class="text-amber-300">{unpriced} missing price{unpriced > 1 ? 's' : ''}</span>{:else}All Upgrades ({upgrades.length}){/if}
			</button>
		</div>
		<div class="grid gap-x-2 p-1 {scroll ? 'min-h-0 overflow-y-auto overscroll-contain' : 'lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain'} {onapply ? 'grid-cols-[1fr_max-content_max-content]' : 'grid-cols-[1fr_max-content]'}">
			{#each shown as u, i (u.key)}
				{@const honing = gold.mode === 'gold' && auto[u.key] && manualGoldCost(u, characterCosts) === undefined ? auto[u.key] : null}
				{#if gold.mode === 'gold' && i === priced.length}
					{#if priced.length}
						<p class="col-span-full mt-1 border-t border-neutral-950 px-1.5 pt-2 pb-0.5 text-[11px] font-semibold tracking-wide text-surface-500 uppercase">Other CP upgrades</p>
					{:else}
						<p class="col-span-full px-1.5 py-1.5 text-xs text-surface-400">
							Enter upgrade costs to rank by gold per 1% CP. Ark Grid suggestions are ranked by CP only.
						</p>
					{/if}
				{/if}
				<!-- A click on the row (not its Apply / gold controls) opens All Upgrades at this upgrade; keyboard users have the
				     All Upgrades button above. -->
				<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
				<div
					class="col-span-full grid cursor-pointer grid-cols-subgrid items-center rounded-xs px-1.5 transition duration-75 hover:bg-black/20 {gold.mode === 'gold' ? 'py-1.5' : 'py-1'}"
					title={u.detail}
					onclick={(e) => {
						if ((e.target as HTMLElement).closest('button, input, a')) return;
						focusKey = u.key;
						dialogOpen = true;
					}}
				>
					<div class="flex min-w-0 flex-col">
						<!-- Rows without a subject (karma, gems, engravings) show their category in the same spot, above the title. -->
						<UpgradeTitle compact u={u.subject ? u : { ...u, subject: CATEGORY_LABELS[u.category] }} />
						{#if gold.mode === 'gold' && supportsGoldCost(u)}<GoldCost {characterKey} {u} auto={auto[u.key]} showPer={false} />{/if}
					</div>
					<!-- On calculated honing rows the gold per 1% lines sit level with the avg / pity boxes. -->
					<span class="text-right whitespace-nowrap text-green-400 tabular-nums {honing ? 'self-end' : ''}">
						{u.approximate ? '≈' : ''}{formatPct(u.gainPct)}<span class="text-xs">%</span>
						{#if u.count > 1}<span class="block text-[11px] text-surface-400">each</span>{/if}
						<span class="block text-[10px] text-surface-100">{formatCp(cp * (1 + u.gainPct / 100))} <span class={roleOf(loadout).support ? 'text-green-400' : 'text-red-400'}>({formatPct(cp * u.gainPct / 100)})</span></span>
						{#if honing}
							<span class="mt-0.5 flex h-6 items-center justify-end text-[11px] text-amber-300/90" title="Gold per 1% Combat Power, from the average honing cost"
								>{formatGold(honing.expected / u.gainPct)} / 1%</span
							>
							<span class="mt-0.5 flex h-6 items-center justify-end text-[11px] text-orange-300" title="Gold per 1% Combat Power at pity"
								>{formatGold(honing.worst / u.gainPct)} / 1%</span
							>
						{:else if gold.mode === 'gold' && goldPerPct(u, costs)}
							<span class="block text-[11px] text-amber-300/90" title="Gold per 1% Combat Power">{formatGold(goldPerPct(u, costs)!)} / 1%</span>
						{/if}
					</span>
					{#if onapply}
						<button type="button" class="{btn} w-14 px-1.5 disabled:cursor-not-allowed disabled:opacity-40" disabled={pending} onclick={() => apply(u)} title="Make this change in the simulator">
							{flash?.key === u.key ? (flash.ok ? '✓' : 'Done') : 'Apply'}
						</button>
					{/if}
				</div>
			{/each}
		</div>
	{/if}
</div>

{#if pricesOpen}
	<MaterialPrices ids={inventoryMaterials(simNow.gear, !!simNow.bracer)} {characterKey} {characterName} onclose={() => (pricesOpen = false)} />
{/if}

{#if dialogOpen}
	<UpgradeDialog {characterKey} {upgrades} {cp} upgradesPending={pending} isSupport={roleOf(loadout).support} skins={simNow.skins} accRolls={rollsFor(characterKey)} onaccrolls={(r) => setAccRolls(characterKey, r)} {auto} {costs} mode={gold.mode} onapply={onapply ? apply : undefined} {flash} {focusKey} onclose={() => { dialogOpen = false; focusKey = null; if (pricingRequest) onpricingclose?.(); }} />
{/if}
