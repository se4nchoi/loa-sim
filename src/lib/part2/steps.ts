// The Part 2 simulator's sections, its set-all edits, and the single levels it can suggest next. Pure.

import type { AccessoryRole, Part2SlotId } from './convert';
import { slotLevel, STONE_SLOTS } from './convert';
import { DEFAULT_REFINE_LINE, isFocusLine, refineLines, type RefineLine } from './refine';
import type { SectionDelta } from '../upgrade-planner/sim/ui';
import { engravingName } from '../upgrade-planner/upgrades';
import { emptyInfusion, INFUSION_LINES, infusionsOf, MAX_PHASE, scrollInfusions, type Infusion, type InfusionSlot } from './scrolls';
import { canRefine, grownEngravings, grownGems, grownSlots, MAX_BOOKS, MAX_ENGRAVING_SLOT, MAX_GEM, MAX_HONING, MAX_REFINE, NEW_ITEM_LEVEL, newGrades, noGrowth, SPECIAL_BONUSES, startSlots, type Growth, type NewGrade, type Part2Build } from './sim';

// The game's order, top to bottom.
export const EQUIPMENT: readonly Part2SlotId[] = ['head', 'shoulder', 'upper_body', 'belt', 'lower_body', 'hand', 'weapon', 'vambraces'];
export const ACCESSORIES: readonly InfusionSlot[] = ['neck', 'ear1', 'ear2', 'finger1', 'finger2', 'bracelet', 'sigil', 'halidom'];

export const SECTIONS = [
	{ id: 'equipment', name: 'Equipment' }, { id: 'accessories', name: 'Magick Infusion' }, { id: 'engravings', name: 'Engravings' },
	{ id: 'gems', name: 'Gems' }, { id: 'arkGrid', name: 'Ark Grid' }
] as const;
export type SectionId = (typeof SECTIONS)[number]['id'];
export interface Part2Delta extends SectionDelta { changed: boolean }

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Moves one section's changes from `from` to `to`; the Ark Grid isn't part of the growth. */
function copySection(from: Growth, to: Growth, section: SectionId) {
	if (section === 'engravings') Object.assign(to, { engravingOrder: from.engravingOrder, engravingAs: from.engravingAs, books: from.books, engravingSlots: from.engravingSlots });
	else if (section === 'gems') to.gems = from.gems;
	else if (section !== 'arkGrid') {
		const own = new Set<string>(section === 'equipment' ? EQUIPMENT : ACCESSORIES);
		for (const part of ['grade', 'refine', 'honing', 'refineLines', 'special', 'infusion'] as const) {
			const others = Object.entries(to[part]).filter(([slot]) => !own.has(slot));
			to[part] = Object.fromEntries([...others, ...Object.entries(from[part]).filter(([slot]) => own.has(slot))]);
		}
	}
}
/** The conversion with only this section's changes. `base` holds the untouched Ark Grid. */
export function onlySection(build: Part2Build, base: Part2Build, section: SectionId): Part2Build {
	const growth = noGrowth();
	copySection(build.growth, growth, section);
	return { ...build, growth, arkGrid: section === 'arkGrid' ? build.arkGrid : base.arkGrid };
}
/** Whether a section was edited, also when that moves no CP. */
export function sectionChanged(build: Part2Build, base: Part2Build, section: SectionId): boolean {
	return section === 'arkGrid' ? !same(build.arkGrid, base.arkGrid) : !same(onlySection(build, base, section).growth, noGrowth());
}
export function resetSection(build: Part2Build, base: Part2Build, section: SectionId) {
	copySection(noGrowth(), build.growth, section);
	if (section === 'arkGrid') build.arkGrid = clone(base.arkGrid);
}

/** Levels are kept as what's added to the conversion's. */
export function grow<K extends string | number>(added: Partial<Record<K, number>>, key: K, by: number) {
	if (by > 0) added[key] = by;
	else delete added[key];
}

export function infuse(build: Part2Build, role: AccessoryRole, slot: InfusionSlot, edit: (x: Infusion) => void) {
	const next = clone(infusionsOf(build, role)[slot] ?? emptyInfusion());
	edit(next);
	if (same(next, scrollInfusions(build, role)[slot] ?? emptyInfusion())) delete build.growth.infusion[slot];
	else build.growth.infusion[slot] = next;
}

export function setRefineLines(build: Part2Build, slot: Part2SlotId, edit: (line: RefineLine | null, i: number) => RefineLine | null) {
	const s = grownSlots(build).find((x) => x.id === slot)!;
	const lines = refineLines(s, build.growth.refineLines[slot]).map(edit);
	if (lines.every((x) => same(x, DEFAULT_REFINE_LINE))) delete build.growth.refineLines[slot];
	else build.growth.refineLines[slot] = lines;
}

