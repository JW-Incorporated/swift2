export const N1_YELLOW_H = 30;
export const N1_RED_H = 60;
/** Past N1_RED_H, N1 is red only when the worker checked fewer stories than this in the window (decision 2026-12-12). */
export const N1_JUDGED_WINDOW_H = 48;
export const N1_MIN_JUDGED = 5;
export const N1_QUIET_YELLOW_D = 7;
/** Important stories found after the newest item and not published: this many turns N1 yellow past N1_RED_H. */
export const N1_BLOCKED_YELLOW = 3;
export const N1_BLOCKED_AFTER_H = 1;

export const N3_YELLOW_SHARE = 0.3;
export const N3_RED_SHARE = 0.15;

export const N3L_WINDOW_DAYS = 14;

export const N4_STATS_PATH = 'docs/content-ops/news-cycle-stats.json';
export const N4_STATS_BRANCH = 'news-digest';
export const N4_RECENT = 6;
// The worker has two starters: the clock dispatches it hourly (clock-table.json), the cron backup
// every 4h. Over 2h means the hourly dispatch is late (the backup may still run); over 5h is past
// even the backup's 4h gap plus start delay, so the worker is not running at all.
export const N4_STALE_YELLOW_H = 2;
export const N4_STALE_RED_H = 5;
export const N4_FAILED_RED = 3;
export const N4_REAL_ERRORS_YELLOW = 3;

export const N5_RECENT = 6;
export const N5_MIN_CYCLES = 6;
export const N5_ZERO_RED_CYCLES = 2;
export const N5_DROP_SHARE = 0.7;
export const N5_MIN_MEDIAN = 5;
export const N5_WARNINGS_YELLOW = 3;
export const N5_GROUP_RED_H = 24;
// In a row: one failure after a late worker, or a new source's first fetch, is not an outage.
export const N5_GROUP_RED_CYCLES = 2;
// A silent or empty feed colours the light only when it is in all of the newest 3 cycles (one odd
// answer is not silence) and for its first 6 days. After that it is still named, without a colour: a
// feed that stopped for good must not keep the page yellow. "Same silence" means silent in most of the
// file's cycles, so one odd answer a week ago does not make a new silence old. The stats file holds 7
// days. A whole group gone silent has no such limit: it stays yellow until YELLOW_TO_RED_DAYS.
export const N5_SILENT_CYCLES = 3;
export const N5_SILENT_NEW_DAYS = 6;
export const N5_SILENT_OLD_SHARE = 0.8;
// Silent this long when the checks first see it means out of season, not broken (the AMAs channel uploads once a year).
export const N5_SILENT_LONG_DAYS = 60;

export const N6_WINDOW_H = 24;
export const N6_QUIET_WINDOW_H = 48;
export const N6_QUIET_MIN_STORIES = 20;
export const N6_BUDGET_CYCLES = 24;
export const N6_BUDGET_YELLOW = 3;
export const N6_TOP_REASONS = 3;

export const S1_DAYS = 3;
export const S1_PLATFORMS = ['instagram', 'x'];

export const S2_WINDOW_H = 48;

export const S3_WINDOW_H = 72;
export const S3_YELLOW_COUNT = 1;
export const S3_RED_COUNT = 3;

export const S4_SWITCHES = ['SOCIAL_FREEZE', 'CONTENT_AUTOMERGE_FREEZE', 'ROUTINES_PAUSED'];

export const V1_YELLOW_H = 36;
export const V1_RED_H = 60;

export const P1_YELLOW_H = 6;
export const P1_RED_H = 24;
export const P1_SKIP_LABELS = ['hold', 'cie:escalate', 'founder-decision'];

export const A1_YELLOW_H = 48;
export const A1_RED_H = 120;
export const A1_LABEL = 'watchdog-alert';
export const HEALTH_ALERT_TITLE = 'Pipeline health is red';
export const HEALTH_ALERT_RED_STREAK = 2;

export const W1_WINDOW_H = 168;
export const W1_RED_COUNT = 2;
export const W1_RECOVERED_H = 24;
export const W1_PAGE_SIZE = 100;
export const W1_MAX_PAGES = 5;
export const W1_MAX_LOOKUPS = 20;
export const W1_RECENT_RUNS = 30;

export const H1_RED_H = 26;

export const RECOMPUTE_GREEN_H = 6;
export const YELLOW_TO_RED_DAYS = 7;
