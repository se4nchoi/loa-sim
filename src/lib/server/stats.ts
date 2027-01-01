// Validated, anonymous usage observations, stored in Cloudflare D1 (migrations/d1). Neon keeps only shared builds,
// so ordinary visits no longer wake its compute.
import { createHash, randomUUID } from 'node:crypto';
import { env } from '$env/dynamic/private';
import { REGIONS } from '$lib/bible-data';
import { CP_BUCKETS, LEVEL_BUCKETS, LEVEL_MILESTONES, PLAN_SECTIONS, type PlanObservation } from '$lib/plan-stats';
import { cleanInsight, insightFields } from '$lib/stats-insights';
import { isCpStatsModel } from '$lib/stats-versions';
import { cleanSampling, samplingFields } from '$lib/stats-sampling';
import { EXPLORATION_EVENTS, UPGRADE_CATEGORIES, type CountEvent, type StatsDay, type StatsReport } from '$lib/stats-model';
import { className, resolveClass } from '$lib/upgrade-planner/class-names';
import { COMPACT_FROM, compactFields, expandCounts } from '$lib/stats-compact';
import { EFFICIENCY_BUCKETS, POWER_BUCKETS, VISIT_CHARACTER_BUCKETS, VISIT_UPGRADE_BUCKETS, isKey } from '$lib/fun-stats';
import { cleanPart2Result, PART2_ACTIONS } from '$lib/part2-stats';
import type { D1Database } from './d1';
export type { CountEvent, StatsDay, StatsReport } from '$lib/stats-model';

export const STATS_START = '2026-10-20';
export const MAX_STATS_DAYS = 3660;
const CLIENT_EVENTS = ['lookup', 'lookup_fail', 'sim_open', 'part2_open', 'part2_sim_open', 'part2_result', 'part2_action', 'build_saved', 'visit_end', ...EXPLORATION_EVENTS.map(([event])=>event)];
const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);
/** DEPLOY_ENV is set per Cloudflare Pages environment (production / preview); unset counts. */
export const statsEnabled = () => !env.DEPLOY_ENV || env.DEPLOY_ENV === 'production';