/** Replaces an item; null goes back to the converted one. Its refining doesn't carry over. */
export function setGrade(build: Part2Build, slot: Part2SlotId, grade: NewGrade | null) {
	if ((build.growth.grade[slot] ?? null) === grade) return;
	if (grade) build.growth.grade[slot] = grade;
	else delete build.growth.grade[slot];
	delete build.growth.refine[slot];
	delete build.growth.refineLines[slot];
	delete build.growth.special[slot];
}
/** The special bonus of every Ancient item of a section; 0 for none. */
export function setSpecial(build: Part2Build, section: 'equipment' | 'accessories', bonus: number) {
	const own = new Set<string>(section === 'equipment' ? EQUIPMENT : ACCESSORIES);
	for (const s of startSlots(build)) if (own.has(s.id) && s.piece?.grade === 'ancient') grow(build.growth.special, s.id, bonus);
}

/** Trades the engravings of two slots. Their relic levels go with them; the slots keep their levels. */
export function swapEngravings(build: Part2Build, a: number, b: number) {
	const order = grownEngravings(build).map((e) => e.row);
	[order[a], order[b]] = [order[b], order[a]];
	build.growth.engravingOrder = order.every((row, slot) => row === slot) ? [] : order;
}
/** Levels set below the old stone's mean nothing on another one. */
export function setStone(build: Part2Build, stone: number) {
	if (stone === build.stone) return;
	build.stone = stone;
	for (const [slot, by] of Object.entries(build.growth.engravingSlots)) if (by < 0) delete build.growth.engravingSlots[Number(slot)];
}
/** Any level: slots can also go below what the stone gives. */
export function setSlotLevel(build: Part2Build, slot: number, level: number) {
	const by = level - slotLevel(STONE_SLOTS[build.stone], slot);
	if (by) build.growth.engravingSlots[slot] = by;
	else delete build.growth.engravingSlots[slot];
}
/** `row`: the engraving's index in the character's own. */
export function setBooks(build: Part2Build, row: number, level: number) {
	const by = level - build.engravings[row].books;
	if (by) build.growth.books[row] = by;
	else delete build.growth.books[row];
}
/** Changes an engraving to another one at the same relic level. */
export function setEngraving(build: Part2Build, row: number, id: number) {
	if (id !== build.engravings[row].id) build.growth.engravingAs[row] = id;
	else {
		delete build.growth.engravingAs[row];
		if ((build.growth.books[row] ?? 0) < 0) delete build.growth.books[row];
	}
}
/** Changes one of the character's own engravings (the Transfer tab), at the same relic level. */
export function setOwnEngraving(build: Part2Build, row: number, id: number) {
	build.engravings[row] = { ...build.engravings[row], id, name: engravingName(id) };
	settleEngravings(build);
}
/** Undoes the simulator's engraving changes that no longer fit the character's own: the same one, or one now in another slot too. */
export function settleEngravings(build: Part2Build) {
	for (;;) {
		const now = grownEngravings(build);
		const row = Object.keys(build.growth.engravingAs).map(Number).filter((r) => build.engravings[r]).find((r) => {
			const id = build.growth.engravingAs[r];
			return id === build.engravings[r].id || now.some((e) => e.row !== r && e.id === id);
		});
		if (row === undefined) return;
		setEngraving(build, row, build.engravings[row].id);
	}
}
/** Every item of a section below this grade. */
export function raiseGrade(build: Part2Build, section: 'equipment' | 'accessories', grade: NewGrade) {
	const own = new Set<string>(section === 'equipment' ? EQUIPMENT : ACCESSORIES);
	for (const s of startSlots(build)) if (own.has(s.id) && newGrades(s).includes(grade)) setGrade(build, s.id, grade);
}

/** Adds levels to every item of a section. Refine and honing stay at or above the conversion's; phases go down to 1, as on each item. */
export function bumpAll(build: Part2Build, role: AccessoryRole, what: 'refine' | 'honing' | 'phase', section: 'equipment' | 'accessories', by: number) {
	const own = new Set<string>(section === 'equipment' ? EQUIPMENT : ACCESSORIES);
	if (what === 'phase') {
		for (const slot of ACCESSORIES) infuse(build, role, slot, (x) => { x.phase = Math.min(MAX_PHASE, Math.max(1, x.phase + by)); });
		return;
	}
	for (const s of startSlots(build)) {
		if (!own.has(s.id)) continue;
		// What was added can pass the cap when the converted level went up since; it's cut first, so −1 always lowers the item.
		const raise = (added: Partial<Record<Part2SlotId, number>>, left: number) => grow(added, s.id, Math.min(left, Math.min(left, added[s.id] ?? 0) + by));
		if (what === 'refine' && canRefine(s)) raise(build.growth.refine, MAX_REFINE - s.piece!.refine);
		if (what === 'honing' && typeof s.honing === 'number') raise(build.growth.honing, MAX_HONING - s.honing);
	}
}

