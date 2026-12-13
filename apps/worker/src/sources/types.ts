// Source adapter contract (proposal §3.1). Source *instances* are DB config
// rows — adding a feed is a data change (INSERT into news_source), never a
// deploy or a code change. Only source *types* need an adapter implemented.

import type { NormalizedNewsItem } from '@swift2/shared/news';

export interface NewsSourceRow {
  id: string;
  name: string;
  sourceType: string;
  config: Record<string, unknown>;
}

/**
 * A fault on our side (missing config, our database), not the source's. The
 * only fetch failure that fails a cycle on its own; anything else an adapter
 * throws is that one source's problem (pipeline/ingest-stage.ts).
 */
export class SourceSetupError extends Error {
  override name = 'SourceSetupError';
}

/** Per-request limit for the fetch-based adapters; covers the body too. */
export const SOURCE_FETCH_TIMEOUT_MS = 15_000;

export interface SourceAdapter {
  /** Fetch and normalize this source's current items. Title/snippet/link/metadata only. */
  fetch(source: NewsSourceRow): Promise<NormalizedNewsItem[]>;
  /** Called once the items of the last fetch are stored, for an adapter that remembers what it has seen. */
  onStored?(source: NewsSourceRow): Promise<void>;
}
