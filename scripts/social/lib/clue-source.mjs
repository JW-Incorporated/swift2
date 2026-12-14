// The text of a confirmed clue, for whoever has to check words against it: a clue film names its clue as a source, and
// a clue is no story of the vault. Read from the seed of this checkout (main, in every workflow), never from a draft.
import { CLUE_PAIRS } from '../../../supabase/seed/lenses/clue-pairs.mjs';

export const isClueId = (id) => /^clue-[a-z0-9-]+$/.test(id);

/** What the site says about the clue, or '' when nobody confirmed it or there is none by that name. */
export function clueSourceText(id, clues = CLUE_PAIRS) {
  const clue = isClueId(id) ? clues.find((c) => c.id === id) : null;
  if (clue?.confirmed !== true) return '';
  const { title, plant, payoff, connection } = clue;
  return [`Title: ${title}`, `Clue (${plant.dateLabel}): ${plant.what}`, `What it turned out to be (${payoff.dateLabel}): ${payoff.what}`, connection && `Connection: ${connection}`].filter(Boolean).join('\n');
}
