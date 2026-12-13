// Fresh-draft-only writing checks for the news writer (docs/decisions.md
// 2026-12-02 "Fresh-draft checks"). Pure, zero I/O. Read only by
// `evaluateCurrentItemWriting` with `{ draft: true }`, which `composePost` sets
// only when its caller opts in with `draftChecks: true`: the hourly live cycle
// (`composeForStory` and `rewriteMergedForStory` in apps/worker v2-stage.ts).
// Backfill, shadow, the tuning harness and every read-time caller never run
// them, so neither a stored row nor a backfill retirement depends on them.
// Kept apart from voice/rules.json on purpose: the social and content gates
// read that file.
//
// Precision over recall: every pattern names filler an editor would cut from
// any item. Quoted spans are removed first, so a real person's words never trip.

export interface DraftCheckHit {
  /** The gate reason: `stock_closer:<label>`, `process_text:<label>`, `hedge_said_to` or `oscar_not_nominated`. */
  reason: string;
  /** The text that matched, for the log line and the rewrite feedback. */
  match: string;
}

interface DraftPattern {
  label: string;
  re: RegExp;
}

/** Closers that could end any story (writer prompt: "Never write a stock closer that could follow any story"). */
export const STOCK_CLOSERS: readonly DraftPattern[] = [
  { label: 'a very <era> kind of', re: /\b[Aa] very [A-Z][\p{L}'’-]* kind of \p{L}+/u },
  { label: 'hard time picking a favorite', re: /\bhard time picking a favou?rite\b/i },
  { label: 'fans will spend weeks debating', re: /\b(?:swifties|fans) will (?:happily )?spend (?:days|weeks|months) (?:debating|decoding|dissecting)\b/i },
  { label: 'exactly the kind of X fans will', re: /\bexactly the kind of \p{L}+ (?:swifties|fans) (?:will|would)\b/iu },
  { label: 'fans will be replaying this one', re: /\b(?:swifties|fans) will be (?:replaying|rewatching) this one\b/i },
  { label: 'the most Taylor thing', re: /\bthe most Taylor thing\b/i },
  { label: 'nobody would be mad about it', re: /\bnobody (?:would|will) be mad about (?:it|that)\b/i },
  { label: 'as X as fans could ask for', re: /\b(?:this fandom|(?:a|any) (?:\p{L}+ )?swiftie|swifties|fans|anyone) could (?:ever )?(?:ask for|dream up|hope for)(?=[.!])/iu },
  { label: 'a lovely way to close', re: /\b(?:a|such a) (?:lovely|sweet|warm) way to (?:close|end|share|wrap|cap)\b/i },
];

/** The pipeline describing itself: monitoring, alerts, the facts it was handed, leaked fact ids, an article it has only the headline of. */
export const PROCESS_TEXT: readonly DraftPattern[] = [
  { label: 'automated monitoring', re: /\bautomated (?:monitoring|monitors?|alerts?|tracking|trackers?)\b/i },
  { label: 'alerts do not specify', re: /\balerts? (?:do|does|did) not (?:specify|say|show|detail|indicate)\b/i },
  { label: 'flagged alerts', re: /\bflagged (?:about |roughly |around |nearly |more than )?(?:\d+|a dozen|dozens of|hundreds of|(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty)(?:-\p{L}+)?) alerts\b/iu },
  { label: 'the provided facts', re: /\bthe (?:provided|supplied) (?:facts|sources|context)\b/i },
  { label: 'context pack', re: /\bcontext pack\b/i },
  { label: 'leaked fact id', re: /\[f\d+\]/i },
  // Lowercase words only before the noun, and no `i` flag: "a published report credits" is our material, "the Billboard report says" is an outlet credit.
  { label: 'the material speaks', re: /\b(?:[Aa]n?|[Oo]ne|[Tt]h(?:e|is|at|ese|ose))\s+(?:[a-z-]+\s+){0,2}(?:headlines?|articles?|reports?|sources?|coverage|write-?ups?|snippets?|excerpts?)\s+(?:(?:do|does|did)(?:n['’]t|\s+not)|(?:that\s+)?(?:says?|states?|credits?|notes?|mentions?|names?))\b/ },
  { label: 'the news credits', re: /\bthe news (?:credits|traces|says)\b/i },
  { label: 'comes from a headline', re: /\b(?:comes?|came|traces?|based|rests?)\s+(?:back\s+)?(?:from|to|on)\s+(?:an?|one|the)\s+(?:\w+\s+)?(?:headline|article|snippet|excerpt)\b/i },
  { label: 'could not read', re: /\b(?:could\s?n['’]t|could not|cannot|can['’]t)\s+(?:be\s+)?(?:read|open(?:ed)?|load(?:ed)?|access(?:ed)?|fetch(?:ed)?)\s+(?:the|this|that)\s+(?:full\s+)?(?:article|page|report|story|source)\b/i },
];

/** Passive hedges the existing counter misses; counted toward the existing hedge thresholds. */
const SAID_TO = /\b(?:is|are|was|were) (?:said|reported|believed) to (?:be|have)\b|\breported as\b(?! of\b)/gi;

/** Advisory reasons may ask for the rewrite but never hold a post; process text stays strict. */
export function isAdvisoryDraftReason(reason: string): boolean {
  return reason === 'hedge_said_to' || reason.startsWith('stock_closer:');
}

/** Removes double-quoted spans (straight or curly): someone's own words are never the draft's filler. */
export function stripQuoted(text: string): string {
  return text.replace(/"[^"\n]*"|“[^”\n]*”/g, ' ');
}

/** Stock-closer and process-text hits in one field. */
export function findDraftPhrases(text: string): DraftCheckHit[] {
  const clean = stripQuoted(text);
  const hits: DraftCheckHit[] = [];
  for (const [prefix, list] of [['stock_closer', STOCK_CLOSERS], ['process_text', PROCESS_TEXT]] as const) {
    for (const { label, re } of list) {
      const match = re.exec(clean)?.[0];
      if (match) hits.push({ reason: `${prefix}:${label}`, match });
    }
  }
  return hits;
}

/** "is said to have", "reported as" and the like, outside quotes; a match overlapping a span `alreadyCounted` matches (the existing hedge counter) is skipped. */
export function findSaidToHedges(text: string, alreadyCounted?: RegExp): string[] {
  const clean = stripQuoted(text);
  const counted = alreadyCounted
    ? [...clean.matchAll(new RegExp(alreadyCounted.source, `${alreadyCounted.flags.replace('g', '')}g`))].map((m) => [m.index, m.index + m[0].length])
    : [];
  return [...clean.matchAll(SAID_TO)]
    .filter((m) => !counted.some(([start, end]) => m.index < end! && start! < m.index + m[0].length))
    .map((m) => m[0]);
}
