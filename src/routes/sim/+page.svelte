<script lang="ts">
	import { savedSimulations } from '$lib/upgrade-planner/saved-simulations';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import CharacterSwitcher from '$lib/CharacterSwitcher.svelte';
	import CharacterSkeleton from '$lib/character/CharacterSkeleton.svelte';
	import CharacterView from '$lib/character/CharacterView.svelte';
	import { parseCharacterInput, type LoadoutKind } from '$lib/bible-data';
	import { bringsNewGear, characterKey, eraseSnapshot, knownGear, loadSavedCharacter, olderSnapshots, rememberViewed, setForced, setLoadoutKind, setSnapshot } from '$lib/saved-character';
	import type { Snapshot } from '$lib/snapshot-history';
	import { asRole } from '$lib/upgrade-planner/as-role';
	import { loadCharacter } from '$lib/load-character';
	import { track } from '$lib/stats';
	import { untrack } from 'svelte';

	// Shared links also load characters this browser hasn't saved yet.
	let switched = $state<ReturnType<typeof loadSavedCharacter>>(null);
	const wanted = $derived(page.url.searchParams.get('c'));
	// After a loadout switch, show the updated save, but only for the character it was made on.
	const normalSaved = $derived(
		switched && (!wanted || characterKey(switched) === wanted.toLowerCase()) ? switched : loadSavedCharacter(wanted)
	);
 const buildId = $derived(page.url.searchParams.get('build'));
 const build = $derived(buildId && wanted ? savedSimulations(wanted).find(s => s.id === buildId) : undefined);
 const saved = $derived(build && normalSaved ? {...normalSaved, loadout: build.loadout, loadouts: undefined, snapshotId: undefined} : normalSaved);

	/** Estimated raid loadout ↔ latest raid snapshot; remembered for the character. */
	const onloadout = (kind: LoadoutKind) => {
		if (saved) switched = setLoadoutKind(characterKey(saved), kind) ?? switched;
	};

	/** An earlier kept snapshot; remembered for the character until it's switched back or loaded again. */
	const onsnapshot = (id: string) => {
		if (saved) switched = setSnapshot(characterKey(saved), id) ?? switched;
	};
	const onforce = (support: boolean) => {
		if (saved?.loadout) switched = setForced(characterKey(saved), asRole(saved.loadout, support)) ?? switched;
	};
	/** Erases a kept snapshot (the × in the loadout menu). */
	let erased = $state(0);
	const onerase = (id: string) => {
		if (!saved) return;
		switched = eraseSnapshot(characterKey(saved), id) ?? switched;
		erased++;
	};
	let older = $state<Snapshot[]>([]);
	$effect(() => {
		void erased;
		if (!saved) return;
		const key = characterKey(saved);
		rememberViewed(key);
		if (build) { older = []; return; }
		const kept = olderSnapshots(saved);
		if (kept) older = kept;
		else switched = eraseSnapshot(key, saved.snapshotId!) ?? switched;
	});
	// Once per character per page visit, when visible. Returning through navigation creates a new visit.
	const viewed = new Set<string>();
	$effect(() => {
		if (!saved) return;
		const key = characterKey(saved);
		const observe = () => {
			if (document.visibilityState === 'visible' && !viewed.has(key)) {
				viewed.add(key);
				track({ event: 'sim_open' });
			}
		};
		observe();
		document.addEventListener('visibilitychange', observe);
		return () => document.removeEventListener('visibilitychange', observe);
	});

	let loadingCharacter = $state<{ region: string; name: string } | null>(null);
	let loadError = $state<string | null>(null);
	let retry = $state(0);
	$effect(() => {
		const key = wanted;
		void retry;
		loadError = null;
		loadingCharacter = null;
		if (untrack(() => loadSavedCharacter(key))) return;
		if (!key) {
			void goto('/', { replaceState: true });
			return;
		}
		const parts = key.split('/');
		const target = parts.length === 2
			? parseCharacterInput(`https://lostark.bible/character/${encodeURIComponent(parts[0])}/${encodeURIComponent(parts[1])}`, 'NA')
			: null;
		if (!target) {
			loadError = 'This character link is invalid.';
			return;
		}
		let active = true;
		loadingCharacter = target;
		void loadCharacter(target.region, target.name).then(() => {
			if (active) switched = loadSavedCharacter(key);
		}).catch((e) => {
			if (active) loadError = e instanceof Error ? e.message : String(e);
		}).finally(() => {
			if (active) loadingCharacter = null;
		});
		return () => { active = false; };
	});

	/** ↻ by the snapshot picker: loads bible's latest (one request, this click); true when it's gear not kept here yet. */
	async function onreload() {
		if (!saved) return false;
		const key = characterKey(saved);
		const known = knownGear(saved);
		const data = await loadCharacter(saved.region, saved.name);
		switched = loadSavedCharacter(key);
		erased++; // refresh the snapshot list
		return bringsNewGear(data, known);
	}

	const subtitle = $derived(
		saved ? [saved.header?.guild?.name ?? '', `Snapshot loaded ${new Date(build?.savedAt ?? saved.savedAt).toLocaleString()}`] : []
	);
</script>

{#if loadingCharacter}
	<CharacterSkeleton picker name={loadingCharacter.name} region={loadingCharacter.region} />
{:else if loadError}
	<div class="space-y-3 text-sm">
		<p role="alert" class="text-red-400">{loadError}</p>
		<button type="button" class="text-surface-200 underline hover:text-surface-50" onclick={() => retry++}>Try again</button>
		<a href="/" class="ml-4 text-surface-300 underline hover:text-surface-50">Choose a character</a>
	</div>
{:else if saved}
 {#if build}<div class="mb-3 flex flex-wrap items-center gap-3 text-sm"><span class="font-semibold text-accent-200">Build: {build.name}</span><a class="text-surface-300 underline" href={`/sim?c=${encodeURIComponent(characterKey(saved))}`}>Back to character</a></div>
 {:else if buildId}<p class="mb-3 text-sm text-surface-300">This saved build is no longer available. Showing your character.</p>{/if}
	<CharacterSwitcher current={characterKey(saved)} />
	{#key `${saved.region}/${saved.name}:${build?.id ?? "character"}`}
		<CharacterView initialBuild={build} name={saved.name} region={saved.region} {subtitle} itemLevel={build ? build.loadout.itemLevel : saved.header?.ilvl} loadout={saved.loadout}
			cpDistribution={build ? null : saved.cpDistribution}
			loadouts={saved.loadouts}
			loadoutKind={saved.loadoutKind}
			onloadout={build ? undefined : onloadout}
			{older}
			snapshotId={saved.snapshotId}
			{onsnapshot}
			{onforce}
			{onerase}
			onreload={build ? undefined : onreload}
		/>
	{/key}
{/if}
