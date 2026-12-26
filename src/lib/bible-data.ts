// Decoding lostark.bible character data (the page's SvelteKit `__data.json`). Shared by the server
// loader and the browser paste flow; nothing here touches the network.

import type { CpDigest, CpDistribution } from '$lib/upgrade-planner/cp-distribution';
import type { Loadout } from '$lib/upgrade-planner/types';

export const REGIONS = ['NA', 'CE'] as const;
export type Region = (typeof REGIONS)[number];

/** How long our server keeps a loaded character; the CDN can keep its copy as long again. */
export const CHARACTER_CACHE_SECONDS = 60;
/** After this long, a reload is sure to ask lostark.bible again. */
export const RELOAD_MINUTES = (2 * CHARACTER_CACHE_SECONDS) / 60;

export interface CharacterData {
	name: string;
	region: string;
	header: { ilvl?: number; class?: string; title?: string; guild?: { name?: string } | null } | null;
	/** The loadout being simulated: one of `loadouts`. */
	loadout: Loadout | null;
	/**
	 * bible's raid loadouts: the latest raid snapshot, and its estimated raid loadout ("raid_merged": the best gear
	 * it has seen, e.g. gems a snapshot caught unequipped). Missing on characters saved before they were kept.
	 */
	loadouts?: Partial<Record<LoadoutKind, Loadout>>;
	loadoutKind?: LoadoutKind;
	/** bible's estimate for the role the character doesn't raid as now: never loaded, only kept with the earlier snapshots. */
	otherRole?: Loadout;
	/** The class's Combat Power distribution, for "top X%" (missing on characters saved before it was kept). */
	cpDistribution?: CpDistribution | null;
}

/** The URL whose response a player copies into the paste box. Opening it is ordinary browsing. */
export const bibleDataUrl = (region: string, name: string) =>
	`https://lostark.bible/character/${encodeURIComponent(region)}/${encodeURIComponent(name)}/__data.json?x-sveltekit-invalidated=011`;

/**
 * A loadout snapshot LOA Logs links each clear to ("v3/<64 hex>", its `loadout_hash`) that we can read. Runs from before
 * late March 2026 carry v1/v2 hashes, which Mathi's loadout API doesn't serve: those count as runs without a snapshot,
 * so the loaded gear stands in instead of an error.
 */
export const isSnapshotHash = (hash: string) => /^v3\/[0-9a-f]{64}$/.test(hash);
export const bibleSnapshotUrl = (hash: string) => {
	if (!isSnapshotHash(hash)) throw new Error('Unsupported snapshot version');
	return `https://loadout.mathi.moe/v3/loadouts/by-hash/${hash.slice(3)}`;
};
export const bibleSnapshotPage = (hash: string) => `https://lostark.bible/character/snapshot/${hash}`;

/** The gear a clear was played with: lostark.bible's snapshot of it. It has no battle point parts or stats, so it isn't a
 *  full Loadout (the Simulator can't score it on its own); it's compared with the loadout being simulated. */
export type ClearSnapshot = Pick<Loadout, 'classId' | 'items' | 'gems' | 'arkGridCores' | 'engravings' | 'karma'> & {
	combatPower?: { id: number; score: number } | null;
	arkPassive?: Record<string, { id: number; level: number }[]> | null;
	cards?: unknown;
	elixirs?: unknown;
	transcendences?: unknown;
	/** Original endpoint payload, including skills/tripods and unmodeled or future fields. */
	raw?: Record<string, unknown>;
};

export const bibleCharacterUrl = (region: string, name: string) =>
	`https://lostark.bible/character/${encodeURIComponent(region)}/${encodeURIComponent(name)}`;

/** Game naming convention: first letter upper case, the rest lower case ("sOULSHAN" → "Soulshan", "élan" → "Élan"). */
export const normalizeName = (name: string) => {
	const chars = [...name.trim()];
	return chars.length ? chars[0].toLocaleUpperCase() + chars.slice(1).join('').toLocaleLowerCase() : '';
};

