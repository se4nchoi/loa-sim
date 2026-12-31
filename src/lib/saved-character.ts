// Characters a player pasted, kept in their browser so return visits open straight into the simulator.
// Several characters can be kept; the most recently loaded comes first.

import { estimateFits, type CharacterData, type LoadoutKind } from '$lib/bible-data';
import { findSnapshot, forgetSnapshots, gearKey, gearOf, listSnapshots, recordSnapshots, removeSnapshot, type Snapshot } from '$lib/snapshot-history';
import { isStoredLoadout, storedRecord } from '$lib/stored-loadout';
import { withScoredRole } from '$lib/upgrade-planner/as-role';
import type { Loadout } from '$lib/upgrade-planner/types';

const KEY = 'loa-sim:characters';
const LEGACY_KEY = 'loa-eff:character';
const MAX_SAVED = 24;
/** Characters shown in the simulator, newest first by first view (viewing one already listed keeps its place). */
const RECENT_KEY = 'loa-sim:recent';
/** The character last shown, so the Simulator tab returns to it. */
const LAST_KEY = 'loa-sim:last-viewed';
export const MAX_RECENT = 12;

export interface SavedCharacter extends CharacterData {
	savedAt: number;
	/** Only on saves from before loads always followed bible: when it last listed an estimate kept past that. */
	estimatedAt?: number;
	/** Set while an earlier kept snapshot is simulated (see snapshot-history); `loadout` is then that snapshot. */
	snapshotId?: string;
}

export const characterKey = (c: { region: string; name: string }) => `${c.region}/${c.name}`.toLowerCase();

/** `dropped` collects the estimates a repair takes out of a character, for the caller to keep. */
function storedCharacters(value: unknown, dropped: { key: string; estimated: Loadout; at: number }[] = []): SavedCharacter[] {
 if (!Array.isArray(value)) return [];
 return value.flatMap((v) => {
  if (!storedRecord(v) || typeof v.name !== 'string' || !v.name || typeof v.region !== 'string' || !v.region) return [];
  const loadouts = storedRecord(v.loadouts) ? Object.fromEntries(Object.entries(v.loadouts)
   .filter(([kind, l]) => ['current', 'estimated'].includes(kind) && isStoredLoadout(l)).map(([kind, l]) => [kind, withScoredRole(l as Loadout)])) : undefined;
  const selectedValid = isStoredLoadout(v.loadout);
  const preferred = v.loadoutKind === 'estimated' ? 'estimated' : 'current';
  const fallbackKind = loadouts?.[preferred] ? preferred : loadouts?.current ? 'current' : loadouts?.estimated ? 'estimated' : undefined;
  const loadout = selectedValid ? withScoredRole(v.loadout as Loadout) : fallbackKind ? loadouts![fallbackKind] : null;
  const entry = { ...v, loadout, ...(v.loadouts !== undefined ? { loadouts } : {}),
   savedAt: typeof v.savedAt === 'number' && Number.isFinite(v.savedAt) ? v.savedAt : 0 } as SavedCharacter;
  if (!selectedValid) {
   delete entry.snapshotId;
   if (fallbackKind) entry.loadoutKind = fallbackKind;
  }
  // Saved before loads always followed bible: an estimate for the other role, or one bible had stopped listing, could
  // stay loaded. It moves to the kept snapshots (see read).
  const { current, estimated } = entry.loadouts ?? {};
  const outdated = !!entry.estimatedAt && entry.estimatedAt < entry.savedAt;
  if (current && estimated && (outdated || !estimateFits(estimated, [current]))) {
   dropped.push({ key: characterKey(entry), estimated, at: entry.estimatedAt ?? entry.savedAt });
   entry.loadouts = { current };
   delete entry.estimatedAt;
   if (entry.loadoutKind === 'estimated' && !entry.snapshotId) entry.loadout = current;
   entry.loadoutKind = 'current';
  }
  return [entry];
 });
}

function read(): SavedCharacter[] {
	// sessionStorage only holds a list while localStorage refused the last write (see write): that copy is the newer one.
	for (const store of [() => sessionStorage, () => localStorage]) {
		try {
			const raw = store().getItem(KEY);
   if (raw) {
    const value = JSON.parse(raw);
    if (Array.isArray(value)) {
     const dropped: { key: string; estimated: Loadout; at: number }[] = [];
     const list = storedCharacters(value, dropped);
     // Saved back at once, so an estimate the player then erases doesn't return.
     if (dropped.length) {
      for (const d of dropped) recordSnapshots(d.key, { loadouts: { estimated: d.estimated } }, d.at);
      write(list);
     }
     return list;
    }
   }
			// One-time migration from the single-character format.
			const legacy = store().getItem(LEGACY_KEY);
   if (legacy) return storedCharacters([JSON.parse(legacy)]);
		} catch {
			/* try the next store */
		}
	}
	return [];
}

function write(list: SavedCharacter[]) {
	const json = JSON.stringify(list.slice(0, MAX_SAVED));
	try {
		localStorage.setItem(KEY, json);
		localStorage.removeItem(LEGACY_KEY);
		try { sessionStorage.removeItem(KEY); } catch { /* nothing kept there */ }
	} catch {
		// Storage full or blocked (private mode): keep it for this visit at least.
		try {
			sessionStorage.setItem(KEY, json);
		} catch {
			/* nothing else to try */
		}
	}
}

/**
 * Saves a load. What bible lists now is always what's shown, also when it scores lower than before (gear can go down
 * too, e.g. gems swapped to another character). A load only adds to what this browser keeps: the snapshots already here
 * go into the history first, so nothing is lost, and bible's loadouts for the character's other role join them. A
 * snapshot picked from the history afterwards stays picked on later visits, until the next load.
 */
