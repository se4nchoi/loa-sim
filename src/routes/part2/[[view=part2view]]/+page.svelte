<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import CharacterSwitcher from '$lib/CharacterSwitcher.svelte';
	import { parseCharacterInput } from '$lib/bible-data';
	import CharacterSkeleton from '$lib/character/CharacterSkeleton.svelte';
	import { loadCharacter } from '$lib/load-character';
	import Part2View from '$lib/part2/Part2View.svelte';
	import SnapshotPicker from '$lib/character/SnapshotPicker.svelte';
	import { bringsNewGear, characterKey, eraseSnapshot, knownGear, loadSavedCharacter, olderSnapshots, rememberViewed, setForced, setLoadoutKind, setSnapshot } from '$lib/saved-character';
	import type { Snapshot } from '$lib/snapshot-history';
	import { asRole } from '$lib/upgrade-planner/as-role';
	import { track } from '$lib/stats';
	import { className } from '$lib/upgrade-planner/class-names';

	const view = $derived(page.params.view === 'sim' ? 'simulate' : 'conversion');
	const path = $derived(view === 'simulate' ? '/part2/sim' : '/part2');
	/** What a shared link shows. */
	const about = $derived(view === 'simulate'
		? { title: 'loa-sim: Part 2 Simulator', text: 'Refining, honing, Magick Infusion, engravings and gems on your Part 2 character, with next upgrades by CP. For NA and EUC, based on KR rules.' }
		: { title: 'loa-sim: Part 2 Preview', text: 'Your gear, accessories, stone, bracelet and gems converted to Lost Ark Part 2, with an estimated CP. For NA and EUC, based on KR rules.' });
	const wanted = $derived(page.url.searchParams.get('c'));
	let loaded = $state(0);
	const saved = $derived((void loaded, loadSavedCharacter(wanted)));

	// The tabs come back to this character, also after others of its roster are loaded.
	$effect(() => { if (saved) rememberViewed(characterKey(saved)); });

	// The snapshot picker, as on the simulator page. Every change is saved, then read again.
	let older = $state<Snapshot[]>([]);
	$effect(() => {
		if (!saved) return;
		const kept = olderSnapshots(saved);
		if (kept) older = kept;
		else onerase(saved.snapshotId!);
	});
	const change = (edit: (key: string) => void) => { if (saved) { edit(characterKey(saved)); loaded++; } };
	const onerase = (id: string) => change((key) => eraseSnapshot(key, id));
	/** Loads bible's latest (one request, this click); true when it's gear not kept here yet. */
	async function onreload() {
		if (!saved) return false;
		const known = knownGear(saved);
		const data = await loadCharacter(saved.region, saved.name);
		loaded++;
		return bringsNewGear(data, known);
	}

	// Each tab once per character per page visit, when visible, like the simulator page.
	const viewed = new Set<string>();
	$effect(() => {
		if (!saved) return;
		const event = view === 'simulate' ? 'part2_sim_open' : 'part2_open', key = `${event}:${characterKey(saved)}`;
		const observe = () => {
			if (document.visibilityState !== 'visible' || viewed.has(key)) return;
			viewed.add(key);
			track({ event });
		};
		observe();
		document.addEventListener('visibilitychange', observe);
		return () => document.removeEventListener('visibilitychange', observe);
	});

	// Shared links also open characters this browser hasn't saved yet.
	let loading = $state<{ region: string; name: string } | null>(null);
	let error = $state<string | null>(null);
	let retry = $state(0);
	$effect(() => {
		const key = wanted;
		void retry;
		error = null;
		loading = null;
		if (untrack(() => loadSavedCharacter(key))) return;
		if (!key) return void goto('/', { replaceState: true });
		const [region, name, ...rest] = key.split('/');
		const target = region && name && !rest.length ? parseCharacterInput(`https://lostark.bible/character/${encodeURIComponent(region)}/${encodeURIComponent(name)}`, 'NA') : null;
		if (!target) return void (error = 'This character link is invalid.');
		let active = true;
		loading = target;
		void loadCharacter(target.region, target.name)
			.then(() => { if (active) loaded++; })
			.catch((e) => { if (active) error = e instanceof Error ? e.message : String(e); })
			.finally(() => { if (active) loading = null; });
		return () => { active = false; };
	});
</script>

<svelte:head>
	<title>{saved ? `${saved.name} · ` : ''}{view === 'simulate' ? 'Part 2 Simulator' : 'Part 2 Transfer'} | loa-sim</title>
	<meta name="robots" content="noindex" />
	<meta name="description" content={about.text} />
	<meta property="og:type" content="website" />
	<meta property="og:title" content={about.title} />
	<meta property="og:description" content={about.text} />
	<meta property="og:image" content="https://loa-sim.pages.dev/og-part2.jpg" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content="Part 2: preview your character" />
	<meta name="twitter:card" content="summary_large_image" />
</svelte:head>

{#if loading}
	<CharacterSkeleton picker name={loading.name} region={loading.region} />
{:else if error}
	<div class="space-y-3 text-sm">
		<p role="alert" class="text-red-400">{error}</p>
		<button type="button" class="text-surface-200 underline hover:text-surface-50" onclick={() => retry++}>Try again</button>
		<a href="/" class="ml-4 text-surface-300 underline hover:text-surface-50">Choose a character</a>
	</div>
{:else if saved}
	<CharacterSwitcher current={characterKey(saved)} {path} />
	<div class="mb-4 flex flex-col gap-1">
		<div class="flex flex-row gap-1 text-xs">
			<span class="rounded-xs bg-surface-900 px-2 py-0.5">{saved.region === 'NA' ? 'North America' : saved.region}</span>
			{#if saved.loadout}<span class="rounded-xs bg-surface-900 px-2 py-0.5">{className(saved.loadout.classId)}</span>{/if}
		</div>
		<h1 class="text-3xl font-bold">{saved.name} <span class="text-xl font-semibold whitespace-nowrap text-surface-300">in part 2</span></h1>
		<span class="text-sm text-surface-300">Snapshot loaded {new Date(saved.savedAt).toLocaleString()}</span>
		<div class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-surface-300">
			<a class="underline hover:text-surface-50" href="https://www.playlostark.com/en-gb/news/articles/part-2-changes-gear-growth-systems" target="_blank" rel="noopener">Official rules</a>
			<a class="underline hover:text-surface-50" href={`https://lostark.bible/character/${saved.region}/${encodeURIComponent(saved.name)}`} target="_blank" rel="noopener">View on lostark.bible</a>
		</div>
		{#key characterKey(saved)}
			<SnapshotPicker loadouts={saved.loadouts} loadoutKind={saved.loadoutKind} snapshotId={saved.snapshotId} {older} {onerase} {onreload}
				onloadout={(kind) => change((key) => setLoadoutKind(key, kind))} onsnapshot={(id) => change((key) => setSnapshot(key, id))}
				forced={saved.loadout?.forced && saved.loadout} onforce={(support) => change((key) => setForced(key, asRole(saved.loadout!, support)))} />
		{/key}
	</div>
	{#if saved.loadout}
		{#key saved}<Part2View {view} loadout={saved.loadout} character={characterKey(saved)} onreload={() => loaded++} />{/key}
	{:else}
		<p class="text-surface-300">This character has no Ark Passive loadout with combat power data yet.</p>
	{/if}
{/if}