export function cleanEvent(body: unknown): CountEvent | null {
	if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
	const { event, region, name, class: cls, id, source, category, plan, insight, sampling, v, level, power, role, efficiency, upgrades, characters, part2, action } = body as Record<string, unknown>;
	if (typeof event !== 'string' || !CLIENT_EVENTS.includes(event)) return null;
	const out: CountEvent = { event: event as CountEvent['event'] };
	if (v!==undefined) { if(v!==2 && v!==3) return null; out.v=v; }
	if (id !== undefined) {
		if (typeof id !== 'string' || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) return null;
		out.id = id;
	}
	if (event === 'lookup' || event === 'lookup_fail') {
		const r = typeof region === 'string' ? region.toUpperCase() : '';
		if (!(REGIONS as readonly string[]).includes(r)) return null;
		out.region = r;
	}
	if (event === 'lookup') {
		if (typeof name !== 'string' || !/^[^/?#\s]{1,40}$/u.test(name.trim())) return null;
		out.name = name.trim();
		if (typeof cls === 'string' && cls.length <= 40) out.class = cls;
		if (source !== undefined && source !== 'remote' && source !== 'paste') return null;
		if (source) out.source = source;
	}
	if (event === 'upgrade_applied') {
		if (!(UPGRADE_CATEGORIES as readonly unknown[]).includes(category)) return null;
		out.category = category as CountEvent['category'];
	}
	// Fun-facts ranges: only on the event they describe, only as known range keys.
	if (level !== undefined) { if (event !== 'lookup' || !LEVEL_BUCKETS.some(([k]) => k === level)) return null; out.level = level as CountEvent['level']; }
	if (power !== undefined || role !== undefined) {
		if (event !== 'lookup' || !isKey(POWER_BUCKETS, power) || (role !== 'dealer' && role !== 'support')) return null;
		out.power = power; out.role = role;
	}
	if (efficiency !== undefined) { if (event !== 'upgrade_applied' || !isKey(EFFICIENCY_BUCKETS, efficiency)) return null; out.efficiency = efficiency; }
	if (event === 'visit_end') {
		if (!isKey(VISIT_UPGRADE_BUCKETS, upgrades) || !isKey(VISIT_CHARACTER_BUCKETS, characters)) return null;
		out.upgrades = upgrades; out.characters = characters;
	} else if (upgrades !== undefined || characters !== undefined) return null;
	if (event === 'part2_result') {
		const result = cleanPart2Result(part2);
		if (!result) return null;
		out.part2 = result;
	} else if (part2 !== undefined) return null;
	if (event === 'part2_action') {
		if (!isKey(PART2_ACTIONS, action)) return null;
		out.action = action;
	} else if (action !== undefined) return null;
	if (plan !== undefined) {
		if (event !== 'build_saved' || !plan || typeof plan !== 'object' || Array.isArray(plan)) return null;
		const p = plan as Record<string, unknown>;
		if (Object.keys(p).some(k => !['cp', 'target', 'role','start','sections','dominant','shape','weapon','gems','classId','region','model','milestones'].includes(k)) ||
			!CP_BUCKETS.some(([k]) => k === p.cp) || !LEVEL_BUCKETS.some(([k]) => k === p.target) ||
			typeof p.role !== 'string' || !['dealer', 'support'].includes(p.role)) return null;
		out.plan = {cp:p.cp, target:p.target, role:p.role} as PlanObservation;
		if(p.model!==undefined){if(!isCpStatsModel(p.model))return null;out.plan.model=p.model;}
		if(p.classId!==undefined){if(typeof p.classId!=='string'||resolveClass(p.classId)!==p.classId)return null;out.plan.classId=p.classId;}
		if(p.region!==undefined){if(p.region!=='NA'&&p.region!=='CE')return null;out.plan.region=p.region;}
		if (p.start!==undefined) {if(!LEVEL_BUCKETS.some(([k])=>k===p.start)) return null;out.plan.start=p.start as PlanObservation['start'];}
		if(p.milestones!==undefined){if(!Array.isArray(p.milestones)||p.milestones.length>LEVEL_MILESTONES.length||new Set(p.milestones).size!==p.milestones.length||p.milestones.some(m=>!(LEVEL_MILESTONES as readonly unknown[]).includes(m)))return null;out.plan.milestones=p.milestones as NonNullable<PlanObservation['milestones']>;}
		if (p.sections!==undefined) {
			if(!Array.isArray(p.sections)||p.sections.length>PLAN_SECTIONS.length||new Set(p.sections).size!==p.sections.length||p.sections.some(s=>!(PLAN_SECTIONS as readonly unknown[]).includes(s)))return null;
			out.plan.sections=p.sections as NonNullable<PlanObservation['sections']>;
		}
		const choices={dominant:[...PLAN_SECTIONS,'none','tie'],shape:['unchanged','weapon-only','single-system','mixed'],weapon:['under20','20to24','25','sidereal'],gems:['under9','9','some10','all10']} as const;
		for (const key of ['dominant','shape','weapon','gems'] as const) if(p[key]!==undefined){if(!(choices[key] as readonly unknown[]).includes(p[key]))return null;Object.assign(out.plan,{[key]:p[key]});}
	}
	if (insight!==undefined) {
		const sample=cleanInsight(insight,UPGRADE_CATEGORIES,v===3?3:2);
		if(!sample || !out.id || (v!==2 && v!==3))return null;
		const inline=v===3 && ((event==='upgrade_applied' && sample.kind==='decision' && sample.chosen===category) ||
			(event==='budget_closed' && sample.kind==='budget'));
		if(`${sample.kind}_sampled`!==event && !inline)return null;
		out.insight=sample;
	} else if (['opportunity_sampled','budget_sampled','decision_sampled'].includes(event)) return null;
	if (sampling!==undefined) {
		const attempt=cleanSampling(sampling);
		if(!attempt || v!==3 || !out.id)return null;
		const expected=event==='build_saved'?'plan':event==='upgrade_applied'?'decision':
			['budget_closed','budget_abandoned'].includes(event)?'budget':
			event==='opportunity_sampled'||event==='sample_skipped'?'opportunity':undefined;
		if(attempt.kind!==expected)return null;
		const sample=out.insight??out.plan;
		if(attempt.reason ? !!sample : !sample)return null;
		if(out.insight && attempt.model!==out.insight.cohort.model)return null;
		if(out.plan && attempt.model!==out.plan.model)return null;
		if(event==='sample_skipped'&&!attempt.reason)return null;
		if(event==='budget_abandoned'&&attempt.reason!=='unmounted')return null;
		out.sampling=attempt;
	}
	if(v===3 && ['build_saved','upgrade_applied','budget_closed','budget_abandoned','opportunity_sampled','sample_skipped'].includes(event) && !out.sampling)return null;
	if(['budget_closed','budget_abandoned','sample_skipped'].includes(event) && v!==3)return null;
	if(v===3 && ['decision_sampled','budget_sampled'].includes(event))return null;
	return out;
}

/** Expand only bounded, validated dimensions; never persist names, raw addresses or arbitrary payloads. */
export function observation(e: CountEvent, at: number) {
	const fields: string[] = [e.event];
	if (e.region) fields.push(`${e.event}:${e.region}`);
	if (e.event === 'lookup') {
		const cls = resolveClass(e.class);
		fields.push(`class:${cls ? className(cls) : 'Unknown'}`);
		if (!cls) fields.push(`unknown:${e.class ? 'unrecognized' : 'missing'}`);
		if (e.source) fields.push(`source:${e.source}`);
		fields.push(`hour:${new Date(at).getUTCHours().toString().padStart(2, '0')}`);
		if (e.level) fields.push(`level:${e.level}`, `level:class:${cls ? className(cls) : 'Unknown'}:${e.level}`);
		if (e.power && e.role) fields.push(`power:${e.role}:${e.power}`);
	}
	if (e.efficiency) fields.push(`efficiency:${e.efficiency}`, `efficiency:${e.category}:${e.efficiency}`);
	if (e.event === 'visit_end') fields.push(`visit:upgrades:${e.upgrades}`, `visit:characters:${e.characters}`);
	if (e.part2) fields.push(`part2:cp:${e.part2.role}:${e.part2.cp}`, ...e.part2.raids.map(r => `part2:raid:${r}`));
	if (e.action) fields.push(`part2:action:${e.action}`);
	if (e.category) fields.push(`upgrade:${e.category}`);
	if (e.plan) fields.push('plan:count', `plan:cp:${e.plan.cp}`, `plan:level:${e.plan.target}`, `plan:role:${e.plan.role}`);
	for (const section of e.plan?.sections??[]) fields.push(`plan:section:${section}`);
	for (const milestone of e.plan?.milestones??[]) fields.push(`plan:milestone:${milestone}`);
	for(const key of ['dominant','shape','weapon','gems'] as const) if(e.plan?.[key]) fields.push(`plan:${key}:${e.plan[key]}`);
	if(e.insight) {
		fields.push(...insightFields(e.insight,e.v===3?3:2));
		if(e.event==='upgrade_applied'||e.event==='budget_closed')fields.push(`${e.insight.kind}_sampled`);
	}
	if(e.sampling)fields.push(...samplingFields(e.sampling));
	const hash = (s: string) => createHash('sha256').update(s).digest('hex');
	const character = e.event === 'lookup' && e.region && e.name ? hash(`${e.region}/${e.name}`.toLowerCase()).slice(0, 16) : '';
	const day = dayOf(at);
	return {id: hash(e.id ?? randomUUID()).slice(0, 24), fields: day >= COMPACT_FROM ? compactFields(fields) : fields,
		character, exploration: EXPLORATION_EVENTS.some(([event])=>event===e.event)};
}

const RATE_LIMIT = 120;
/**
 * Events per address in the current minute, in this server instance's memory: in D1 it was half of the rows written.
 * Each instance counts on its own, so an address that reaches several can send more.
 */
const recent = { minute: '', hits: new Map<string, number>() };
/** Adds `n` events to the address's minute and returns its new total. */
function charge(address: string, minute: string, n: number) {
	if (recent.minute !== minute) { recent.minute = minute; recent.hits.clear(); }
	const hits = (recent.hits.get(address) ?? 0) + n;
	recent.hits.set(address, hits);
	return hits;
}
const RETAIN_EVENTS_MS = 90 * 86_400_000;
const HOUR_MS = 3_600_000;
/** How far back a retried event is looked for. The browser gives up after three tries, well within this. */
const RETRY_WINDOW_MS = 5 * 60_000;

/** The collected events that match `where`, one row per event ID (racing retries can store one twice). */
const pendingEvents = (where: string) => `pending AS MATERIALIZED (
	SELECT min(substr(p.minute, 1, 10)) AS day, min(e.value) AS event
	FROM loa_stats_pending p, json_each('[' || p.events || ']') e WHERE ${where} GROUP BY e.value ->> '$.i')`;

/**
 * Stores a batch in D1: one read for retries, then one write to the row that collects this minute's events.
 * rollUp() turns finished days into counters. No Postgres or Redis fallback.
 */
export async function recordBatch(events: CountEvent[], db: D1Database | undefined, at: number, address?: string): Promise<'accepted' | 'limited'> {
	if (!db) throw new Error('Stats storage is unavailable.');
	if (!events.length || events.length > 16) throw new Error('Invalid stats batch.');
	const unique = [...new Map(events.map(e => observation(e, at)).map(o => [o.id, o])).values()];
	const minuteOf = (t: number) => new Date(Math.floor(t / 60_000) * 60_000).toISOString();
	const minute = minuteOf(at);
	const [receipts, cleanup] = await db.batch<{id?: string; value?: string}>([
		db.prepare(`SELECT i.value AS id FROM json_each(?1) i WHERE EXISTS
			(SELECT 1 FROM loa_stats_pending p WHERE p.minute >= ?2 AND instr(p.events, i.value))`)
			.bind(JSON.stringify(unique.map(o => o.id)), minuteOf(at - RETRY_WINDOW_MS)),
		db.prepare(`SELECT value FROM loa_stats_meta WHERE key = 'cleanup-day'`),
	]);
	const known = new Set(receipts.results.map(r => r.id));
	const pending = unique.filter(o => !known.has(o.id));
	// Duplicate retries consume no allowance.
	if (!pending.length) return 'accepted';
	if (address && charge(address, minute, pending.length) > RATE_LIMIT) return 'limited';
	try {
		await db.batch([db.prepare(`INSERT INTO loa_stats_pending (minute, events) VALUES (?1, ?2)
			ON CONFLICT (minute) DO UPDATE SET events = events || ',' || excluded.events`).bind(minute,
			pending.map(o => JSON.stringify({i: o.id, f: o.fields, ...(o.character ? {c: o.character} : {}), ...(o.exploration ? {x: 1} : {})})).join(','))]);
	} catch (e) {
		// Nothing was saved, so the browser's retry isn't counted against the address twice.
		if (address && recent.minute === minute) charge(address, minute, -pending.length);
		throw e;
	}
	// An hour late, so a retry sent around midnight still finds its first try.
	const today = dayOf(at - HOUR_MS);
	if ((cleanup?.results[0]?.value ?? '') < today) {
		// Reports read unfinished days too, so a failure here loses nothing and the next batch tries again.
		try { await rollUp(db, today, at); }
		catch (e) { console.error('Stats roll-up failed', e); }
	}
	return 'accepted';
}

/**
 * Adds the days before `today` to the daily counters, then deletes their collected events, old detailed observations
 * and the limiter buckets saved before the limiter left D1. One transaction: a second run finds nothing left to add.
 */
async function rollUp(db: D1Database, today: string, at: number) {
	const days = `WITH ${pendingEvents('p.minute < ?1')}`;
	await db.batch([
		db.prepare(`${days} INSERT INTO loa_stats_counters (day, field, value)
			SELECT day, f.value, count(*) FROM pending, json_each(event, '$.f') f WHERE true GROUP BY day, f.value
			ON CONFLICT (day, field) DO UPDATE SET value = value + excluded.value`).bind(today),
		db.prepare(`${days} INSERT OR IGNORE INTO loa_stats_characters (day, character_hash)
			SELECT DISTINCT day, event ->> '$.c' FROM pending WHERE event ->> '$.c' IS NOT NULL`).bind(today),
		db.prepare(`${days} INSERT INTO loa_stats_meta (key, value)
			SELECT 'exploration-since', min(day) FROM pending WHERE event ->> '$.x' = 1 GROUP BY 1
			ON CONFLICT (key) DO UPDATE SET value = min(value, excluded.value)`).bind(today),
		db.prepare('DELETE FROM loa_stats_pending WHERE minute < ?').bind(today),
		db.prepare(`INSERT INTO loa_stats_meta (key, value) VALUES ('cleanup-day', ?1) ON CONFLICT (key) DO UPDATE SET value = excluded.value`).bind(today),
		db.prepare('DELETE FROM loa_stats_events WHERE occurred_at < ?').bind(new Date(at - RETAIN_EVENTS_MS).toISOString()),
		db.prepare('DELETE FROM loa_stats_rates WHERE bucket < ?').bind(new Date(at - 120_000).toISOString()),
	]);
}

export async function record(e: CountEvent, db: D1Database | undefined, at = Date.now(), address?: string) {
	return recordBatch([e], db, at, address);
}

export async function count(e: CountEvent, db: D1Database | undefined, at = Date.now()): Promise<void> {
	if (!statsEnabled()) return;
	try { await record(e, db, at); }
	catch { /* Product actions must succeed when optional telemetry is unavailable. */ }
}

export const isBot = (userAgent: string | null) =>
	!userAgent || /bot|crawl|spider|preview|embed|facebookexternalhit|slack|whatsapp|telegram|discord/i.test(userAgent);

export async function readStats(days: number, db: D1Database | undefined, now = Date.now()): Promise<StatsReport> {
	if (!db) throw new Error('Stats storage is unavailable.');
	if (!Number.isInteger(days) || days < 1 || days > MAX_STATS_DAYS) throw new Error('Invalid stats range.');
	const dates: string[] = [];
	for (let i = 0; i < days; i++) {
		const day = dayOf(now - i * 86_400_000);
		if (day < STATS_START) break;
		dates.push(day);
	}
	if (!dates.length) dates.push(dayOf(now));
	// One snapshot: counters, the events not added to them yet, and imported Redis summaries, which stay in their own tables.
	const pending = pendingEvents(`p.minute >= ?1 AND p.minute < ?2 || 'U'`);
	const seen = `${pending}, seen AS (SELECT day, character_hash FROM loa_stats_characters WHERE day BETWEEN ?1 AND ?2
		UNION SELECT day, event ->> '$.c' FROM pending WHERE event ->> '$.c' IS NOT NULL)`;
	const [counts, characters, summary] = await db.batch([
		db.prepare(`WITH ${pending} SELECT day, field, sum(value) AS value FROM (
			SELECT day, field, value FROM loa_stats_counters WHERE day BETWEEN ?1 AND ?2
			UNION ALL SELECT day, f.value, 1 FROM pending, json_each(event, '$.f') f
			UNION ALL SELECT d.day, c.key, CAST(c.value AS INTEGER) FROM loa_stats_legacy_days d, json_each(d.counts) c
				WHERE d.day BETWEEN ?1 AND ?2
		) GROUP BY day, field`).bind(dates.at(-1), dates[0]),
		db.prepare(`WITH ${seen} SELECT day, sum(value) AS value FROM (
			SELECT day, count(*) AS value FROM seen GROUP BY day
			UNION ALL SELECT day, characters FROM loa_stats_legacy_days WHERE day BETWEEN ?1 AND ?2
		) GROUP BY day`).bind(dates.at(-1), dates[0]),
		db.prepare(`WITH ${seen} SELECT
			(SELECT count(DISTINCT character_hash) FROM seen)
			+ coalesce((SELECT r.characters FROM loa_stats_legacy_ranges r,
				(SELECT min(day) AS first, max(day) AS last FROM loa_stats_legacy_days WHERE day BETWEEN ?1 AND ?2) l
				WHERE r.first_day = l.first AND r.last_day = l.last), 0) AS distinct_count,
			EXISTS (SELECT 1 FROM loa_stats_legacy_days WHERE day BETWEEN ?1 AND ?2) AS legacy,
			(SELECT min(day) FROM (SELECT value AS day FROM loa_stats_meta WHERE key = 'exploration-since'
				UNION ALL SELECT day FROM pending WHERE event ->> '$.x' = 1)) AS since,
			(SELECT count(*) FROM (SELECT 1 FROM seen GROUP BY character_hash HAVING count(*) > 1)) AS returning_count,
			(SELECT coalesce(max(n), 0) FROM (SELECT count(*) AS n FROM seen GROUP BY character_hash)) AS most_days`)
			.bind(dates.at(-1), dates[0]),
	]);
	const head = summary?.results[0] as {distinct_count: number; legacy: number; since: string | null; returning_count: number; most_days: number} | undefined;
	if (!counts || !characters || !head) throw new Error('Invalid stats report.');
	const data = {counts: counts.results as {day: string; field: string; value: number}[],
		characters: characters.results as {day: string; value: number}[],
		distinct: head.distinct_count, since: head.since, legacy: !!head.legacy};
	const totals: Record<string, number> = {};
	const out: StatsDay[] = dates.map(date => ({date, distinctCharacters: 0, counts: {}}));
	const byDate = new Map(out.map(d => [d.date, d]));
	for (const row of data.counts) {
		const day = byDate.get(row.day), n = Number(row.value);
		if (!day || !Number.isSafeInteger(n) || n < 0) throw new Error('Invalid stats counter.');
		day.counts[row.field] = n;
	}
	for (const day of out) {
		if (day.date >= COMPACT_FROM) expandCounts(day.counts);
		for (const [field, n] of Object.entries(day.counts)) totals[field] = (totals[field] ?? 0) + n;
	}
	for (const row of data.characters) {
		const day = byDate.get(row.day);
		if (day) day.distinctCharacters = Number(row.value);
	}
	return {from: dates.at(-1)!, to: dates[0], distinctCharacters: Number(data.distinct), totals, days: out,
		updatedAt: new Date(now).toISOString(), explorationSince: data.since,
		returningCharacters: Number(head.returning_count), mostDaysOneCharacter: Number(head.most_days),
		...(data.legacy ? {legacyDistinct: true} : {})};
}
