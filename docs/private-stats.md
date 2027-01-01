# Private stats dashboard

Open `/stats` directly and enter the existing `STATS_KEY`. There is no Stats navigation link or public reporting endpoint. The key remains in page memory, is sent only in the authorization header, and is not saved by the application. Authenticated responses remain private and uncached. CSV export is not included.

- Activity: loaded-character estimates, action totals, daily chart, class/region breakdowns, failed loads and share requests.
- Exploration: recommendation/choice/budget sample totals, price coverage, bound-material use, cost assumptions, unpriced reasons and recommendation choices.
- Recorded joint cells: recommendations, single-step offers by ceiling, complete budgets by cost/CP gain, and recommended versus applied categories. A model selector defaults to the corrected CP model; comparisons can be filtered by price coverage. Schema, per-winner assumptions, rank, gain and cost bins remain visible. Older pooled offers and choice pairs are not relabeled as contextual data or counted twice.
- Collection health: received sampling attempts, sampled/excluded totals, reconciliation status and exclusion reasons, separated by model. Diagnostics begin with schema 3; old actions and undelivered events are outside these denominators.
- Saved plans: CP/item-level distributions, plan shape, changed systems, strongest standalone system, weapon/gem targets and crossed milestones.
- Daily tables follow the selected view. A searchable counter inspector shows up to 100 matching recorded fields at a time, including cohort fields not otherwise charted.

All production values come from the existing authenticated stats endpoint. Missing samples show empty states; nothing is backfilled or synthesized. New metrics accumulate only from their deployment onward. The event definitions and limitations are in `stats-insights.md`.

Budget and saved-plan overview histograms are labeled as pooled history. Their joint tables and raw counters retain model-specific context. The historical `cp-2026-10-25` tag spans the Vambraces correction and cannot be repaired retrospectively. Key protection, noindex, header-only authorization and production ingestion behavior are unchanged by this UI release.

## D1 storage

Usage collection and `/api/stats` use the Cloudflare D1 database bound as `STATS_DB` in `wrangler.toml`. Until 2026-11-16 they used Neon, whose free compute is billed for every hour it is awake: each visit's stats batch kept it from sleeping, which used most of the monthly allowance by mid-month. D1 is billed by rows read and written, not by uptime. Neon now holds only shared builds, which wake it rarely.

`STATS_KEY` is a **Secret** on the Cloudflare Pages project (Settings → Variables and Secrets): `wrangler.toml` manages plain variables, so plain ones set in the dashboard never reach the server. Redeploy after changing it. The D1 binding itself comes from `wrangler.toml`; bindings added in the dashboard are ignored while that file exists. Preview deployments do not ingest production events. There is no D1 in `vite dev`, so nothing is recorded locally.

Apply schema changes with `npx wrangler d1 migrations apply STATS_DB --remote` (files in `migrations/d1`), **before** deploying code that needs them: without `0003_batched_writes.sql`, stats are neither saved nor shown.

The browser sends actions together: five seconds after the first one, or at once when the tab is hidden. Each request costs one read for retries, then writes one row: `loa_stats_pending` collects every event of a UTC minute in one row. The address limiter (120 events a minute) is in the server's memory, so each server instance counts on its own. The first request after 01:00 UTC adds the finished days to the daily counters and character days, then deletes their minutes; it is one transaction, so nothing is counted twice, and if it fails the next request tries again. `/api/stats` reads the counters plus the minutes not added yet, so today is always included. An event is counted once per ID until its day is added to the counters; a retry after that would count again.

Only bounded counter dimensions, hashed character identifiers and hashed event IDs are stored; raw character names and addresses are not. Event IDs go with the daily total. Addresses are never stored; `loa_stats_rates` held hashed ones until the limiter left D1, and the first daily total after that empties it. Daily counters and character hashes remain for reporting. `loa_stats_events` holds the detailed observations saved before this change; nothing reads them and they expire after 90 days.

D1's free plan allows 100k rows written per day, and every index entry and deleted row counts. On 2026-12-30, about 1,500 visits reached it. Measured in Wrangler's local D1 with simulated visits: about 62 rows per visit before `0003_batched_writes.sql`, about 6 after it plus the daily total (15k rows for 1,500 visits), so roughly a quarter overall. Summaries that can be rebuilt from a detailed counter are not stored (`src/lib/stats-compact.ts`, since 2026-11-17), and since `0003_batched_writes.sql` neither are counters no report reads: `opportunity:offer`, `plan:progression`, `plan:headroom`, `plan:model` and the budget samples' `insight:*`.

In the 24 hours to 2027-01-01 01:48 UTC, 29,600 batches still cost about 97k rows: two per batch, one per limiter row deleted, and about 21k for the daily total (two per character, two per counter, one per minute). Without the limiter the same traffic is about 50k.

`wrangler d1 insights` listed each daily-total query as run twice. In local D1, when several requests reach the daily total together, one does the work and each of the others writes one row.

### Part 2 counters

- `part2:cp:<dealer|support>:<range>`: estimated CP after the transfer, without the player's edits. Once per character per page visit.
- `part2:raid:<raid>:<difficulty|None>`: the highest difficulty that estimate opens in each raid. "Close" doesn't count as open.
- `part2:action:<action>`: transfer_edit, roster_gems, cp_sources, sim_edit, next_upgrade, max (the Simulator's cards). Each once per page visit.

### Neon to D1 copy (2026-11-16)

1. Deploy the D1 code. From then on, stats go only to D1.
2. Run `node --env-file=<private env file> scripts/stats-to-d1.mjs <private out.sql>`. It reads Neon's stats tables without changing them and writes SQL that adds them to D1: events are marked `imported` so the trigger skips them, counters are added to what D1 already recorded, and a `neon-import` marker refuses a second run.
3. Run `npx wrangler d1 execute STATS_DB --remote --file <private out.sql>`, then check `/stats`. Keep the SQL file outside Git.

Done on 2026-11-16 with counters, character days and the exploration date only: the 50,266 raw events were left out (`grep -v '^INSERT INTO loa_stats_events('`), because they would cost about 100k rows written, the free plan's daily limit, and nothing reads them. Counter history before that day matched Neon exactly (295,189).

Neon's stats tables and `loa_stats_ingest` remain as an untouched backup (`migrations/001-stats-postgres.sql`).

### Redis history cutover (October 2026, into Neon; its rows came across in the D1 copy)

1. Deploy the Postgres ingestion change, then let old invocations drain. Stats traffic must no longer write to Redis before the final export.
2. With the existing Redis credentials and Neon connection available only in a private local env file, run `scripts/stats-db.mjs export-redis <private backup.json>`. It reads only known stats keys; shared links are never exported, modified or deleted.
3. Run `scripts/stats-db.mjs import <private backup.json>`. Imports replace the separate historical summary rows transactionally, so rerunning an export/import updates the history without double counting it. Keep the backup outside Git. Existing Redis keys stay intact.
4. Verify the private dashboard and a shared link. Keep the Redis integration until the historical summaries are imported and legacy links have migrated or expired.

The export includes daily HLL estimates and each historical date-range union estimate. These remain estimates. Summing the imported range estimate and new Postgres distinct characters can count a character on both sides of the cutover; the dashboard flags mixed historical reports. Counter totals preserve the original model tags and dimensions, with no invented raw events or backfilled samples.
