// Vault videos — The Life of a Showgirl era.
// NOTE: the `the-life-of-a-showgirl` era row lands in rollout PR 2; this file
// seeds cleanly once it exists (the validator knows the slug as expected).
// Wikipedia URLs verified reachable 2026-07-08.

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
const yt = (id, title) => ({
  source_url: `https://www.youtube.com/watch?v=${id}`,
  source_title: title,
  publisher: 'Taylor Swift (official YouTube channel)',
  source_type: 'official',
  accessed_at: '2026-07-09',
  reliability_score: 5,
  excerpt: null,
  notes: 'official upload — verified via YouTube oEmbed 2026-07-09',
});
const embed = (id) => ({
  kind: 'oembed',
  rights: 'platform_tos',
  provider: 'youtube',
  post_url: `https://www.youtube.com/watch?v=${id}`,
  oembed_fetched_at: '2026-07-09',
  attribution: 'Taylor Swift — official YouTube channel',
});
// Dated variants of yt()/embed() for records added after the 2026-07-09 pass:
// the citation and the embed carry the day the upload was actually re-checked.
const ytOn = (id, title, checkedOn) => ({
  source_url: `https://www.youtube.com/watch?v=${id}`,
  source_title: title,
  publisher: 'Taylor Swift (official YouTube channel)',
  source_type: 'official',
  accessed_at: checkedOn,
  reliability_score: 5,
  excerpt: null,
  notes: `official upload on the verified Taylor Swift channel — oEmbed-verified ${checkedOn}`,
});
const embedOn = (id, fetchedOn) => ({
  kind: 'oembed',
  rights: 'platform_tos',
  provider: 'youtube',
  post_url: `https://www.youtube.com/watch?v=${id}`,
  oembed_fetched_at: fetchedOn,
  attribution: 'Taylor Swift — official YouTube channel',
});
// One official upload from her own channel that is a work with no director
// credit of its own (lyric video, visualizer): the upload is the whole record.
const channelVideo = ({ slug, kind, title, releasedOn, song, summary, id, uploadTitle }) => ({
  slug,
  kind,
  title,
  director: null,
  releasedOn,
  relatedSongs: [song],
  tags: ['Music'],
  summary,
  symbolism: null,
  easterEggs: [],
  officialUrl: `https://www.youtube.com/watch?v=${id}`,
  media: [embedOn(id, '2026-12-02')],
  sources: [ytOn(id, uploadTitle, '2026-12-02')],
});

import { appearance, pressSource, upload } from './_appearance-helpers.mjs';

