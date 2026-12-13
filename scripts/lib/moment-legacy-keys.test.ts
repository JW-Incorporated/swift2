// The frozen keys belong to stored stories: reached by the slug a row carries,
// or by a slug it used to carry, and never by a headline.
import { describe, expect, it } from 'vitest';
import {
  MOMENT_LEGACY_KEYS,
  corpusMomentKey,
  legacyKeysOf,
  tidewatchMomentKey,
} from './moment-legacy-keys.mjs';
import { storySlug } from './story-slug.mjs';

// A story whose stored tidewatch key was cut at 60 characters, so it differs from the slug.
const OLD = 'an-eighth-record-breaking-wembley-show-closes-the-european-leg';
const TITLE = 'An eighth, record-breaking Wembley show closes the European leg';
const [TIDEWATCH, CORPUS] = MOMENT_LEGACY_KEYS[OLD];

describe('frozen keys', () => {
  it('the example is a real one', () => {
    expect(storySlug(TITLE)).toBe(OLD);
    expect(TIDEWATCH).not.toBe(OLD);
    expect(CORPUS).toBe(`tortured-poets|2024|8|${TITLE}`);
  });

  it('a row keeps them under the slug it carries, whatever its headline', () => {
    const row = { slug: OLD, title: 'A new headline' };
    expect(tidewatchMomentKey(row, OLD, {})).toBe(TIDEWATCH);
    expect(corpusMomentKey(row, OLD, {})).toBe(CORPUS);
  });

  it('a row with no slug of its own never gets them, though its headline gives that slug', () => {
    const row = { title: TITLE };
    // Looked at alone the rule gives the old story's slug; in a tree it gets a free one.
    for (const name of [OLD, `${OLD}-2024`]) {
      expect(tidewatchMomentKey(row, name, {})).toBe(name);
      expect(corpusMomentKey(row, name, {})).toBe(name);
    }
    expect(tidewatchMomentKey({ slug: '', title: TITLE }, OLD, {})).toBe(OLD);
  });

  it('a renamed story keeps them: the ledger alias leads back', () => {
    const aliases = { 'vault-ttpd-some-id': 'wembley-finale', [OLD]: 'wembley-finale' };
    const row = { slug: 'wembley-finale', title: TITLE };
    expect(legacyKeysOf('wembley-finale', aliases)).toBe(MOMENT_LEGACY_KEYS[OLD]);
    expect(tidewatchMomentKey(row, 'wembley-finale', aliases)).toBe(TIDEWATCH);
    expect(corpusMomentKey(row, 'wembley-finale', aliases)).toBe(CORPUS);
    // Without the alias the link is lost, which check:story-urls refuses first.
    expect(tidewatchMomentKey(row, 'wembley-finale', {})).toBe('wembley-finale');
  });

  it('a story added later is keyed on its slug, and an alias to another story changes nothing', () => {
    const row = { slug: 'showgirl-four-million-week', title: 'Any' };
    const aliases = { [OLD]: 'wembley-finale' };
    expect(legacyKeysOf(row.slug, aliases)).toBeUndefined();
    expect(tidewatchMomentKey(row, row.slug, aliases)).toBe(row.slug);
    expect(corpusMomentKey(row, row.slug, aliases)).toBe(row.slug);
  });
});
