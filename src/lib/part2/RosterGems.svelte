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
	import { onMount, untrack } from 'svelte';
	import { parseCharacterInput, type Region } from '../bible-data';
	import { bibleToken, cachedRoster, fetchRoster, hiddenRosterKeys, ROSTER_TTL_MS, startSignIn } from '../bible-oauth';
	import { ordered, readOrder } from '../character-order';
	import { loadCharacter } from '../load-character';
	import { characterKey, listSavedCharacters } from '../saved-character';
	import { iconUrl } from '../upgrade-planner/icons';
	import ItemIcon from '../upgrade-planner/sim/ItemIcon.svelte';
	import SimCard from '../upgrade-planner/sim/SimCard.svelte';
	import { btn } from '../upgrade-planner/sim/ui';
	import { track } from '../stats';
	import Part2Side from './Part2Side.svelte';
	import PillStepper from './PillStepper.svelte';
	import { addGems, boundSlots, characterGems, fuseGems, gemChanges, loadGemEdits, MAX_CURRENT_GEM, noEdits, noGems, rosterId, rosterMates, saveGemEdits, signedInMates, type RosterGemEdits } from './roster-gems';
	import { GEM_ROWS, gemLook, MAX_GEM } from './sim';

	let { character, onreload, best = $bindable() }: { /** Its key, region first. */ character: string; /** This character was loaded again. */ onreload: () => void; /** The levels in the 11 part 2 slots. */ best: number[] } = $props();
	/** Never changes: the page mounts anew for each character. */
	const own = untrack(() => listSavedCharacters().find((c) => characterKey(c) === character));
	const roster = untrack(() => (own && rosterId(own)) ?? character);

	let edits = $state<RosterGemEdits>(loadGemEdits(roster));
	$effect(() => saveGemEdits(roster, edits));

	let loads = $state(0);
	let loading = $state<string | null>(null);
	let error = $state<string | null>(null);
	const onSignedIn = $derived.by(() => {
		void loads;
		return (cachedRoster()?.roster ?? []).some((c) => characterKey(c) === character);
	});
	/** In the Characters page's order: its signed-in roster without the hidden characters, otherwise the loaded characters of the same roster. */
	const members = $derived.by(() => {
		void loads;
		const all = listSavedCharacters();
		const saved = new Map(all.map((c) => [characterKey(c), c]));
		const hidden = new Set(hiddenRosterKeys());
		const list: { region: string; name: string }[] = onSignedIn
			? ordered(signedInMates(character, cachedRoster()?.roster ?? [], all, hidden), readOrder('roster'))
			: ordered(rosterMates(character, all), readOrder('characters'));
		return list.map((c) => {
			const key = characterKey(c);
			const loadout = saved.get(key)?.loadout;
			return { key, name: c.name, region: c.region, gems: loadout ? characterGems(loadout) : null };
		});
	});
	/** Null until the page runs in the browser. */
	let signedIn = $state<boolean | null>(null);
	/** The roster button loads these one per click: lostark.bible's developer allows one character per player action. */
	const missing = $derived(members.filter((m) => !m.gems).sort((a, b) => failed.indexOf(a.key) - failed.indexOf(b.key)));
	/** Didn't load, latest last: the button offers the others first. */
	let failed = $state<string[]>([]);
	const loaded = $derived(members.flatMap((m) => (m.gems ? [{ ...m, gems: m.gems }] : [])));
	const seen = $derived(addGems(loaded.filter((m) => !edits.off.includes(m.key)).map((m) => m.gems)));
	/** Never below zero, also when a character whose gems were taken off is left out. */
	const gems = $derived(seen.map((n, i) => Math.max(0, n + edits.adjust[i])));
	const edited = $derived(edits.off.length > 0 || edits.adjust.some(Boolean));
	const LEVELS = Array.from({ length: MAX_CURRENT_GEM }, (_, i) => MAX_CURRENT_GEM - i);
	/** This character's own, which no other can use. */
	const bound = $derived.by(() => {
		void loads;
		const loadout = listSavedCharacters().find((c) => characterKey(c) === character)?.loadout;
		return loadout ? characterGems(loadout, true) : noGems();
	});
	const boundLevels = $derived(LEVELS.filter((lv) => bound[lv]));
	const part2 = $derived(fuseGems(gems, bound));
	const isBound = $derived(boundSlots(part2.best, part2.used));
	$effect.pre(() => { best = part2.best; });
	/** Added or removed, against the loaded gems of the counted characters. */
	const changes = $derived(gemChanges(seen, gems));
	const spare = $derived(Array.from({ length: MAX_GEM }, (_, i) => MAX_GEM - i).filter((lv) => part2.spare[lv]));

	// The signed-in roster's names, when the Characters page hasn't fetched them lately. Gear still loads one character per click.
	onMount(() => {
		signedIn = !!bibleToken();
		const cached = cachedRoster();
		if (bibleToken() && (!cached || Date.now() - cached.at > ROSTER_TTL_MS)) void fetchRoster().then(() => loads++, () => { loads++; signedIn = !!bibleToken(); });
	});

	let name = $state('');
	/** Loads another character of this roster by name. */
	async function add(e: SubmitEvent) {
		e.preventDefault();
		if (loading || !own) return;
		error = null;
		const target = parseCharacterInput(name, own.region as Region);
		if (!target) return void (error = 'Type one character name.');
		loading = 'add';
		try {
			const data = await loadCharacter(target.region, target.name);
			loads++;
			if (rosterId(data) !== roster) return void (error = `${data.name} is on another roster.`);
			name = '';
			track({ event: 'part2_action', action: 'roster_gems' }, 'part2:roster_gems');
			markDone(characterKey(data));
			if (characterKey(data) === character) onreload();
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			loading = null;
		}
	}

	const cta = 'flex h-10 w-full cursor-pointer items-center justify-between gap-3 rounded-xs bg-accent-700 px-3 text-sm font-semibold text-white transition hover:bg-accent-600';
	const count = (key: string, on: boolean) => { edits.off = on ? edits.off.filter((k) => k !== key) : [...edits.off, key]; };
	/** One character per click, like every other load. */
	async function load(m: { key: string; name: string; region: string }) {
		if (loading) return;
		loading = m.key;
		error = null;
		try {
			await loadCharacter(m.region, m.name);
			loads++;
			if (m.key !== character) track({ event: 'part2_action', action: 'roster_gems' }, 'part2:roster_gems');
			markDone(m.key);
			if (m.key === character) onreload();
		} catch (e) {
			failed = [...failed.filter((key) => key !== m.key), m.key];
			error = e instanceof Error ? e.message : String(e);
		} finally {
			loading = null;
		}
	}
