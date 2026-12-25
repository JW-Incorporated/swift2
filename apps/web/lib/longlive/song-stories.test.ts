import { describe, expect, it } from 'vitest';

import { ALSO_NAMES_SOMETHING_ELSE, names, namingTest, storiesNaming } from './song-stories';
import { findSong, songs } from './song';

const story = (title: string, summary = '') => ({ title, summary });
const namesIt = (song: string, title: string, summary = '') =>
  names(namingTest(song)!, story(title, summary));

describe('namingTest', () => {
  it('has no test for a title that is also an album’s name', () => {
    for (const title of ['Fearless', 'Red', 'Lover', 'Speak Now', 'evermore']) {
      expect(namingTest(title), title).toBeUndefined();
    }
  });

  it('counts a title of two words or more as written, in the headline or the summary', () => {
    expect(
      namesIt('All Too Well', 'Video of the Year for All Too Well — then she announces Midnights'),
    ).toBe(true);
    expect(
      namesIt('All Too Well', 'A night at the VMAs', 'She won for "All Too Well," then spoke.'),
    ).toBe(true);
    expect(namesIt('Blank Space', 'The Blank Spaces timeline opens')).toBe(false);
    expect(namesIt('The Man', 'The Manuscript closes the album')).toBe(false);
    expect(namesIt('Bad Blood', 'bad blood between two labels')).toBe(false);
  });

  it('counts a one-word title only in quotation marks', () => {
    expect(namesIt('Mean', '"Mean" answers a critic')).toBe(true);
    expect(namesIt('Mean', 'A night out', 'She played ‘Mean’ on a banjo.')).toBe(true);
    expect(namesIt('Mean', 'Mean reviews follow the Grammys')).toBe(false);
    expect(namesIt('Style', 'Street Style: the looks of the week')).toBe(false);
    expect(namesIt('Paris', 'Paris: the European leg opens')).toBe(false);
    expect(namesIt('22', 'She turns 22 on tour')).toBe(false);
    expect(namesIt('22', 'The Ashish "22" outfit, recreated for Red')).toBe(true);
  });

  it('counts a small-letter title in quotation marks, or where a headline opens on it', () => {
    expect(namesIt('the 1', 'the 1, written days before release')).toBe(true);
    expect(namesIt('the 1', 'A record week', 'It passed the 1 billion mark on Friday.')).toBe(
      false,
    );
    expect(namesIt('long story short', 'long story short — the survivor’s shrug')).toBe(true);
    expect(
      namesIt('long story short', 'A tour diary', 'And, long story short, the show went on.'),
    ).toBe(false);
    expect(namesIt('peace', 'peace, the most autobiographical song on the album')).toBe(true);
    expect(namesIt('gold rush', 'A gold rush of pre-orders', 'There was a gold rush.')).toBe(false);
  });

  it('never takes a person, or a day, for the song named after them', () => {
    expect(ALSO_NAMES_SOMETHING_ELSE.has('Tim McGraw')).toBe(true);
    expect(namesIt('Tim McGraw', 'Opening for the actual Tim McGraw (and Faith Hill)')).toBe(false);
    expect(
      namesIt(
        'Tim McGraw',
        'A record tour',
        'It passed the record set by Tim McGraw and Faith Hill.',
      ),
    ).toBe(false);
    expect(namesIt('Tim McGraw', '“Tim McGraw” arrives')).toBe(true);
    expect(
      namesIt('Clara Bow', 'Clara Bow, and the industry habit of replacing women with women'),
    ).toBe(true);
    expect(
      namesIt('Elizabeth Taylor', 'The gown', 'It drew on Elizabeth Taylor’s 1950 wedding dress.'),
    ).toBe(false);
    expect(
      namesIt(
        "New Year's Day",
        'The video closes the era on New Year’s Day',
        "Out on New Year's Day.",
      ),
    ).toBe(false);
    for (const title of ALSO_NAMES_SOMETHING_ELSE) {
      expect(
        songs().some((song) => song.track.title === title),
        title,
      ).toBe(true);
    }
  });
});

describe('storiesNaming, on the real vault', () => {
  it('finds a song’s stories, newest first', () => {
    const found = storiesNaming(findSong('all-too-well')!.track.title);
    expect(found.length).toBeGreaterThan(3);
    const dates = found.map((item) => item.date);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  // The Red Tour story names the man (the record his tour held), never the song.
  it('keeps a story about the man out of the song’s list', () => {
    const titles = storiesNaming('Tim McGraw').map((item) => item.title);
    expect(titles.length).toBeGreaterThan(0);
    expect(titles.some((title) => title.includes('highest-grossing country tour'))).toBe(false);
    expect(titles.some((title) => /Tim McGraw.? arrives/.test(title))).toBe(true);
  });
});
