import {beforeEach, describe, expect, it, vi} from 'vitest';
import {testD1} from './d1-test-db';
import type {D1Database} from './d1';

const env: Record<string,string> = {};
vi.mock('$env/dynamic/private', () => ({env}));
const d1 = testD1();
/** A binding whose every call fails, like an unreachable database. */
const offline = {prepare: vi.fn(() => { throw new Error('offline'); }), batch: vi.fn()} as unknown as D1Database;
const {cleanEvent, count, record, isBot, readStats} = await import('./stats');
const {budgetSample,insightCohort}=await import('$lib/stats-insights');
const {CP_STATS_MODEL}=await import('$lib/stats-versions');
const {samplingAttempt}=await import('$lib/stats-sampling');

function database() { return d1; }
/** The events collected so far, not yet in the daily counters. */
const collected = () => (d1.sqlite.prepare(`SELECT e.value FROM loa_stats_pending p, json_each('[' || p.events || ']') e`).all() as {value:string}[]).map(r => JSON.parse(r.value) as {i:string;f:string[];c?:string});
const rows = (table: string) => (d1.sqlite.prepare(`SELECT count(*) AS n FROM loa_stats_${table}`).get() as {n:number}).n;
const day1 = Date.parse('2026-10-21T12:00:00Z'), day2 = Date.parse('2026-10-22T12:00:00Z');
beforeEach(async () => {
 for (const key of Object.keys(env)) delete env[key];
 for (const table of ['events','pending','counters','characters','rates','meta','legacy_days','legacy_ranges']) d1.sqlite.exec(`DELETE FROM loa_stats_${table}`);
 vi.restoreAllMocks();
});

