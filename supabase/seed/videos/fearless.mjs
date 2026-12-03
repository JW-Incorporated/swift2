// Vault videos — Fearless era. Official uploads verified via YouTube oEmbed
// 2026-07-08; Wikipedia URLs verified the same day.

const wiki = (article, title, notes) => ({
  source_url: `https://en.wikipedia.org/wiki/${article}`,
  source_title: title,
  publisher: 'Wikipedia',
  source_type: 'wiki',
  accessed_at: '2026-07-08',
  reliability_score: 2,
  excerpt: null,
  notes: notes ?? 'anchors the video, director, and background',
});
const yt = (id, title) => ({
  source_url: `https://www.youtube.com/watch?v=${id}`,
  source_title: title,
  publisher: 'Taylor Swift (official YouTube channel)',
  source_type: 'official',
  accessed_at: '2026-07-08',
  reliability_score: 5,
  excerpt: null,
  notes: 'official upload — verified via YouTube oEmbed 2026-07-08',
});
const press = (source_url, source_title, publisher, notes) => ({
  source_url,
  source_title,
  publisher,
  source_type: 'reputable_press',
  accessed_at: '2026-07-09',
  reliability_score: 4,
  excerpt: null,
  notes,
});
const embed = (id, fetchedOn = '2026-07-08') => ({
  kind: 'oembed',
  rights: 'platform_tos',
  provider: 'youtube',
  post_url: `https://www.youtube.com/watch?v=${id}`,
  oembed_fetched_at: fetchedOn,
  attribution: 'Taylor Swift — official YouTube channel',
});

import { appearance, upload } from './_appearance-helpers.mjs';

