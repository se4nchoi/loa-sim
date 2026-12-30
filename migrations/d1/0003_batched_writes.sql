-- One row per UTC minute collects that minute's events, so a browser batch costs one row written instead of several per
-- event. The first batch after 01:00 UTC adds finished days to the counters and deletes their minutes (stats.ts).
-- events: JSON objects joined by commas, {"i": event id, "f": counters, "c"?: character hash, "x"?: 1 for exploration}.
-- loa_stats_events and its trigger stay for the older rows, which expire after 90 days.
CREATE TABLE loa_stats_pending (
  minute TEXT PRIMARY KEY,
  events TEXT NOT NULL CHECK (json_valid('[' || events || ']'))
) WITHOUT ROWID;
