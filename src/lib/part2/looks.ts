// Names, colors and icons of part 2 gear.

import { bracerLook, iconUrl, itemLook, type ItemLook } from '../upgrade-planner/icons';
import { SIDEREAL_ITEMS } from '../upgrade-planner/sidereal-data';
import type { Loadout } from '../upgrade-planner/types';
import type { Part2Grade, Part2Slot } from './convert';

export const GRADES: Record<Part2Grade, { label: string; index: number; color: string }> = {
	common: { label: 'Common', index: 0, color: '#b8b8b8' },
	uncommon: { label: 'Uncommon', index: 1, color: '#8df901' },
	rare: { label: 'Rare', index: 2, color: '#4dafff' },
	epic: { label: 'Epic', index: 3, color: '#d76cf5' },
	legendary: { label: 'Legendary', index: 4, color: '#f99200' },
	relic: { label: 'Relic', index: 5, color: '#ff7a3d' },
	ancient: { label: 'Ancient', index: 6, color: '#e3c7a1' },
	sidereal: { label: 'Sidereal', index: 7, color: '#3cf2e6' }
};

/** `infusion`: Elgic levels above the equipped Sidereal weapon's. */
export function equippedLook(l: Loadout, slot: string, infusion = 0): ItemLook {
	const id = l.items?.find((i) => i.slot === slot)?.id;
	const sidereal = id === undefined ? undefined : (SIDEREAL_ITEMS[id + infusion * 1000] ?? SIDEREAL_ITEMS[id]);
	const look = sidereal ? { ...itemLook(id), icon: iconUrl(sidereal.icon) } : itemLook(id);
	if (slot !== 'bracelet' || look.icon || id === undefined) return look;
	// Some bracelets aren't in the item data. Those that are: Ancient ids start with 2134, Relic ones with 2133.
	const ancient = String(id).startsWith('2134');
	return { ...look, icon: iconUrl(ancient ? 'Acc_327' : 'Acc_328'), grade: look.grade ?? (ancient ? GRADES.ancient.index : GRADES.relic.index) };
}

/** New slots have one icon per grade from epic up; Vambraces and Belt also differ by class. */
export function part2Icon(l: Loadout, s: Part2Slot): string | undefined {
	if (!['vambraces', 'belt', 'sigil', 'halidom'].includes(s.id)) return equippedLook(l, s.id).icon;
	const grade = (['epic', 'legendary', 'relic', 'ancient'] as const).find((g) => g === s.piece?.grade) ?? 'epic';
	if (s.id === 'sigil' || s.id === 'halidom') return iconUrl(`acc_${(s.id === 'sigil' ? 500 : 400) + GRADES[grade].index - 2}`);
	if (s.id === 'vambraces') return bracerLook(l.classId, grade).icon;
	// Same numbering as Vambraces, but the CDN has no legendary belts.
	return bracerLook(l.classId, grade === 'legendary' ? 'epic' : grade).icon?.replaceAll('bracer', 'belt');
}

/** Sigil scrolls have one per grade, 1–21. */
export const sigilScrollIcon = (grade: number) => iconUrl(`Use_15_${187 + grade}`);
/** Scroll icons run by kind, then grade. */
export const scrollIcon = (slot: string, grade: number) => iconUrl(`Use_15_${(slot === 'neck' ? 163 : slot.startsWith('ear') ? 169 : 175) + grade}`);
