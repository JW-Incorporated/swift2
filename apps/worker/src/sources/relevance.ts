import type { NormalizedNewsItem } from '@swift2/shared/news';

/**
 * Applies an optional per-source subject guard before an item reaches storage.
 * Sources without the guard (including Taylor's official channel) pass through.
 * `mentionScope: "title"` matches the title alone: talk-show and news channels
 * list every segment in their descriptions, so a name there is not an appearance
 * (scripts/appearance-discovery/channels.mjs, "Why title-only").
 */
export function filterRelevantItems(
  config: Record<string, unknown>,
  items: readonly NormalizedNewsItem[],
): NormalizedNewsItem[] {
  const requiredMention = config.requiredMention;
  if (typeof requiredMention !== 'string' || !requiredMention.trim()) return [...items];

  const needle = requiredMention.toLocaleLowerCase('en-US');
  const titleOnly = config.mentionScope === 'title';
  return items.filter((item) =>
    (titleOnly ? item.title : `${item.title}\n${item.snippet ?? ''}`)
      .toLocaleLowerCase('en-US')
      .includes(needle),
  );
}
