// Qualifying for an Oscar race is not a nomination (docs/decisions.md 2026-12-13). Pure, zero I/O.
// Fires only when it is sure: one fact says something qualified for the Oscars, no fact reports a
// nomination that could be this one, and a sentence states that Taylor, or her song or film, is
// nominated for an Oscar. Holding a real nomination is far worse than letting a doubtful draft
// through to the writing judge, so anything else is left alone.

const OSCAR = String.raw`(?:Oscars?|Academy Awards?)`;
const OTHER_AWARD = String.raw`(?:Golden Globes?|Grammys?|Emmys?|BAFTAs?|Critics['’]? Choice)(?: Awards?)?`;
const DETERMINERS = String.raw`(?:(?:an?|the|her|its|another|first|second|\d+(?:st|nd|rd|th))\s+)*`;
const CATEGORY = String.raw`(?:Best\s+Original\s+(?:Song|Score)\s+)?`;

const QUALIFIED = /\b(?:qualif(?:y|ies|ied)|eligible|short-?list(?:s|ed)?)\b/i;
const NAMES_OSCAR = new RegExp(String.raw`\b${OSCAR}\b`, 'i');
const NOMINATION = /\b(?:nominat\w*|nominees?|nods?|finalists?|up for|(?:final|one of|among)(?: the)? five)\b/i;
/** Fact wording that reports no Oscar nomination: a date still to come, or a nomination that names another award itself. */
const NOT_THIS_ONE = new RegExp(
  String.raw`\b(?:nominations|nominees)\s+(?:will be|are set to be|are due to be)\s+(?:announced|revealed|unveiled)\b|\b${OTHER_AWARD}\s+(?:nominations?|nominees?|nods?)\b|\bnominated for\s+${DETERMINERS}${OTHER_AWARD}`,
  'gi',
);

const WORK = String.raw`(?:song|track|ballad|film|movie|documentary|TITLE)`;
const SUBJECT = String.raw`(?:Taylor(?: Swift)?|she|(?:(?:Taylor|Swift)['’]s|her)\s+(?:[\w'’-]+\s+){0,4}?${WORK}(?:\s+from(?:\s+[\w'’-]+){1,4}?)?|the\s+(?:song|track|film|movie|documentary))`;
const GOT = String.raw`(?:earns|earned|lands|landed|scores|scored|gets|got|receives|received|nabs|nabbed|snags|snagged|picks up|picked up)`;
const STATED = new RegExp(
  String.raw`(?<![\w'’-])${SUBJECT}\s+(?:(?:is|was|has been|has|now|officially|also|just)\s+)*(?<claim>nominated for\s+${DETERMINERS}${CATEGORY}(?:at the\s+)?${OSCAR}|${GOT}\s+${DETERMINERS}${CATEGORY}${OSCAR}\s+(?:nomination|nod)|(?<=\b(?:is|now|officially)\s+)${DETERMINERS}${OSCAR}[- ](?:nominee|nominated))(?=\s*(?:$|[.,;:!]|(?:for|after|with|and|too|today)\b))`,
  'i',
);
/** A sentence with any of these may be a condition, a hope or a denial. */
const UNSURE = /\b(?:not|never|yet|if|whether|unless|until|before|once|when|could|would|should|might|may|can|will|hopes?|wants?|thinks?|predicts?|expects?|deserves?)\b|n['’]t\b|\?/i;

/** Titles become one word the subject can end in; any other quoted words are dropped. */
function withoutQuotes(text: string): string {
  return text
    .replace(/(["“])([^"“”\n]*)["”]|(?<![\p{L}\p{N}])['‘]([^'‘’\n]+)['’](?!\p{L})/gu, (_all, _open, double?: string, single?: string) =>
      (NOMINATION.test(double ?? single ?? '') ? ' ' : ' TITLE '))
    .replace(/\s+/g, ' ')
    .trim();
}

/** The words that state an Oscar nomination the facts rule out, or undefined. */
export function findUnsupportedOscarNomination(
  sentences: readonly string[],
  facts: readonly string[],
): string | undefined {
  if (!facts.some((fact) => NAMES_OSCAR.test(fact) && QUALIFIED.test(fact))) return undefined;
  if (facts.some((fact) => NOMINATION.test(fact.replace(NOT_THIS_ONE, ' ')))) return undefined;
  for (const sentence of sentences.map(withoutQuotes)) {
    const claim = UNSURE.test(sentence) ? null : STATED.exec(sentence);
    if (claim) return claim.groups!.claim;
  }
  return undefined;
}
