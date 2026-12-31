// Decoding lostark.bible character data (the page's SvelteKit `__data.json`). Shared by the server
// loader and the browser paste flow; nothing here touches the network.

import type { CpDigest, CpDistribution } from '$lib/upgrade-planner/cp-distribution';
import { roleContradicted, withScoredRole } from '$lib/upgrade-planner/as-role';
import type { Loadout } from '$lib/upgrade-planner/types';

export const REGIONS = ['NA', 'CE'] as const;
export type Region = (typeof REGIONS)[number];

/** How long our server keeps a loaded character; the CDN can keep its copy as long again. */
export const CHARACTER_CACHE_SECONDS = 60;
/** After this long, a reload is sure to ask lostark.bible again. */
export const RELOAD_MINUTES = (2 * CHARACTER_CACHE_SECONDS) / 60;

/** What a failed lostark.bible answer means to the player. A 429 is its request limit: wait as long as it asks, or a minute. */
export function bibleErrorMessage(res: Response): string {
	if (res.status !== 429) return `lostark.bible returned ${res.status}`;
	const minutes = Math.max(1, Math.ceil(Number(res.headers.get('retry-after')) / 60) || 1);
	return `lostark.bible is getting too many requests. Try again in ${minutes === 1 ? 'a minute' : `${minutes} minutes`}.`;
}

export interface CharacterData {
	name: string;
	region: string;
	/** `rid` is the same for every character of a roster. */
	header: { rid?: number; ilvl?: number; class?: string; title?: string; guild?: { name?: string } | null } | null;
	/** The loadout being simulated: one of `loadouts`. */
	loadout: Loadout | null;
	/**
	 * bible's raid loadouts: the latest raid snapshot, and its estimated raid loadout ("raid_merged": the best gear
	 * it has seen, e.g. gems a snapshot caught unequipped). Missing on characters saved before they were kept.
	 */
	loadouts?: Partial<Record<LoadoutKind, Loadout>>;
	loadoutKind?: LoadoutKind;
	/** bible's loadouts for the role the character doesn't raid as now: never loaded, only kept with the earlier snapshots. */
	otherRole?: Partial<Record<LoadoutKind, Loadout>>;
	/** The class's Combat Power distribution, for "top X%" (missing on characters saved before it was kept). */
	cpDistribution?: CpDistribution | null;
}

/** The URL whose response a player copies into the paste box. Opening it is ordinary browsing. */
export const bibleDataUrl = (region: string, name: string) =>
	`https://lostark.bible/character/${encodeURIComponent(region)}/${encodeURIComponent(name)}/__data.json?x-sveltekit-invalidated=011`;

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
function unflatten(values: unknown[]): unknown {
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

/**
 * The raid snapshot for the other role than `current`. Often it's the same raid seen as the other role, not a build:
 * kept only when scored for its role, with other gear, or when nothing says which of the two roles is right.
 */
function otherRaid(all: Loadout[], current: Loadout | null): Loadout | undefined {
	if (!current) return undefined;
	const others = all.filter((l) => isSnapshot(l) && l.classification === 'most_recent_raid' && l.battlePoint.isSupport !== current.battlePoint.isSupport);
	const gear = JSON.stringify(current.items);
	return others.find(scoredForRole) ?? others.find((l) => raidsAsSupport(all) === undefined || JSON.stringify(l.items) !== gear);
}

/** The latest raid snapshot and bible's estimated raid loadout for the same role; the estimate is simulated by default. */
export function raidLoadouts(listed: Loadout[]): Pick<CharacterData, 'loadout' | 'loadouts' | 'loadoutKind' | 'otherRole'> {
	const contradicted = (l: Loadout) => l.type === 'ark_passive' && !!l.battlePoint && roleContradicted(l);
	// The same gear seen as both roles can carry one score: the view it isn't for is no build of its own.
	const isOtherView = (l: Loadout) => contradicted(l) && listed.some((o) => o.type === l.type && o.classification === l.classification && o.battlePoint &&
		o.battlePoint.isSupport !== l.battlePoint.isSupport && scoredForRole(o) && o.combatPower!.score === l.combatPower!.score);
	const all = listed.filter((l) => !isOtherView(l)).map((l) => (contradicted(l) ? withScoredRole(l) : l));
	const current = pickLoadout(all);
	const estimates = all.filter((l) => l.type === 'ark_passive' && l.battlePoint && l.classification === 'raid_merged');
	const best = (list: Loadout[]) => list.find(scoredForRole) ?? list[0];
	const estimated = best(estimates.filter((l) => estimateFits(l, all)));
	const otherRole: Partial<Record<LoadoutKind, Loadout>> = {};
	const otherCurrent = otherRaid(all, current), otherEstimated = best(estimates.filter((l) => !estimateFits(l, all)));
	if (otherCurrent) otherRole.current = otherCurrent;
	if (otherEstimated) otherRole.estimated = otherEstimated;
	const loadouts: Partial<Record<LoadoutKind, Loadout>> = {};
	if (current) loadouts.current = current;
	if (estimated) loadouts.estimated = estimated;
	const loadoutKind: LoadoutKind = estimated ? 'estimated' : 'current';
	return { loadout: loadouts[loadoutKind] ?? null, loadouts, loadoutKind, ...(otherCurrent || otherEstimated ? { otherRole } : {}) };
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
