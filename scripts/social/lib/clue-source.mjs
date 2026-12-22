// The text of a confirmed clue, for whoever has to check words against it: a clue film names its clue as a source, and
// a clue is no story of the vault. Read from the seed of this checkout (main, in every workflow), never from a draft.
// The same for a dot of the Clue Web, which a film through the web taps and follows (planner/formats/site-cut.mjs).
import { CLUE_PAIRS } from '../../../supabase/seed/lenses/clue-pairs.mjs';
import { EGG_NODES } from '../../../supabase/seed/lenses/egg-nodes.mjs';
import { MOTIF_MEMBERSHIP } from '../../../supabase/seed/lenses/motif-membership.mjs';
import { MOTIFS } from '../../../supabase/seed/lenses/motifs.mjs';

export const isClueId = (id) => /^clue-[a-z0-9-]+$/.test(id);
export const isDotId = (id) => /^egg-[a-z0-9-]+$/.test(id);
/** A source that is a piece of the Clue Web and no story of the vault. */
export const isWebId = (id) => isClueId(id) || isDotId(id);

/** What the site says about the clue or the dot, or '' when nobody confirmed it or there is none by that name. */
export function clueSourceText(id, clues = CLUE_PAIRS, dots = EGG_NODES) {
  if (isDotId(id)) {
    const dot = dots.find((d) => d.id === id);
    return dot?.confirmed === true ? [`Title: ${dot.label}`, `Dot of the Clue Web (${dot.year}): ${dot.detail}`].join('\n') : '';
  }
  const clue = isClueId(id) ? clues.find((c) => c.id === id) : null;
  if (clue?.confirmed !== true) return '';
  const { title, plant, payoff, connection } = clue;
  return [`Title: ${title}`, `Clue (${plant.dateLabel}): ${plant.what}`, `What it turned out to be (${payoff.dateLabel}): ${payoff.what}`, connection && `Connection: ${connection}`].filter(Boolean).join('\n');
}

/**
 * Everything a run through the Clue Web puts on screen as a fact, as source ids: the clues it opens, the dots it taps
 * and the dots of the trail it ends on, each once, in the order shown. Throws on a name the web does not have, or on
 * one nobody confirmed: a film may not show what no reader of its sources can check.
 */
export function webSourceIds({ taps = [], open = [], trail }, { clues = CLUE_PAIRS, dots = EGG_NODES, motifs = MOTIFS, members = MOTIF_MEMBERSHIP } = {}) {
  const dotOf = (label) => dots.find((d) => d.label === label)?.id ?? `egg-unknown-${String(label).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  const motif = motifs.find((m) => m.label === trail);
  if (trail !== undefined && !motif) throw new Error(`${trail} is no trail of the Clue Web`);
  const ids = [...new Set([...taps.map(dotOf), ...open, ...(motif ? members[motif.id] ?? [] : [])])];
  const blind = ids.filter((id) => !clueSourceText(id, clues, dots));
  if (blind.length) throw new Error(`no confirmed text for ${blind.join(', ')}: a film through the Clue Web may only show what its sources say`);
  return ids;
}
