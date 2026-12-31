<!-- Which of a character's lostark.bible snapshots is on screen, with a button that loads the latest one. -->
<script lang="ts">
	import { RELOAD_MINUTES, type LoadoutKind } from '$lib/bible-data';
	import { choiceForRole, type Snapshot } from '$lib/snapshot-history';
	import { canSupport } from '$lib/upgrade-planner/class-names';
	import MenuPicker from '$lib/upgrade-planner/sim/MenuPicker.svelte';
	import type { Loadout } from '$lib/upgrade-planner/types';
	import { roleSwitch } from './role-switch.svelte';

	let { loadouts, loadoutKind, onloadout, older, snapshotId, onsnapshot, onerase, onreload, forced, onforce, edited = false, pending = $bindable(null) }: {
		/** bible's estimated raid loadout and latest raid snapshot, to switch between when both exist. */
		loadouts?: Partial<Record<LoadoutKind, Loadout>>;
		loadoutKind?: LoadoutKind;
		onloadout: (kind: LoadoutKind) => void;
		/** Earlier snapshots kept in this browser (not one of `loadouts`), newest first. */
		older: Snapshot[];
		/** The kept snapshot being simulated, if any. */
		snapshotId?: string;
		onsnapshot: (id: string) => void;
		/** Erases a kept snapshot (its × in the menu). */
		onerase?: (id: string) => void;
		/** Reloads the character from lostark.bible; resolves whether that brought a snapshot this browser didn't have. */
		onreload?: () => Promise<boolean>;
		/** The loadout on screen when it's the chosen snapshot scored as the other role. */
		forced?: Loadout;
		/** Scores the chosen snapshot as this role, for one without a snapshot of its own. */
		onforce: (support: boolean) => void;
		/** Simulated changes a reload would discard. */
		edited?: boolean;
		/** The choice being switched to, until it's drawn. */
		pending?: string | null;
	} = $props();

	let reloading = $state(false);
	let reloadNote = $state<{ text: string; tone: 'ok' | 'info' | 'error' } | null>(null);
	let noteTimer: ReturnType<typeof setTimeout> | undefined;
	async function reload() {
		if (!onreload || reloading) return;
		if (edited && !confirm('Reload from lostark.bible and discard your simulated changes?')) return;
		reloading = true;
		reloadNote = null;
		clearTimeout(noteTimer);
		try {
			reloadNote = (await onreload())
				? { text: `New snapshot loaded. Wait ${RELOAD_MINUTES} minutes before reloading again.`, tone: 'ok' }
				: { text: `No new snapshot. Refresh your lostark.bible page, then reload here after ${RELOAD_MINUTES} minutes.`, tone: 'info' };
		} catch (e) {
			reloadNote = { text: e instanceof Error ? e.message : String(e), tone: 'error' };
		} finally {
			reloading = false;
			noteTimer = setTimeout(() => (reloadNote = null), 12000);
		}
	}

	const LOADOUT_LABELS: Record<LoadoutKind, { label: string; title: string }> = {
		estimated: { label: 'Bible best gear seen', title: "lostark.bible's estimate: the best raid gear it has seen across snapshots (e.g. gems a snapshot caught unequipped)" },
		current: { label: 'Latest bible snapshot', title: 'Exactly what lostark.bible saw the last time you entered a raid' }
	};
	// With earlier snapshots kept, one menu lists bible's two loadouts and those, so the player can go back to the one
	// that has their gear (bible only keeps the latest). Each row: what it is, its date, and its CP in a column.
	/** MM-DD, like the Updates card. */
	const shortDay = (t: number) => {
		const d = new Date(t);
		return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
	};
	const menu = $derived.by(() => {
		const rows = [
			...(['estimated', 'current'] as const)
				.filter((k) => loadouts?.[k])
				.map((k) => {
					const l = loadouts![k]!;
					return { value: k as string, id: undefined as string | undefined, name: LOADOUT_LABELS[k].label, at: l.lastUpdated, score: l.combatPower?.score, support: l.battlePoint.isSupport, title: LOADOUT_LABELS[k].title };
				}),
			...older.map((s) => ({
				value: `snap:${s.id}`,
				id: s.id as string | undefined,
				name: s.kind === 'estimated' ? 'Saved best gear seen' : 'Saved raid snapshot',
				at: s.takenAt as number | undefined,
				score: s.loadout.combatPower?.score,
				support: s.loadout.battlePoint.isSupport,
				title: `${s.kind === 'estimated' ? 'A lostark.bible estimate' : 'An earlier raid snapshot'}, kept in this browser from a past load.`
			}))
		];
		const best = Math.max(...rows.map((r) => r.score ?? 0));
		// Marked only when there's something to compare it with.
		const top = rows.length > 1 ? rows.findIndex((r) => best > 0 && r.score === best) : -1;
		// The highest CP first, marked; the rest in their order (bible's two, then kept ones newest first).
		const ordered = top > 0 ? [rows[top], ...rows.filter((_, i) => i !== top)] : rows;
		return ordered.map((r, i) => ({
			value: r.value,
			label: r.name,
			support: r.support,
			note: r.at ? shortDay(r.at) : '',
			detail: { label: r.score?.toFixed(2) ?? '?', color: r.support ? 'var(--color-green-400)' : 'var(--color-red-400)' },
			marker: i === 0 && top >= 0 ? 'var(--color-accent-400)' : '',
			onremove: r.id && onerase ? () => onerase(r.id!) : undefined,
			// bible's two are whatever its page lists now: they change when bible re-snapshots and can't be erased here.
			locked: r.id ? undefined : "From lostark.bible's page as it is now: it updates when bible takes a new snapshot, and can't be erased here",
			removeLabel: `Erase the ${r.name.toLowerCase()} from ${r.at ? shortDay(r.at) : 'earlier'}`,
			title: i === 0 && top >= 0 ? `${r.title ?? ''} Highest Combat Power of these.`.trim() : r.title
		}));
	});
	/** With nothing saved yet, a greyed hint row says where saved snapshots will appear. */
	const menuOptions = $derived(
		older.length
			? menu
			: [...menu, { value: 'hint', label: 'Reloads add older snapshots here', disabled: true, muted: true, marker: '' }]
	);
	const menuValue = $derived(snapshotId ? `snap:${snapshotId}` : (loadoutKind ?? ''));
	/**
	 * Switching rebuilds the whole simulator for the new loadout, which takes a moment on phones. The menu closes and
	 * the button shows the choice first; the switch starts once that has been drawn.
	 */
	function pickMenu(v: string) {
		pending = v;
		afterDraw(() => {
			if (v.startsWith('snap:')) onsnapshot(v.slice(5));
			else onloadout(v as LoadoutKind);
		});
	}
	const afterDraw = (act: () => void) => requestAnimationFrame(() => setTimeout(() => { pending = null; act(); }));
	/** `pending` while a role is forced. */
	const FORCING = 'forcing';
	const shownPick = $derived(menu.find((o) => o.value === (pending === null || pending === FORCING ? menuValue : pending)));

	const ROLES = [{ support: false, label: 'DPS', color: 'text-red-400' }, { support: true, label: 'Support', color: 'text-green-400' }];
	const switchable = $derived([...Object.values(loadouts ?? {}), ...older.map((s) => s.loadout)].some((l) => canSupport(l.classId)));
	const forRole = (support: boolean) => choiceForRole(support, loadouts, loadoutKind, older);
	const shownForced = $derived(pending === null ? forced : undefined);
	const shownSupport = $derived(shownForced?.battlePoint.isSupport ?? (pending === FORCING ? !shownPick?.support : shownPick?.support));
	function pickRole(support: boolean) {
		if (shownSupport === support) return;
		// Back from a forced role: the chosen snapshot as it is.
		const to = shownPick?.support === support ? menuValue : forRole(support);
		if (to) return pickMenu(to);
		pending = FORCING;
		afterDraw(() => onforce(support));
	}
	const noRole = (support: boolean) => `No ${support ? 'support' : 'DPS'} snapshot: current snapshot will be scored on ${support ? 'support' : 'DPS'} CP`;

	let roleRow = $state<HTMLElement>();
	let away = $state(false);
	$effect(() => {
		if (!roleRow) return;
		// Under the site header counts as gone.
		const seen = new IntersectionObserver((seenNow) => (away = !seenNow.at(-1)!.isIntersecting), { rootMargin: '-48px 0px 0px' });
		seen.observe(roleRow);
		return () => seen.disconnect();
	});
	$effect(() => {
		if (!switchable || !menu.length) return;
		const mine = (roleSwitch.now = { support: !!shownSupport, pick: pickRole, title: (support) => (forRole(support) ? undefined : noRole(support)), away });
		return () => { if (roleSwitch.now?.pick === mine.pick) roleSwitch.now = null; };
	});
