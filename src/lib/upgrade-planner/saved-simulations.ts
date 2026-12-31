import { MAX_POWER } from './paradise';
import { initSimState, itemLevel, MAX_GEMS, simulate, type SimState } from './simulate';
import type { Loadout } from './types';
import { BRACER_LIMITS } from './bracer';
import { roleOf, simulationBaseline } from './roles';
import { isStoredLoadout } from '$lib/stored-loadout';
import { SIDEREAL_STAGES } from './sidereal-data';
import { siderealMaxAdvanced } from './sidereal';

const KEY = 'loa-sim:simulations:v1';
const LIMIT = 24;
export interface SavedSimulation {
	version: 1;
	id: string;
	name: string;
	characterKey: string;
	savedAt: number;
	pinned?: boolean;
	loadout: Loadout;
	state: SimState;
}

/**
 * Includes the entire baseline: identical editable gear alone does not imply identical CP.
 * The role correction's mark isn't part of the build: plans saved before it was kept still match.
 */
const baseline = (l: Loadout) => JSON.stringify({ ...l, roleCorrected: undefined });
export const sameBaseline = (a: Loadout, b: Loadout) => baseline(a) === baseline(b);

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const number = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
const level = (v: unknown, min: number, max: number) => number(v) && Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
function validState(s: SimState): boolean {
	if (!record(s) || !['gear', 'quality', 'accessories', 'engravings', 'accessoryStats', 'skillShares', 'skillCooldownUse', 'karma', 'skins'].every((k) => record(s[k]))) return false;
	if (!Object.values(s.gear).every((g) => record(g) && level(g.honing, 0, 25) && level(g.advanced, 0, 40) && (g.set === undefined || g.set === 'aegir'))) return false;
 if (!Array.isArray(s.gems) || s.gems.length > MAX_GEMS || !s.gems.every((g) => record(g) && level(g.level, 1, 10) &&
  (g.tier === undefined || ['T3', 'T4'].includes(g.tier)) &&
  ['damage', 'cooldown'].includes(g.kind) && (g.skill === null || number(g.skill)))) return false;
 if (!Object.values(s.accessories).every((lines) => Array.isArray(lines) && lines.length <= 3 && lines.every((l) => record(l) && typeof l.key === 'string' && (l.key === 'other' ? typeof (l as unknown as Record<string, unknown>).label === 'string' : ['high', 'mid', 'low'].includes(String((l as unknown as Record<string, unknown>).tier)))))) return false;
 if (!Object.entries(s.engravings).every(([id, e]) => level(Number(id), 1, 1e9) && record(e) &&
  level(e.books, 0, 4) && level(e.stone, 0, 4) &&
  (e.as === undefined || level(e.as, 1, 1e9)) && (e.added === undefined || typeof e.added === 'boolean'))) return false;
	if (!['quality', 'accessoryStats', 'skillShares', 'skillCooldownUse'].every((k) => Object.values(s[k] as object).every(number))) return false;
 if (!(['evolution', 'enlightenment', 'leap'] as const).every((key) => s.karma[key] === null || level(s.karma[key], 0, 30))) return false;
 const skin = (n: unknown) => typeof n === 'number' && [0, 0.5, 1, 2].includes(n);
 if (![s.skins.bonus, s.skins.currentBonus].every((n) => n === null || number(n) && n! >= 0 && n! <= 8 && Number.isInteger(n! * 2))) return false;
 if (s.skins.parts !== undefined && (!Array.isArray(s.skins.parts) || s.skins.parts.length !== 4 || !s.skins.parts.every((n) => n === null || skin(n)))) return false;
 if (s.skins.startingParts !== undefined && (!Array.isArray(s.skins.startingParts) || s.skins.startingParts.length !== 4 || !s.skins.startingParts.every(skin))) return false;
	if (s.bracer !== null && (!record(s.bracer) || !number(s.bracer.honing) || !['epic', 'legendary', 'relic', 'ancient'].includes(s.bracer.grade))) return false;
	if (s.bracer) {
		const [min, max] = BRACER_LIMITS[s.bracer.grade];
		if (!level(s.bracer.honing, min, max)) return false;
	}
	if (s.sidereal !== null && (!record(s.sidereal) || ![s.sidereal.infusion, s.sidereal.evolution, s.sidereal.advanced].every(number))) return false;
	if (s.paradise !== null && (!record(s.paradise) || !number(s.paradise.orb) || !number(s.paradise.k) || typeof s.paradise.flat !== 'boolean' || !record(s.paradise.powers) || !Object.values(s.paradise.powers).every(number))) return false;
 if (s.bracelet !== null && (!record(s.bracelet) || !Array.isArray(s.bracelet.lines) || s.bracelet.lines.length > 5 || !s.bracelet.lines.every((l) => record(l) && (l.kind === 'empty' || l.kind === 'effect' && typeof l.key === 'string' || l.kind === 'stat' && number(l.index) && number(l.value))))) return false;
 return Array.isArray(s.arkGrid) && s.arkGrid.every((c) => record(c) && number(c.id) &&
  (c.grade === undefined || ['heroic', 'legendary', 'relic', 'ancient'].includes(c.grade)) &&
  (c.variant === undefined || level(c.variant, 0, 9)) &&
  Array.isArray(c.gems) && c.gems.every((g) => record(g) && [g.itemId, g.corePoints, g.costReduc].every(number) && Array.isArray(g.opts) && g.opts.every((o) => record(o) && number(o.id) && number(o.level))));
}

