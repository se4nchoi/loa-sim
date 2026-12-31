import { describe, expect, it } from 'vitest';
import brushann from '../upgrade-planner/fixtures/na-brushann.json';
import mira from '../upgrade-planner/fixtures/na-mira.json';
import soulshan from '../upgrade-planner/fixtures/na-soulshan.json';
import { SIDEREAL_STAGES } from '../upgrade-planner/sidereal-data';
import { gemParts } from '../upgrade-planner/simulate';
import type { Loadout } from '../upgrade-planner/types';
import { convertAccessory, convertGems, convertItemLevel, convertLoadout, convertSlots, readCurrent, scrollFor, STONE_SLOTS, type Part2SlotId, type RolledLine } from './convert';

const dealer = soulshan as unknown as Loadout;
const slot = (l: Loadout, id: Part2SlotId) => convertLoadout(l).slots.find((s) => s.id === id)!;
const lines = (...rolls: [string, RolledLine['tier']][]) => rolls.map(([key, tier]) => ({ key, tier }));

describe('gear by item level', () => {
	it.each([
		// The notice's own examples and both sides of the uneven steps.
		[1725.01, 'epic', 1, 1730], [1730, 'epic', 1, 1730], [1770, 'legendary', 4, 1770], [1770.01, 'relic', 2, 1785], [1775, 'relic', 2, 1785],
		[1785, 'relic', 4, 1795], [1790, 'ancient', 0, 1800], [1795, 'ancient', 2, 1810], [1800, 'ancient', 3, 1815], [1675, 'uncommon', 0, 1675], [1600, 'legendary', 0, 1600]
	] as const)('%s → %s refine %s, %s', (from, grade, refine, itemLevel) => {
		expect(convertItemLevel(from)).toMatchObject({ grade, refine, itemLevel });
	});
	it('has no answer outside the published table', () => {
		expect(convertItemLevel(50)).toBeNull();
		expect(convertItemLevel(1800.01)).toBeNull();
		expect(convertItemLevel(NaN)).toBeNull();
	});
	it('never lowers an item level', () => {
		for (let lv = 51; lv <= 1800; lv++) expect(convertItemLevel(lv)!.itemLevel).toBeGreaterThanOrEqual(lv);
	});
});

