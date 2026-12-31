<script lang="ts">
	import { Simulator } from '$lib/upgrade-planner';
	import { untrack } from 'svelte';
	import { initSimState, type SimState } from '$lib/upgrade-planner/simulate';
	import SavedSimulations from '$lib/upgrade-planner/SavedSimulations.svelte';
	import type { PlanContext } from '$lib/plan-stats';
	import { className } from '$lib/upgrade-planner/class-names';
	import type { CpDistribution } from '$lib/upgrade-planner/cp-distribution';
	import type { LoadoutKind } from '$lib/bible-data';
	import type { Snapshot } from '$lib/snapshot-history';
	import SnapshotPicker from './SnapshotPicker.svelte';
	import type { Loadout } from '$lib/upgrade-planner/types';

	let {
		initialBuild,
		sharedBuild = false,
		name,
		region,
		subtitle,
		itemLevel,
		loadout,
		cpDistribution = null,
		loadouts,
		loadoutKind,
		onloadout,
		older = [],
		snapshotId,
		onsnapshot,
		onerase,
		onreload,
		onforce
	}: {
		initialBuild?: import('$lib/upgrade-planner/saved-simulations').SavedSimulation;
		sharedBuild?: boolean;
		name: string;
		region: string;
		/** Lines under the name (guild, snapshot time). */
		subtitle?: string | string[];
		itemLevel?: number | null;
		loadout: Loadout | null;
		cpDistribution?: CpDistribution | null;
		/** bible's estimated raid loadout and latest raid snapshot, to switch between when both exist. */
		loadouts?: Partial<Record<LoadoutKind, Loadout>>;
		loadoutKind?: LoadoutKind;
		onloadout?: (kind: LoadoutKind) => void;
		/** Earlier snapshots kept in this browser (not one of `loadouts`), newest first. */
		older?: Snapshot[];
		/** The kept snapshot being simulated, if any. */
		snapshotId?: string;
		onsnapshot?: (id: string) => void;
		/** Erases a kept snapshot (its × in the menu). */
		onerase?: (id: string) => void;
		/** Reloads the character from lostark.bible; resolves whether that brought a snapshot this browser didn't have. */
		onreload?: () => Promise<boolean>;
		/** Scores the chosen snapshot as this role. */
		onforce?: (support: boolean) => void;
	} = $props();

	let edited = $state(false);
	let planStats = $state<PlanContext | null>(null);
 let simulation = $state<SimState | null>(untrack(() => initialBuild ? structuredClone($state.snapshot(initialBuild.state)) : loadout ? initSimState(loadout) : null));
	$effect.pre(() => { simulation = loadout ? initSimState(loadout) : null; });
	/** The snapshot being switched to, until it's drawn. */
	let pending = $state<string | null>(null);

	const ilvl = $derived(itemLevel ?? loadout?.itemLevel ?? null);
	const lines = $derived((Array.isArray(subtitle) ? subtitle : [subtitle]).filter((l): l is string => !!l));
</script>

<svelte:head>
	<title>{name} ({region}) | loa-sim</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="mb-4 flex flex-col gap-1">
	<div class="flex flex-row gap-1 text-xs">
		<span class="rounded-xs bg-surface-900 px-2 py-0.5">{region === 'NA' ? 'North America' : region}</span>
		{#if loadout}<span class="rounded-xs bg-surface-900 px-2 py-0.5">{className(loadout.classId)}</span>{/if}
	</div>
	<h1 class="text-3xl font-bold">{name}</h1>
	{#if ilvl}<span class="text-xl font-semibold text-surface-200 tabular-nums" title="Item Level">{ilvl.toFixed(2)}</span>{/if}
	{#each lines as line (line)}<span class="text-sm text-surface-300">{line}</span>{/each}
	<a class="w-fit text-xs text-surface-300 underline hover:text-surface-50" href={`https://lostark.bible/character/${region}/${encodeURIComponent(name)}`} target="_blank" rel="noopener">
		View on lostark.bible
	</a>
	{#if onsnapshot && onloadout && onforce}<SnapshotPicker forced={loadout?.forced && loadout} {onforce} {loadouts} {loadoutKind} {onloadout} {older} {snapshotId} {onsnapshot} {onerase} {onreload} {edited} bind:pending />{/if}
	{#if loadout && simulation}
		<div class="mt-2 grid w-full max-w-[27.125rem] grid-cols-[minmax(0,1fr)_2rem] max-lg:grid-cols-[minmax(0,1fr)_2.75rem] items-center gap-1.5">
			<SavedSimulations {planStats} workspaceKey={initialBuild ? `${region}/${name}:build:${initialBuild.id}`.toLowerCase() : undefined} initialId={initialBuild?.id} characterKey={`${region}/${name}`.toLowerCase()} {loadout} state={simulation} onrestore={(state) => simulation = state} />
		</div>
	{/if}
</div>

{#if !loadout}
	<p class="text-surface-300">This character has no Ark Passive loadout with combat power data yet.</p>
{:else}
	<!-- While a snapshot switch resolves, the simulator dims under a spinner, so the cards changing (another loadout can
	     have more gems, different cores) reads as loading rather than a jolt. -->
	<div class="relative" aria-busy={pending !== null}>
		{#if pending !== null}
			<div class="absolute inset-0 z-30 bg-surface-950/60" role="status" aria-live="polite">
				<div class="sticky top-[40vh] flex justify-center">
					<span class="flex items-center gap-2 rounded-xs border border-surface-600 bg-surface-900 px-3 py-2 text-sm text-surface-100 shadow-lg shadow-black/50">
						<svg class="size-4 animate-spin text-accent-400" viewBox="0 0 24 24" fill="none" aria-hidden="true">
							<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-opacity="0.25" stroke-width="3" />
							<path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" stroke-width="3" stroke-linecap="round" />
						</svg>
						Loading snapshot…
					</span>
				</div>
			</div>
		{/if}
		{#if simulation}<Simulator bind:planStats restoreInitial={sharedBuild} initialState={initialBuild?.state} workspaceKey={initialBuild ? `${region}/${name}:build:${initialBuild.id}`.toLowerCase() : undefined} bind:sim={simulation} bind:edited {loadout} {cpDistribution} characterName={name} characterKey={`${region}/${name}`.toLowerCase()} />{/if}
	</div>
{/if}
