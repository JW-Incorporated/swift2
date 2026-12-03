#!/usr/bin/env node
// Read-only live-news sensor for Tree's daily-draft pre-compute (issue #7377).
//
// Reads the current era's live `current_item` rows through the SAME public /
// anon-key path the website itself reads — `@swift2/core`'s knowledge client
// `getCurrentItems`, which applies both the read gate (promoted_to /
// merged_into / retracted_at null, redline_ok, expires_at) and the publish
// quality gate. Never a forked query: the rows this prints are exactly the
// rows a visitor can open at `/?item=<id>`, which is the whole point — a
// `launch:news-surface` beat links one of them.
//
//   npx tsx scripts/social/live-news.mjs
//
// Prints ONE JSON line: `{ items: [{ id, storyId, headline, observedOn }], reason }`
// — `reason` is null on a good read, otherwise a short sentence saying why
// `items` is empty. Missing credentials or a failed read degrade to an empty
// list and exit 0: a missing input must never cost the day's drafts.
//
// Only the visibility fields above are printed. Summary, detail, sources and
// image URLs are deliberately left out (the repo and its job logs are public,
// same posture as scripts/news/inspect-current-items.mjs).

import { createKnowledgeClient } from '@swift2/core';
// Imported from source, not the package barrel, for the same reason
// event-status.mjs does it: the barrel pulls in modules that need the
// generated content bundle this read-only sensor has no reason to require.
import { CURRENT_ERA_ID } from '../../packages/experience/src/eras.ts';
import { runMain } from '../lib/cli.mjs';

const firstLine = (err) => String(err?.message ?? err).split('\n')[0].slice(0, 120);

/** The public read env, or null when it is not configured (degrade, never throw). */
export function publicEnv(env = process.env) {
  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) return null;
  return { supabaseUrl, supabaseKey };
}

async function main() {
  const env = publicEnv();
  if (!env) {
    console.log(JSON.stringify({ items: [], reason: 'NEXT_PUBLIC_SUPABASE_URL / key not set, so the live news feed was not read' }));
    return 0;
  }
  try {
    const items = (await createKnowledgeClient(env).getCurrentItems(CURRENT_ERA_ID)).map((i) => ({
      id: i.id,
      storyId: i.storyId ?? null,
      headline: i.headline,
      observedOn: i.observedOn ?? null,
    }));
    console.log(JSON.stringify({ items, reason: null }));
  } catch (err) {
    console.log(JSON.stringify({ items: [], reason: `the live news feed could not be read (${firstLine(err)})` }));
  }
  return 0;
}

runMain(main, { name: 'live-news' });
