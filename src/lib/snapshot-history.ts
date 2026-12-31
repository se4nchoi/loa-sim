// Earlier lostark.bible snapshots of each saved character, kept in this browser. bible only lists a character's
// latest raid snapshot and its current estimate, so gear the player has since swapped out (or that a snapshot caught
// unequipped) would otherwise be gone; keeping each one lets the player simulate from the snapshot that has it.

import type { CharacterData, LoadoutKind } from '$lib/bible-data';
import type { Loadout } from '$lib/upgrade-planner/types';
import { isStoredLoadout, storedRecord } from '$lib/stored-loadout';
import { withScoredRole } from '$lib/upgrade-planner/as-role';

const KEY = 'loa-sim:snapshots';
/** Per character, newest kept. A loadout is roughly 15–40 KB, so this stays well inside browser storage. */
export const MAX_SNAPSHOTS = 8;

export interface Snapshot {
	/** Which of bible's loadouts it was, e.g. "current:1760000000000:6620.18". */
	id: string;
	kind: LoadoutKind;
	/** When bible last took it (the loadout's lastUpdated), else when it was loaded here. */
	takenAt: number;
	/** The gear's fingerprint (see gearKey); missing on entries saved before it was kept. */
	gear?: string;
	loadout: Loadout;
}

type Store = Record<string, Snapshot[]>;

export const snapshotId = (kind: LoadoutKind, l: Loadout) => `${kind}:${l.lastUpdated ?? 0}:${l.combatPower?.score ?? 0}:${gearKey(l)}`;

/**
 * What makes two snapshots the same: the same gear (items, gems, ark grid, engravings, karma) at the same CP, not when
 * bible took it. bible re-snapshots and rebuilds its estimate without changes, which would otherwise fill the history
 * with copies. CP is part of it because it also moves with things outside that gear (cards, collections, Paradise,
 * ark passive), and such a change is a different snapshot. A short FNV-1a hash, so entries stay small.
 */
export function gearKey(l: Loadout): string {
	const text = JSON.stringify([l.classId, l.combatPower?.score ?? null, l.items ?? [], l.gems ?? [], l.arkGridCores ?? [], l.engravings ?? [], l.karma ?? null, l.battlePoint, l.stats ?? []]);
	let h = 0x811c9dc5;
	for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
	return `${GEAR_VERSION}${h.toString(36)}:${text.length}`;
}
/** Bumped when gearKey changes, so kept fingerprints from before are worked out again. */
const GEAR_VERSION = 'g3:';
export const gearOf = (s: Snapshot) => (s.gear?.startsWith(GEAR_VERSION) ? s.gear : gearKey(s.loadout));

function read(): Store {
	try {
		const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
  if (!storedRecord(v)) return {};
  return Object.fromEntries(Object.entries(v).flatMap(([key, list]) => !Array.isArray(list) ? [] : [[key,
   list.filter((s) => storedRecord(s) && typeof s.id === 'string' && ['current', 'estimated'].includes(String(s.kind)) &&
    typeof s.takenAt === 'number' && Number.isFinite(s.takenAt) && (s.gear === undefined || typeof s.gear === 'string') &&
    isStoredLoadout(s.loadout)).map((s) => {
     const loadout = withScoredRole(s.loadout as Loadout);
     return loadout === s.loadout ? s : { ...s, loadout, gear: undefined };
    })
  ]])) as Store;
	} catch {
		return {};
	}
}

/** Whether every newer snapshot is for the other role: a DPS/support switcher's only way back to this build. */
const isOtherBuild = (s: Snapshot, list: Snapshot[]) => {
	const newer = list.filter((o) => o.takenAt > s.takenAt);
	return newer.length > 0 && newer.every((o) => o.loadout.battlePoint.isSupport !== s.loadout.battlePoint.isSupport);
};

