// The data `scripts/check-doc-drift.mjs` checks the instruction docs against.
// Logic lives in the checker; this file is what a person edits.
//
// When a decision retires a word, a channel, a tool or a step, add ONE entry to
// RETIRED_TERMS in the PR that records the decision. CI then names every
// instruction file that still tells an agent to use it, so the stale text is
// fixed in that PR and cannot be pasted back later.

/** Top-level folders a backticked path in a doc may point into. */
export const TOP_DIRS = [
  '.claude',
  '.github',
  'apps',
  'config',
  'data',
  'docs',
  'e2e',
  'packages',
  'scripts',
  'social',
  'supabase',
];

/** Files every session or scheduled routine is told to read. Globs are expanded by the checker. */
export const INSTRUCTION_FILES = [
  'CLAUDE.md',
  'AGENTS.md',
  'MAP.md',
  'docs/cto-role.md',
  'docs/AUTOMATION.md',
  'docs/agents/README.md',
  'docs/agents/reviews.md',
  'docs/social/pipeline.md',
];
export const INSTRUCTION_GLOBS = [
  { dir: '.claude/commands', suffix: '.md' },
  { dir: '.claude/agents', suffix: '.md' },
  { dir: '.claude/skills', suffix: 'SKILL.md', nested: true },
];

/**
 * A path a doc may name although it is not in a fresh checkout. Each entry says why.
 * `prefix: true` covers everything under the path.
 */
export const RUNTIME_PATHS = [
  {
    path: 'social/withdrawn-handled.json',
    why: 'made by check-withdrawn-posts.mjs when first needed',
  },
  {
    path: 'social/learning',
    prefix: true,
    why: 'written by the Thursday learning loop; apply starts 2027-01-07',
  },
  {
    path: 'social/metrics/weekly',
    prefix: true,
    why: 'first weekly file is written on 2026-12-31',
  },
  { path: 'docs/ops/dashboard/budget.json', why: 'an artifact of ops-ledger.yml, never committed' },
  {
    path: 'apps/web/public/social/library/cards',
    prefix: true,
    why: 'made when the first card is saved',
  },
  { path: 'social/video-render', why: 'a branch name (social-video-render.yml), not a path' },
];

/** Never checked for existence: generated on install, or secret. */
export const SKIP_PATH = /\.generated\.ts$|(^|\/)\.env(\.|$)/;

/**
 * Retired terms. `pattern` is what an agent must no longer be told; a line is
 * left alone when it also matches `allow` (the line that states the retirement
 * itself). `record` is where the decision is written down.
 */
export const RETIRED_TERMS = [
  {
    id: 'codex',
    pattern: /\/codex:|codex[: -](rescue|exec|review|adversarial)|ask-chatgpt/i,
    allow: /not used|no longer|replaced|until 2026-12-12|Codex review (round|PR)|names Codex/i,
    skipFiles: ['AGENTS.md'],
    record: 'CLAUDE.md "The company" (owner, 2026-12-12; PR #7677)',
    means: 'an independent Claude review on a different model: docs/agents/reviews.md',
  },
  {
    id: 'wyatt-decides',
    pattern:
      /\b(ask|needs|for|with) Wyatt\b|\bWyatt('s)? (decides|approves|reviews|to wire)|Wyatt(-side|'s side)/i,
    allow:
      /no longer|means Joey|authority is Joey|takes no actions|REFERENCE ONLY|says? "ask Wyatt/i,
    record: 'docs/decisions.md 2026-08-24; CLAUDE.md "The company"',
    means: 'Joey is the only founder who decides',
  },
  {
    id: 'owner-tick',
    pattern:
      /(owner|founder)('s)?( own)? ✅ (before posting|is (still )?(the only|required))|approval is the (owner|founder)'s own ✅|still approves? that post|waits? for (his|the owner's|the founder's) ✅/i,
    allow:
      /no longer|never required|not required|nothing waits|no piece waits|retired|\bno (founder|owner)/i,
    record: 'docs/decisions.md 2026-12-17 and 2026-12-21',
    means: "the judge's peer review clears every post; the owner's ✅ is an optional override",
  },
  {
    id: 'owner-tick-fallback',
    pattern: /✅ prompt (may )?still appears?/i,
    record: 'docs/decisions.md 2026-12-17 and 2026-12-21',
    means: 'there is no transition any more: a heads-up with a veto, no approval prompt',
  },
  {
    id: 'person-presses-post',
    pattern: /(human|person|owner) (always )?presses Post/i,
    allow: /not by a person|no longer|replaces|instead of|until 2026-12-21/i,
    record: 'docs/decisions.md 2026-12-21 (fan-group comments are posted by Quen)',
    means: 'Quen posts the group comments',
  },
  {
    id: 'claude-ai-routines',
    pattern: /claude\.ai\/code\/routines/i,
    allow: /0 enabled|retired|historical|since 2026-09-06/i,
    record: 'docs/AUTOMATION.md (0 enabled triggers since 2026-09-06)',
    means: 'routines are routine-*.yml workflows; ROUTINES_PAUSED stops them',
  },
];

/**
 * Workflows docs/AUTOMATION.md did not describe on 2026-12-23. This list only
 * shrinks: a new workflow gets a row in AUTOMATION.md, and a name here that is
 * described or deleted must be removed.
 */
export const AUTOMATION_UNDESCRIBED = [
  'auto-merge-keepup',
  'claude-auth-probe',
  'community-awareness-repost',
  'concert-photo-sourcing',
  'content-backfill',
  'content-publish',
  'dedupe-current-items',
  'fb-lead-scrub',
  'ig-token-scopes',
  'inspect-current-items',
  'jev-selftest',
  'link-sweep',
  'loop-file-asks',
  'marjorie-bot1-bridge',
  'marjorie-brief-delivery-recovery',
  'marjorie-discord-smoketest',
  'mobile-rollback',
  'news-recall',
  'notifications-kill',
  'ops-ledger',
  'output-sampling',
  'pat-dispatch-health',
  'perf-snapshot',
  'plan-recheck-marjorie',
  'plan-recheck',
  'production-backup-drill',
  'production-backup',
  'routine-austin-build',
  'routine-fable-strategy-update',
  'routine-fable-taste-ruling',
  'routine-fable-thursday-learning',
  'routine-kevin-daily-desk',
  'routine-kevin-radar',
  'routine-kevin-s1-karen-solver',
  'routine-marjorie-brief',
  'routine-marjorie-chat',
  'routine-marjorie-ops',
  'routine-marjorie-status-reply',
  'routine-marjorie-triage',
  'routine-marjorie-weekly-review',
  'routine-news-triage',
  'routine-ops-fix',
  'routine-template',
  'routine-tree-ask-response',
  'routine-tree-chat',
  'routine-tree-daily-draft',
  'routine-tree-event-draft',
  'routine-vault-run',
  'social-approval-notify',
  'social-approval-poll',
  'social-breaking',
  'social-event-dispatch',
  'social-event-status',
  'social-reply-notifier',
  'social-series-drafts',
  'strategy-pr',
  'taste-ruling-file',
  'tidewatch-calibration-report',
  'tidewatch-classify-eval',
  'tidewatch-decision-sample',
  'tidewatch-replay-label',
  'voice-critic-eval',
  'voice-sample',
  'writer-tune',
];
