// Fresh-draft-only writing checks for the news writer (docs/decisions.md
// 2026-12-02 "Fresh-draft checks"). Pure, zero I/O. Read only by
// `evaluateCurrentItemWriting` with `{ draft: true }`, which the worker sets
// when it checks a fresh draft; stored rows are never judged by these lists,
// so a live item can never disappear because of them. Kept apart from
// voice/rules.json on purpose: the social and content gates read that file.
//
// Precision over recall: every pattern names filler an editor would cut from
// any item. Quoted spans are removed first, so a real person's words never trip.

export interface DraftCheckHit {
  /** The gate reason: `stock_closer:<label>`, `process_text:<label>` or `hedge_said_to`. */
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
  { label: 'as X as fans could ask for', re: /\b(?:this fandom|(?:a|any) (?:\p{L}+ )?swiftie|swifties|fans|anyone) could (?:ever )?(?:ask for|dream up|hope for)\b/iu },
  { label: 'a lovely way to close', re: /\b(?:a|such a) (?:lovely|sweet|warm) way to (?:close|end|share|wrap|cap)\b/i },
];

/** The pipeline describing itself: monitoring, alerts, the facts it was handed, leaked fact ids. */
export const PROCESS_TEXT: readonly DraftPattern[] = [
  { label: 'automated monitoring', re: /\bautomated (?:monitoring|monitors?|alerts?|tracking|trackers?|checks?)\b/i },
  { label: 'alerts do not specify', re: /\balerts? (?:do|does|did) not (?:specify|say|show|detail|indicate)\b/i },
  { label: 'flagged alerts', re: /\bflagged (?:about |roughly |around |some )?[\p{L}\d-]* ?alerts\b/iu },
  { label: 'the provided facts', re: /\b(?:the )?(?:provided|supplied|given) (?:facts|sources|context)\b|\bthe facts (?:provided|given|supplied|list)\b/i },
  { label: 'context pack', re: /\bcontext pack\b/i },
  { label: 'leaked fact id', re: /\[f\d+\]/i },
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

/** "is said to have", "reported as" and the like, outside quotes. */
export function findSaidToHedges(text: string): string[] {
  return stripQuoted(text).match(SAID_TO) ?? [];
}
