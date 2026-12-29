<!-- The tradeable gems a whole roster has after part 2 (roster-gems.ts); the player corrects the counts. -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { cachedRoster } from '../bible-oauth';
	import { loadCharacter } from '../load-character';
	import { characterKey, listSavedCharacters } from '../saved-character';
	import { iconUrl } from '../upgrade-planner/icons';
	import ItemIcon from '../upgrade-planner/sim/ItemIcon.svelte';
	import SimCard from '../upgrade-planner/sim/SimCard.svelte';
	import { btn } from '../upgrade-planner/sim/ui';
	import PillStepper from './PillStepper.svelte';
	import { addGems, bestGems, characterGems, countGems, loadGemEdits, noEdits, saveGemEdits, type RosterGemEdits } from './roster-gems';
	import { gemLook, MAX_GEM } from './sim';

	let { character, onequip }: { /** Its key, region first. */ character: string; onequip: (levels: number[]) => void } = $props();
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
		return list.map((c) => {
			const key = characterKey(c);
			const loadout = saved.get(key)?.loadout;
			return { key, name: c.name, region: c.region as string, gems: loadout ? characterGems(loadout) : null };
		});
	});
	const loaded = $derived(members.flatMap((m) => (m.gems ? [{ ...m, gems: m.gems }] : [])));
	const missing = $derived(members.filter((m) => !m.gems));
	const seen = $derived(addGems(loaded.filter((m) => !edits.off.includes(m.key)).map((m) => m.gems)));
	/** Never below zero, also when a character whose gems were taken off is left out. */
	const gems = $derived(seen.map((n, i) => Math.max(0, n + edits.adjust[i])));
	const edited = $derived(edits.off.length > 0 || edits.adjust.some(Boolean));
	const LEVELS = Array.from({ length: MAX_GEM }, (_, i) => MAX_GEM - i);

	const count = (key: string, on: boolean) => { edits.off = on ? edits.off.filter((k) => k !== key) : [...edits.off, key]; };
	/** One character per click, like every other load. */
	async function load(m: { key: string; name: string; region: string }) {
		if (loading) return;
		loading = m.key;
		error = null;
		try {
			await loadCharacter(m.region, m.name);
			loads++;
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			loading = null;
		}
	}
</script>

<SimCard title="Roster gems">
	{#snippet actions()}
		<button type="button" class={btn} title="Puts the 11 highest into Gems" onclick={() => onequip(bestGems(gems))}>Equip best 11</button>
		<button type="button" class="{btn} disabled:pointer-events-none disabled:opacity-40" disabled={!edited} onclick={() => (edits = noEdits())}>Reset</button>
	{/snippet}
	<p class="text-xs text-surface-400">Only tradeable gems seen in a snapshot are loaded. Adjust the counts to what you own.</p>

	<div class="mt-3 grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-x-2 gap-y-3">
		{#each LEVELS as lv (lv)}
			{@const look = gemLook(lv)}
			<div class="flex flex-col items-center gap-1.5">
				<div class={gems[lv] ? '' : 'opacity-35'}><ItemIcon src={iconUrl(look.icon)} grade={look.grade} size="size-11" badge={lv} title={look.name} /></div>
				<PillStepper class="w-full max-w-24" prefix="×" bind:value={() => gems[lv], (v) => (edits.adjust[lv] = v - seen[lv])} min={0} max={999} changed={edits.adjust[lv] !== 0} label={`${look.name} count`} />
			</div>
		{/each}
	</div>

	<ul class="mt-4 divide-y divide-neutral-950 border-t border-neutral-950">
		{#each loaded as m (m.key)}
			{@const on = !edits.off.includes(m.key)}
			<li>
				<label class="flex min-h-10 cursor-pointer items-center gap-2.5 py-1.5 transition hover:bg-surface-800/50" title={on ? 'Leave out' : 'Count'}>
					<input type="checkbox" class="size-4 shrink-0 cursor-pointer accent-accent-500" checked={on} onchange={(e) => count(m.key, e.currentTarget.checked)} />
					<span class="min-w-0 flex-1 truncate text-sm font-semibold {on ? '' : 'text-surface-500'}">{m.name}</span>
					<span class="flex shrink-0 flex-wrap justify-end gap-x-2.5 gap-y-1 {on ? '' : 'opacity-35'}">
						{#each LEVELS.filter((lv) => m.gems[lv]) as lv (lv)}
							<span class="flex items-center gap-1 text-xs font-semibold tabular-nums"><ItemIcon src={iconUrl(gemLook(lv).icon)} grade={gemLook(lv).grade} size="size-7" badge={lv} title={gemLook(lv).name} />×{m.gems[lv]}</span>
						{:else}
							<span class="text-xs text-surface-500">None</span>
						{/each}
					</span>
				</label>
			</li>
		{/each}
		{#each missing as m (m.key)}
			<li class="flex min-h-10 items-center gap-2.5 py-1.5 pl-6.5">
				<span class="min-w-0 flex-1 truncate text-sm text-surface-400">{m.name}</span>
				<button type="button" class="{btn} w-16 disabled:pointer-events-none disabled:opacity-40" disabled={loading !== null} onclick={() => load(m)}>{loading === m.key ? 'Loading' : 'Load'}</button>
			</li>
		{/each}
	</ul>
	{#if error}<p role="alert" class="mt-2 text-xs text-red-400">{error}</p>{/if}
</SimCard>
