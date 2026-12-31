// The same gear scored as the other role, for a character lostark.bible has no build of in that role. bible's battle
// point parts are per role, so they're worked out again from the gear with that role's tables. Checked by rebuilding
// real characters in their own role (as-role.test.ts).

import { baselineParts, PartType } from './cp';
import { qualityStat, readQuality } from './quality';
import { roleOf } from './roles';
import { gemParts, initSimState, optionLevel } from './simulate';
import { SUPPORT_BP } from './support-data';
import { supportCoreValue } from './support';
import { coreValue, karmaRank } from './tables';
import { coreStates, engravingStates } from './upgrades';
import { PARADISE_ORBS } from './game-data';
import { orbValue } from './paradise';
import type { BattlePointPart, Loadout } from './types';

/** Parts that were the same on every character seen: level 70, all Ark Passive points spent, and the dealers' pet. */
const FIXED = {
	dps: { level: 2945, evolution: 75, enlightenment: 70, leap: 20, attack: 2.88, health: 0 },
	support: { level: 476, evolution: 160, enlightenment: 72, leap: 20, attack: SUPPORT_BP.baseAttack / 100, health: SUPPORT_BP.baseHealth }
};
const PET = { type: PartType.PetSpecialty, min: 0, max: 77 };
const SUPPORT_ORB = 130;
const DEALER_NECK_EFFECT = 621000000;

export function asRole(l: Loadout, support: boolean): Loadout {
	const fixed = support ? FIXED.support : FIXED.dps;
	const to: Loadout = { ...l, forced: true, battlePoint: { isSupport: support, parts: [] } };
	const role = roleOf(to);
	const state = initSimState(l), parts: BattlePointPart[] = [];
	const from = (type: number) => l.battlePoint.parts.find((p) => p.type === type);
	const add = (type: number, value: number, extra: Record<string, unknown> = {}) => { parts.push({ ...extra, type, value }); };
	const num = (p: BattlePointPart | undefined, field: string) => (typeof p?.[field] === 'number' ? (p[field] as number) : 0);

	const attack = from(PartType.BaseAttack), health = from(PartType.BaseHealth);
	if (attack) add(PartType.BaseAttack, num(attack, 'baseAttackPower') * fixed.attack, attack);
	if (health) add(PartType.BaseHealth, num(health, 'maxHp') * fixed.health, health);
	add(PartType.Level, fixed.level, from(PartType.Level));
	const quality = readQuality(l).weapon;
	if (quality !== undefined) add(PartType.WeaponQuality, support ? 0 : qualityStat('weapon', quality), { quality });
	for (const [type, perPoint] of [[PartType.ArkPassiveEvolution, fixed.evolution], [PartType.ArkPassiveEnlightenment, fixed.enlightenment], [PartType.ArkPassiveLeap, fixed.leap]] as const) {
		const part = from(type);
		if (part) add(type, num(part, 'pointsSpent') * perPoint, part);
	}
	if (state.karma.evolution !== null) add(PartType.KarmaEvolutionRank, karmaRank(state.karma.evolution) * role.evolutionKarmaPerRank);
	if (state.karma.leap !== null) add(PartType.KarmaLeapLevel, state.karma.leap * role.leapKarmaPerLevel);

	for (const e of engravingStates(l)) {
		const t = role.engraving(e.id), value = t?.table[e.stone]?.[Math.max(0, e.col)];
		if (t && value) add(t.defense ? PartType.EngravingDefense : PartType.Engraving, value, { id: e.id, stonePoints: e.stone });
	}

	for (const item of l.items ?? []) {
		const family = item.slot.replace(/\d$/, '');
		if (!['neck', 'ear', 'finger'].includes(family)) continue;
		for (const s of item.data.stats ?? []) {
			const line = s.base ? undefined : role.accessoryLines.find((x) => (x.slots as string[]).includes(family) && x.match(s));
			if (!line) continue;
			if (line.combatEffect) {
				const value = support ? SUPPORT_BP.accessoryEffect.find((r) => r[0] === s.type && r[1] === s.index)?.[2] : Object.values(line.values)[s.index - DEALER_NECK_EFFECT];
				if (value) add(PartType.AccessoryCombatEffect, support ? value : (line.toBattlePoints?.(value) ?? 0), { slot: item.slot });
			} else if (line.toBattlePoints) add(line.defense ? PartType.AccessoryGrindingDefense : PartType.AccessoryGrinding, line.toBattlePoints(s.value), { slot: item.slot });
		}
	}

	for (const s of l.items?.find((i) => i.slot === 'bracelet')?.data.stats ?? []) {
		if (s.type === 3 || s.type === 4) {
			const effect = role.braceletEffect(`${s.type}:${s.index}`);
			if (effect) add(effect.defense ? PartType.BraceletEffectDefense : PartType.BraceletEffect, effect.value);
		} else {
			const c = role.braceletStatCoeff[`${s.type}:${s.type === 54 || s.type === 59 ? 0 : s.index}`];
			if (c) add(PartType.BraceletStatType, (s.value * c) / 1e4);
		}
	}
	add(PartType.CombatStats, (l.stats ?? []).reduce((sum, s) => sum + s.value * (role.combatStatBp[s.type] ?? 0), 0));

	const gems = gemParts(l);
	for (const p of l.battlePoint.parts) {
		if (p.type !== PartType.Gem) continue;
		const g = state.gems[parts.filter((x) => x.type === PartType.Gem).length];
		const table = gems.find((x) => x.part === p)?.tier === 'T3' ? role.gemT3 : role.gemT4;
		add(PartType.Gem, g && p.value ? (table[g.level - 1] ?? 0) : 0, { id: p.id });
	}
	// What a card set is worth to the other role isn't known: it counts for nothing there.
	const cards = from(PartType.CardSet);
	if (cards) add(PartType.CardSet, l.battlePoint.isSupport === support ? (cards.value ?? 0) : 0, cards);
	if (!support) parts.push(PET);
	const esther = from(PartType.EstherWeapon);
	if (esther) parts.push(esther);

	for (const c of coreStates(l)) {
		const v = support ? supportCoreValue(c.id, c.points) : { value: coreValue(c.info, c.points, 0), defense: false };
		add(v.defense ? PartType.ArkGridCoreDefense : PartType.ArkGridCore, v.value, { id: c.id, points: c.points });
	}
	for (const id of role.astrogemOptions) {
		const totalLevel = optionLevel(state.arkGrid, id);
		if (totalLevel) add(PartType.ArkGridGem, role.astrogemValue(id, totalLevel), { id, totalLevel });
	}
	const orb = from(PartType.ParadiseOrb) ?? from(PartType.ParadiseOrbDefense);
	if (orb && support) add(PartType.ParadiseOrbDefense, SUPPORT_ORB, orb);
	else if (orb) add(PartType.ParadiseOrb, orbValue((PARADISE_ORBS[num(orb, 'id')]?.perPower ?? 0) / 100, num(orb, 'paradisePoints')), orb);

	to.battlePoint.parts = parts;
	to.combatPower = { id: support ? 2 : 1, score: role.score(baselineParts(to)) };
	return to;
}