/** Accepts "Name", or a lostark.bible character URL (with or without the data suffix). */
export function parseCharacterInput(input: string, fallbackRegion: Region): { region: Region; name: string } | null {
	const text = input.trim();
	if (!text) return null;
	const m = text.match(/lostark\.bible\/character\/([A-Za-z]+)\/([^/?#\s]+)/);
	if (m) {
		const region = m[1].toUpperCase();
		if (!(REGIONS as readonly string[]).includes(region)) return null;
		return { region: region as Region, name: normalizeName(decodeURIComponent(m[2])) };
	}
	if (/[/\s]/.test(text)) return null;
	return { region: fallbackRegion, name: normalizeName(text) };
}

/** SvelteKit serializes page data with devalue's flat format: values reference each other by index. */
export function unflatten(values: unknown[]): unknown {
	const hydrated: unknown[] = new Array(values.length);
	const done = new Set<number>();
	const special: Record<number, unknown> = { [-1]: undefined, [-3]: NaN, [-4]: Infinity, [-5]: -Infinity, [-6]: -0 };
	const hydrate = (i: number): unknown => {
		if (i in special) return special[i];
		if (done.has(i)) return hydrated[i];
		done.add(i);
		const v = values[i];
		if (v === null || typeof v !== 'object') return (hydrated[i] = v);
		if (Array.isArray(v)) {
			if (typeof v[0] === 'string') {
				if (v[0] === 'Date') return (hydrated[i] = new Date(v[1] as string));
				throw new Error(`Unsupported devalue tag ${v[0]}`);
			}
			const arr: unknown[] = (hydrated[i] = []);
			for (const j of v as number[]) arr.push(hydrate(j));
			return arr;
		}
		const obj: Record<string, unknown> = (hydrated[i] = {});
		for (const [k, j] of Object.entries(v as Record<string, number>)) obj[k] = hydrate(j);
		return obj;
	};
	return hydrate(0);
}

type DataNode = { type: string; data?: unknown[] };

/** Turns a parsed snapshot `__data.json` body into the clear's snapshot. */
export function decodeSnapshot(body: unknown): ClearSnapshot {
	const b = body as { type?: string; nodes?: (DataNode | null)[] } | null;
	if (!b || b.type !== 'data' || !Array.isArray(b.nodes)) throw new Error('lostark.bible sent something unexpected');
	for (const n of b.nodes) {
		if (n?.type !== 'data' || !Array.isArray(n.data)) continue;
		const page = unflatten(n.data) as { snapshot?: ClearSnapshot } | null;
		if (page?.snapshot && typeof page.snapshot === 'object') return page.snapshot;
	}
	throw new Error('That snapshot has no gear on lostark.bible');
}

/** Turns a parsed `__data.json` body into character data. Throws a player-readable message on bad input. */
export function decodeCharacterData(body: unknown, name: string, region: string): CharacterData {
	const b = body as { type?: string; nodes?: (DataNode | null)[] } | null;
	if (!b || b.type !== 'data' || !Array.isArray(b.nodes))
		throw new Error("That doesn't look like lostark.bible character data. Copy the whole page from the data link.");
	const nodes = b.nodes.filter((n): n is DataNode & { data: unknown[] } => n?.type === 'data' && Array.isArray(n.data));
	const pages = nodes.map((n) => unflatten(n.data) as Record<string, unknown>);
	const layout = pages.find((p) => 'header' in p) as { header?: CharacterData['header'] } | undefined;
	const page = pages.find((p) => 'loadouts' in p) as
		| { loadouts?: Loadout[]; combatPowerDistribution?: Record<string, Record<string, CpDigest>> }
		| undefined;
	if (!page) throw new Error('No character found in that data. Check the name and region, then copy it again.');
	return {
		name,
		region,
		header: layout?.header ?? null,
		...raidLoadouts(page.loadouts ?? []),
		cpDistribution: distributionOf(page.combatPowerDistribution)
	};
}

export type LoadoutKind = 'estimated' | 'current';

const isSnapshot = (l: Loadout) => l.type === 'ark_passive' && !!l.battlePoint && l.classification !== 'raid_merged';

/** Scored by the game, for the role its battle points are for (score id 2 = support). */
const scoredForRole = (l: Loadout) =>
	!!l.combatPower?.score && (l.combatPower.id === undefined || (l.combatPower.id === 2) === l.battlePoint.isSupport);

/**
 * Whether the character raids as support; undefined when its raid snapshots don't say. Support classes can come with
 * a raid snapshot per role (the scored one is the build), and with chaos dungeon snapshots or estimates for the other one.
 * With a raid snapshot per role and neither scored, the scored estimate says which.
 */
function raidsAsSupport(loadouts: Loadout[]): boolean | undefined {
	const raids = loadouts.filter((l) => isSnapshot(l) && l.classification === 'most_recent_raid');
	const scored = raids.find(scoredForRole);
	if (scored) return scored.battlePoint.isSupport;
	if (raids.every((l) => l.battlePoint.isSupport === raids[0].battlePoint.isSupport)) return raids[0]?.battlePoint.isSupport;
	const estimates = loadouts.filter((l) => l.type === 'ark_passive' && l.battlePoint && l.classification === 'raid_merged' && scoredForRole(l));
	return estimates.every((l) => l.battlePoint.isSupport === estimates[0].battlePoint.isSupport) ? estimates[0]?.battlePoint.isSupport : undefined;
}

/** Whether an estimate is for the role of these snapshots, so a support is never simulated from a dealer estimate. */
export function estimateFits(estimated: Loadout, snapshots: Loadout[]): boolean {
	const support = raidsAsSupport(snapshots);
	return support === undefined || estimated.battlePoint.isSupport === support;
}

/** The latest raid snapshot and bible's estimated raid loadout for the same role; the estimate is simulated by default. */
export function raidLoadouts(all: Loadout[]): Pick<CharacterData, 'loadout' | 'loadouts' | 'loadoutKind' | 'otherRole'> {
	const current = pickLoadout(all);
	const estimates = all.filter((l) => l.type === 'ark_passive' && l.battlePoint && l.classification === 'raid_merged');
	const best = (list: Loadout[]) => list.find(scoredForRole) ?? list[0];
	const estimated = best(estimates.filter((l) => estimateFits(l, all)));
	const otherRole = best(estimates.filter((l) => !estimateFits(l, all)));
	const loadouts: Partial<Record<LoadoutKind, Loadout>> = {};
	if (current) loadouts.current = current;
	if (estimated) loadouts.estimated = estimated;
	const loadoutKind: LoadoutKind = estimated ? 'estimated' : 'current';
	return { loadout: loadouts[loadoutKind] ?? null, loadouts, loadoutKind, ...(otherRole ? { otherRole } : {}) };
}

/**
 * The ark passive loadout to simulate. Support classes come with two (scored as support and as dealer); only the
 * one matching the character's build has the in-game score, so a DPS-build Bard is simulated as a dealer.
 * Bible also keeps separate raid and chaos dungeon snapshots, both scored; the raid build wins, then the newest.
 * That holds when the raid snapshot has no score yet: a scored snapshot for the other role must not replace it.
 */
export function pickLoadout(loadouts: Loadout[]): Loadout | null {
	const support = raidsAsSupport(loadouts);
	const ap = loadouts.filter((l) => isSnapshot(l) && (support === undefined || l.battlePoint.isSupport === support));
	const scored = ap.filter(scoredForRole);
	const isRaid = (l: Loadout) => l.classification === 'most_recent_raid';
	return (
		scored.find(isRaid) ??
		(support === undefined ? undefined : ap.find(isRaid)) ??
		scored.sort((a, b) => (b.lastUpdated ?? 0) - (a.lastUpdated ?? 0))[0] ??
		ap[0] ??
		null
	);
}

function distributionOf(raw: Record<string, Record<string, CpDigest>> | undefined): CpDistribution | null {
	const [classId, digests] = Object.entries(raw ?? {})[0] ?? [];
	return classId && digests && typeof digests === 'object' ? { classId, digests } : null;
}

/** Parses what a player pasted (the raw text of the data link). */
export function parsePastedData(text: string, name: string, region: string): CharacterData {
	let body: unknown;
	try {
		body = JSON.parse(text.trim());
	} catch {
		throw new Error('The pasted text isn\'t complete. Open the data link, press Ctrl+A then Ctrl+C, and paste again.');
	}
	return decodeCharacterData(body, name, region);
}