describe('usage stats', () => {
	it('accepts only known browser events with valid fields', () => {
		expect(cleanEvent({event: 'lookup', region: 'na', name: 'Soulshan', class: 'souleater'})).toEqual({event: 'lookup', region: 'NA', name: 'Soulshan', class: 'souleater'});
		expect(cleanEvent({event: 'sim_open', region: 'XX'})).toEqual({event: 'sim_open'});
		for (const event of ['part2_open', 'part2_sim_open']) expect(cleanEvent({event})).toEqual({event});
		expect(cleanEvent({event: 'share_created'})).toBeNull();
		expect(cleanEvent({event: 'anything'})).toBeNull();
		expect(cleanEvent({event: 'lookup', region: 'KR', name: 'A'})).toBeNull();
		expect(cleanEvent({event: 'lookup', region: 'NA', name: 'a/b'})).toBeNull();
		expect(cleanEvent(null)).toBeNull();
	});

	it('counts per day by event, region and class, and distinct characters without storing names', async () => {
		const db = database();
		await count({event: 'lookup', region: 'NA', name: 'Soulshan', class: 'souleater'}, db, day1);
		await count({event: 'lookup', region: 'NA', name: 'soulshan', class: 'made_up'}, db, day1);
		await count({event: 'lookup', region: 'CE', name: 'Other', class: 'bard'}, db, day2);
		await count({event: 'share_created'}, db, day2);
		expect(JSON.stringify([collected(), d1.sqlite.prepare('SELECT * FROM loa_stats_characters').all()])).not.toMatch(/soulshan/i);

		const report = await readStats(30, db, day2);
		expect(report.from).toBe('2026-10-20');
		expect(report.to).toBe('2026-10-22');
		expect(report.distinctCharacters).toBe(2);
		expect(report.totals).toEqual({'class:Bard': 1, 'class:Unknown': 1, 'unknown:unrecognized': 1, 'class:Souleater': 1, lookup: 3, 'lookup:CE': 1, 'lookup:NA': 2, 'hour:12': 3, share_created: 1});
		expect(report.days.map((d) => [d.date, d.distinctCharacters])).toEqual([['2026-10-22', 1], ['2026-10-21', 1], ['2026-10-20', 0]]);
	});

	it('does not count retried IDs again, including across UTC midnight', async () => {
		const db = database();
		const event = {event: 'budget_opened', id: crypto.randomUUID()} as const;
		const midnight = Date.parse('2026-10-22T00:00:00Z');
		await record(event, db, midnight - 5_000);
		await record(event, db, midnight + 5_000);
		const report = await readStats(7, db, day2);
		expect(report.totals.budget_opened).toBe(1);
		expect(report.explorationSince).toBe('2026-10-21');
	});

	it('recognizes display names and records missing metadata separately from unrecognized metadata', async () => {
		const db = database();
		await record({ event: 'lookup', region: 'NA', name: 'A', class: 'Soul Eater', source: 'paste' }, db, day1);
		await record({ event: 'lookup', region: 'NA', name: 'B' }, db, day1);
		const report = await readStats(7, db, day1);
		expect(report.totals).toMatchObject({'class:Souleater': 1, 'class:Unknown': 1, 'unknown:missing': 1, 'source:paste': 1});
	});

	it('rejects fabricated categories and invalid IDs before writing', () => {
		expect(cleanEvent({ event: 'upgrade_applied', category: 'username' })).toBeNull();
		expect(cleanEvent({ event: 'budget_opened', id: 'a'.repeat(36) })).toBeNull();
		expect(cleanEvent({ event: 'upgrade_applied', category: 'quality', id: crypto.randomUUID() })).toMatchObject({ category: 'quality' });
	});
	it('validates saved-plan samples and rejects raw or malformed properties', async () => {
		const plan = {cp:'10to20',target:'1790to1819',role:'dealer'} as const;
		expect(cleanEvent({event:'build_saved',plan})).toMatchObject({plan});
		expect(cleanEvent({event:'build_saved',plan:{...plan,gear:'private'}})).toBeNull();
		expect(cleanEvent({event:'build_saved',plan:{...plan,role:{toString:'invalid'}}})).toBeNull();
		expect(cleanEvent({event:'sim_open',plan})).toBeNull();
		const db = database();
		await record({event:'build_saved',plan},db,day1);
		expect((await readStats(7,db,day1)).totals).toMatchObject({'plan:count':1,'plan:cp:10to20':1,'plan:level:1790to1819':1,'plan:role:dealer':1});
	});
	it('requires v2 receipts for rich samples and keeps cohort relationships in the daily counters',async()=>{
		const insight=budgetSample(insightCohort('souleater','NA/Soulshan',1784,false)!,[{key:'x',title:'x',detail:'',section:'Equipment',missing:[],average:200000}],100,105)!;
		const event={event:'budget_sampled',v:2,id:crypto.randomUUID(),insight} as const;
		expect(cleanEvent(event)).toEqual(event);
		expect(cleanEvent({...event,v:undefined})).toBeNull();
		expect(cleanEvent({...event,event:'sim_open'})).toBeNull();
		const db=database();await record(event,db,day1);await record(event,db,day1);
		const report=await readStats(7,db,day1);
		expect(report.totals).toMatchObject({budget_sampled:1,'budget:coverage:complete':1,'budget:cost:100to500k':1});
		expect(Object.keys(report.totals)).toContain(`budget:curve:${CP_STATS_MODEL}:NA:souleater:dealer:1760to1789:100to500k:5to10:na:standard`);
	});

	it('strict ingestion surfaces outages, while product actions remain best effort', async () => {
		await expect(record({event: 'sim_open'}, offline)).rejects.toThrow();
		await expect(record({event: 'sim_open'}, undefined)).rejects.toThrow();
		await expect(count({event: 'sim_open'}, offline)).resolves.toBeUndefined();
	});
	it('atomically counts an applied choice or its exclusion, including retries across midnight',async()=>{
		const {decisionSample}=await import('$lib/stats-insights');
		const upgrade={key:'gem',category:'gem',gainPct:2,title:'private',detail:'private',count:1,approximate:false} as const;
		const insight=decisionSample(insightCohort('souleater','NA/A',1780,false)!,upgrade,'gold',[upgrade],{gem:100000},{},{})!;
		const event={event:'upgrade_applied',category:'gem',v:3,id:crypto.randomUUID(),insight,sampling:samplingAttempt('decision')} as const;
		expect(cleanEvent(event)).toEqual(event);
		const db=database();
		const midnight=Date.parse('2026-10-22T00:00:00Z');
		await record(cleanEvent(event)!,db,midnight-5_000);await record(cleanEvent(event)!,db,midnight+5_000);
		const skipped={...event,id:crypto.randomUUID(),insight:undefined,sampling:samplingAttempt('decision','baseline-mismatch')};
		expect(cleanEvent(skipped)).toEqual(skipped);
		await record(cleanEvent(skipped)!,db,day2);
		const counts=(await readStats(7,db,day2)).totals;
		expect(counts).toMatchObject({upgrade_applied:2,'upgrade:gem':2,decision_sampled:1,
			[`sampling:attempt:${CP_STATS_MODEL}:decision`]:2,
			[`sampling:outcome:${CP_STATS_MODEL}:decision:sampled`]:1,
			[`sampling:outcome:${CP_STATS_MODEL}:decision:baseline-mismatch`]:1});
		expect(Object.keys(counts).some(k=>k.includes('private'))).toBe(false);
	});
	it('records closed and unmounted budgets separately without inventing completed samples',async()=>{
		const insight=budgetSample(insightCohort('bard','CE/A',1780,true)!,[],100,100)!;
		const closed={event:'budget_closed',v:3,id:crypto.randomUUID(),insight,sampling:samplingAttempt('budget')} as const;
		const abandoned={event:'budget_abandoned',v:3,id:crypto.randomUUID(),sampling:samplingAttempt('budget','unmounted')} as const;
		expect(cleanEvent(closed)).toEqual(closed);expect(cleanEvent(abandoned)).toEqual(abandoned);
		const db=database();await record(cleanEvent(closed)!,db,day1);await record(cleanEvent(abandoned)!,db,day1);
		expect((await readStats(7,db,day1)).totals).toMatchObject({budget_closed:1,budget_abandoned:1,budget_sampled:1,'budget:coverage:empty':1,
			[`sampling:attempt:${CP_STATS_MODEL}:budget`]:2,[`sampling:outcome:${CP_STATS_MODEL}:budget:unmounted`]:1});
	});
	it('preserves old plan model tags and enforces coherent v3 sampling envelopes',()=>{
		const plan={cp:'same',target:'1760to1789',role:'dealer',model:'cp-2026-10-25'} as const;
		expect(cleanEvent({event:'build_saved',v:2,id:crypto.randomUUID(),plan})?.plan?.model).toBe('cp-2026-10-25');
		const id=crypto.randomUUID();
		const skipped={event:'build_saved',v:3,id,sampling:samplingAttempt('plan','unsettled')};
		expect(cleanEvent(skipped)).toEqual(skipped);
		for(const bad of [
			{...skipped,plan},
			{...skipped,sampling:samplingAttempt('budget','unsettled')},
			{...skipped,sampling:samplingAttempt('plan')},
			{...skipped,sampling:{...skipped.sampling,reason:'private text'}},
			{...skipped,sampling:{...skipped.sampling,extra:'private'}},
			{...skipped,sampling:{...skipped.sampling,model:'unknown'}},
			{...skipped,id:undefined}, {...skipped,v:2}, {...skipped,sampling:undefined},
			{...skipped,plan:{...plan,model:'unknown'}},
			{...skipped,sampling:samplingAttempt('plan'),plan},
		])expect(cleanEvent(bad)).toBeNull();
	});
	it('does not mix preview share activity into production counters', async () => {
		env.DEPLOY_ENV = 'preview';
		const prepare = vi.spyOn(d1, 'prepare');
		await count({event: 'share_created'}, d1, day1);
		expect(prepare).not.toHaveBeenCalled();
	});

	it('limits browser bursts without counting rejected events', async () => {
		const db = database();
		for (let i = 0; i < 120; i++) await record({ event: 'sim_open' }, db, day1, 'test-address');
		expect(await record({ event: 'sim_open' }, db, day1, 'test-address')).toBe('limited');
		expect((await readStats(7, db, day1)).totals.sim_open).toBe(120);
	});

	it('never falls back to another store when D1 is unavailable', async () => {
		const send = vi.spyOn(globalThis, 'fetch');
		await expect(count({event:'sim_open'},offline)).resolves.toBeUndefined();
		await expect(count({event:'sim_open'},undefined)).resolves.toBeUndefined();
		expect(send).not.toHaveBeenCalled();
	});

	it('recognises link-preview bots', () => {
		expect(isBot('Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)')).toBe(true);
		expect(isBot(null)).toBe(true);
		expect(isBot('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/141.0 Safari/537.36')).toBe(false);
	});
});


