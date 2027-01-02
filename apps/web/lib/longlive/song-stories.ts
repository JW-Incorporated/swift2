import { ERAS, confidenceQualifier, getEra, type ContentItem } from '@swift2/experience';
import { titleKey } from './sky-words';
import type { SongStory } from './song';
import { stories, storyKey } from './story';

// Which vault stories name a song (docs/specs/2026-12-24-growth.md §5). The vault keeps no link
// from a story to a song, so this reads the words, and reads them narrowly: a wrong link on a
// song page is worse than a missing one.

const ESCAPE = /[.*+?^${}()|[\]\\]/g;
const OPEN = '["“\'‘]';
const CLOSE = '[,.!?]?["”\'’]';

/**
 * Song titles whose words also name a person or a day of the year. "Opening for the actual Tim
 * McGraw" is about the man, and a story dated "New Year's Day" is about the day. Kept by hand:
 * nothing in the vault says which titles these are, and a new one arrives with an album at most.
 */
export const ALSO_NAMES_SOMETHING_ELSE: ReadonlySet<string> = new Set([
  'Tim McGraw',
  'Elizabeth Taylor',
  'Clara Bow',
  "New Year's Day",
]);

let albums: Set<string> | undefined;
const albumNames = () =>
  (albums ??= new Set(ERAS.flatMap((era) => [era.name, era.shortName, era.album].map(titleKey))));

export interface NamingTest {
  /** Passes on the headline and the summary alike. */
  anywhere: RegExp;
  /** Passes on the headline only: the vault opens a song's own story on its title. */
  headline?: RegExp;
}

/**
 * The test a story's words must pass to count as naming the song, or undefined when no test is
 * safe. Case matters throughout: the vault writes a title the way the album does.
 *
 * - A title that is also an album's name ("Fearless", "Red", "Lover") names the album far more
 *   often than the song: no test.
 * - Three kinds of title read like ordinary words: one word ("Mean", "Style", "Paris"), a title
 *   the album writes all in small letters ("the 1", "gold rush", "long story short"), and a title
 *   of `ALSO_NAMES_SOMETHING_ELSE`. These count inside quotation marks. They also count where a
 *   headline opens on the title and goes on with a comma, a colon or a dash, which is how the
 *   vault opens a song's own story ("peace, the most autobiographical song…", "Clara Bow, and
 *   the industry habit…"); a one-word title with a capital is left out of that, because a
 *   headline may open on "Paris:" and mean the city.
 * - Any other title of two words or more counts as written, where no letter or digit touches
 *   either end.
 */
export function namingTest(title: string): NamingTest | undefined {
  const key = titleKey(title);
  if (!key || albumNames().has(key)) return undefined;
  const exact = title.replace(ESCAPE, '\\$&');
  const oneWord = key.split(' ').length < 2;
  const small = title === title.toLowerCase();
  if (oneWord || small || ALSO_NAMES_SOMETHING_ELSE.has(title)) {
    return {
      anywhere: new RegExp(`${OPEN}${exact}${CLOSE}`, 'u'),
      headline: oneWord && !small ? undefined : new RegExp(`^${exact}(?:[,:]|\\s[—–-]\\s)`, 'u'),
    };
  }
  return { anywhere: new RegExp(`(?<![\\p{L}\\p{N}])${exact}(?![\\p{L}\\p{N}])`, 'u') };
}

/** Whether a story's headline or summary names the song the test was built for. */
export function names(test: NamingTest, item: Pick<ContentItem, 'title' | 'summary'>): boolean {
  return (
    test.anywhere.test(item.title) ||
    test.anywhere.test(item.summary) ||
    (test.headline?.test(item.title) ?? false)
  );
}

/** The stories whose headline or summary names the song, newest first. */
export function storiesNaming(title: string): SongStory[] {
  const test = namingTest(title);
  if (!test) return [];
  return stories()
    .filter((item) => names(test, item))
    .sort((a, b) => b.date.localeCompare(a.date) || storyKey(a).localeCompare(storyKey(b)))
    .map((item) => ({
      key: storyKey(item),
      title: item.title,
      date: item.date,
      dateLabel: item.dateLabel,
      eraName: getEra(item.eraId).name,
      qualifier: confidenceQualifier(item.confidence),
    }));
}
