import type { SupabaseClient } from '@supabase/supabase-js';
import { dropCuratedVideos } from '../sources/curated-videos';
import { runStats } from '../run-stats';
import { normalizeItems, toStorable } from '../sources/normalize-items';
import { getAdapter } from '../sources/registry';
import { filterRelevantItems } from '../sources/relevance';
import { resolveGoogleNewsItem } from '../sources/resolve-google-news';
import { SourceSetupError, type NewsSourceRow, type SourceAdapter } from '../sources/types';
import { daysDown, deadSourceKey, reasonOf, validTimestamp, withDeadline } from './source-health';
import { GroupHealth, silentDays } from './source-silence';

export interface CycleOptions {
  primary?: boolean;
  adapterFor?: (sourceType: string) => SourceAdapter | undefined;
}

const BASE_COLUMNS = 'id, name, source_type, config, last_polled_at';
const TRACKED_COLUMNS = `${BASE_COLUMNS}, consecutive_failures, last_ok_at`;

interface SourceRow {
  id: string;
  name: string;
  source_type: string;
  config: Record<string, unknown> | null;
  last_polled_at: string | null;
  consecutive_failures?: number;
  last_ok_at?: string | null;
}

function isMissingErrorStateColumn(error: { message: string; code?: string }): boolean {
  return (
    /consecutive_failures|last_ok_at/.test(error.message) &&
    (error.code === '42703' || error.code === 'PGRST204' || /does not exist|schema cache/i.test(error.message))
  );
}

/** Fetches one source and shapes its items into news_raw_item rows. Anything it throws is this source's failure. */
async function rowsFrom(adapter: SourceAdapter, source: NewsSourceRow, primary: boolean) {
  const fetched = normalizeItems(await withDeadline(adapter.fetch(source)), toStorable);
  const relevant = dropCuratedVideos(filterRelevantItems(source.config, fetched));
  const items = source.sourceType === 'google_news' && !primary
    ? await Promise.all(relevant.map((item) => resolveGoogleNewsItem(item)))
    : relevant;
  const rows = items.map((item) => ({
    source_id: source.id,
    external_id: item.externalId,
    url: item.url,
    title: item.title,
    snippet: item.snippet ?? '',
    author: item.author ?? null,
    published_at: validTimestamp(item.publishedAt),
    image_url: item.imageUrl ?? null,
    publisher: item.publisher ?? null,
    publisher_url: item.publisherUrl ?? null,
    resolved_tier: 'resolvedTier' in item ? item.resolvedTier : null,
  }));
  return { rows, silent: silentDays({ source_type: source.sourceType, config: source.config }, fetched) };
}

interface IngestResult {
  sourcesPolled: number;
  itemsIngested: number;
  errors: string[];
  /** Failures of a single source — logged, never exit 1. */
  warnings: string[];
  /** Sources with no success in >48h: name slug -> whole days down. Published in the cycle stats. */
  deadSources: Record<string, number>;
  /** Feeds that answer but publish nothing: name slug -> days silent, 0 = listed no items. Published too. */
  silentSources?: Record<string, number>;
  /** Source group -> hours since any of its enabled, not silent sources worked (-1 = never). Published too; normal cycle only. */
  sourceGroupHours?: Record<string, number>;
  /** Source groups that delivered nothing this cycle -> how many of their sources answered silently. Same lanes. */
  groupsWithoutNews?: Record<string, number>;
}