/** Catalog additions must not make old plans hide baseline rows or create a sixth engraving. */
function restoreBaselineRows(s: SavedSimulation, base: SimState) {
 const role = roleOf(s.loadout);
 const missing = Object.keys(base.engravings).filter((id) => !Object.hasOwn(s.state.engravings, id));
 const extra = Object.keys(s.state.engravings).filter((id) => !Object.hasOwn(base.engravings, id));
 for (const id of extra) {
  const e = s.state.engravings[Number(id)];
  if (!e.added || e.as !== undefined || !role.engraving(Number(id))) throw new Error();
 }
 // A previously hidden baseline slot could have been filled through the old "empty slot" row.
 while (Object.keys(base.engravings).length + extra.length > 5 && missing.length && extra.length) {
  const slot = Number(missing.shift()!), id = Number(extra.shift()!);
  const { added: _added, ...edit } = s.state.engravings[id];
  s.state.engravings[slot] = { ...edit, as: id };
  delete s.state.engravings[id];
 }
 s.state.engravings = { ...base.engravings, ...s.state.engravings };
 const ids = Object.entries(s.state.engravings).map(([id, e]) => {
  if (e.added && Object.hasOwn(base.engravings, id)) throw new Error();
  if (e.as !== undefined && e.as !== Number(id) && !role.engraving(e.as)) throw new Error();
  return e.as ?? Number(id);
 });
 if (ids.length > 5 || new Set(ids).size !== ids.length) throw new Error();
 for (const key of ['gear', 'quality', 'accessories', 'accessoryStats'] as const) {
  if (Object.keys(s.state[key]).some((id) => !Object.hasOwn(base[key], id))) throw new Error();
  Object.assign(s.state[key], { ...base[key], ...s.state[key] });
 }
 if (Object.values(s.state.quality).some((n) => !level(n, 0, 100))) throw new Error();
 if (Object.values(s.state.accessoryStats).some((n) => n! < 0)) throw new Error();
 for (const key of ['skillShares', 'skillCooldownUse'] as const)
  if (Object.values(s.state[key]).some((n) => n < 0 || n > 100)) throw new Error();
 const cores = new Map(s.state.arkGrid.map((c) => [c.id, c]));
 if (cores.size !== s.state.arkGrid.length || s.state.arkGrid.some((c) => !base.arkGrid.some((b) => b.id === c.id))) throw new Error();
 s.state.arkGrid = base.arkGrid.map((c) => cores.get(c.id) ?? c);
 if (s.state.arkGrid.some((c) => c.gems.length > 4 || c.gems.some((g) =>
  !level(g.corePoints, 0, 5) || !level(g.costReduc, 0, 5) || g.opts.length > 2 || g.opts.some((o) => !level(o.level, 0, 5))))) throw new Error();
 const sidereal = s.state.sidereal;
 if (!!sidereal !== !!base.sidereal || sidereal && (!SIDEREAL_STAGES[sidereal.infusion]?.[sidereal.evolution] ||
  !level(sidereal.advanced, 0, siderealMaxAdvanced(sidereal.infusion)))) throw new Error();
 if (s.state.paradise && (!base.paradise || s.state.paradise.flat !== base.paradise.flat ||
  s.state.paradise.k !== base.paradise.k || Object.values(s.state.paradise.powers).some((v) => v < 0))) throw new Error();
}