describe('a real dealer', () => {
	it('fills 16 slots from the six pieces', () => {
		const { slots } = convertLoadout(dealer);
		expect(slots).toHaveLength(16);
		// Weapon +24 = 1795.
		for (const id of ['weapon', 'vambraces', 'belt', 'halidom', 'sigil', 'bracelet'] as const)
			expect(slot(dealer, id).piece).toMatchObject({ grade: 'ancient', itemLevel: 1810 });
		// Helm +21 = 1780 sets the necklace too; gloves +22 = 1785 one ring.
		expect(slot(dealer, 'neck').piece).toEqual(slot(dealer, 'head').piece);
		expect(slot(dealer, 'head').piece).toMatchObject({ grade: 'relic', itemLevel: 1790 });
		expect(slot(dealer, 'finger2').piece!.itemLevel).toBe(1795);
	});
	it('carries honing per slot, except the belt', () => {
		expect(slot(dealer, 'weapon').honing).toBe(24);
		expect(slot(dealer, 'head').honing).toBe(21);
		expect(slot(dealer, 'belt').honing).toBe(0);
		expect(slot(dealer, 'neck').honing).toBeUndefined();
	});
	it.each([
		// Honing, advanced → item level, slot honing. 1730 is what +11 Serca gear has.
		[20, 40, 1730, 11], [25, 40, 1755, 16], [14, 40, 1700, 5], [18, 0, 1680, 1], [10, 33, 1675, 0], [18, 13, 1695, 4], [2, 0, 1600, 0]
	])('gives Aegir +%i with advanced %i Serca’s honing', (honing, advanced, itemLevel, slotHoning) => {
		const current = readCurrent(dealer);
		current.gear.head = { set: 'aegir', honing, advanced };
		current.gear.weapon = { set: 'aegir', honing, advanced };
		const slots = convertSlots({ ...current, vambraces: 7 }), at = (id: Part2SlotId) => slots.find((s) => s.id === id)!;
		for (const id of ['head', 'weapon'] as const) expect(at(id)).toMatchObject({ honing: slotHoning, piece: { itemLevel } });
		expect([at('vambraces').honing, at('belt').honing]).toEqual([7, 0]);
	});
	it('keeps the Vambraces’ own honing', () => {
		const l = structuredClone(dealer);
		l.items!.push({ id: 134601206, slot: 'bracer', data: { type: 'equipment', honing: 23 } });
		expect(slot(l, 'vambraces')).toMatchObject({ honing: 23, piece: { itemLevel: 1810 } });
		l.items!.at(-1)!.id = 1;
		expect(slot(l, 'vambraces').honing).toBeNull();
	});
	it('averages the 16 slots into the new item level', () => {
		const { slots, itemLevel } = convertLoadout(dealer);
		expect(itemLevel).toBeCloseTo(slots.reduce((n, s) => n + s.piece!.itemLevel, 0) / 16, 9);
	});
	it('puts the raised slots on the first engravings and keeps their relic books', () => {
		expect(convertLoadout(dealer).engravings.map((e) => e.slot)).toEqual([7, 7, 0, 0, 0]);
		expect(convertLoadout(dealer).engravings.every((e) => e.books === 4)).toBe(true);
	});
	it('grades the accessories by their lines', () => {
		// Necklace: Additional Damage high, Outgoing Damage mid. Earrings high/mid both ways. Second ring likewise.
		const { scrolls } = convertLoadout(dealer);
		expect(scrolls.map((s) => s.result)).toEqual(Array(5).fill({ kind: 'scroll', grade: 4 }));
	});
	it('marks the two main lines as deciding the grade, not the third', () => {
		for (const s of convertLoadout(dealer).scrolls) expect(s.lines.filter((x) => x.counts).map((x) => x.tier).sort()).toEqual(['high', 'mid']);
	});
	it('reads the stone (7 + 9 nodes = Lv. 2 + Lv. 3)', () => {
		expect(convertLoadout(dealer).stone).toMatchObject({ valid: true, result: { slots: 2, level: 7 } });
	});
	it('leaves missing data unknown', () => {
		const bare = { ...structuredClone(dealer), items: [] };
		const out = convertLoadout(bare);
		expect(out.slots.every((s) => s.piece === null)).toBe(true);
		expect(out).toMatchObject({ scrolls: [], stone: null });
	});
});

describe('Sidereal weapons', () => {
	it('uses the evolution table for the weapon and its item level for the rest', () => {
		// Evolution 8, Elgic 3 = 1775.
		const l = mira as unknown as Loadout;
		expect(slot(l, 'weapon')).toMatchObject({ honing: 20, elgic: 3, piece: { grade: 'sidereal', itemLevel: 1735 } });
		expect(slot(l, 'belt').piece).toMatchObject({ grade: 'relic', itemLevel: 1785 });
	});
	it('gives the other pieces as a +25 weapon from item level 1800', () => {
		const l = structuredClone(mira) as unknown as Loadout;
		l.items!.find((i) => i.slot === 'weapon')!.data.honing = 9;
		expect(SIDEREAL_STAGES[3][9].ilvl).toBe(1800);
		expect(slot(l, 'weapon')).toMatchObject({ honing: 25, elgic: 4, piece: { itemLevel: 1840 } });
		expect(slot(l, 'sigil').piece!.itemLevel).toBe(1815);
	});
});