export default {
  eraSlug: 'the-life-of-a-showgirl',
  videos: [
    {
      slug: 'the-fate-of-ophelia-mv',
      kind: 'music_video',
      title: 'The Fate of Ophelia',
      director: 'Taylor Swift',
      // 2026-08-13: filled in from the record's own Wikipedia citation, which
      // states the video "premiered as part of the film Taylor Swift: The
      // Official Release Party of a Showgirl, before being released onto
      // YouTube two days later" — the film opened 2025-10-03, so the video's
      // own release date is 2025-10-05. (The People citation agrees on the
      // order: it "debuts" the video AFTER the movie event.)
      //
      // Reader-visible effect is only the rail's sort position: the tloas
      // moment "the-fate-of-ophelia-video-premieres" already embeds this same
      // id, so EraSection's embeddedVideoIds de-dupe keeps this record out of
      // the chronological feed either way. The date is filled because it was
      // simply unknown, not to move the card.
      releasedOn: '2025-10-05',
      relatedSongs: ['The Fate of Ophelia'],
      tags: ['Music'],
      summary:
        'The lead single\'s video premiered as the centerpiece of the release-party theatrical event: showgirl staging that pulls Ophelia out of the water and onto the stage, inverting the Hamlet ending.',
      symbolism: 'Rescue-by-love replaces the drowning — the era\'s glitter is framed as the survivable version of the tragedy.',
      easterEggs: [
        'The opening shot, Taylor rising out of a painting, mirrors Friedrich Heyser\'s 1900 Ophelia. The finale restages Millais\'s 1851–52 Ophelia in a bathtub, except her eyes stay open and on the camera.',
        'In the boat scene she wears the costume from Arthur Hughes\'s Ophelia inside a William Etty "Sirens and Ulysses" composition, which casts her as the one who survives the voyage, not the girl who drowns.',
        'The YouTube upload went live on Oct. 5, 2025, which was Travis Kelce\'s 36th birthday.',
      ],
      // Fix (issue #1140): was youtubeId/officialUrl null (dead card) despite
      // the correct, oEmbed-verified id already living on the track record
      // (tracks/the-life-of-a-showgirl.mjs). Re-verified via oEmbed this pass.
      officialUrl: 'https://www.youtube.com/watch?v=ko70cExuzZM',
      media: [embed('ko70cExuzZM')],
      sources: [
        wiki('The_Fate_of_Ophelia', 'The Fate of Ophelia'),
        press(
          'https://people.com/taylor-swift-the-fate-of-ophelia-music-video-11823344',
          'Taylor Swift Debuts The Fate of Ophelia Music Video After Premiering It at Life of a Showgirl Movie Event',
          'People',
          'supports the music-video premiere timing and Swift directorial credit',
        ),
        yt('ko70cExuzZM', 'Taylor Swift - The Fate of Ophelia (Official Music Video)'),
        {
          source_url: 'https://www.aol.com/articles/every-art-reference-taylor-swifts-191447867.html',
          source_title: 'Every Art Reference in Taylor Swift\'s "The Fate of Ophelia" Music Video, Decoded',
          publisher: 'Elle Decor (via AOL)',
          source_type: 'reputable_press',
          accessed_at: '2026-11-29',
          reliability_score: 4,
          excerpt: null,
          notes: 'Julia Cancilla, Oct. 6, 2025; read directly 2026-11-29. Supports the Heyser, Hughes/Etty and Millais painting references (#6917).',
        },
        {
          source_url: 'https://en.wikipedia.org/wiki/Travis_Kelce',
          source_title: 'Travis Kelce',
          publisher: 'Wikipedia',
          source_type: 'wiki',
          accessed_at: '2026-11-29',
          reliability_score: 2,
          excerpt: null,
          notes: 'birth date Oct. 5, 1989, for the release-day egg; the Oct. 5 upload date is the row\'s own releasedOn',
        },
      ],
    },
    {
      // Date corrected 2026-12-02: this record said 2026-01-12. The video's own
      // watch page gives the upload as 2026-02-08T05:00:02-08:00, two days after
      // its Feb. 6 Apple Music premiere (see the "Opalite" song card).
      slug: 'opalite-mv',
      kind: 'music_video',
      title: 'Opalite',
      director: null,
      releasedOn: '2026-02-08',
      relatedSongs: ['Opalite'],
      tags: ['Music'],
      summary:
        'A 1990s-styled rom-com in which Taylor\'s lonely Pet Rock owner and Domhnall Gleeson\'s cactus owner are brought together by a magical "Opalite" spray — released as the era\'s second single.',
      symbolism: null,
      easterEggs: [],
      officialUrl: 'https://www.youtube.com/watch?v=1FVF-9KQiPo',
      media: [embed('1FVF-9KQiPo')],
      sources: [
        yt('1FVF-9KQiPo', 'Taylor Swift - Opalite (Official Music Video)'),
        wiki('Opalite_(song)', 'Opalite (song)'),
      ],
    },
    {
      slug: 'elizabeth-taylor-mv',
      kind: 'music_video',
      title: 'Elizabeth Taylor',
      director: null,
      releasedOn: '2026-03-09',
      relatedSongs: ['Elizabeth Taylor'],
      tags: ['Music'],
      summary:
        'The album\'s third single, named for the screen icon, arrives with its own official video as part of an extended single cycle five months after the album\'s release.',
      symbolism: null,
      easterEggs: [],
      officialUrl: 'https://www.youtube.com/watch?v=WqbJT_vC0rs',
      media: [embed('WqbJT_vC0rs')],
      sources: [
        yt('WqbJT_vC0rs', 'Taylor Swift - Elizabeth Taylor (Official Music Video)'),
        wiki('The_Life_of_a_Showgirl', 'The Life of a Showgirl', 'album article documents the single cycle and release dates'),
      ],
    },
    {
      // Not an album track — a standalone Walt Disney Records single written
      // for Toy Story 5, with no album era of its own. Filed here because the
      // era's own content file (supabase/seed/content/the-life-of-a-showgirl.mjs)
      // already carries this song's extensive chart/timeline coverage under
      // this era, as the contemporaneous release; see the same cross-reference
      // note on 'icon-sessions-grammy-museum-medley' below. Distinct upload
      // from that medley performance — this is the standalone official video.
      slug: 'i-knew-it-i-knew-you-mv',
      kind: 'music_video',
      title: 'I Knew It, I Knew You',
      director: null,
      releasedOn: '2026-06-05',
      relatedSongs: ['I Knew It, I Knew You'],
      tags: ['Music'],
      summary:
        'The Toy Story 5 single\'s official video is built entirely from Toy Story franchise footage centered on Jessie — her meeting Woody, being abandoned by Emily, and finding a new home with Bonnie.',
      symbolism: null,
      easterEggs: [],
      officialUrl: 'https://www.youtube.com/watch?v=hDU4GB1PTxc',
      media: [
        {
          kind: 'oembed',
          rights: 'platform_tos',
          provider: 'youtube',
          post_url: 'https://www.youtube.com/watch?v=hDU4GB1PTxc',
          oembed_fetched_at: '2026-08-25',
          attribution: 'Taylor Swift — official YouTube channel',
        },
      ],
      sources: [
        {
          source_url: 'https://www.youtube.com/watch?v=hDU4GB1PTxc',
          source_title: 'Taylor Swift - I Knew It, I Knew You (from Toy Story 5)',
          publisher: 'Taylor Swift (official YouTube channel)',
          source_type: 'official',
          accessed_at: '2026-08-25',
          reliability_score: 5,
          excerpt: null,
          notes: 'official upload on the verified Taylor Swift channel',
        },
        wiki('I_Knew_It,_I_Knew_You', 'I Knew It, I Knew You', 'confirms release date, Toy Story 5 tie-in, and video content'),
        press(
          'https://variety.com/2026/music/news/taylor-swift-wrote-recorded-toy-story-song-eight-hours-1236785352/',
          "Taylor Swift Wrote and Recorded 'I Knew It, I Knew You' in 8 Hours Right After Watching 'Toy Story 5'",
          'Variety',
          'covers the song\'s origin and Jack Antonoff co-write',
        ),
      ],
    },
    {
      // Filed here by the event's real-world date (2026-08-24, inside this
      // era's range), NOT by the songs performed — none of the three songs
      // in this medley ("I Knew It, I Knew You," "august," "All Too Well")
      // is a tloas track. Era placement is decided solely by when a piece of
      // content happened, never by the catalog era of what it references
      // (docs/decisions.md 2026-08-25; this entry was the case that
      // surfaced the gap — it previously sat in folklore.mjs because
      // "august" is a folklore song). See the same cross-reference note on
      // 'i-knew-it-i-knew-you-mv' above: distinct upload from that
      // standalone music video — this is the live-performance recording.
      slug: 'icon-sessions-grammy-museum-medley',
      kind: 'performance',
      title: 'The Icon Sessions at the Grammy Museum',
      director: null,
      releasedOn: '2026-08-24',
      relatedSongs: ['I Knew It, I Knew You', 'August', 'All Too Well'],
      tags: ['Music'],
      summary:
        'A medley of "I Knew It, I Knew You," "August" and "All Too Well" for The Recording Academy Songwriters & Composers Wing 20-Year Retrospective, live at the Grammy Museum — pairing her Toy Story 5 single with catalog favorites from folklore and Red.',
      symbolism: null,
      easterEggs: [],
      officialUrl: 'https://www.youtube.com/watch?v=_9jaJtmraXA',
      media: [
        {
          kind: 'oembed',
          rights: 'platform_tos',
          provider: 'youtube',
          post_url: 'https://www.youtube.com/watch?v=_9jaJtmraXA',
          oembed_fetched_at: '2026-08-25',
          attribution: 'Taylor Swift — official YouTube channel',
        },
      ],
      sources: [
        {
          source_url: 'https://www.youtube.com/watch?v=_9jaJtmraXA',
          source_title: 'Taylor Swift Performance - The Icon Sessions at the Grammy Museum',
          publisher: 'Taylor Swift (official YouTube channel)',
          source_type: 'official',
          accessed_at: '2026-08-25',
          reliability_score: 5,
          excerpt: null,
          notes:
            'official upload on the verified Taylor Swift channel (63.3M subscribers) — verified via live browser navigation to the video and channel page 2026-08-25; description quoted verbatim.',
        },
      ],
    },
    {
      slug: 'the-official-release-party-of-a-showgirl',
      kind: 'performance',
      title: 'The Official Release Party of a Showgirl',
      director: null,
      releasedOn: '2025-10-03',
      relatedSongs: [],
      tags: ['Music'],
      summary:
        'Release weekend as a cinema event: the Ophelia video premiere, lyric videos, and behind-the-scenes cuts packaged into a theatrical party that topped the box office on album weekend.',
      symbolism: null,
      easterEggs: [],
      // No official upload of the work itself exists — it is a theatrical event release.
      // The one-weekend theatrical run ended 2025-10-05 with no announced
      // streaming/digital release confirmed as of this writing (#3476
      // follow-up research, 2026-09-10) — unlike most of the records this
      // card unlocks, there is currently no live, verifiable watch
      // destination to cite, so this record stays hidden under the widened
      // isWatchable rule exactly as it was under the old isPlayable-only
      // rule. Re-add a `watchUrl` + `platform` pair here the moment a real
      // streaming/digital release is confirmed.
      officialUrl: null,
      media: [],
      sources: [
        wiki('The_Official_Release_Party_of_a_Showgirl', 'The Official Release Party of a Showgirl'),
        press(
          'https://people.com/taylor-swift-the-fate-of-ophelia-music-video-11823344',
          'Taylor Swift Debuts The Fate of Ophelia Music Video After Premiering It at Life of a Showgirl Movie Event',
          'People',
          'supports the October 2025 movie-event framing tied to the video premiere',
        ),
      ],
    },
    {
      // Catalog pass 2026-08-25 (issue #3286). Announced alongside "The Eras
      // Tour: The Final Show" concert film on Good Morning America 2025-10-13.
      slug: 'end-of-an-era-announcement-trailer',
      kind: 'documentary',
      title: 'Taylor Swift: The End of an Era — Announcement Trailer',
      director: null,
      releasedOn: '2025-10-13',
      relatedSongs: [],
      tags: ['Tour'],
      summary:
        'The first trailer for the 6-episode "End of an Era" docuseries, released the same day Taylor announced the project on Good Morning America — real backstage, rehearsal, and tour-ending footage.',
      symbolism: null,
      easterEggs: [],
      officialUrl: 'https://www.youtube.com/watch?v=YF6jaBeBMIk',
      media: [
        {
          kind: 'oembed',
          rights: 'platform_tos',
          provider: 'youtube',
          post_url: 'https://www.youtube.com/watch?v=YF6jaBeBMIk',
          oembed_fetched_at: '2026-08-25',
          attribution: 'Taylor Swift — official YouTube channel',
        },
      ],
      sources: [
        {
          source_url: 'https://www.youtube.com/watch?v=YF6jaBeBMIk',
          source_title: 'December 12th on @DisneyPlus',
          publisher: 'Taylor Swift (official YouTube channel)',
          source_type: 'official',
          accessed_at: '2026-08-25',
          reliability_score: 5,
          excerpt: null,
          notes: 'official upload on the verified Taylor Swift channel — oEmbed-verified 2026-08-25',
        },
        wiki('Taylor_Swift:_The_End_of_an_Era', 'Taylor Swift: The End of an Era', 'anchors the Oct 13, 2025 GMA announcement and trailer release'),
      ],
    },
    {
      slug: 'end-of-an-era-official-trailer',
      kind: 'documentary',
      title: 'Taylor Swift: The End of an Era — Official Trailer',
      director: null,
      releasedOn: '2025-11-13',
      relatedSongs: [],
      tags: ['Tour', 'Relationship'],
      summary:
        'A second, fuller trailer for "The End of an Era" docuseries, released a month before the Dec 12 Disney+ premiere — including Taylor on why she and Travis Kelce "basically have the same job," and Travis\'s reply: "You\'ve got teammates, I got teammates."',
      symbolism: null,
      easterEggs: [],
      officialUrl: 'https://www.youtube.com/watch?v=dSSqCoCiQVs',
      media: [
        {
          kind: 'oembed',
          rights: 'platform_tos',
          provider: 'youtube',
          post_url: 'https://www.youtube.com/watch?v=dSSqCoCiQVs',
          oembed_fetched_at: '2026-08-25',
          attribution: 'Taylor Swift — official YouTube channel',
        },
      ],
      sources: [
        {
          source_url: 'https://www.youtube.com/watch?v=dSSqCoCiQVs',
          source_title: '"The End of an Era", a 6-episode docuseries, streams on @Disneyplus beginning Dec 12',
          publisher: 'Taylor Swift (official YouTube channel)',
          source_type: 'official',
          accessed_at: '2026-08-25',
          reliability_score: 5,
          excerpt: null,
          notes: 'official upload on the verified Taylor Swift channel — oEmbed-verified 2026-08-25',
        },
        press(
          'https://press.disneyplus.com/news/the-end-of-an-era-streaming',
          'The End of an Era streaming announcement',
          'Disney+ Press',
          'confirms the brand-new trailer release ahead of the Dec 12, 2025 premiere',
        ),
        press(
          'https://www.eonline.com/news/1425550/taylor-swift-travis-kelce-romance-in-eras-tour-docuseries-clip',
          'Taylor Swift Calls Travis Kelce Romance the "Most Meaningful" in New Docuseries Clip',
          'E! News',
          'reports a separate Nov 25, 2025 clip from the same docuseries in which Taylor discusses Travis Kelce and their shared careers ("We both entertain people"); corroborates the segment\'s subject, not the trailer\'s exact lines',
        ),
      ],
    },
    {
      slug: 'eras-tour-final-show-countdown',
      kind: 'performance',
      title: 'Just 11 days until the final show of The Eras Tour is all yours',
      director: null,
      releasedOn: '2025-12-01',
      relatedSongs: [],
      tags: ['Tour'],
      summary:
        'A short promotional clip counting down to the Dec 12, 2025 Disney+ premiere of "The Eras Tour: The Final Show" — the concert film of the Vancouver closing night.',
      symbolism: null,
      easterEggs: [],
      officialUrl: 'https://www.youtube.com/watch?v=fHjxp-rpUGw',
      media: [
        {
          kind: 'oembed',
          rights: 'platform_tos',
          provider: 'youtube',
          post_url: 'https://www.youtube.com/watch?v=fHjxp-rpUGw',
          oembed_fetched_at: '2026-08-25',
          attribution: 'Taylor Swift — official YouTube channel',
        },
      ],
      sources: [
        {
          source_url: 'https://www.youtube.com/watch?v=fHjxp-rpUGw',
          source_title: 'Just 11 days until the final show of The Eras Tour is all yours',
          publisher: 'Taylor Swift (official YouTube channel)',
          source_type: 'official',
          accessed_at: '2026-08-25',
          reliability_score: 5,
          excerpt: null,
          notes: 'official upload on the verified Taylor Swift channel — oEmbed-verified 2026-08-25',
        },
        wiki('Taylor_Swift:_The_End_of_an_Era', 'Taylor Swift: The End of an Era', 'anchors the Dec 12, 2025 concert-film premiere this clip counts down to'),
      ],
    },
    // ── Appearances (YouTube-appearances pass, 2026-08-12) ──────────────────
    // Era placement follows the era files, not the calendar: the New Heights
    // and Graham Norton moments both live in this era's content even though
    // their dates fall inside the Tortured Poets window. Splitting the video
    // record away from its moment would put the two halves of one appearance
    // in different eras; re-homing the moments is a content call (flagged on
    // PR #2035), not one to make here.
    appearance({
      slug: 'new-heights-podcast-2025',
      kind: 'interview',
      title: 'New Heights — announcing The Life of a Showgirl',
      releasedOn: '2025-08-13',
      summary:
        'Her first-ever podcast appearance, on Jason and Travis Kelce’s show: a mint-green briefcase opens on album No. 12, out October 3, plus buying back her masters. The livestream buckled at roughly 1.3 million concurrent viewers.',
      youtubeId: 'M2lX9XESvDE',
      channel: 'New Heights',
      tags: ['Music'],
      sources: [
        upload({
          youtubeId: 'M2lX9XESvDE',
          title:
            'Taylor Swift on Reclaiming Her Masters, Wrapping The Eras Tour, and The Life of a Showgirl | NHTV',
          channel: 'New Heights',
        }),
      ],
    }),
    appearance({
      slug: 'graham-norton-2025',
      kind: 'interview',
      title: 'The Graham Norton Show',
      releasedOn: '2025-10-02',
      summary:
        'On the Graham Norton couch as The Life of a Showgirl lands: album promo that detours into wedding plans, and an invitation for the host.',
      // 2026-12-02: repointed from the BBC's upload of the same clip
      // (NlOdFJmkEls), a channel that is not on the allowlist in
      // packages/shared/src/youtube-channels.mjs, to the show's own upload:
      // 1:42, posted 2025-10-04, channel id UC4PziMH5MvvsmqM0VCZTy-g.
      youtubeId: 'dlEw0e2XJJU',
      channel: 'The Graham Norton Show',
      attribution: 'The Graham Norton Show — official YouTube channel',
      tags: ['Music', 'Relationship'],
      sources: [
        upload({
          youtubeId: 'dlEw0e2XJJU',
          title: 'Taylor Swift Invites Graham To Her Wedding | The Graham Norton Show',
          channel: 'The Graham Norton Show',
          note: "official upload on The Graham Norton Show's own channel, published 2025-10-04 — oEmbed-verified 2026-12-02 (HTTP 200, author_name matches)",
        }),
      ],
    }),
    appearance({
      slug: 'tonight-show-fallon-2025',
      kind: 'interview',
      title: 'The Tonight Show Starring Jimmy Fallon',
      releasedOn: '2025-10-06',
      summary:
        'Roughly twenty minutes with Fallon on the new album, the engagement and regaining her masters — including why she is not playing the 2026 Super Bowl halftime show. An extended cut aired as its own special four days later.',
      // 2026-12-02: the upload this record first embedded (GzjZqH0WRwE) is now
      // a private video (oEmbed 403, thumbnail 404). Repointed to the show's
      // own live upload of the same interview: 20:53, posted 2026-10-06, its
      // chapter list running from the album to the Super Bowl question.
      youtubeId: '9qDW_ZKpvxI',
      channel: 'The Tonight Show Starring Jimmy Fallon',
      tags: ['Music', 'Relationship'],
      sources: [
        upload({
          youtubeId: '9qDW_ZKpvxI',
          title:
            "Taylor Swift Talks Travis Kelce's Proposal, Addresses Selena Gomez, Ed Sheeran & Super Bowl Rumors",
          channel: 'The Tonight Show Starring Jimmy Fallon',
          note: "official upload on The Tonight Show Starring Jimmy Fallon's own channel — oEmbed-verified 2026-12-02 (HTTP 200, author_name matches); replaces GzjZqH0WRwE, which is now a private video",
        }),
        pressSource(
          'https://www.hollywoodreporter.com/music/music-news/taylor-swift-jimmy-fallon-tonight-show-life-of-a-showgirl-1236394527/',
          'Taylor Swift on The Tonight Show',
          'The Hollywood Reporter',
          'covers the interview and what she said about the album and the Super Bowl',
        ),
        pressSource(
          'https://www.nbc.com/nbc-insider/how-to-watch-taylor-swift-extended-tonight-show-interview',
          'How to Watch the Extended Taylor Swift Tonight Show Interview',
          'NBC Insider',
          'documents the extended cut airing as a separate special',
        ),
      ],
    }),
    appearance({
      slug: 'zane-lowe-apple-music-2025',
      kind: 'interview',
      title: 'The Zane Lowe Interview — Apple Music',
      releasedOn: '2025-10-07',
      summary:
        'An extended sit-down with Zane Lowe, conducted over FaceTime, on how The Life of a Showgirl was written.',
      youtubeId: 'mUZ9T-hstUI',
      channel: 'Apple Music',
      tags: ['Music'],
      sources: [
        upload({
          youtubeId: 'mUZ9T-hstUI',
          title:
            'Taylor Swift: The Life of a Showgirl and Writing Process | The Zane Lowe Interview',
          channel: 'Apple Music',
        }),
      ],
    }),
    appearance({
      slug: 'late-night-seth-meyers-2025',
      kind: 'interview',
      title: 'Late Night with Seth Meyers — the sole-guest episode',
      releasedOn: '2025-10-08',
      summary:
        'A rare sole-guest episode of Late Night: the album, Travis Kelce, and a full hour built around one interview.',
      youtubeId: 'Wd7S1wZqkbI',
      channel: 'Late Night with Seth Meyers',
      tags: ['Music', 'Relationship'],
      sources: [
        upload({
          youtubeId: 'Wd7S1wZqkbI',
          title: 'Taylor Swift and Seth Talk The Life of a Showgirl, Travis Kelce and More',
          channel: 'Late Night with Seth Meyers',
        }),
        pressSource(
          'https://variety.com/2025/music/news/taylor-swift-extended-interview-late-night-with-seth-meyers-1236534347/',
          'Taylor Swift Extended Interview on Late Night With Seth Meyers',
          'Variety',
          'documents the sole-guest format',
        ),
      ],
    }),
    appearance({
      slug: 'late-show-colbert-2025',
      kind: 'interview',
      title: 'The Late Show with Stephen Colbert',
      releasedOn: '2025-12-10',
      summary:
        "Her first time on Colbert's couch: The End of an Era docuseries and The Final Show film, the engagement, the masters — and a ranking of her own top five songs.",
      youtubeId: 'qtyzac0JbS4',
      channel: 'The Late Show with Stephen Colbert',
      tags: ['Music', 'Relationship'],
      sources: [
        upload({
          youtubeId: 'qtyzac0JbS4',
          title:
            "Taylor Swift's Good Year: Engaged To The Love Of Her Life, In Control Of Her Music Masters",
          channel: 'The Late Show with Stephen Colbert',
          note: "official upload on the show's own channel; the full interview is split across several official clips — this is the main segment. oEmbed-verified 2026-08-12",
        }),
        pressSource(
          'https://www.rollingstone.com/music/music-news/taylor-swift-engagement-masters-showgirl-late-show-1235482380/',
          'Taylor Swift on The Late Show',
          'Rolling Stone',
          'covers the engagement and masters portions of the interview',
        ),
        pressSource(
          'https://www.billboard.com/music/pop/taylor-swift-five-favorite-taytay-songs-colbert-1236134507/',
          "Taylor Swift's Five Favorite Taylor Swift Songs",
          'Billboard',
          'documents the top-five list from the same appearance',
        ),
      ],
    }),
    {
      // Official visualizer for the BUNT. remix of "Opalite", posted to the
      // verified Taylor Swift channel 2026-02-23 (youtube.com/watch?v=vZJXqv48lIc,
      // oEmbed-verified 2026-10-22). First video in the Showgirl era with kind
      // "visualizer" — the new WORKS value added for this slot (#6082).
      // Date corrected 2026-12-02: this record said 2026-10-15, the day a
      // content run first logged the video. The watch page's own upload
      // timestamp is 2026-02-23T11:30:18-08:00, the same day as the other three
      // remix visualizers below.
      slug: 'opalite-bunt-remix-visualizer',
      kind: 'visualizer',
      title: 'Opalite (BUNT. Remix) (Visualizer)',
      director: null,
      releasedOn: '2026-02-23',
      relatedSongs: ['Opalite'],
      tags: ['Music'],
      summary:
        'Official visualizer for the BUNT. remix of "Opalite", released on the verified Taylor Swift channel 2026-02-23 — the first official Taylor video to carry the visualizer kind.',
      symbolism: null,
      easterEggs: [],
      officialUrl: 'https://www.youtube.com/watch?v=vZJXqv48lIc',
      media: [
        {
          kind: 'oembed',
          rights: 'platform_tos',
          provider: 'youtube',
          post_url: 'https://www.youtube.com/watch?v=vZJXqv48lIc',
          oembed_fetched_at: '2026-10-22',
          attribution: 'Taylor Swift — official YouTube channel',
        },
      ],
      sources: [
        wiki('Opalite_(song)', 'Opalite (song)', 'documents the BUNT. remix and its release date'),
      ],
    },
    // ── Video backfill (2026-12-02) ─────────────────────────────────────────
    // Every id below was checked on 2026-12-02 two ways: YouTube oEmbed (HTTP
    // 200, author on the channel allowlist in
    // packages/shared/src/youtube-channels.mjs) and the watch page's own
    // channel id, title and upload timestamp. On a work, releasedOn is that
    // upload timestamp read in US Eastern time; on an appearance it is the day
    // of the appearance. Nobody watched the videos end to end, so summaries
    // claim only what the upload's title and description, or a press report
    // read the same day, say.
    {
      // Issue #5508. Upload timestamp 2026-09-29T15:00:19-07:00. The premiere
      // at the VMAs two days earlier, the directing credit, the
      // cinematographer and the cast are from the NBC News report.
      slug: 'patient-zero-mv',
      kind: 'music_video',
      title: 'Patient Zero',
      director: 'Taylor Swift',
      releasedOn: '2026-09-29',
      relatedSongs: ['Patient Zero'],
      tags: ['Music'],
      summary:
        'The video for the song that leads The Encore: directed by Taylor, shot by Emmanuel Lubezki, with Dakota Johnson and Colin Farrell. She introduced its premiere at the MTV VMAs on Sept. 27, 2026, and it reached her channel two days later.',
      symbolism: null,
      easterEggs: [],
      officialUrl: 'https://www.youtube.com/watch?v=mw3kSNIxjqo',
      media: [embedOn('mw3kSNIxjqo', '2026-12-02')],
      sources: [
        ytOn('mw3kSNIxjqo', 'Taylor Swift - Patient Zero (Official Music Video)', '2026-12-02'),
        {
          source_url:
            'https://www.nbcnews.com/pop-culture/pop-culture-news/taylor-swift-mtv-vmas-2026-breaks-beyonce-tie-debuts-patient-zero-rcna600112',
          source_title:
            'Taylor Swift surpasses Beyoncé to become most decorated solo artist in MTV VMAs history',
          publisher: 'NBC News',
          source_type: 'reputable_press',
          accessed_at: '2026-12-02',
          reliability_score: 4,
          excerpt: null,
          notes:
            'read directly 2026-12-02. Supports the premiere during the Sept. 27, 2026 VMAs, "directed by Swift," Johnson and Colin Farrell co-starring, and Emmanuel Lubezki on cinematography.',
        },
      ],
    },
    {
      // Issue #5508 (the Oct. 5 cut, intake #5241). Upload timestamp
      // 2026-10-04T21:00:36-07:00, midnight Eastern on Oct. 5. Kind follows
      // the upload's own description ("Behind the scenes of 'Patient Zero'"),
      // the same call the Shake It Off outtakes got in 1989.mjs. Runtime read
      // off the watch page: 8:12, against 5:12 for the music video.
      slug: 'patient-zero-expanded-video',
      kind: 'documentary',
      title: 'Patient Zero (Expanded Video)',
      director: null,
      releasedOn: '2026-10-05',
      relatedSongs: ['Patient Zero'],
      tags: ['Music'],
      summary:
        'An eight-minute "Expanded Video" for "Patient Zero," posted to her channel six days after the music video. The upload\'s own description calls it behind the scenes of the video.',
      symbolism: null,
      easterEggs: [],
      officialUrl: 'https://www.youtube.com/watch?v=j8pR1tyoRFc',
      media: [embedOn('j8pR1tyoRFc', '2026-12-02')],
      sources: [ytOn('j8pR1tyoRFc', 'Taylor Swift - Patient Zero (Expanded Video)', '2026-12-02')],
    },
    {
      // Issue #6891 (intake #7013). The tloas moment
      // 'showgirl-cma-awards-2026-night' already embeds this id, so the feed
      // shows it once; this row is what puts it on the Videos rail. Upload
      // timestamp 2026-11-19T03:00:19-08:00, the morning after the show.
      slug: 'cma-awards-2026-performance',
      kind: 'performance',
      title: 'I Knew It, I Knew You x Our Song (Live From The 60th CMA Awards)',
      director: null,
      releasedOn: '2026-11-18',
      relatedSongs: ['I Knew It, I Knew You', 'Our Song'],
      tags: ['Music'],
      summary:
        'Her first CMA Awards performance in 13 years: "I Knew It, I Knew You" into "Our Song," live from the 60th CMA Awards on Nov. 18, 2026, and on her own channel the next morning.',
      symbolism: null,
      easterEggs: [],
      officialUrl: 'https://www.youtube.com/watch?v=LJC7mgjp5FQ',
      media: [embedOn('LJC7mgjp5FQ', '2026-12-02')],
      sources: [
        ytOn(
          'LJC7mgjp5FQ',
          'Taylor Swift - I Knew It, I Knew You x Our Song (Live From The 60th CMA Awards)',
          '2026-12-02',
        ),
        {
          source_url:
            'https://www.goodmorningamerica.com/culture/story/cma-awards-2026-taylor-swift-attends-performs-138221036',
          source_title: 'Taylor Swift performs at CMAs for 1st time in 13 years',
          publisher: 'Good Morning America',
          source_type: 'reputable_press',
          accessed_at: '2026-12-02',
          reliability_score: 4,
          excerpt: null,
          notes: 'page loaded 2026-12-02. Supports the first CMA performance in 13 years.',
        },
      ],
    },
    // Appearances. Same shape and same rule as the 2026-08-12 block above:
    // the upload on the channel that owns the footage, cited first.
    appearance({
      slug: 'icon-sessions-grammy-museum-conversation',
      kind: 'interview',
      title: 'The Icon Sessions with Taylor Swift — the Grammy Museum conversation',
      releasedOn: '2026-08-18',
      summary:
        'The Recording Academy\'s full recording of her 20-year retrospective for its Songwriters & Composers Wing: CEO Harvey Mason jr. across from her at the Grammy Museum, two decades of songwriting on the table. Recorded Aug. 18, 2026 and released six days later.',
      youtubeId: 'VJ0LV0T8C1E',
      channel: 'GRAMMYS',
      attribution: "GRAMMYs — the Recording Academy's official YouTube channel",
      tags: ['Music'],
      sources: [
        upload({
          youtubeId: 'VJ0LV0T8C1E',
          title:
            "The Icon Sessions with Taylor Swift — Presented by Recording Academy's Songwriters & Composers Wing",
          channel: 'GRAMMYS',
          note: "official upload on the Recording Academy's own channel (48:52, upload timestamp 2026-08-24T15:01:22-07:00) — oEmbed-verified 2026-12-02 (HTTP 200, author_name matches). Its description names the event, the Clive Davis Theater at the Grammy Museum, and Harvey Mason jr. as the interviewer. The Aug. 18 event date is from the tloas moment 'showgirl-grammy-museum-icon-sessions-retrospective'.",
        }),
      ],
    }),
    appearance({
      slug: 'vmas-2026-artist-director-honors',
      kind: 'award_speech',
      title: 'Accepting the first Artist Director Honors — 2026 VMAs',
      releasedOn: '2026-09-27',
      summary:
        'MTV\'s new Artist Director Honors, for a body of self-directed videos, goes to its first recipient. Dakota Johnson presented it.',
      youtubeId: 'nUQ3fg3DA50',
      channel: 'MTV',
      tags: ['Music'],
      sources: [
        upload({
          youtubeId: 'nUQ3fg3DA50',
          title: 'Taylor Swift Receives the MTV VMA Artist Director Honors | 2026 VMAs',
          channel: 'MTV',
          note: "official upload on MTV's own channel, the broadcaster of the ceremony (upload timestamp 2026-09-27T19:13:53-07:00) — oEmbed-verified 2026-12-02 (HTTP 200, author_name matches). Its description: she accepts the inaugural honors, celebrating her self-directed music videos.",
        }),
        pressSource(
          'https://www.nbcnews.com/pop-culture/pop-culture-news/taylor-swift-mtv-vmas-2026-breaks-beyonce-tie-debuts-patient-zero-rcna600112',
          'Taylor Swift surpasses Beyoncé to become most decorated solo artist in MTV VMAs history',
          'NBC News',
          'read directly 2026-12-02. Supports the inaugural Artist Director Honors and Dakota Johnson presenting it.',
        ),
      ],
    }),
    appearance({
      slug: 'vmas-2026-video-of-the-year',
      kind: 'award_speech',
      title: 'Accepting Video of the Year for "The Fate of Ophelia" — 2026 VMAs',
      releasedOn: '2026-09-27',
      summary:
        'Video of the Year for "The Fate of Ophelia," her sixth win in the category by MTV\'s count. She dedicates it to the late Dolly Parton, "the ultimate showgirl."',
      youtubeId: 'd-uYZWQRPI0',
      channel: 'MTV',
      tags: ['Music'],
      sources: [
        upload({
          youtubeId: 'd-uYZWQRPI0',
          title: 'Taylor Swift Wins Video of the Year for "The Fate of Ophelia" | 2026 VMAs',
          channel: 'MTV',
          note: "official upload on MTV's own channel, the broadcaster of the ceremony (upload timestamp 2026-09-27T19:34:10-07:00) — oEmbed-verified 2026-12-02 (HTTP 200, author_name matches). Its description gives the sixth career win in the category and the dedication to Dolly Parton.",
        }),
        pressSource(
          'https://www.nbcnews.com/pop-culture/pop-culture-news/taylor-swift-mtv-vmas-2026-breaks-beyonce-tie-debuts-patient-zero-rcna600112',
          'Taylor Swift surpasses Beyoncé to become most decorated solo artist in MTV VMAs history',
          'NBC News',
          'read directly 2026-12-02. Supports the Video of the Year win, the dedication and the "ultimate showgirl" quote.',
        ),
      ],
    }),
    appearance({
      // Intake #7014. The clip went up on Nov. 19; the nominations themselves
      // were announced Nov. 16 (tloas moment 'showgirl-2027-grammy-nominations').
      slug: 'grammys-2027-nominations-announcement',
      kind: 'press_event',
      title: 'Announcing the 2027 GRAMMY nominees for Album and Song of the Year',
      releasedOn: '2026-11-16',
      summary:
        'Taylor reads out the nominees for Album of the Year and Song of the Year at the 69th GRAMMY Awards, two categories her own work is up for.',
      youtubeId: 'iRqlxTEgNlY',
      channel: 'GRAMMYS',
      attribution: "GRAMMYs — the Recording Academy's official YouTube channel",
      tags: ['Music'],
      sources: [
        upload({
          youtubeId: 'iRqlxTEgNlY',
          title:
            'TAYLOR SWIFT announces nominees for ALBUM OF THE YEAR & SONG OF THE YEAR for the 69th GRAMMY AWARDS',
          channel: 'GRAMMYS',
          note: "official upload on the Recording Academy's own channel (upload timestamp 2026-11-19T11:44:09-08:00) — oEmbed-verified 2026-12-02 (HTTP 200, author_name matches). That her own work is nominated in both categories is from the tloas moment 'showgirl-2027-grammy-nominations' and its sources.",
        }),
      ],
    }),
    // Lyric videos, all from her own channel. The album's went up together on
    // Oct. 5, 2025 (upload timestamps 16:15 to 17:10 Pacific), two days after
    // release; The Encore's four went up at 2026-09-25T17:01:38-07:00, the
    // evening the edition came out. Ids for the album tracks are the ones the
    // track records already carry (tracks/the-life-of-a-showgirl.mjs).
    channelVideo({
      slug: 'the-fate-of-ophelia-lyric-video',
      kind: 'lyric_video',
      title: 'The Fate of Ophelia (Lyric Video)',
      releasedOn: '2025-10-05',
      song: 'The Fate of Ophelia',
      summary:
        'The official lyric video for the lead single, posted to her channel on Oct. 5, 2025, the same day as the music video.',
      id: 'rbmdfEQODOw',
      uploadTitle: 'Taylor Swift - The Fate of Ophelia (Lyric Video)',
    }),
    channelVideo({
      slug: 'father-figure-lyric-video',
      kind: 'lyric_video',
      title: 'Father Figure (Lyric Video)',
      releasedOn: '2025-10-05',
      song: 'Father Figure',
      summary:
        'The official lyric video for "Father Figure," posted to her channel on Oct. 5, 2025, two days after the album.',
      id: '98SmlWOKuME',
      uploadTitle: 'Taylor Swift - Father Figure (Lyric Video)',
    }),
    channelVideo({
      slug: 'eldest-daughter-lyric-video',
      kind: 'lyric_video',
      title: 'Eldest Daughter (Lyric Video)',
      releasedOn: '2025-10-05',
      song: 'Eldest Daughter',
      summary:
        'The official lyric video for "Eldest Daughter," posted to her channel on Oct. 5, 2025, two days after the album.',
      id: 'HwQnW_ZRKhc',
      uploadTitle: 'Taylor Swift - Eldest Daughter (Lyric Video)',
    }),
    channelVideo({
      slug: 'ruin-the-friendship-lyric-video',
      kind: 'lyric_video',
      title: 'Ruin the Friendship (Lyric Video)',
      releasedOn: '2025-10-05',
      song: 'Ruin the Friendship',
      summary:
        'The official lyric video for "Ruin the Friendship," posted to her channel on Oct. 5, 2025, two days after the album.',
      id: 'WQCPl5rTMDQ',
      uploadTitle: 'Taylor Swift - Ruin The Friendship (Lyric Video)',
    }),
    channelVideo({
      slug: 'actually-romantic-lyric-video',
      kind: 'lyric_video',
      title: 'Actually Romantic (Lyric Video)',
      releasedOn: '2025-10-05',
      song: 'Actually Romantic',
      summary:
        'The official lyric video for "Actually Romantic," posted to her channel on Oct. 5, 2025, two days after the album.',
      id: 'FnEg1RgmqO4',
      uploadTitle: 'Taylor Swift - Actually Romantic (Lyric Video)',
    }),
    channelVideo({
      slug: 'wish-list-lyric-video',
      kind: 'lyric_video',
      title: 'Wish List (Lyric Video)',
      releasedOn: '2025-10-05',
      song: 'Wish List',
      summary:
        'The official lyric video for "Wish List," posted to her channel on Oct. 5, 2025, two days after the album.',
      id: 'wqgUzLHgNMI',
      uploadTitle: 'Taylor Swift - Wi$h Li$t (Lyric Video)',
    }),
    channelVideo({
      slug: 'wood-lyric-video',
      kind: 'lyric_video',
      title: 'Wood (Lyric Video)',
      releasedOn: '2025-10-05',
      song: 'Wood',
      summary:
        'The official lyric video for "Wood," posted to her channel on Oct. 5, 2025, two days after the album.',
      id: '6m50keINEOI',
      uploadTitle: 'Taylor Swift - Wood (Lyric Video)',
    }),
    channelVideo({
      slug: 'cancelled-lyric-video',
      kind: 'lyric_video',
      title: 'Cancelled! (Lyric Video)',
      releasedOn: '2025-10-05',
      song: 'Cancelled!',
      summary:
        'The official lyric video for "Cancelled!," posted to her channel on Oct. 5, 2025, two days after the album.',
      id: 'F-5XoUZ42Tc',
      uploadTitle: 'Taylor Swift - CANCELLED! (Lyric Video)',
    }),
    channelVideo({
      slug: 'honey-lyric-video',
      kind: 'lyric_video',
      title: 'Honey (Lyric Video)',
      releasedOn: '2025-10-05',
      song: 'Honey',
      summary:
        'The official lyric video for "Honey," posted to her channel on Oct. 5, 2025, two days after the album.',
      id: '4-EzK5UB40U',
      uploadTitle: 'Taylor Swift - Honey (Lyric Video)',
    }),
    channelVideo({
      slug: 'the-life-of-a-showgirl-title-track-lyric-video',
      kind: 'lyric_video',
      title: 'The Life of a Showgirl (Lyric Video)',
      releasedOn: '2025-10-05',
      song: 'The Life of a Showgirl',
      summary:
        'The official lyric video for the title track, her duet with Sabrina Carpenter, posted to her channel on Oct. 5, 2025, two days after the album.',
      id: 'OU6362Nggg0',
      uploadTitle: 'Taylor Swift - The Life of a Showgirl (Feat. Sabrina Carpenter) (Lyric Video)',
    }),
    channelVideo({
      slug: 'patient-zero-lyric-video',
      kind: 'lyric_video',
      title: 'Patient Zero (Lyric Video)',
      releasedOn: '2026-09-25',
      song: 'Patient Zero',
      summary:
        'The official lyric video for "Patient Zero," posted to her channel on Sept. 25, 2026, the day The Encore came out and four days before the music video.',
      id: 'BpR280fXISA',
      uploadTitle: 'Taylor Swift - Patient Zero (Official Lyric Video)',
    }),
    channelVideo({
      slug: 'cleveland-lyric-video',
      kind: 'lyric_video',
      title: 'Cleveland! (Lyric Video)',
      releasedOn: '2026-09-25',
      song: 'Cleveland!',
      summary:
        'The official lyric video for "Cleveland!," one of the four new songs on The Encore, posted to her channel on Sept. 25, 2026, the day the edition came out.',
      id: 'jfVVXYTZykw',
      uploadTitle: 'Taylor Swift - Cleveland! (Official Lyric Video)',
    }),
    channelVideo({
      // Intake #5237.
      slug: 'pink-clouding-lyric-video',
      kind: 'lyric_video',
      title: 'Pink Clouding (Lyric Video)',
      releasedOn: '2026-09-25',
      song: 'Pink Clouding',
      summary:
        'The official lyric video for "Pink Clouding," one of the four new songs on The Encore, posted to her channel on Sept. 25, 2026, the day the edition came out.',
      id: 'kXOKQCtttbw',
      uploadTitle: 'Taylor Swift - Pink Clouding (Official Lyric Video)',
    }),
    channelVideo({
      // Intake #5238.
      slug: 'babylon-lyric-video',
      kind: 'lyric_video',
      title: 'Babylon (Lyric Video)',
      releasedOn: '2026-09-25',
      song: 'Babylon',
      summary:
        'The official lyric video for "Babylon," one of the four new songs on The Encore, posted to her channel on Sept. 25, 2026, the day the edition came out.',
      id: 'tZnNLoPKriU',
      uploadTitle: 'Taylor Swift - Babylon (Official Lyric Video)',
    }),
    // The other three "Opalite" remix visualizers. Her channel posted all four
    // within seconds of each other (upload timestamps 2026-02-23T11:30 Pacific),
    // the BUNT. remix above among them.
    channelVideo({
      slug: 'opalite-chris-lake-remix-visualizer',
      kind: 'visualizer',
      title: 'Opalite (Chris Lake Remix) (Visualizer)',
      releasedOn: '2026-02-23',
      song: 'Opalite',
      summary:
        'Official visualizer for the Chris Lake remix of "Opalite," posted to her channel on Feb. 23, 2026.',
      id: 'ZeiAo9SeDE8',
      uploadTitle: 'Taylor Swift - Opalite (Chris Lake Remix) (Visualizer)',
    }),
    channelVideo({
      slug: 'opalite-skream-remix-visualizer',
      kind: 'visualizer',
      title: 'Opalite (Skream Remix) (Visualizer)',
      releasedOn: '2026-02-23',
      song: 'Opalite',
      summary:
        'Official visualizer for the Skream remix of "Opalite," posted to her channel on Feb. 23, 2026.',
      id: 'K3jkKvnemws',
      uploadTitle: 'Taylor Swift - Opalite (Skream Remix) (Visualizer)',
    }),
    channelVideo({
      slug: 'opalite-ely-oaks-remix-visualizer',
      kind: 'visualizer',
      title: 'Opalite (Ely Oaks Remix) (Visualizer)',
      releasedOn: '2026-02-23',
      song: 'Opalite',
      summary:
        'Official visualizer for the Ely Oaks remix of "Opalite," posted to her channel on Feb. 23, 2026.',
      id: 'wNYl89BsIyg',
      uploadTitle: 'Taylor Swift - Opalite (Ely Oaks Remix) (Visualizer)',
    }),
  ],
};