function finiteJson(value: unknown, depth = 0): boolean {
	if (depth > 30) return false;
	if (value === null || typeof value === 'boolean' || typeof value === 'string') return true;
	if (typeof value === 'number') return Number.isFinite(value);
	if (Array.isArray(value)) return value.length <= 1000 && value.every((v) => finiteJson(v, depth + 1));
	return !!value && typeof value === 'object' && Object.entries(value).every(([k, v]) =>
		!['__proto__', 'constructor', 'prototype'].includes(k) && finiteJson(v, depth + 1));
}

/** Imported files must be complete snapshots whose state can actually be simulated. */
export function parseSimulation(json: string): SavedSimulation {
	if (json.length > 2_000_000) throw new Error('This simulation file is too large.');
	try {
		const s = JSON.parse(json) as SavedSimulation;
		if (!finiteJson(s) || s.version !== 1 || typeof s.id !== 'string' || !s.id || typeof s.name !== 'string' ||
   (s.pinned !== undefined && typeof s.pinned !== 'boolean') || !s.name.trim() || s.name.length > 80 || typeof s.characterKey !== 'string' || !s.characterKey || typeof s.savedAt !== 'number' || !isStoredLoadout(s.loadout) || !record(s.state)) throw new Error();
		const base = initSimState(s.loadout);
  // Optional simulator features added after a v1 plan was saved start at that plan's own baseline.
  if (['gear', 'accessories', 'engravings', 'gems', 'arkGrid'].some((key) => !(key in s.state)) ||
   Object.keys(s.state).some((key) => !(key in base))) throw new Error();
  s.state = { ...base, ...s.state };
  if (record(s.state.karma)) s.state.karma = { ...base.karma, ...s.state.karma };
  if (!validState(s.state)) throw new Error();
  // Saved before the box had a limit.
  const powers = s.state.paradise?.powers ?? {};
  for (const season of Object.keys(powers).map(Number)) powers[season] = Math.min(powers[season], Math.max(MAX_POWER, base.paradise?.powers[season] ?? 0));
  restoreBaselineRows(s, base);
  const baseline = simulate(s.loadout, base, base).cp;
		const result = simulate(s.loadout, s.state, base);
  const ilvl = itemLevel(s.state);
  if (!(baseline > 0) || (ilvl !== null && !Number.isFinite(ilvl)) || ![result.cp, result.mainStat, result.weaponPower, simulationBaseline(s.loadout, baseline).cp * result.cp / baseline].every(Number.isFinite)) throw new Error();
		return s;
	} catch { throw new Error('This is not a supported simulation file.'); }
}

/**
 * Checking a stored plan simulates it, so each stored entry is checked once per page load and remembered by its
 * exact text (null = this version can't read it). Callers get copies: the remembered plan is never edited.
 */
const checked = new Map<string, SavedSimulation | null>();
function checkedPlan(value: unknown): SavedSimulation | null {
	const raw = JSON.stringify(value);
	let plan = checked.get(raw);
	if (plan === undefined) {
		try { plan = parseSimulation(raw); } catch { plan = null; }
		if (checked.size >= 200) checked.clear();
		checked.set(raw, plan);
	}
	return plan && structuredClone(plan);
}