export function maxSection(build: Part2Build, role: AccessoryRole, section: 'equipment' | 'accessories') {
	raiseGrade(build, section, 'ancient');
	setSpecial(build, section, Math.max(...SPECIAL_BONUSES));
	bumpAll(build, role, 'refine', section, MAX_REFINE);
	if (section === 'equipment') bumpAll(build, role, 'honing', section, MAX_HONING);
	for (const slot of section === 'equipment' ? EQUIPMENT : ACCESSORIES) setRefineLines(build, slot, (_, i) => ({ effect: isFocusLine(i) ? 'focus' : 'weapon', roll: 0 }));
	if (section === 'accessories')
		for (const slot of ACCESSORIES) infuse(build, role, slot, (x) => { x.phase = MAX_PHASE; x.lines = Array.from({ length: INFUSION_LINES }, () => ({ effect: 'power', roll: 0 })); });
}

const gradeName = (grade: string) => grade[0].toUpperCase() + grade.slice(1);

export interface Step {
	/** Stays the same as the level goes up. */
	key: string;
	name: string;
	from: string;
	to: string;
	apply: (b: Part2Build) => void;
}

/** One more level of everything that has one left. `gems`: the 11 levels the roster's gems fill. */
export function nextSteps(build: Part2Build, gems: readonly number[], role: AccessoryRole): Step[] {
	const steps: Step[] = [];
	const { growth } = build;
	for (const s of grownSlots(build)) {
		if (canRefine(s) && s.piece!.refine < MAX_REFINE)
			steps.push({ key: `refine:${s.id}`, name: `${s.name} refine`, from: `${s.piece!.refine}`, to: `${s.piece!.refine + 1}`, apply: (b) => grow(b.growth.refine, s.id, (growth.refine[s.id] ?? 0) + 1) });
		// The next grade that beats the refined item it replaces.
		const grade = newGrades(s).find((g) => NEW_ITEM_LEVEL[g] > s.piece!.itemLevel);
		if (grade) steps.push({ key: `grade:${s.id}`, name: `${s.name} grade`, from: gradeName(s.piece!.grade), to: gradeName(grade), apply: (b) => setGrade(b, s.id, grade) });
		if (typeof s.honing === 'number' && s.honing < MAX_HONING)
			steps.push({ key: `honing:${s.id}`, name: `${s.name} honing`, from: `+${s.honing}`, to: `+${s.honing + 1}`, apply: (b) => grow(b.growth.honing, s.id, (growth.honing[s.id] ?? 0) + 1) });
	}
	const names = new Map(startSlots(build).map((s) => [s.id, s.name]));
	const infused = infusionsOf(build, role);
	for (const slot of ACCESSORIES) {
		const phase = infused[slot]?.phase ?? 1;
		if (phase < MAX_PHASE) steps.push({ key: `phase:${slot}`, name: `${names.get(slot)} phase`, from: `${phase}`, to: `${phase + 1}`, apply: (b) => infuse(b, role, slot, (x) => { x.phase = phase + 1; }) });
	}
	grownEngravings(build).forEach((e, i) => {
		if (e.books < MAX_BOOKS) steps.push({ key: `books:${e.row}`, name: `${e.name} relic level`, from: `${e.books}`, to: `${e.books + 1}`, apply: (b) => setBooks(b, e.row, e.books + 1) });
		if (e.slot < MAX_ENGRAVING_SLOT) steps.push({ key: `slot:${i}`, name: `${e.name} slot`, from: `Lv. ${e.slot}`, to: `Lv. ${e.slot + 1}`, apply: (b) => setSlotLevel(b, i, e.slot + 1) });
	});
	// The lowest gem stands for all of them.
	const levels = grownGems(build, gems), low = Math.min(...levels), i = levels.indexOf(low);
	if (low < MAX_GEM) steps.push({ key: 'gem', name: 'Lowest gem', from: `Lv. ${low}`, to: `Lv. ${low + 1}`, apply: (b) => grow(b.growth.gems, i, low + 1 - (gems[i] ?? 0)) });
	return steps;
}
