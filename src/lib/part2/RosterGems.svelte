<!-- The gems a whole roster has after part 2 (roster-gems.ts), with tradeable ones added or removed by hand. -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { cachedRoster } from '../bible-oauth';
	import { loadCharacter } from '../load-character';
	import { characterKey, listSavedCharacters } from '../saved-character';
	import { iconUrl } from '../upgrade-planner/icons';
	import ItemIcon from '../upgrade-planner/sim/ItemIcon.svelte';
	import SimCard from '../upgrade-planner/sim/SimCard.svelte';
	import Stepper from '../upgrade-planner/sim/Stepper.svelte';
	import { btn } from '../upgrade-planner/sim/ui';
	import { addGems, bestGems, characterGems, countGems, loadGemEdits, noEdits, noGems, saveGemEdits, type RosterGemEdits } from './roster-gems';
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
		}).sort((a, b) => Number(!a.gems) - Number(!b.gems));
	});
	const counted = $derived(members.filter((m) => m.gems && !edits.off.includes(m.key)));
	const equipped = $derived(addGems(counted.map((m) => m.gems!.tradeable)));
	/** Never below zero, also when a character with removed gems is left out. */
	const tradeable = $derived(equipped.map((n, i) => Math.max(0, n + edits.adjust[i])));
	const bound = $derived(addGems(counted.map((m) => m.gems!.bound)));
	const removed = $derived(counted.reduce((sum, m) => sum + m.gems!.removed, 0));
	const own = $derived(members.find((m) => m.key === character)?.gems?.bound ?? noGems());
	const boundRows = $derived(counted.filter((m) => countGems(m.gems!.bound)));
	const edited = $derived(edits.off.length > 0 || edits.adjust.some(Boolean));
	const LEVELS = Array.from({ length: MAX_GEM }, (_, i) => MAX_GEM - i);

	const toggle = (key: string) => { edits.off = edits.off.includes(key) ? edits.off.filter((k) => k !== key) : [...edits.off, key]; };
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
	const levelsOf = (counts: number[]) => LEVELS.filter((lv) => counts[lv]).map((lv) => `${counts[lv]} × Lv. ${lv}`).join(' · ');
	const chip = 'inline-flex h-7 items-center gap-1 rounded-xs border px-2 text-xs transition';
</script>

<SimCard title="Roster gems" info="Equipped gems of the characters below, after the update. Tradeable gems are shared: one gem works on several characters at once. Bound gems stay with their character. lostark.bible doesn’t list unequipped gems, so add those with +.">
	{#snippet actions()}
		<button type="button" class={btn} title="Puts the best 11 of the shared gems and this character’s bound gems into Gems" onclick={() => onequip(bestGems(tradeable, own))}>Equip best 11</button>
		<button type="button" class="{btn} disabled:pointer-events-none disabled:opacity-40" disabled={!edited} onclick={() => (edits = noEdits())}>Reset</button>
	{/snippet}
	<div class="flex flex-wrap gap-1.5">
		{#each members as m (m.key)}
			{#if m.gems}
				{@const on = !edits.off.includes(m.key)}
				<button type="button" aria-pressed={on} class="{chip} {on ? 'border-surface-500 bg-surface-800 text-surface-100 hover:border-surface-300' : 'border-surface-800 text-surface-500 line-through hover:border-surface-600 hover:text-surface-300'}" title={on ? 'Leave out' : 'Count'} onclick={() => toggle(m.key)}>
					{m.name}<span class="tabular-nums opacity-70">{countGems(m.gems.tradeable) + countGems(m.gems.bound)}</span>
				</button>
			{:else}
				<button type="button" class="{chip} border-dashed border-surface-600 text-surface-300 hover:border-surface-400 hover:text-surface-50 disabled:pointer-events-none disabled:opacity-50" disabled={loading !== null} title="Load from lostark.bible" onclick={() => load(m)}>
					{m.name}<span class={loading === m.key ? 'animate-pulse' : ''} aria-hidden="true">↻</span>
				</button>
			{/if}
		{/each}
	</div>
	{#if error}<p role="alert" class="mt-2 text-xs text-red-400">{error}</p>{/if}

	<div class="mt-3 flex items-baseline justify-between text-sm"><span class="font-semibold">Tradeable</span><span class="font-semibold tabular-nums">{countGems(tradeable)}</span></div>
	<div class="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1.5">
		{#each LEVELS as lv (lv)}
			{@const look = gemLook(lv)}
			<div class="flex items-center gap-2 {tradeable[lv] ? '' : 'opacity-60'}">
				<ItemIcon src={iconUrl(look.icon)} grade={look.grade} size="size-8" badge={lv} title={look.name} />
				<span class="flex-1 text-sm font-semibold tabular-nums">×{tradeable[lv]}</span>
				<Stepper buttonsOnly bind:value={() => tradeable[lv], (v) => (edits.adjust[lv] = v - equipped[lv])} min={0} max={999} changed={edits.adjust[lv] !== 0} label={`Tradeable ${look.name}`} />
			</div>
		{/each}
	</div>

	{#if boundRows.length}
		<div class="mt-3 flex items-baseline justify-between border-t border-neutral-950 pt-3 text-sm"><span class="font-semibold">Bound</span><span class="font-semibold tabular-nums">{countGems(bound)}</span></div>
		<dl class="mt-1 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
			{#each boundRows as m (m.key)}<dt class="text-surface-300">{m.name}</dt><dd class="text-right text-surface-400 tabular-nums">{levelsOf(m.gems!.bound)}</dd>{/each}
		</dl>
	{/if}
	{#if removed}<div class="mt-2.5 text-xs text-amber-300">{removed} removed by the update</div>{/if}
</SimCard>