export function saveCharacter({ otherRole, ...data }: CharacterData) {
	const now = Date.now();
	const entry: SavedCharacter = { ...data, savedAt: now };
	const key = characterKey(data);
	const prev = read().find((c) => characterKey(c) === key);
	if (prev) recordSnapshots(key, prev, prev.savedAt);
	if (otherRole) recordSnapshots(key, { loadouts: otherRole }, now);
	recordSnapshots(key, entry, now);
	write([entry, ...read().filter((c) => characterKey(c) !== key)]);
}

export const listSavedCharacters = (): SavedCharacter[] => read().sort((a, b) => b.savedAt - a.savedAt);

/** A saved character by key, or the most recent one. */
export function loadSavedCharacter(key?: string | null): SavedCharacter | null {
	const list = listSavedCharacters();
	if (!key) {
		let last: string | undefined;
		try {
			last = localStorage.getItem(LAST_KEY) ?? recentKeys()[0];
		} catch {
			/* storage blocked */
		}
		return list.find((c) => characterKey(c) === last) ?? list[0] ?? null;
	}
	return list.find((c) => characterKey(c) === key.toLowerCase()) ?? null;
}

/** Keys of the characters last viewed in the simulator, newest first. */
export function recentKeys(): string[] {
	try {
		const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
		return Array.isArray(v) ? v.filter((k): k is string => typeof k === 'string') : [];
	} catch {
		return [];
	}
}

export function rememberViewed(key: string) {
	const k = key.toLowerCase();
	try {
		localStorage.setItem(LAST_KEY, k);
		const recent = recentKeys();
		// Stable order: no jumping when switching between characters already in the row.
		if (!recent.includes(k)) localStorage.setItem(RECENT_KEY, JSON.stringify([k, ...recent].slice(0, MAX_RECENT)));
	} catch {
		/* storage blocked: the tab falls back to the most recently loaded */
	}
}

export function removeSavedCharacter(key: string) {
	write(read().filter((c) => characterKey(c) !== key.toLowerCase()));
	forgetSnapshots(key.toLowerCase());
	try {
		localStorage.removeItem(`loa-sim:part2:${key.toLowerCase()}`);
	} catch {
		/* storage blocked */
	}
}

/** Switches a saved character between its estimated raid loadout and its latest raid snapshot. */
export function setLoadoutKind(key: string, kind: LoadoutKind): SavedCharacter | null {
	const list = read();
	const entry = list.find((c) => characterKey(c) === key.toLowerCase());
	const loadout = entry?.loadouts?.[kind];
	if (!entry || !loadout) return null;
	entry.loadout = loadout;
	entry.loadoutKind = kind;
	delete entry.snapshotId;
	write(list);
	return entry;
}

/** Simulates an earlier kept snapshot of a saved character (until it's switched back or loaded again). */
export function setSnapshot(key: string, id: string): SavedCharacter | null {
	const list = read();
	const entry = list.find((c) => characterKey(c) === key.toLowerCase());
	const snapshot = entry && findSnapshot(characterKey(entry), id);
	if (!entry || !snapshot) return null;
	entry.loadout = snapshot.loadout;
	entry.snapshotId = id;
	write(list);
	return entry;
}

/** Simulates the chosen snapshot scored as the other role (as-role.ts), until another is picked or the character is loaded again. */
export function setForced(key: string, loadout: Loadout): SavedCharacter | null {
	const list = read();
	const entry = list.find((c) => characterKey(c) === key.toLowerCase());
	if (!entry) return null;
	entry.loadout = loadout;
	write(list);
	return entry;
}

/** Erases a kept snapshot; if it was being simulated, the character goes back to its chosen bible loadout. */
export function eraseSnapshot(key: string, id: string): SavedCharacter | null {
	removeSnapshot(key.toLowerCase(), id);
	const list = read();
	const entry = list.find((c) => characterKey(c) === key.toLowerCase());
	if (!entry) return null;
	if (entry.snapshotId === id) {
		entry.loadout = entry.loadouts?.[entry.loadoutKind ?? 'current'] ?? entry.loadout;
		delete entry.snapshotId;
		write(list);
	}
	return entry;
}

const bibleGear = (c: SavedCharacter) => (['current', 'estimated'] as const).flatMap((k) => (c.loadouts?.[k] ? [gearKey(c.loadouts[k]!)] : []));

/** Kept snapshots other than bible's two current loadouts. Characters saved before history existed start theirs here.
 *  Null when the chosen one was folded into a copy of the same gear: go back to bible's loadout then. */
export function olderSnapshots(c: SavedCharacter): Snapshot[] | null {
	const key = characterKey(c);
	recordSnapshots(key, c, c.savedAt);
	const kept = listSnapshots(key);
	if (c.snapshotId && !kept.some((s) => s.id === c.snapshotId)) return null;
	// Same gear as one of bible's two (re-snapshotted unchanged) isn't listed twice.
	const listed = new Set(bibleGear(c));
	return kept.filter((s) => !listed.has(gearOf(s)) || s.id === c.snapshotId);
}

/** The gear this browser has of a character, to tell whether a reload brought something new. */
export const knownGear = (c: SavedCharacter) => new Set([...listSnapshots(characterKey(c)).map(gearOf), ...bibleGear(c)]);
export const bringsNewGear = (data: CharacterData, known: Set<string>) =>
	[data.loadouts, data.otherRole].some((of) => Object.values(of ?? {}).some((l) => !known.has(gearKey(l))));
