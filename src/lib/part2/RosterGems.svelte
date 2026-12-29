<!-- The tradeable gems a whole roster has after part 2 (roster-gems.ts); the player corrects the counts. -->
<script module lang="ts">
	/** The character just reloaded. Outlives the component: reloading the open character mounts the page anew. */
	let done = $state<string | null>(null);
	let timer: ReturnType<typeof setTimeout> | undefined;
	function markDone(key: string) {
		clearTimeout(timer);
		done = key;
		timer = setTimeout(() => (done = null), 2000);
	}
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import { cachedRoster } from '../bible-oauth';
	import { loadCharacter } from '../load-character';
	import { characterKey, listSavedCharacters } from '../saved-character';
	import { iconUrl, itemLook } from '../upgrade-planner/icons';
	import ItemIcon from '../upgrade-planner/sim/ItemIcon.svelte';
	import { gemItemId } from '../upgrade-planner/simulate';
	import SimCard from '../upgrade-planner/sim/SimCard.svelte';
	import { btn } from '../upgrade-planner/sim/ui';
	import PillStepper from './PillStepper.svelte';
	import { addGems, bestGems, characterGems, loadGemEdits, MAX_CURRENT_GEM, noEdits, saveGemEdits, type RosterGemEdits } from './roster-gems';
	import { gemLook } from './sim';

	let { character, onreload }: { /** Its key, region first. */ character: string; /** This character was loaded again. */ onreload: () => void } = $props();
	const region = $derived(character.split('/')[0]);

	let edits = $state<RosterGemEdits>(untrack(() => loadGemEdits(region)));
	$effect(() => saveGemEdits(region, edits));

	let loads = $state(0);
	let loading = $state<string | null>(null);
	let error = $state<string | null>(null);
	/** The signed-in roster when this character is on it; otherwise the characters loaded by name. */
	const members = $derived.by(() => {
		void loads;
		const saved = new Map(listSavedCharacters().map((c) => [characterKey(c), c]));
		const roster = (cachedRoster()?.roster ?? []).filter((c) => c.region.toLowerCase() === region);
		const onRoster = new Set(roster.map(characterKey));
		const list = onRoster.has(character) ? roster : [...saved.values()].filter((c) => c.region.toLowerCase() === region && !onRoster.has(characterKey(c)));
		// By name: a load moves its character to the front of the saved list, and rows would jump.
		return list.map((c) => {
			const key = characterKey(c);
			const loadout = saved.get(key)?.loadout;
			return { key, name: c.name, region: c.region as string, gems: loadout ? characterGems(loadout) : null };
		}).sort((a, b) => a.name.localeCompare(b.name));
	});
	const loaded = $derived(members.flatMap((m) => (m.gems ? [{ ...m, gems: m.gems }] : [])));
	const missing = $derived(members.filter((m) => !m.gems));
	const seen = $derived(addGems(loaded.filter((m) => !edits.off.includes(m.key)).map((m) => m.gems)));
	/** Never below zero, also when a character whose gems were taken off is left out. */
	const gems = $derived(seen.map((n, i) => Math.max(0, n + edits.adjust[i])));
	const edited = $derived(edits.off.length > 0 || edits.adjust.some(Boolean));
	const LEVELS = Array.from({ length: MAX_CURRENT_GEM }, (_, i) => MAX_CURRENT_GEM - i);
	/** Damage and cooldown gems are counted together: both become the same gem. */
	const currentLook = (lv: number) => itemLook(gemItemId('T4', 'damage', lv));
	const part2 = $derived(bestGems(gems));

	const count = (key: string, on: boolean) => { edits.off = on ? edits.off.filter((k) => k !== key) : [...edits.off, key]; };
	/** One character per click, like every other load. */
	async function load(m: { key: string; name: string; region: string }) {
		if (loading) return;
		loading = m.key;
		error = null;
		try {
			await loadCharacter(m.region, m.name);
			loads++;
			markDone(m.key);
			if (m.key === character) onreload();
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			loading = null;
		}
	}
</script>