</script>

<!-- Always shown, so players find saved snapshots before they have any. -->
{#if menu.length}
	<div class="mt-1 grid w-full {switchable ? 'max-w-[35.75rem] max-sm:max-w-[27.125rem] grid-cols-[auto_minmax(0,1fr)_2rem] max-lg:grid-cols-[auto_minmax(0,1fr)_2.75rem] max-sm:grid-cols-[minmax(0,1fr)_2.75rem]' : 'max-w-[27.125rem] grid-cols-[minmax(0,1fr)_2rem] max-lg:grid-cols-[minmax(0,1fr)_2.75rem]'} items-center gap-1.5">
		{#if switchable}
			<div bind:this={roleRow} role="radiogroup" aria-label="Role" class="grid h-8 grid-cols-2 rounded-xs border border-surface-600 bg-surface-800/80 text-xs font-semibold max-lg:h-11 max-sm:col-span-2 max-sm:text-base">
				{#each ROLES as r (r.label)}
					{@const on = shownSupport === r.support}
					<button type="button" role="radio" aria-checked={on} title={forRole(r.support) ? undefined : noRole(r.support)}
						class="cursor-pointer px-2.5 transition first:border-r first:border-surface-600 hover:bg-surface-700/80 {on ? `bg-surface-700/60 ${r.color}` : 'text-surface-300 hover:text-surface-50'}"
						onclick={() => pickRole(r.support)}>{r.label}</button>
				{/each}
			</div>
		{/if}
		<MenuPicker value={pending === null || pending === FORCING ? menuValue : pending} repick={!!forced} options={menuOptions} onpick={pickMenu} label="Loadout to simulate" full fitMenu mobileDetails>
			{#snippet trigger()}
				<!-- Same words for every choice ("Snapshot on 10-11 6620.18"), so picking one never resizes the button; the
				     menu has the full names. -->
				<span class="flex min-w-0 flex-row items-baseline gap-1.5 overflow-hidden text-xs max-sm:text-base" title={shownPick?.label}>
					<span class="shrink-0">Snapshot{shownPick?.note ? ' on' : ''}</span>
					{#if shownPick?.note}<span class="shrink-0 text-surface-300 tabular-nums">{shownPick.note}</span>{/if}
					{#if shownForced}<span class="shrink-0 font-semibold tabular-nums {shownForced.battlePoint.isSupport ? 'text-green-400' : 'text-red-400'}">≈{shownForced.combatPower?.score.toFixed(2)}</span>
					{:else if shownPick}<span class="shrink-0 font-semibold tabular-nums" style:color={shownPick.detail.color}>{shownPick.detail.label}</span>{/if}
				</span>
			{/snippet}
		</MenuPicker>
		{#if onreload}
			<button
				type="button"
				class="flex size-8 max-lg:size-11 shrink-0 items-center justify-center rounded-xs border border-surface-600 bg-surface-800/80 text-surface-200 transition hover:border-accent-500 hover:bg-surface-700/80 hover:text-surface-50 disabled:opacity-50"
				onclick={reload}
				disabled={reloading}
				title="Reload from lostark.bible"
				aria-label="Reload from lostark.bible"
			>
				<span class={reloading ? 'animate-spin' : ''}>↻</span>
			</button>
		{/if}
	</div>
	{#if shownForced}<p class="text-xs text-amber-300/90">{noRole(shownForced.battlePoint.isSupport)}</p>{/if}
	{#if reloadNote}
		<p role="status" class="text-xs {reloadNote.tone === 'ok' ? 'text-green-400' : reloadNote.tone === 'error' ? 'text-red-400' : 'text-amber-300/90'}">{reloadNote.text}</p>
	{/if}
{/if}