/**
 * Stored plans, split into those this version can simulate and the raw entries it can't. With a character, only
 * that character's entries are checked (the rest are left out of both lists: don't write this result back).
 */
function stored(characterKey?: string): { plans: SavedSimulation[]; unreadable: unknown[] } {
	const plans: SavedSimulation[] = [], unreadable: unknown[] = [];
	try {
		const values: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
		if (Array.isArray(values)) for (const value of values) {
			if (characterKey && record(value) && typeof value.characterKey === 'string' && value.characterKey.toLowerCase() !== characterKey.toLowerCase()) continue;
			const plan = checkedPlan(value);
			if (plan) plans.push(plan); else unreadable.push(value);
		}
	} catch { /* blocked storage or broken JSON: nothing to list */ }
	return { plans: plans.sort((a, b) => b.savedAt - a.savedAt), unreadable };
}

/** Writes the list back with the entries this version can't read kept as they were, so an update never erases them. */
function persist(plans: SavedSimulation[], unreadable: unknown[]) {
	localStorage.setItem(KEY, JSON.stringify([...plans, ...unreadable]));
}

export function savedSimulations(characterKey?: string): SavedSimulation[] {
	return stored(characterKey).plans.filter((s) => !characterKey || s.characterKey.toLowerCase() === characterKey.toLowerCase());
}

/** Throws on blocked/full storage so the UI never promises a save that did not persist. */
export function saveSimulation(characterKey: string, name: string, loadout: Loadout, state: SimState): SavedSimulation {
	if (!characterKey) throw new Error('Load a character before saving a simulation.');
	const trimmed = name.trim();
	if (!trimmed || trimmed.length > 80) throw new Error('Use a name between 1 and 80 characters.');
	const s = parseSimulation(JSON.stringify({ version: 1, id: crypto.randomUUID(), name: trimmed, characterKey: characterKey.toLowerCase(), savedAt: Date.now(), loadout, state }));
	const { plans: list, unreadable } = stored();
	const existing = list.find(plan => plan.characterKey === s.characterKey && plan.name === s.name &&
		sameBaseline(plan.loadout, s.loadout) && JSON.stringify(plan.state) === JSON.stringify(s.state));
	if (existing) return existing;
	if (list.length >= LIMIT) throw new Error(`You have ${LIMIT} saved simulations. Delete one before saving another.`);
	try { persist([s, ...list], unreadable); }
	catch { throw new Error('Browser storage is full or blocked. Export a file to keep your changes.'); }
	return s;
}

export function deleteSimulation(id: string) {
	try { const { plans, unreadable } = stored(); persist(plans.filter((s) => s.id !== id), unreadable); }
	catch { throw new Error('Browser storage is blocked; the simulation could not be deleted.'); }
}

export function renameSimulation(id: string, name: string): void {
	const title = name.trim();
	if (!title || title.length > 80) throw new Error('Use a name between 1 and 80 characters.');
	const { plans: list, unreadable } = stored();
	const saved = list.find(s => s.id === id);
	if (!saved) throw new Error('This saved simulation no longer exists.');
	if (saved.name === title) return;
	saved.name = title;
	try { persist(list, unreadable); }
	catch { throw new Error('Browser storage is blocked; the simulation could not be renamed.'); }
}

export function latestSimulation(characterKey: string, loadout: Loadout): SavedSimulation | undefined {
	return savedSimulations(characterKey).find((s) => sameBaseline(s.loadout, loadout));
}

const draftKey = (characterKey: string) => `loa-sim:autosave:v1:${characterKey.toLowerCase()}`;
function drafts(characterKey: string): SavedSimulation[] {
	try {
		const list: unknown = JSON.parse(localStorage.getItem(draftKey(characterKey)) ?? '[]');
		return Array.isArray(list) ? list.filter((s): s is SavedSimulation => record(s) && s.version === 1 &&
			s.characterKey === characterKey.toLowerCase() && record(s.loadout) && record(s.state)) : [];
	} catch { return []; }
}

