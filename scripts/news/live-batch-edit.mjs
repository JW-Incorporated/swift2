// Pure planning for one `edit` op of scripts/news/correct-live-batch.mjs: checks the op against the
// item's CURRENT (running) copy and returns the new field value, or a refusal. Never touches the database.

import { HEADLINE_MAX } from './correct-current-item.mjs';

export function occurrences(haystack, needle) {
  let count = 0;
  for (let at = haystack.indexOf(needle); at !== -1; at = haystack.indexOf(needle, at + 1)) count += 1;
  return count;
}

const refuse = (reason) => ({ refuse: reason });

export function planEdit(op, cur, screen) {
  if (op.field === 'facts') {
    const facts = Array.isArray(cur.facts) ? cur.facts : [];
    const fact = facts.find((entry) => entry?.id === op.factId);
    if (!fact) return refuse(`fact ${JSON.stringify(op.factId)} not found on the item`);
    if (op.old !== undefined && fact.claim !== op.old) return refuse('fact claim changed since the audit (current claim differs from old)');
    const claim = op.claim ?? op.new;
    if (claim === fact.claim) return refuse('fact claim already says this');
    const hit = screen(claim);
    if (hit) return refuse(`new claim fails the redline screen (${hit})`);
    return { field: 'facts', value: facts.map((entry) => (entry === fact ? { ...entry, claim } : entry)), before: fact.claim, after: claim };
  }
  const current = cur[op.field];
  if (typeof current !== 'string' || current.length === 0) return refuse(`item has no ${op.field}`);
  const found = occurrences(current, op.old);
  if (found === 0) return refuse(`text changed since the audit (old text not found in ${op.field})`);
  if (found > 1) return refuse(`old text is not unique (${found} occurrences in ${op.field})`);
  const at = current.indexOf(op.old);
  const value = current.slice(0, at) + op.new + current.slice(at + op.old.length);
  if (op.field === 'headline') {
    if (value.trim().length === 0) return refuse('headline would be empty');
    if (value.length > HEADLINE_MAX) return refuse(`headline would be ${value.length} characters; the pipeline cap is ${HEADLINE_MAX}`);
  }
  const hit = screen(op.new);
  if (hit) return refuse(`new text fails the redline screen (${hit})`);
  return { field: op.field, value, before: op.old, after: op.new };
}