describe('D1 batch atomicity and retention', () => {
 it('deduplicates within a batch and across concurrent submissions', async () => {
  const {recordBatch} = await import('./stats');
  const e = {event:'sim_open', id:crypto.randomUUID()} as const;
  await Promise.all([recordBatch([e,e],d1,day1,'a'),recordBatch([e],d1,day1,'b')]);
  expect((await readStats(7,d1,day1)).totals.sim_open).toBe(1);
 });
 it('collects a minute in one row and adds a finished day to the counters once', async () => {
  const lookup = (name:string) => ({event:'lookup',region:'NA',name,class:'bard',id:crypto.randomUUID()} as const);
  await record(lookup('A'),d1,day1); await record(lookup('B'),d1,day1+20_000); await record({event:'budget_opened'},d1,day1+90_000);
  expect([rows('pending'),rows('counters'),rows('events')]).toEqual([2,0,0]);
  const before = await readStats(7,d1,day2);
  expect(before.totals).toMatchObject({lookup:2,'class:Bard':2,budget_opened:1});
  // Yesterday stays collected for an hour, for retries sent around midnight.
  const midnight = Date.parse('2026-10-22T00:00:00Z');
  await record({event:'sim_open'},d1,midnight+30*60_000);
  expect(rows('counters')).toBe(0);
  await record({event:'sim_open'},d1,midnight+61*60_000);
  await record({event:'sim_open'},d1,midnight+62*60_000);
  expect(rows('counters')).toBeGreaterThan(0);
  expect(collected().every(e => e.f[0]==='sim_open')).toBe(true);
  const after = await readStats(7,d1,day2);
  expect(after.totals).toEqual({...before.totals,sim_open:3});
  expect([after.distinctCharacters,after.explorationSince]).toEqual([2,'2026-10-21']);
 });
 it('keeps accepting and reporting events while the daily roll-up fails', async () => {
  await record({event:'sim_open'},d1,day1);
  const log = vi.spyOn(console,'error').mockImplementation(() => {});
  let calls = 0;
  const failing = {prepare:(q:string)=>d1.prepare(q),batch:(list:Parameters<D1Database['batch']>[0])=>++calls===3?Promise.reject(new Error('limit')):d1.batch(list)} as D1Database;
  expect(await record({event:'sim_open'},failing,day2)).toBe('accepted');
  expect(log).toHaveBeenCalled();
  expect((await readStats(7,d1,day2)).totals.sim_open).toBe(2);
  await record({event:'sim_open'},d1,day2);
  expect((await readStats(7,d1,day2)).totals.sim_open).toBe(3);
 });
 it('rejects malformed rows', () => {
  expect(() => d1.sqlite.exec(`INSERT INTO loa_stats_pending VALUES('2026-10-21T12:00:00.000Z','{"i":')`)).toThrow();
 });
 it('counts Part 2 results and actions, and rejects anything outside the known ranges', async () => {
  const {part2Result}=await import('$lib/part2-stats');
  const part2=part2Result(4551,'support')!;
  expect(part2).toEqual({role:'support',cp:'4to5k',raids:['Belgardin:Hard','Serca:Hard','Horizon Cathedral:Master']});
  expect(part2Result(500,'dealer')?.raids).toEqual(['Belgardin:None','Serca:None','Horizon Cathedral:None']);
  expect(part2Result(0,'dealer')).toBeUndefined();
  expect(cleanEvent({event:'part2_result',part2})).toEqual({event:'part2_result',part2});
  for(const bad of [undefined,{...part2,cp:4551},{...part2,raids:['Serca:Hard']},{...part2,raids:['x:Hard',...part2.raids.slice(1)]},{...part2,name:'private'}])
   expect(cleanEvent({event:'part2_result',part2:bad})).toBeNull();
  expect(cleanEvent({event:'part2_open',part2})).toBeNull();
  expect(cleanEvent({event:'part2_action',action:'max'})).toEqual({event:'part2_action',action:'max'});
  expect(cleanEvent({event:'part2_action',action:'other'})).toBeNull();
  await record(cleanEvent({event:'part2_result',part2})!,d1,day1); await record(cleanEvent({event:'part2_action',action:'max'})!,d1,day1);
  expect((await readStats(7,d1,day1)).totals).toMatchObject({'part2:cp:support:4to5k':1,'part2:raid:Serca:Hard':1,'part2:action:max':1});
 });
 it('does not charge retries against the limiter, and rejects oversized bursts as a batch', async () => {
  const {recordBatch} = await import('./stats');
  const events=Array.from({length:16},()=>({event:'sim_open',id:crypto.randomUUID()} as const));
  for(let i=0;i<10;i++) expect(await recordBatch(events,d1,day1,'retry')).toBe('accepted');
  expect((await readStats(7,d1,day1)).totals.sim_open).toBe(16);
  for(let i=0;i<104;i++) await record({event:'sim_open'},d1,day1,'retry');
  expect(await record({event:'sim_open'},d1,day1,'retry')).toBe('limited');
 });
 it('keeps the limiter out of D1, per address and minute', async () => {
  const {recordBatch} = await import('./stats');
  const burst=(address:string,at:number)=>recordBatch(Array.from({length:16},()=>({event:'sim_open',id:crypto.randomUUID()} as const)),d1,at,address);
  const at=day1+10*60_000;
  for(let i=0;i<7;i++) expect(await burst('c',at)).toBe('accepted');
  expect(await burst('c',at)).toBe('limited');
  expect(await burst('d',at)).toBe('accepted');
  expect(await burst('c',at+60_000)).toBe('accepted');
  expect(rows('rates')).toBe(0);
  expect((await readStats(7,d1,day1)).totals.sim_open).toBe(9*16);
 });
 it('does not charge the address for a batch D1 refused', async () => {
  const {recordBatch} = await import('./stats');
  const events=Array.from({length:16},()=>({event:'sim_open',id:crypto.randomUUID()} as const));
  const at=day1+20*60_000;
  let calls=0;
  const full={prepare:(q:string)=>d1.prepare(q),batch:(list:Parameters<D1Database['batch']>[0])=>++calls%2?d1.batch(list):Promise.reject(new Error('limit'))} as D1Database;
  for(let i=0;i<10;i++) await expect(recordBatch(events,full,at,'e')).rejects.toThrow('limit');
  expect(await recordBatch(events,d1,at,'e')).toBe('accepted');
 });
 it('retains aggregate history after detailed events expire', async () => {
  await record({event:'lookup',region:'NA',name:'Private',id:crypto.randomUUID()},d1,day1);
  d1.sqlite.prepare(`INSERT INTO loa_stats_events(id,occurred_at,day,fields,version,imported) VALUES('old',?,'2026-10-21','["sim_open"]',3,1)`).run(new Date(day1).toISOString());
  const later=day1+91*86400000;
  await record({event:'sim_open'},d1,later);
  expect([rows('events'),rows('pending')]).toEqual([0,1]);
  expect((await readStats(120,d1,later)).totals.lookup).toBe(1);
 });
 it('combines imported summaries without relabeling or duplicating their counters', async () => {
  d1.sqlite.prepare('INSERT INTO loa_stats_legacy_days VALUES(?,?,?)').run('2026-10-21',JSON.stringify({sim_open:4,lookup:2}),2);
  d1.sqlite.prepare('INSERT INTO loa_stats_legacy_ranges VALUES(?1,?1,?2)').run('2026-10-21',2);
  await record({event:'sim_open'},d1,day1);
  const report=await readStats(7,d1,day1);
  expect(report.totals).toEqual({sim_open:5,lookup:2});
  expect(report.distinctCharacters).toBe(2);
  expect(report.legacyDistinct).toBe(true);
 });
 it('does not recount rows copied from Neon, whose counters arrive separately', async () => {
  d1.sqlite.prepare(`INSERT INTO loa_stats_events(id,occurred_at,day,character_hash,fields,version,exploration,imported)
   VALUES('copied',?, '2026-10-21','abc','["sim_open"]',3,1,1)`).run(new Date(day1).toISOString());
  const report=await readStats(7,d1,day1);
  expect(report.totals).toEqual({});
  expect(report.distinctCharacters).toBe(0);
  expect(report.explorationSince).toBeNull();
  await record({event:'sim_open',id:'00000000-0000-4000-8000-000000000000'},d1,day1);
  expect((await readStats(7,d1,day1)).totals).toEqual({sim_open:1});
 });
 it('records fun-facts ranges, the UTC hour and visit depth without exact values', async () => {
  const lookup={event:'lookup',region:'NA',name:'Fun',class:'bard',level:'1760to1789',power:'5to6k',role:'support'} as const;
  expect(cleanEvent(lookup)).toEqual({...lookup,region:'NA'});
  expect(cleanEvent({...lookup,level:1765})).toBeNull();
  expect(cleanEvent({...lookup,power:'5to6k',role:undefined})).toBeNull();
  expect(cleanEvent({event:'sim_open',level:'1760to1789'})).toBeNull();
  expect(cleanEvent({event:'upgrade_applied',category:'gem',efficiency:'10to25k'})).toMatchObject({efficiency:'10to25k'});
  expect(cleanEvent({event:'upgrade_applied',category:'gem',efficiency:12345})).toBeNull();
  expect(cleanEvent({event:'visit_end',upgrades:'2to4',characters:'1'})).toEqual({event:'visit_end',upgrades:'2to4',characters:'1'});
  expect(cleanEvent({event:'visit_end',upgrades:'3',characters:'1'})).toBeNull();
  expect(cleanEvent({event:'sim_open',upgrades:'1',characters:'1'})).toBeNull();
  await record(cleanEvent(lookup)!,d1,day1);
  await record(cleanEvent({event:'upgrade_applied',category:'gem',efficiency:'10to25k'})!,d1,day1);
  await record({event:'visit_end',upgrades:'2to4',characters:'1'},d1,day1);
  expect((await readStats(7,d1,day1)).totals).toMatchObject({'hour:12':1,'level:1760to1789':1,'level:class:Bard:1760to1789':1,
   'power:support:5to6k':1,'efficiency:10to25k':1,'efficiency:gem:10to25k':1,'visit:upgrades:2to4':1,'visit:characters:1':1,'lookup:NA':1});
 });
 it('reports returning characters and the most days one character was loaded', async () => {
  for (const at of [day1, day2]) await record({event:'lookup',region:'NA',name:'Regular'},d1,at);
  await record({event:'lookup',region:'CE',name:'Once'},d1,day2);
  const report=await readStats(7,d1,day2);
  expect(report.returningCharacters).toBe(1);
  expect(report.mostDaysOneCharacter).toBe(2);
 });
 it('stores fewer counters from the compaction day yet reports exactly the same totals', async () => {
  const {decisionSample,opportunitySample}=await import('$lib/stats-insights');
  const upgrade={key:'gem',category:'gem',gainPct:2,title:'x',detail:'',count:1,approximate:false} as const;
  const other={...upgrade,key:'acc',category:'accessory',gainPct:3} as const;
  const cohort=insightCohort('souleater','NA/A',1780,false)!;
  const events=()=>[
   {event:'upgrade_applied',category:'gem',v:3,id:crypto.randomUUID(),efficiency:'10to25k',
    insight:decisionSample(cohort,upgrade,'gold',[upgrade,other],{gem:100000,acc:900000},{},{})!,sampling:samplingAttempt('decision')},
   {event:'upgrade_applied',category:'gem',v:3,id:crypto.randomUUID(),insight:decisionSample(cohort,upgrade,'cp',[upgrade],{},{},{})!,sampling:samplingAttempt('decision')},
   {event:'opportunity_sampled',v:3,id:crypto.randomUUID(),insight:opportunitySample(cohort,[upgrade,other],{gem:100000,acc:900000},{},{})!,sampling:samplingAttempt('opportunity')},
   {event:'upgrade_applied',category:'gem',v:3,id:crypto.randomUUID(),sampling:samplingAttempt('decision','baseline-mismatch')},
   {event:'lookup',region:'NA',name:'A',class:'bard',level:'1760to1789',power:'5to6k',role:'support'},
  ].map(e=>cleanEvent(e)!);
  const full=Date.parse('2026-11-16T12:00:00Z'), lean=Date.parse('2026-11-17T12:00:00Z');
  for(const e of events()) expect(e).not.toBeNull();
  for(const e of events()) await record(e,d1,full);
  for(const e of events()) await record(e,d1,lean);
  await record({event:'sim_open'},d1,lean+2*86_400_000);
  const stored=(day:string)=>(d1.sqlite.prepare('SELECT count(*) AS n FROM loa_stats_counters WHERE day=?').get(day) as {n:number}).n;
  const fieldsOf=(day:string)=>(d1.sqlite.prepare('SELECT sum(value) AS n FROM loa_stats_counters WHERE day=?').get(day) as {n:number}).n;
  expect(fieldsOf('2026-11-17')).toBeLessThan(fieldsOf('2026-11-16')*0.65);
  expect(stored('2026-11-17')).toBeLessThan(stored('2026-11-16'));
  const report=await readStats(2,d1,lean);
  const [day17,day16]=report.days;
  expect(day17.counts).toEqual(day16.counts);
  expect(report.totals['decision:rank:gold:best']).toBe(2);
 });
});
