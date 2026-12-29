// The effect each refine level gives an Ancient item or Sidereal weapon. Pure.
//
// From 158 Ancient items of 182 public KR characters and the options lopec.kr lists (2026-12-29). A conversion's lines are
// almost all the lowest flat Attack Power; better ones are rolled later. The names are translated from Korean.

import type { AccessoryRole, Part2Slot, Part2SlotId } from './convert';

/** `focus` is Maximization or Proficiency (Blessing or Stigma for supports), all worth the same per point. */
export type RefineEffect = 'attack' | 'weapon' | 'stat' | 'focus';
/** `roll` from best (0) to worst (3). */
export interface RefineLine { effect: RefineEffect; roll: number }
export const REFINE_ROLLS = ['Top', 'High', 'Mid', 'Low'] as const;
/** What a conversion gives on every line. */
export const DEFAULT_REFINE_LINE: RefineLine = { effect: 'attack', roll: 3 };

/** Lines 3 and 5 roll Maximization or Proficiency instead of main stat, and more Weapon Power. */
export const isFocusLine = (line: number) => line === 2 || line === 4;
export const refineEffects = (line: number): readonly RefineEffect[] => (isFocusLine(line) ? ['focus', 'weapon', 'attack'] : ['weapon', 'attack', 'stat']);

/** Best roll on armor and accessories; weapons and artifacts give three times as much. */
const BEST: Record<RefineEffect, number> = { attack: 600, weapon: 0.3, stat: 3900, focus: 15 };
const BEST_FOCUS_LINE_WEAPON = 0.4;
const ROLL_SHARE = [1, 2 / 3, 0.6, 1 / 3];
const TRIPLED = new Set<Part2SlotId>(['weapon', 'vambraces', 'sigil', 'halidom']);
const ACCESSORIES = new Set<Part2SlotId>(['neck', 'ear1', 'ear2', 'finger1', 'finger2', 'bracelet', 'sigil', 'halidom']);

export function refineValue(slot: Part2SlotId, line: number, { effect, roll }: RefineLine, role: AccessoryRole): { name: string; value: number; text: string } {
	const best = effect === 'weapon' && isFocusLine(line) ? BEST_FOCUS_LINE_WEAPON : BEST[effect];
	const scaled = best * ROLL_SHARE[roll] * (TRIPLED.has(slot) ? 3 : 1);
	// The game cuts to two decimals; the small addend absorbs floating point error.
	const value = effect === 'weapon' ? Math.floor(scaled * 100 + 1e-6) / 100 : Math.floor(scaled + 1e-6);
	const focus = ACCESSORIES.has(slot) ? { dps: 'Proficiency', support: 'Stigma' } : { dps: 'Maximization', support: 'Blessing' };
	const name = { attack: 'Attack Power', weapon: 'Weapon Power', stat: 'Main stat', focus: focus[role] }[effect];
	return { name, value, text: effect === 'weapon' ? `+${value.toFixed(2)}%` : `+${value.toLocaleString('en-US')}` };
}

export const hasRefineEffects = (s: Part2Slot) => s.piece?.grade === 'ancient' || (s.piece?.grade === 'sidereal' && s.elgic === 4);
/** One line per refine level; null for a line that gives no CP (HP, mana, stagger). */
export const refineLines = (s: Part2Slot, rolled: readonly (RefineLine | null)[] = []): (RefineLine | null)[] =>
	hasRefineEffects(s) ? Array.from({ length: s.piece!.refine }, (_, i) => (rolled[i] === undefined ? DEFAULT_REFINE_LINE : rolled[i])) : [];
