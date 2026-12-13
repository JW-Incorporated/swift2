// Topics a reel may not touch (docs/social/guardrails.md row 4), on top of the
// shared redline gates: those screen questions put to Clownbot, so they are
// written for sentences and miss a bare headline word.
import * as GATES from '../../../packages/shared/src/redline-gates.ts';

const WORDS = {
  politics:
    /\b(?:politic\w*|endors(?:e|es|ed|ement)s?|elections?|vot(?:e|es|ed|er|ers|ing)|ballots?|democrats?|republicans?|president(?:ial)?|senat(?:e|or|ors)|congress\w*|trump|kamala|biden|maga|campaign trail|white house)\b/i,
  'a sensitive topic':
    /\b(?:pregnan\w*|miscarr\w*|eating disorder|sexual\w*|assault\w*|lawsuits?|arrest\w*|stalk\w*|funeral|died|killed|terror\w*|overdose|rehab|divorc\w*|suicid\w*)\b/i,
};

/** The redline gates' own folding: lower case, no accents or apostrophes, words apart. */
export const normalize = (text) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** `{ topic, match }` for the first blocked topic in `text`, or null. */
export function blockedTopic(text) {
  for (const [topic, pattern] of Object.entries(WORDS)) {
    const match = pattern.exec(text);
    if (match) return { topic, match };
  }
  const folded = ` ${normalize(text)} `;
  for (const [name, gate] of Object.entries(GATES)) {
    const match = gate.input.map((pattern) => pattern.exec(folded)).find(Boolean);
    if (match) return { topic: name.toLowerCase().replaceAll('_', ' '), match };
  }
  return null;
}

/** A story filed by its own sources under politics is political whatever its headline says. */
export const politicalSource = (sources) =>
  (sources ?? []).some(({ url }) =>
    /\/(?:politics|elections?|\d{4}-election)(?:\/|$)/i.test(url ?? ''),
  );
