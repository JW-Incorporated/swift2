// The day of every release in releases.mjs, checked against a source that
// states it: press, the label, or the store that sold it. Wikipedia alone does
// not count. Checked 2026-12-23 by opening each page (spec:
// docs/specs/2026-12-23-on-this-day.md §11).
//
// The On This Day pages print a release only when it has an entry here with
// `day` equal to its releaseDate, and they cite the source named here. So:
//   - a new release is not on a date page until someone checks its day and
//     adds it here;
//   - changing a releaseDate without re-checking stops the build
//     (scripts/sync-longlive-on-this-day.mjs);
//   - `unconfirmed` (the reason, in words) keeps a release off the date pages.
//
// `says` is what the page states, in our words, never a quotation. A page
// published before the release states the planned day; where one is used, a
// later page (a review, a chart report) in releases.mjs shows it came out.
//
// The leading underscore keeps this file out of the row loaders
// (validate-content.mjs, seed-releases.mjs): it is a ledger about the rows,
// not a row.

export const CHECKED_ON = '2026-12-23';

export default {
  'taylor-swift': {
    day: '2006-10-24',
    publisher: 'American Songwriter',
    url: 'https://americansongwriter.com/on-this-day-in-2006-taylor-swift-introduced-herself-to-the-world-with-her-self-titled-debut',
    says: 'An on-this-day piece published October 24, 2025: the debut album came out on this day in 2006.',
  },
  'napster-live': {
    unconfirmed:
      'Only the Wikipedia discography gives a day. The Napster listing it cites says January 2006 and AllMusic gives the year alone.',
  },
  'the-taylor-swift-holiday-collection': {
    day: '2007-10-14',
    publisher: 'Apple Music',
    url: 'https://music.apple.com/us/album/the-taylor-swift-holiday-collection-ep/1440932737',
    says: 'The label-supplied listing gives October 14, 2007, first as a Target exclusive.',
  },
  'itunes-live-from-soho': {
    day: '2008-01-15',
    publisher: 'iTunes Store (2010 capture)',
    url: 'https://web.archive.org/web/20100120071234/http://itunes.apple.com/us/album/itunes-live-from-soho/id271249520',
    says: 'The listing of the one store that sold it gives January 15, 2008. Today’s Apple Music page shows a placeholder date instead.',
  },
  'beautiful-eyes': {
    day: '2008-07-15',
    publisher: 'Top40-Charts (Big Machine Records release)',
    url: 'https://top40-charts.com/news/Country/Taylor-Swift-Exclusive-Wal-Mart-Release-This-Week/41701.html',
    says: 'The label release says the Walmart exclusive is out that Tuesday, July 15.',
  },
  fearless: {
    day: '2008-11-11',
    publisher: 'Top40-Charts (Big Machine Records release)',
    url: 'https://top40-charts.com/news.php?nid=42162',
    says: 'The label release of August 8, 2008 says the album arrives in stores on November 11, 2008.',
  },
  'fearless-platinum-edition': {
    day: '2009-10-26',
    publisher: 'MTV News',
    url: 'https://web.archive.org/web/20141111051040/http://www.mtv.com/news/1624732/taylor-swift-is-even-more-fearless-one-day-early/',
    says: 'Published October 26, 2009: the re-release was moved up a day and is out that Monday, October 26.',
  },
  'speak-now': {
    day: '2010-10-25',
    publisher: 'The Hollywood Reporter',
    url: 'https://www.hollywoodreporter.com/business/business-news/taylor-swifts-speak-now-drops-25766/',
    says: 'Published July 20, 2010: the album will be released on October 25.',
  },
  'speak-now-world-tour-live': {
    day: '2011-11-21',
    publisher: 'Big Machine Records (PR Newswire)',
    url: 'https://www.prnewswire.com/news-releases/taylor-swift-to-release-speak-now-world-tour---live-concert-cddvd--cdblu-ray-set-on-november-21st-130275878.html',
    says: 'The label release of September 21, 2011 gives November 21 for the CD/DVD set.',
  },
  red: {
    day: '2012-10-22',
    publisher: 'MusicRow',
    url: 'https://musicrow.com/2012/08/swift-announces-album-debuts-single/',
    says: 'Published August 13, 2012: she announced that night that Red will be released October 22.',
  },
  1989: {
    day: '2014-10-27',
    publisher: 'Time',
    url: 'https://time.com/3533569/taylor-swift-1989-review/',
    says: 'A review published October 23, 2014 gives the album as out October 27.',
  },
  reputation: {
    day: '2017-11-10',
    publisher: 'Rolling Stone',
    url: 'https://www.rollingstone.com/music/music-news/taylor-swift-unveils-album-title-reputation-release-date-ahead-of-first-single-203400/',
    says: 'Published August 23, 2017: the album will be released on November 10.',
  },
  'spotify-singles': {
    day: '2018-04-13',
    publisher: 'Spotify',
    url: 'https://newsroom.spotify.com/2018-04-13/taylor-swift-records-delicate-and-earth-wind-fires-september-for-spotify-singles/',
    says: 'Spotify’s own announcement, dated April 13, 2018, links to the two recordings as available.',
  },
  lover: {
    day: '2019-08-23',
    publisher: 'Time',
    url: 'https://time.com/5651221/taylor-swift-lover-references-explained/',
    says: 'Published August 23, 2019: the album is out as of that day.',
  },
  'live-from-clear-channel-stripped-2008': {
    day: '2020-04-24',
    publisher: 'Pitchfork',
    url: 'https://pitchfork.com/news/taylor-swift-says-former-label-is-releasing-unapproved-live-album-of-hers-tonight',
    says: 'Published the evening of April 23, 2020 as coming at midnight, updated April 24 as released.',
  },
  folklore: {
    day: '2020-07-24',
    publisher: 'Pitchfork',
    url: 'https://pitchfork.com/news/the-nationals-aaron-dessner-talks-taylor-swifts-new-album-folklore',
    says: 'Published July 24, 2020: the album was released that day.',
  },
  'folklore-the-long-pond-studio-sessions': {
    day: '2020-11-25',
    publisher: 'Teen Vogue',
    url: 'https://www.teenvogue.com/story/taylor-swift-folklore-special-disney-plus',
    says: 'Published November 24, 2020: out that night at midnight Pacific, 3 a.m. Eastern, which is November 25.',
  },
  evermore: {
    day: '2020-12-11',
    publisher: 'MusicRow',
    url: 'https://musicrow.com/2020/12/taylor-swift-surprises-fans-with-new-album-evermore-dropping-tonight1/',
    says: 'Published December 10, 2020: out at midnight that night, which is December 11.',
  },
  'fearless-taylors-version': {
    day: '2021-04-09',
    publisher: 'Rolling Stone',
    url: 'https://www.rollingstone.com/music/music-news/taylor-swift-fearless-re-recording-1126895/',
    says: 'Published February 11, 2021: her note spelled out April ninth and her representative confirmed the date to the magazine.',
  },
  'red-taylors-version': {
    day: '2021-11-12',
    publisher: 'The Line of Best Fit',
    url: 'https://thelineofbestfit.com/news/latest-news/taylor-swift-will-release-red-taylors-version-a-week-early',
    says: 'Published September 30, 2021: the release moves up a week, to November 12.',
  },
  midnights: {
    day: '2022-10-21',
    publisher: 'Pitchfork',
    url: 'https://pitchfork.com/news/taylor-swift-reveals-new-album-midnights-full-tracklist',
    says: 'Published October 7, 2022: the album is out on October 21.',
  },
  'midnights-3am-edition': {
    day: '2022-10-21',
    publisher: 'Entertainment Weekly',
    url: 'https://ew.com/music/taylor-swift-reveals-midnights-album-surprise-seven-more-songs/',
    says: 'Published at 3:14 a.m. Eastern on October 21, 2022: the seven extra songs arrived at 3 a.m. The seed had October 22 until this check.',
  },
  'lover-live-from-paris': {
    unconfirmed:
      'Billboard (February 14, 2023) reports the vinyl went on sale on Monday, February 13; Wikipedia dates the release February 14. No source settles which day counts.',
  },
  'midnights-the-til-dawn-edition': {
    day: '2023-05-26',
    publisher: 'Variety',
    url: 'https://variety.com/2023/music/news/taylor-swift-ice-spice-midnights-til-dawn-edition-lana-del-rey-exclusive-vault-track-1235624159/',
    says: 'Published May 24, 2023: out the next night at midnight Eastern, which is May 26.',
  },
  'speak-now-taylors-version': {
    day: '2023-07-07',
    publisher: 'ABC News',
    url: 'https://abcnews.com/news/story/taylor-swift-announces-recorded-speak-now-release-date-99121667',
    says: 'Published May 5, 2023: it will be released on July 7.',
  },
  '1989-taylors-version': {
    day: '2023-10-27',
    publisher: 'CBS News',
    url: 'https://www.cbsnews.com/news/taylor-swift-announces-1989-taylors-version-eras-tour-los-angeles',
    says: 'Published August 10, 2023: she gave October 27 from the stage.',
  },
  'the-tortured-poets-department': {
    day: '2024-04-19',
    publisher: 'Teen Vogue',
    url: 'https://www.teenvogue.com/story/taylor-swift-new-album-tortured-poets-department',
    says: 'The record reached stores and streaming on April 19, 2024.',
  },
  'ttpd-the-anthology': {
    day: '2024-04-19',
    publisher: 'Teen Vogue',
    url: 'https://www.teenvogue.com/story/taylor-swift-new-album-tortured-poets-department',
    says: 'The second half was announced and released at 2 a.m. the same morning, April 19, 2024.',
  },
  'the-life-of-a-showgirl': {
    day: '2025-10-03',
    publisher: 'CBS News',
    url: 'https://www.cbsnews.com/news/taylor-swift-the-life-of-a-showgirl-album-release',
    says: 'Published October 3, 2025: the album was released at midnight that Friday.',
  },
};