/** Whether bible's role for a loadout isn't the one the game scored it for (score id 2 = support). */
export const roleContradicted = (l: Loadout) =>
	!!l.combatPower?.score && l.combatPower.id !== undefined && (l.combatPower.id === 2) !== l.battlePoint.isSupport;

/** The most a card set can add, in battle points (sets seen: 1500 for DPS, 2100 for support), with room for rounding. */
const MAX_CARDS = 2200;

/**
 * bible can list a DPS raid as support and the support one as DPS, each with its own gear and score (#40). Such a
 * loadout gets the role of its score, but only when its gear gives that score in that role: anything else stays as is.
 * What the card set is worth can't be read from the other role's parts, so it's what the score leaves for it.
 */
export function withScoredRole(l: Loadout): Loadout {
	if (!roleContradicted(l)) return l;
	try {
		return rescored(l) ?? l;
	} catch {
		// Kept snapshots are read through here: one that can't be scored must not lose the others.
		return l;
	}
}

function rescored(l: Loadout): Loadout | undefined {
	// The score already follows from the role it's listed as: only the score's id is off.
	if (Math.abs(roleOf(l).score(baselineParts(l)) - l.combatPower!.score) < 0.05) return undefined;
	const { forced: _, ...to } = asRole(l, !l.battlePoint.isSupport);
	const cards = to.battlePoint.parts.find((p) => p.type === PartType.CardSet);
	const others = to.battlePoint.parts.filter((p) => p !== cards);
	const withCards = (value: number) => ({ ...to.battlePoint, parts: [...others, { ...cards, type: PartType.CardSet, value }] });
	const score = (value: number) => roleOf(to).score(baselineParts({ ...to, battlePoint: withCards(value) }));
	const none = score(0), value = (1000 * (l.combatPower!.score - none)) / (score(1000) - none);
	// Slightly under 0 is rounding, with no card set.
	if (!(value > -100 && value < MAX_CARDS)) return undefined;
	return { ...to, battlePoint: withCards(Math.max(0, value)), combatPower: l.combatPower, roleCorrected: true };
}