</script>

{#snippet line(name: string, list: { level: number; text: string; color?: string }[], empty: string)}
	<div class="flex min-h-11 items-center justify-between gap-3 py-1.5">
		<dt class="shrink-0 text-surface-300">{name}</dt>
		<dd class="flex flex-wrap justify-end gap-x-2.5 gap-y-1 font-semibold tabular-nums">
			{#each list as g (g.level)}
				<span class="flex items-center gap-1 {g.color ?? ''}"><ItemIcon src={iconUrl(gemLook(g.level).icon)} grade={gemLook(g.level).grade} size="size-8" badge={g.level} title={gemLook(g.level).name} />{g.text}</span>
			{:else}<span class="font-normal text-surface-400">{empty}</span>{/each}
		</dd>
	</div>
{/snippet}

<SimCard title="Roster gems" footnote="T4 gems keep their level, T3 gems lose two. Spares fuse 3 to 1, or 2 to 1 for Lv. 12.">
	{#snippet actions()}
		<button type="button" class="{btn} disabled:pointer-events-none disabled:opacity-40" disabled={!edited} onclick={() => (edits = noEdits())}>Reset</button>
	{/snippet}
	<div class="@container">
	<div class="grid grid-cols-1 gap-x-7 gap-y-7 @xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
		<section aria-label="Current gems" class="min-w-0">
			<h3 class="text-sm font-bold text-surface-300">Current</h3>
			{#if onSignedIn}
				{@const next = missing[0]}
				<button type="button" class="{cta} mt-2 disabled:cursor-default disabled:bg-surface-800 disabled:text-surface-300" disabled={!next || loading !== null} onclick={() => next && load(next)}>
					<span class="min-w-0 truncate">{!next ? 'Roster loaded' : loading === next.key ? `Loading ${next.name}` : `Load roster: ${next.name}`}</span>
					<span class="shrink-0 tabular-nums">{members.length - missing.length} / {members.length}</span>
				</button>
			{:else if signedIn === false}
				<button type="button" class="{cta} mt-2 justify-center" onclick={() => startSignIn(location.pathname + location.search)}>Sign in to load your roster</button>
			{/if}
			<p class="mt-2 text-xs text-surface-400">Tradeable gems seen in snapshots. Adjust to what you own.</p>
			<div class="mt-3 grid grid-cols-3 gap-x-1.5 gap-y-3 @xl:grid-cols-2">
				{#each LEVELS as lv (lv)}
					{@const look = gemLook(lv)}
					<div class="flex flex-col items-center gap-1.5">
						<div class={gems[lv] ? '' : 'opacity-35'}><ItemIcon src={iconUrl(look.icon)} grade={look.grade} size="size-14" badge={lv} title={look.name} /></div>
						<PillStepper compact class="w-full max-w-24" prefix="×" bind:value={() => gems[lv], (v) => (edits.adjust[lv] = v - seen[lv])} min={0} max={999} changed={edits.adjust[lv] !== 0} label={`Lv. ${lv} gem count`} />
					</div>
				{/each}
			</div>
			<ul class="mt-4 divide-y divide-neutral-950 border-t border-neutral-950">
				{#each members as m (m.key)}
					{#if m.gems}
					{@const has = m.gems}
					{@const on = !edits.off.includes(m.key)}
					<li class="flex items-center gap-2">
						<label class="flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-2.5 py-1.5 transition hover:bg-surface-800/50" title={on ? 'Leave out' : 'Count'}>
							<input type="checkbox" class="size-4 shrink-0 cursor-pointer accent-accent-500" checked={on} onchange={(e) => count(m.key, e.currentTarget.checked)} />
							<span class="min-w-0 flex-1 truncate text-sm font-semibold {on ? '' : 'text-surface-500'}">{m.name}</span>
							<span class="flex shrink-0 flex-wrap justify-end gap-x-2.5 gap-y-1 {on ? '' : 'opacity-35'}">
								{#each LEVELS.filter((lv) => has[lv]) as lv (lv)}
									<span class="flex items-center gap-1 text-xs font-semibold tabular-nums"><ItemIcon src={iconUrl(gemLook(lv).icon)} grade={gemLook(lv).grade} size="size-8" badge={lv} title={gemLook(lv).name} />×{has[lv]}</span>
								{:else}
									<span class="text-xs text-surface-500">None</span>
								{/each}
							</span>
						</label>
						<button type="button" class="{btn} w-8 px-0! disabled:pointer-events-none disabled:opacity-40" disabled={loading !== null} title="Reload from lostark.bible" aria-label={`Reload ${m.name}`} onclick={() => load(m)}><span class={loading === m.key ? 'animate-spin' : ''}>{done === m.key ? '✓' : '↻'}</span></button>
					</li>
					{:else}
					<li class="flex min-h-12 items-center gap-2.5 py-1.5 pl-6.5">
						<span class="min-w-0 flex-1 truncate text-sm text-surface-400">{m.name}</span>
						<button type="button" class="{btn} w-16 disabled:pointer-events-none disabled:opacity-40" disabled={loading !== null} onclick={() => load(m)}>{loading === m.key ? 'Loading' : 'Load'}</button>
					</li>
					{/if}
				{/each}
			</ul>
			{#if boundLevels.length}
				<div class="flex min-h-12 items-center gap-2.5 border-t border-neutral-950 py-1.5" title="Only {own?.name} can use these. Higher roster gems replace them.">
					<span class="min-w-0 flex-1 truncate text-sm font-semibold">{own?.name} <span class="text-xs font-normal text-surface-400">Bound</span></span>
					<span class="flex shrink-0 flex-wrap justify-end gap-x-2.5 gap-y-1">
						{#each boundLevels as lv (lv)}
							<span class="flex items-center gap-1 text-xs font-semibold tabular-nums {part2.used[lv] ? '' : 'opacity-35'}"><ItemIcon src={iconUrl(gemLook(lv).icon)} grade={gemLook(lv).grade} size="size-8" badge={lv} title="{gemLook(lv).name} (Bound)" />×{bound[lv]}</span>
						{/each}
					</span>
				</div>
			{/if}
			{#if !onSignedIn}
				<form class="flex gap-2 border-t border-neutral-950 pt-2.5" onsubmit={add}>
					<input bind:value={name} placeholder="Character on this roster" aria-label="Character on this roster" autocomplete="off" spellcheck="false" class="h-8 min-w-0 flex-1 rounded-xs border border-surface-700 bg-surface-950 px-2.5 text-sm placeholder:text-surface-500 hover:border-surface-600 focus:border-accent-700 focus:outline-none" />
					<button type="submit" class="{btn} h-8! w-16 disabled:pointer-events-none disabled:opacity-40" disabled={loading !== null || !name.trim()}>{loading === 'add' ? 'Loading' : 'Load'}</button>
				</form>
			{/if}
			{#if error}<p role="alert" class="mt-2 text-xs text-red-400">{error}</p>{/if}
		</section>
		<Part2Side stack label="Part 2 gems">
			<h3 class="text-sm font-bold text-accent-200">Part 2</h3>
			<!-- Laid out like the simulator's gems. -->
			<div class="mt-3 flex flex-col items-center gap-2.5">
				{#each GEM_ROWS as [from, to] (from)}
					<ul class="flex gap-2.5">
						{#each part2.best.slice(from, to) as lv, j (j)}
							{@const own = isBound[from + j]}
							<li class="relative">
								<ItemIcon src={lv ? iconUrl(gemLook(lv).icon) : undefined} grade={lv ? gemLook(lv).grade : undefined} size="size-14" badge={lv || undefined} title={lv ? `${gemLook(lv).name}${own ? ' (Bound)' : ''}` : 'Empty'} />
								{#if own}<svg data-bound class="pointer-events-none absolute top-0 left-0 size-4 rounded-br-xs bg-black/75 p-0.5 text-surface-50" viewBox="0 0 12 12" aria-hidden="true"><rect x="2" y="5" width="8" height="6" rx="1" fill="currentColor" /><path d="M4 5V3.5a2 2 0 0 1 4 0V5" fill="none" stroke="currentColor" stroke-width="1.4" /></svg>{/if}
							</li>
						{/each}
					</ul>
				{/each}
			</div>
			<dl class="mt-4 divide-y divide-neutral-950 border-t border-neutral-950 text-xs">
				{@render line('Spare', spare.map((level) => ({ level, text: `×${part2.spare[level]}` })), 'None')}
				{#if boundLevels.length}{@render line('Bound', boundLevels.filter((lv) => part2.used[lv]).map((level) => ({ level, text: `×${part2.used[level]}` })), 'Replaced')}{/if}
				{@render line('Your changes', changes.map((g) => ({ level: g.level, text: `${g.change > 0 ? '+' : '−'}${Math.abs(g.change)}`, color: g.change > 0 ? 'text-green-400' : 'text-red-400' })), 'None')}
			</dl>
		</Part2Side>
	</div>
	</div>
</SimCard>
