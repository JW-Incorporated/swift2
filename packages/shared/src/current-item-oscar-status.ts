// Qualifying for an Oscar race is not a nomination (docs/decisions.md 2026-12-13). Pure, zero I/O.
// Looks only at a story whose facts say something qualified, is eligible or was shortlisted for the
// Oscars, and finds text that calls it nominated when no fact reports an Oscar nomination.
// Precision over recall: the writing judge still checks every claim against the facts.

const OSCAR = /\b(?:Oscars?|Academy Awards?)\b/i;
const QUALIFIED = /\b(?:qualif(?:y|ies|ied|ying)|eligible|eligibility|short-?list(?:s|ed)?)\b/i;
const OTHER_AWARD = /\b(?:Golden Globes?|Globes?|Grammys?|Emmys?|BAFTAs?|Tonys?|Critics['’]? Choice|VMAs?|CMAs?|ACMs?|AMAs?|Hollywood Music in Media)\b/i;
const MUSIC_CATEGORY = /\bOriginal (?:Song|Score)\b/i;

const DETERMINERS = String.raw`(?:(?:an?|the|her|his|its|their|another|first|second|third|career|ever|\d+(?:st|nd|rd|th))\s+)*`;
const OSCAR_NAME = String.raw`(?:Oscars?|Academy Awards?)`;
const GOT = String.raw`(?:earns|earned|lands|landed|scores|scored|gets|got|receives|received|nabs|nabbed|snags|snagged|picks up|picked up|wins|won)`;

/** Names the Oscars inside the nomination itself, so another award in the sentence does not matter. */
const OSCAR_NOMINATION = new RegExp(
  String.raw`\b${OSCAR_NAME}[- ](?:nominated|nominee)\b|\bnominated for ${DETERMINERS}${OSCAR_NAME}\b|\b${GOT}\s+${DETERMINERS}${OSCAR_NAME}\s+(?:nomination|nod)\b`,
  'i',
);
const ANY_NOMINATION = new RegExp(
  String.raw`\bnominated\b|\bnominee\b|\b${GOT}\s+${DETERMINERS}(?:[\p{L}'’-]+\s+){0,4}(?:nominations?|nods?)\b`,
  'iu',
);
/** "could be nominated", "not yet nominated", "before any song is nominated": not a claim that it happened. */
const NOT_YET = /\b(?:not|never|yet|if|whether|until|before|once|could|would|might|may|can|will|to be)\b|n['’]t\b/i;

function nominationIn(sentence: string, factsNameANomination: boolean): string | undefined {
  const named = OSCAR_NOMINATION.exec(sentence);
  const generic = OTHER_AWARD.test(sentence) ? null : ANY_NOMINATION.exec(sentence);
  const aboutOscars = OSCAR.test(sentence) || (MUSIC_CATEGORY.test(sentence) && !factsNameANomination);
  const claim = named ?? (aboutOscars ? generic : null);
  return claim && !NOT_YET.test(sentence.slice(0, claim.index)) ? claim[0] : undefined;
}

/** The words that claim an Oscar nomination the facts do not report, or undefined. */
export function findUnsupportedOscarNomination(
  sentences: readonly string[],
  facts: readonly string[],
): string | undefined {
  if (!facts.some((fact) => OSCAR.test(fact)) || !facts.some((fact) => QUALIFIED.test(fact))) return undefined;
  const factsNameANomination = facts.some((fact) => ANY_NOMINATION.test(fact));
  if (facts.some((fact) => nominationIn(fact, factsNameANomination))) return undefined;
  for (const sentence of sentences) {
    const claim = nominationIn(sentence, factsNameANomination);
    if (claim) return claim;
  }
  return undefined;
}