/** Writes, dropping the oldest snapshots across all characters while storage is full; a switcher's other build goes last. */
function write(store: Store) {
	for (;;) {
		try {
			localStorage.setItem(KEY, JSON.stringify(store));
			return;
		} catch {
			const oldest = Object.entries(store)
				.flatMap(([key, list]) => list.map((s) => ({ key, s, other: isOtherBuild(s, list) })))
				.sort((a, b) => Number(a.other) - Number(b.other) || a.s.takenAt - b.s.takenAt)[0];
			if (!oldest) return; // storage blocked (private mode): nothing to keep
			store[oldest.key] = store[oldest.key].filter((s) => s !== oldest.s);
			if (!store[oldest.key].length) delete store[oldest.key];
		}
	}
}

/** The newest snapshots (from a newest-first list), always with the latest of each role: a support's DPS loads must not push out its support build. */
function newest(list: Snapshot[]): Snapshot[] {
	const kept = list.slice(0, MAX_SNAPSHOTS);
	const other = list.slice(MAX_SNAPSHOTS).find((s) => kept.every((k) => k.loadout.battlePoint.isSupport !== s.loadout.battlePoint.isSupport));
	return other ? [...kept.slice(0, -1), other] : kept;
}

/**
 * Adds the loadouts in a load whose gear isn't kept yet. Gear that is (bible re-snapshotted it unchanged) only moves
 * that entry's date up, keeping its id so a choice of it still holds.
 */
export function recordSnapshots(key: string, data: Pick<CharacterData, 'loadouts'>, now = Date.now()) {
	const store = read();
	// Older entries were kept per snapshot time: fold copies of the same gear into the newest.
	const list: Snapshot[] = [];
	for (const s of (store[key] ?? []).toSorted((a, b) => b.takenAt - a.takenAt)) if (!list.some((k) => gearOf(k) === gearOf(s))) list.push(s);
	let changed = list.length !== (store[key]?.length ?? 0);
	for (const kind of ['current', 'estimated'] as const) {
		const loadout = data.loadouts?.[kind];
		// An imported simulation can be the gear scored as the other role: no real snapshot.
		if (!isStoredLoadout(loadout) || loadout.forced) continue;
		const gear = gearKey(loadout);
		const takenAt = loadout.lastUpdated ?? now;
		const same = list.find((s) => gearOf(s) === gear);
		if (same) {
			if (takenAt > same.takenAt) ((same.takenAt = takenAt), (changed = true));
			if (same.gear !== gear) ((same.gear = gear), (changed = true));
			continue;
		}
		list.push({ id: snapshotId(kind, loadout), kind, takenAt, gear, loadout });
		changed = true;
	}
	if (!changed) return;
	store[key] = newest(list.sort((a, b) => b.takenAt - a.takenAt));
	write(store);
}

/** A character's kept snapshots, newest first. */
export const listSnapshots = (key: string): Snapshot[] => read()[key] ?? [];

/** What the snapshot menu switches to for a role: bible's own loadout for it (the chosen kind first), else the newest kept snapshot. */
export function choiceForRole(support: boolean, loadouts: CharacterData['loadouts'], chosen: LoadoutKind | undefined, older: Snapshot[]): LoadoutKind | `snap:${string}` | undefined {
	const kinds: LoadoutKind[] = chosen === 'current' ? ['current', 'estimated'] : ['estimated', 'current'];
	const kind = kinds.find((k) => loadouts?.[k]?.battlePoint.isSupport === support && !loadouts[k]!.forced);
	const kept = older.filter((s) => s.loadout.battlePoint.isSupport === support).sort((a, b) => b.takenAt - a.takenAt)[0];
	return kind ?? (kept && `snap:${kept.id}`);
}

export const findSnapshot = (key: string, id: string) => listSnapshots(key).find((s) => s.id === id) ?? null;

export function removeSnapshot(key: string, id: string) {
	const store = read();
	const list = store[key]?.filter((s) => s.id !== id);
	if (!list || list.length === store[key].length) return;
	if (list.length) store[key] = list;
	else delete store[key];
	write(store);
}

export function forgetSnapshots(key: string) {
	const store = read();
	if (!(key in store)) return;
	delete store[key];
	write(store);
}