/** Ingests one cycle and returns selected source ids, or null when source loading fails. */
export async function runIngestStage(
  db: SupabaseClient,
  options: CycleOptions,
  result: IngestResult,
): Promise<string[] | null> {
  const load = async (columns: string) => {
    const query = db.from('news_source').select(columns);
    const { data, error: loadError } = await (options.primary ? query : query.eq('is_enabled', true));
    return { data: data as unknown as SourceRow[] | null, error: loadError };
  };
  let tracking = true;
  let { data: sources, error } = await load(TRACKED_COLUMNS);
  if (error && isMissingErrorStateColumn(error)) {
    tracking = false;
    result.warnings.push('error-state columns missing (migration pending)');
    ({ data: sources, error } = await load(BASE_COLUMNS));
  }
  if (error) {
    result.errors.push(`could not load news_source rows: ${error.message}`);
    return null;
  }

  const selected = options.primary
    ? (sources ?? []).filter((source) => source.config?.primary === true)
    : (sources ?? []);
  const adapterFor = options.adapterFor ?? getAdapter;
  let failedFetches = 0;
  const groups = new GroupHealth();
  const silentSources = (result.silentSources ??= {});
  for (const source of selected) {
    groups.seen(source, source.last_ok_at ?? source.last_polled_at);
    const adapter = adapterFor(source.source_type);
    if (!adapter) {
      result.errors.push(
        `no adapter registered for source_type "${source.source_type}" (source "${source.name}")`,
      );
      continue;
    }
    const adapterSource: NewsSourceRow = {
      id: source.id,
      name: source.name,
      sourceType: source.source_type,
      config: source.config ?? {},
    };
    let read: Awaited<ReturnType<typeof rowsFrom>>;
    const malformedBefore = runStats.itemsMalformed;
    try {
      read = await rowsFrom(adapter, adapterSource, options.primary === true);
    } catch (fetchError) {
      const message = `ingest failed for "${source.name}": ${reasonOf(fetchError)}`;
      const newFailures = (source.consecutive_failures ?? 0) + 1;
      // One source is never the cycle's fault, however it fails and for however
      // long: only a setup fault (our config or database) or a majority of
      // sources failing (below) reddens the run. A source with no success in
      // >48h is named in the cycle stats, which the status page check N5 shows.
      const down = daysDown(source.last_ok_at ?? source.last_polled_at);
      if (fetchError instanceof SourceSetupError) {
        result.errors.push(message);
      } else if (down === null) {
        result.warnings.push(message);
      } else {
        result.deadSources[deadSourceKey(source.name)] = down;
        result.warnings.push(
          `source-dead: ${message} (no success in >48h${tracking ? `, ${newFailures} consecutive failures` : ''} — fix or disable the source)`,
        );
      }
      if (tracking) {
        const { error: counterError } = await db
          .from('news_source')
          .update({ consecutive_failures: newFailures })
          .eq('id', source.id);
        if (counterError) {
          console.warn(`news-worker: could not record failure count for "${source.name}": ${counterError.message}`);
        }
      }
      failedFetches++;
      continue;
    }
    const { rows, silent } = read;
    const malformed = runStats.itemsMalformed - malformedBefore;
    if (malformed > 0) {
      // Counted in the cycle stats too, but not a source failure: the source still works.
      console.warn(`::warning title=source-items-dropped::${malformed} malformed item(s) from "${source.name}" dropped`);
    }
    // From here on a failure is our database's, so it fails the run.
    try {
      let stored = true;
      if (rows.length > 0) {
        const { error: upsertError } = await db
          .from('news_raw_item')
          .upsert(rows, { onConflict: 'source_id,external_id', ignoreDuplicates: true });
        if (upsertError) {
          stored = false;
          result.errors.push(`raw_item upsert failed for "${source.name}": ${upsertError.message}`);
        } else {
          result.itemsIngested += rows.length;
        }
      }
      if (stored) await adapter.onStored?.(adapterSource);
      result.sourcesPolled++;
      const nowIso = new Date().toISOString();
      if (silent !== null) silentSources[deadSourceKey(source.name)] = silent;
      if (stored) groups.answered(source, silent !== null);
      await db
        .from('news_source')
        .update(
          tracking
            ? { last_polled_at: nowIso, last_ok_at: nowIso, consecutive_failures: 0 }
            : { last_polled_at: nowIso },
        )
        .eq('id', source.id);
    } catch (stageError) {
      result.errors.push(`ingest failed for "${source.name}": ${reasonOf(stageError)}`);
    }
  }
  if (!options.primary) {
    result.sourceGroupHours = groups.hours();
    result.groupsWithoutNews = groups.withoutNews();
  }
  if (selected.length > 0 && failedFetches * 2 > selected.length) {
    if (failedFetches === selected.length) {
      result.errors.push(`all ${selected.length} source(s) failed to fetch this run`);
    } else {
      result.errors.push(`${failedFetches} of ${selected.length} source(s) failed to fetch this run (${Math.round((failedFetches / selected.length) * 100)}%)`);
    }
  }
  return selected.map((source) => source.id);
}
