// The snapshots this browser has of the character in a report, sent with it: which role, score and date each one has
// is what a wrong CP or role usually comes down to.

import { listSavedCharacters, characterKey, type SavedCharacter } from '$lib/saved-character';
import { gearKey, gearOf, listSnapshots } from '$lib/snapshot-history';
import { MAX_REPORT_SNAPSHOTS, type ReportSnapshot } from '$lib/report';
import type { Loadout } from '$lib/upgrade-planner/types';

/** The saved character a player typed: "CE / Pinnball", "ce/pinnball" or just "Pinnball". */
export function typedCharacter(typed: string, saved: SavedCharacter[] = listSavedCharacters()): SavedCharacter | undefined {
	const m = typed.trim().toLowerCase().match(/^(?:(na|ce)(?:\s*[/-]\s*|\s+))?([^\s/]+)$/);
	const found = m ? saved.filter((c) => c.name.toLowerCase() === m[2] && (!m[1] || c.region.toLowerCase() === m[1])) : [];
	// The same name in both regions: which one isn't known.
	return found.length === 1 ? found[0] : undefined;
}

export function reportSnapshots(c: SavedCharacter): ReportSnapshot[] {
	const row = (source: ReportSnapshot['source'], l: Loadout, shown: boolean, at = l.lastUpdated): ReportSnapshot => ({
		source,
		support: l.battlePoint.isSupport,
		cp: l.combatPower?.score,
		cpId: l.combatPower?.id,
		at,
		shown: shown || undefined,
		corrected: (!l.forced && l.roleCorrected) || undefined
	});
	const listed = (['estimated', 'current'] as const).flatMap((k) => (c.loadouts?.[k] && !c.loadouts[k]!.forced ? [{ k, l: c.loadouts[k]! }] : []));
	const known = new Set(listed.map(({ l }) => gearKey(l)));
	const rows = [
		...listed.map(({ k, l }) => row(k, l, !c.snapshotId && !c.loadout?.forced && (c.loadoutKind ?? 'current') === k)),
		...listSnapshots(characterKey(c)).filter((s) => !known.has(gearOf(s)) || s.id === c.snapshotId)
			.map((s) => row(s.kind === 'estimated' ? 'saved estimated' : 'saved current', s.loadout, s.id === c.snapshotId && !c.loadout?.forced, s.takenAt))
	];
	if (c.loadout?.forced) rows.unshift(row('forced', c.loadout, true));
	return rows.slice(0, MAX_REPORT_SNAPSHOTS);
}