<SimCard title="Roster gems" info="Damage and cooldown gems of a level become the same Brilliant gem. T3 gems are counted at the T4 level they become.">
	{#snippet actions()}
		<button type="button" class="{btn} disabled:pointer-events-none disabled:opacity-40" disabled={!edited} onclick={() => (edits = noEdits())}>Reset</button>
	{/snippet}
	<div class="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-[minmax(0,1fr)_1rem_10.5rem] lg:max-xl:grid-cols-1">
		<section aria-label="Current gems" class="min-w-0">
			<h3 class="border-b border-neutral-950 pb-1.5 text-xs font-semibold text-surface-400">Current</h3>
			<p class="mt-2 text-xs text-surface-400">Only tradeable gems seen in a snapshot are loaded. Adjust the counts to what you own.</p>
			<div class="mt-3 grid grid-cols-3 gap-x-1.5 gap-y-3 sm:grid-cols-4">
				{#each LEVELS as lv (lv)}
					{@const look = currentLook(lv)}
					<div class="flex flex-col items-center gap-1.5">
						<div class={gems[lv] ? '' : 'opacity-35'}><ItemIcon src={look.icon} grade={look.grade} size="size-14" badge={lv} title={`Lv. ${lv} gems`} /></div>
						<PillStepper compact class="w-full max-w-24" prefix="×" bind:value={() => gems[lv], (v) => (edits.adjust[lv] = v - seen[lv])} min={0} max={999} changed={edits.adjust[lv] !== 0} label={`Lv. ${lv} gem count`} />
					</div>
				{/each}
			</div>
			<ul class="mt-4 divide-y divide-neutral-950 border-t border-neutral-950">
				{#each loaded as m (m.key)}
					{@const on = !edits.off.includes(m.key)}
					<li class="flex items-center gap-2">
						<label class="flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-2.5 py-1.5 transition hover:bg-surface-800/50" title={on ? 'Leave out' : 'Count'}>
							<input type="checkbox" class="size-4 shrink-0 cursor-pointer accent-accent-500" checked={on} onchange={(e) => count(m.key, e.currentTarget.checked)} />
							<span class="min-w-0 flex-1 truncate text-sm font-semibold {on ? '' : 'text-surface-500'}">{m.name}</span>
							<span class="flex shrink-0 flex-wrap justify-end gap-x-2.5 gap-y-1 {on ? '' : 'opacity-35'}">
								{#each LEVELS.filter((lv) => m.gems[lv]) as lv (lv)}
									<span class="flex items-center gap-1 text-xs font-semibold tabular-nums"><ItemIcon src={currentLook(lv).icon} grade={currentLook(lv).grade} size="size-9" badge={lv} title={`Lv. ${lv} gems`} />×{m.gems[lv]}</span>
								{:else}
									<span class="text-xs text-surface-500">None</span>
								{/each}
							</span>
						</label>
						<button type="button" class="{btn} w-8 px-0! disabled:pointer-events-none disabled:opacity-40" disabled={loading !== null} title="Reload from lostark.bible" aria-label={`Reload ${m.name}`} onclick={() => load(m)}><span class={loading === m.key ? 'animate-spin' : ''}>{done === m.key ? '✓' : '↻'}</span></button>
					</li>
				{/each}
				{#each missing as m (m.key)}
					<li class="flex min-h-12 items-center gap-2.5 py-1.5 pl-6.5">
						<span class="min-w-0 flex-1 truncate text-sm text-surface-400">{m.name}</span>
						<button type="button" class="{btn} w-16 disabled:pointer-events-none disabled:opacity-40" disabled={loading !== null} onclick={() => load(m)}>{loading === m.key ? 'Loading' : 'Load'}</button>
					</li>
				{/each}
			</ul>
			{#if error}<p role="alert" class="mt-2 text-xs text-red-400">{error}</p>{/if}
		</section>
		<span aria-hidden="true" class="pt-24 text-center text-surface-500 max-sm:hidden lg:max-xl:hidden">→</span>
		<section aria-label="Part 2 gems" class="min-w-0">
			<h3 class="border-b border-neutral-950 pb-1.5 text-xs font-semibold text-surface-400">Part 2, whole roster</h3>
			<ul class="mt-3 grid grid-cols-[repeat(auto-fill,minmax(3rem,1fr))] justify-items-center gap-1.5">
				{#each part2.best as lv, i (i)}
					<li><ItemIcon src={lv ? iconUrl(gemLook(lv).icon) : undefined} grade={lv ? gemLook(lv).grade : undefined} size="size-12" badge={lv || undefined} title={lv ? gemLook(lv).name : 'Empty'} /></li>
				{/each}
			</ul>
			<div class="mt-3 flex justify-between gap-2 border-t border-neutral-950 pt-2 text-xs">
				<span class="text-surface-400">Spare</span>
				<span class="text-right font-semibold tabular-nums">{#each LEVELS.filter((lv) => part2.spare[lv]) as lv (lv)}<span class="block">Lv. {lv} ×{part2.spare[lv]}</span>{:else}None{/each}</span>
			</div>
		</section>
	</div>
</SimCard>