/** Automatic working copies are separate from the player's named plans. */
export function loadAutosave(characterKey: string, loadout: Loadout): SimState | undefined {
	if (!characterKey) return;
	const list = drafts(characterKey), own = list.findIndex(s => sameBaseline(s.loadout, loadout)), twin = list.findIndex(s => otherRoleOf(s.loadout, loadout));
	const state = (s: SavedSimulation | undefined) => { try { return s && parseSimulation(JSON.stringify(s)).state; } catch { return; } };
	const mine = state(list[own]);
	// Newest first: edits made last as the other role come along. Accessory lines and the orb score per role, so those stay.
	const theirs = twin >= 0 && (own < 0 || twin < own) ? state(list[twin]) : undefined;
	if (!theirs) return mine;
	const { accessories, paradise } = mine ?? initSimState(loadout);
	return { ...theirs, accessories, paradise };
}
/** Reset covers both roles: drops the working copy kept while this gear was scored as the other role. */
export function clearOtherRole(characterKey: string, loadout: Loadout): void {
	const list = drafts(characterKey), kept = list.filter(s => !otherRoleOf(s.loadout, loadout));
	if (kept.length === list.length) return;
	try { localStorage.setItem(draftKey(characterKey), JSON.stringify(kept)); } catch { /* storage blocked: nothing was kept */ }
}
/** The same snapshot, one of them scored as the other role (as-role.ts). */
const otherRoleOf = (a: Loadout, b: Loadout) => {
	const gear = (l: Loadout) => JSON.stringify([l.lastUpdated, l.items, l.gems, l.engravings, l.arkGridCores]);
	return !!a.forced !== !!b.forced && a.battlePoint.isSupport !== b.battlePoint.isSupport && gear(a) === gear(b);
};

/** Save synchronously after edits; invalid intermediate input must not replace a valid working copy. */
export function autosaveSimulation(characterKey: string, loadout: Loadout, state: SimState): void {
	if (!characterKey || !finiteJson(state) || !validState(state)) return;
	const list = drafts(characterKey);
	const previous = list.find(s => sameBaseline(s.loadout, loadout));
	if (previous && JSON.stringify(previous.state) === JSON.stringify(state)) return;
	const saved: SavedSimulation = {version:1,id:'autosave',name:'Autosave',characterKey:characterKey.toLowerCase(),savedAt:Date.now(),loadout,state};
	try { localStorage.setItem(draftKey(characterKey), JSON.stringify([saved,...list.filter(s => !sameBaseline(s.loadout, loadout))].slice(0,8))); }
	catch { throw new Error('Autosave unavailable: browser storage is full or blocked. Export a file to keep your changes.'); }
}

/** Pinning only changes the shortcut, never the saved baseline or edits. */
export function pinSimulation(id: string, pinned: boolean) {
 const { plans: list, unreadable } = stored();
 const plan = list.find(s => s.id === id);
 if (!plan) throw new Error('This saved simulation no longer exists.');
 plan.pinned = pinned;
 try { persist(list, unreadable); }
 catch { throw new Error('Browser storage is blocked; the build shortcut could not be saved.'); }
}
/** A plan's CP. Lists show it for every plan on each redraw, so it's worked out once per snapshot and edits. */
const cpOf = new Map<string, number>();
export function simulationCP(s: SavedSimulation): number {
 const key = JSON.stringify([s.loadout, s.state]);
 let cp = cpOf.get(key);
 if (cp === undefined) {
  const base = initSimState(s.loadout);
  const baseline = simulate(s.loadout, base, base).cp;
  cp = simulationBaseline(s.loadout, baseline).cp * simulate(s.loadout, s.state, base).cp / baseline;
  if (cpOf.size >= 100) cpOf.clear();
  cpOf.set(key, cp);
 }
 return cp;
}