describe('accessory scrolls', () => {
	it.each([
		['high', 'high', 'high', 1], ['high', 'high', 'mid', 2], ['high', 'high', 'low', 3], ['high', 'mid', 'high', 4], ['mid', 'high', 'high', 4],
		['low', 'high', 'high', 5], ['mid', 'mid', 'high', 6], ['low', 'low', 'low', 6]
	] as const)('DPS necklace %s/%s/%s → grade %i', (a, b, c, grade) => {
		expect(scrollFor('dps', 'neck', 'ancient', lines(['add_dmg', a], ['outgoing_dmg', b], ['weapon_flat', c]))).toEqual({ kind: 'scroll', grade });
	});
	it('ignores the order of lines and a third line that doesn’t count', () => {
		expect(scrollFor('dps', 'finger', 'ancient', lines(['max_hp', 'high'], ['crit_dmg', 'high'], ['crit_rate', 'high']))).toEqual({ kind: 'scroll', grade: 3 });
	});
	it('tells main effects from a third one, which counts only next to two high main ones', () => {
		const tags = (outgoing: 'high' | 'mid') => convertAccessory('neck', { grade: 'ancient', lines: lines(['add_dmg', 'high'], ['weapon_flat', 'high'], ['outgoing_dmg', outgoing]) }, 'dps')
			.lines.map((x) => (x.counts ? (x.main ? 'main' : 'third') : null));
		expect(tags('high')).toEqual(['main', 'third', 'main']);
		expect(tags('mid')).toEqual(['main', null, 'main']);
	});
	it('grades support earrings on their own scale', () => {
		const ear = (key: string, tier: 'high' | 'mid' | 'low') => scrollFor('support', 'ear', 'ancient', lines(['weapon_pct', 'high'], ['weapon_flat', 'high'], [key, tier]));
		expect([ear('max_hp', 'high'), ear('s_shield', 'high'), ear('s_heal', 'mid'), ear('max_hp', 'low')]).toEqual([2, 3, 4, 5].map((grade) => ({ kind: 'scroll', grade })));
		expect(scrollFor('support', 'ear', 'ancient', lines(['weapon_pct', 'high'], ['weapon_flat', 'mid']))).toEqual({ kind: 'scroll', grade: 6 });
	});
	it('replaces relic accessories only for support high/high necklaces and rings', () => {
		const hh = lines(['s_brand', 'high'], ['s_identity', 'high']);
		expect(scrollFor('support', 'neck', 'relic', hh)).toEqual({ kind: 'scroll', grade: 5 });
		expect(scrollFor('dps', 'neck', 'relic', lines(['add_dmg', 'high'], ['outgoing_dmg', 'high']))).toEqual({ kind: 'silver' });
	});
	it('gives no scroll without a pair of main lines, and does not guess for an unknown roll', () => {
		expect(scrollFor('support', 'ear', 'ancient', lines(['weapon_pct', 'high'], ['s_shield', 'mid'], ['max_hp', 'low']))).toEqual({ kind: 'silver' });
		expect(scrollFor('dps', 'neck', 'ancient', lines(['add_dmg', 'high'], ['outgoing_dmg', null]))).toEqual({ kind: 'unclear' });
		expect(scrollFor('dps', 'ear', 'ancient', lines(['max_hp', 'high']))).toEqual({ kind: 'silver' });
	});
});

describe('stones and gems', () => {
	const stone = (l: Loadout, ...e: [number, number][]) => {
		const c = structuredClone(l);
		c.items!.find((i) => i.slot === 'ability_stone')!.data.engravings = [...e.map(([id, nodes]) => ({ id, nodes })), { id: 801, nodes: 10 }];
		return convertLoadout(c).stone!;
	};
	it('covers every listed pair from its fewest nodes', () => {
		const nodes = [0, 6, 7, 9, 10];
		for (const row of STONE_SLOTS) expect(stone(dealer, [247, nodes[row.levels[1]]], [254, nodes[row.levels[0]]]).result).toBe(row);
	});
	it('raises nothing below a listed pair, or for engravings the role can’t use', () => {
		expect(stone(dealer, [247, 9], [254, 5]).result).toBeNull();
		expect(stone(dealer, [247, 10], [254, 5]).result).toMatchObject({ slots: 1, level: 3 });
		expect(stone(dealer, [134, 10], [109, 10])).toMatchObject({ valid: false, result: null });
		const support = brushann as unknown as Loadout;
		expect(stone(support, [134, 10], [109, 9])).toMatchObject({ valid: true, result: { slots: 5 } });
		expect(stone(support, [134, 10], [247, 10]).valid).toBe(false);
	});
	it('reads the tier of equipped gems', () => {
		const tiers = [soulshan, mira, brushann].flatMap((l) => gemParts(l as unknown as Loadout).map((g) => g.tier));
		expect(tiers.length).toBeGreaterThan(20);
		expect(tiers).not.toContain(null);
	});
	it('keeps T4 gem levels, lowers T3 by two', () => {
		expect(convertGems([{ tier: 'T4', level: 8 }, { tier: 'T3', level: 10 }, { tier: 'T3', level: 2 }, { tier: 'T4', level: 9 }]))
			.toEqual({ brilliant: [{ level: 9, count: 1 }, { level: 8, count: 2 }], removed: 1 });
	});
});