export default {
  eraSlug: 'fearless',
  videos: [
    {
      slug: 'love-story-mv',
      kind: 'music_video',
      title: 'Love Story',
      director: 'Trey Fanjoy',
      releasedOn: null,
      relatedSongs: ['Love Story'],
      tags: ['Music'],
      summary:
        'The period-piece blockbuster: a campus meet-cute dissolves into a full Regency-styled castle romance, ballgown and all, ending with the two reunited across a field — the happy ending the song writes over Romeo and Juliet.',
      symbolism:
        'The dual-timeline device (present-day glance, imagined past) became a signature she returned to through Wildest Dreams and beyond.',
      easterEggs: [],
      officialUrl: 'https://www.youtube.com/watch?v=8xg3vE8Ie_E',
      media: [embed('8xg3vE8Ie_E')],
      sources: [yt('8xg3vE8Ie_E', 'Taylor Swift - Love Story'), wiki('Love_Story_(Taylor_Swift_song)', 'Love Story (Taylor Swift song)')],
    },
    {
      slug: 'you-belong-with-me-mv',
      kind: 'music_video',
      title: 'You Belong with Me',
      director: 'Roman White',
      releasedOn: null,
      relatedSongs: ['You Belong with Me'],
      tags: ['Music'],
      summary:
        'Taylor plays both the band-tee girl next door and the brunette cheer captain across the driveway — window-sign confessions, a prom-night reveal, and the era\'s defining underdog fantasy.',
      symbolism:
        'Casting herself as her own rival literalizes the song\'s point-of-view trick; the "I love you" window sign became one of her most-referenced images.',
      easterEggs: [],
      officialUrl: 'https://www.youtube.com/watch?v=VuNIsY6JdUw',
      media: [embed('VuNIsY6JdUw')],
      sources: [
        yt('VuNIsY6JdUw', 'Taylor Swift - You Belong With Me'),
        wiki('You_Belong_with_Me', 'You Belong with Me', 'also documents the 2009 VMA Best Female Video win and the interrupted acceptance speech'),
      ],
    },
    {
      slug: 'white-horse-mv',
      kind: 'music_video',
      title: 'White Horse',
      director: 'Trey Fanjoy',
      releasedOn: null,
      relatedSongs: ['White Horse'],
      tags: ['Music'],
      summary:
        'The anti-fairytale companion to Love Story: a dim apartment, a phone that shouldn\'t be answered, and a breakup played in intercut apology scenes — no castle, no rescue.',
      symbolism: null,
      easterEggs: [],
      // oEmbed-verified 2026-08-13 (author_name "Taylor Swift", title "Taylor
      // Swift - White Horse") — the 2009 original, matching this record's
      // MTV News source. Several "official music video" results for this song
      // are fan re-uploads; this is the copy on her own channel.
      officialUrl: 'https://www.youtube.com/watch?v=D1Xr-JFLxik',
      media: [embed('D1Xr-JFLxik', '2026-08-13')],
      sources: [
        wiki('White_Horse_(Taylor_Swift_song)', 'White Horse (Taylor Swift song)'),
        press(
          'https://www.countryuniverse.net/2009/02/09/taylor-swift-white-horse/',
          'Taylor Swift, “White Horse”',
          'Country Universe',
          'supports the White Horse video concept and Trey Fanjoy/Stephen Colletti production context',
        ),
      ],
    },
    {
      slug: 'fifteen-mv',
      kind: 'music_video',
      title: 'Fifteen',
      director: 'Roman White',
      releasedOn: null,
      relatedSongs: ['Fifteen'],
      tags: ['Music'],
      summary:
        'A greenhouse-dream staging of freshman year: scenes bloom and dissolve around Taylor as she narrates Abigail\'s story and her own — memory rendered as a garden being planted and unplanted.',
      symbolism: null,
      easterEggs: [],
      // oEmbed-verified 2026-08-13 (author_name "Taylor Swift", title
      // "Taylor Swift - Fifteen") — the 2009 original.
      officialUrl: 'https://www.youtube.com/watch?v=Pb-K2tXWK4w',
      media: [embed('Pb-K2tXWK4w', '2026-08-13')],
      sources: [
        wiki('Fifteen_(Taylor_Swift_song)', 'Fifteen (Taylor Swift song)'),
        press(
          'https://web.archive.org/web/20150327105811/http://www.mtv.com/news/1646390/taylor-swift-flashed-back-to-high-school-for-vma-nominated-fifteen/',
          "Taylor Swift Flashed Back To High School For VMA-Nominated 'Fifteen'",
          'MTV News',
          'supports the Roman White concept, green-screen memory-world production, and VMA nomination context',
        ),
      ],
    },
    {
      slug: 'the-best-day-mv',
      kind: 'music_video',
      title: 'The Best Day',
      director: null,
      releasedOn: null,
      relatedSongs: ['The Best Day'],
      tags: ['Music'],
      summary:
        'A home-movie tribute assembled from Taylor family footage — childhood birthdays, ordinary afternoons with her mother — released as a Mother\'s Day surprise.',
      symbolism: null,
      easterEggs: [],
      officialUrl: 'https://www.youtube.com/watch?v=l4_6eQm7RTQ',
      media: [embed('l4_6eQm7RTQ')],
      sources: [yt('l4_6eQm7RTQ', 'Taylor Swift - The Best Day'), wiki('The_Best_Day_(Taylor_Swift_song)', 'The Best Day (Taylor Swift song)')],
    },
    {
      slug: 'fearless-mv',
      kind: 'music_video',
      title: 'Fearless',
      director: null,
      releasedOn: '2010-01-01',
      relatedSongs: ['Fearless'],
      tags: ['Music'],
      summary:
        'A live-performance-style video built from touring footage for the album\'s title track, released as its final single.',
      symbolism: null,
      easterEggs: [],
      officialUrl: 'https://www.youtube.com/watch?v=ptSjNWnzpjg',
      media: [embed('ptSjNWnzpjg')],
      sources: [yt('ptSjNWnzpjg', 'Taylor Swift - Fearless'), wiki('Fearless_(Taylor_Swift_song)', 'Fearless (Taylor Swift song)')],
    },
    {
      slug: 'change-mv',
      kind: 'music_video',
      title: 'Change',
      director: null,
      releasedOn: null,
      relatedSongs: ['Change'],
      tags: ['Music'],
      summary:
        'Taylor and her band perform in a ballroom, intercut with a version featuring 2008 Beijing Olympics footage tying the anthem to Team USA.',
      symbolism: null,
      easterEggs: [],
      officialUrl: 'https://www.youtube.com/watch?v=B1jYllE0T-k',
      media: [embed('B1jYllE0T-k')],
      sources: [yt('B1jYllE0T-k', 'Taylor Swift - Change'), wiki('Change_(Taylor_Swift_song)', 'Change (Taylor Swift song)')],
    },
    {
      slug: 'journey-to-fearless',
      kind: 'tour_film',
      title: 'Journey to Fearless',
      director: null,
      releasedOn: null,
      relatedSongs: [],
      tags: ['Tour'],
      summary:
        'The first concert film: a three-part TV documentary following the Fearless Tour — 19-year-old headliner, screaming arenas, and the backstory told between stadium cuts.',
      symbolism: null,
      easterEggs: [],
      // No official upload of the work itself exists — it is an Epix TV special / DVD release.
      // Add a `watchUrl`/`platform` pair (#3476) so this stays reachable via
      // the Videos filter as a link-out card even without an embed — the
      // retailer's official Blu-ray/DVD product page, per the card's own
      // scope for a physical-media-only release.
      // The official promo on Taylor's own channel (oEmbed-verified 2026-12-02)
      // is the card's embed, so the card shows a picture (folklore precedent).
      officialUrl: null,
      media: [embed('QQVHNOxYv5E', '2026-12-02')],
      watchUrl: 'https://www.amazon.com/Taylor-Swift-Journey-Fearless-Blu-ray/dp/B005KQVD8W',
      platform: 'Amazon (Blu-ray/DVD)',
      sources: [
        wiki('Journey_to_Fearless', 'Journey to Fearless'),
        press(
          'https://www.blu-ray.com/dvd/Taylor-Swift-Journey-To-Fearless-DVD/91360/',
          'Taylor Swift: Journey to Fearless DVD',
          'Blu-ray.com',
          'supports the DVD/Blu-ray release and documentary-concert-film format',
        ),
        { ...yt('QQVHNOxYv5E', "Taylor Swift's 'Journey to Fearless' on The Hub"), accessed_at: '2026-12-02', notes: 'official promo upload — verified via YouTube oEmbed 2026-12-02' },
      ],
    },
    {
      slug: 'love-story-live-letterman',
      kind: 'performance',
      title: 'Love Story (Live on Letterman)',
      director: null,
      releasedOn: null,
      relatedSongs: ['Love Story'],
      tags: ['Music'],
      summary:
        'A solo performance of the breakout single on the Late Show with David Letterman, part of the national TV rounds Taylor did during Fearless\'s 2008-2009 promotional run.',
      symbolism: null,
      easterEggs: [],
      officialUrl: 'https://www.youtube.com/watch?v=mNLVMDF9mUo',
      media: [embed('mNLVMDF9mUo', '2026-08-25')],
      sources: [
        yt('mNLVMDF9mUo', 'Taylor Swift - Love Story (Live on Letterman)'),
        wiki(
          'Love_Story_(Taylor_Swift_song)',
          'Love Story (Taylor Swift song)',
          'confirms the Late Show with David Letterman performance during the 2008-2009 Fearless promotional run',
        ),
      ],
    },
    {
      slug: 'im-only-me-when-im-with-you-mv',
      kind: 'music_video',
      title: "I'm Only Me When I'm With You",
      director: null,
      releasedOn: '2009-06-16',
      relatedSongs: ["I'm Only Me When I'm with You"],
      tags: ['Music'],
      summary:
        'The official video for the Taylor Swift (Deluxe Edition) bonus cut, uploaded to her channel during the Fearless era rather than around the debut album\'s 2006 release — YouTube\'s own "Music video by Taylor Swift performing..." credit line confirms the official upload.',
      symbolism: null,
      easterEggs: [],
      officialUrl: 'https://www.youtube.com/watch?v=AlTfYj7q5gQ',
      media: [embed('AlTfYj7q5gQ', '2026-08-25')],
      sources: [
        yt('AlTfYj7q5gQ', "Taylor Swift - I'm Only Me When I'm With You"),
        wiki(
          'Taylor_Swift_(album)',
          'Taylor Swift (album)',
          'confirms "I\'m Only Me When I\'m with You" as a Taylor Swift (Deluxe Edition) bonus track',
        ),
      ],
    },
    {
      slug: 'change-live-2009',
      kind: 'performance',
      title: 'Change (Live)',
      director: null,
      releasedOn: '2009-06-16',
      relatedSongs: ['Change'],
      tags: ['Music'],
      summary:
        'A full-length live performance video of the Fearless-era anthem, posted to her official channel the same week as the deluxe-cut video for "I\'m Only Me When I\'m With You."',
      symbolism: null,
      easterEggs: [],
      officialUrl: 'https://www.youtube.com/watch?v=FMDVWSqALRs',
      media: [embed('FMDVWSqALRs', '2026-08-25')],
      sources: [
        yt('FMDVWSqALRs', 'Taylor Swift - Change (Live)'),
        wiki('Change_(Taylor_Swift_song)', 'Change (Taylor Swift song)'),
      ],
    },
    // ── Appearances (YouTube-appearances pass, 2026-08-12) ──────────────────
    appearance({
      slug: 'grammys-album-of-the-year-2010',
      kind: 'award_speech',
      title: 'Accepting Album of the Year for Fearless — 52nd GRAMMYs',
      releasedOn: '2010-01-31',
      summary:
        'Twenty years old, holding Album of the Year for Fearless and, at the time, the youngest artist ever to win it. She thanks her parents and producer Nathan Chapman.',
      youtubeId: 'BFk2NjdJ1yY',
      channel: 'GRAMMYS',
      attribution: "GRAMMYs — the Recording Academy's official YouTube channel",
      tags: ['Music'],
      sources: [
        upload({
          youtubeId: 'BFk2NjdJ1yY',
          title:
            'Taylor Swift accepting the GRAMMY for Album of the Year at the 52nd GRAMMY Awards | GRAMMYs',
          channel: 'GRAMMYS',
          note: "official upload on the Recording Academy's own channel — oEmbed-verified 2026-08-12",
        }),
      ],
    }),
  ],
};
