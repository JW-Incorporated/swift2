// Vault content — evermore era.
//
// Three wavetop months: Dec 2020 (evermore's own release), Apr 2021
// (Fearless (Taylor's Version) released) and Nov 2021 (Red (Taylor's
// Version) released) — both TV re-releases fall in evermore's date range
// per their actual release dates, same pattern as Speak Now TV / 1989 TV
// falling in the Midnights era (see midnights.mjs). Every claim verified
// against its cited source directly. See
// docs/marketing/content-framework-2026-07-03.md for the no-fabrication
// rule and the light-touch (link-first) authoring model this follows.
//
export default {
  eraSlug: 'evermore',
  items: [
    {
      year: 2020,
      month: 12,
      day: 26,
      category: 'business',
      slug: 'evermore-makes-her-the-first-artist-to-top-both-charts-at-once-twice',
      title: 'evermore makes her the first artist to top both charts at once — twice',
      snippet:
        "Her eighth No. 1 album, with 'willow' also debuting at No. 1 — the only artist ever to pull off that double feat twice, let alone in the same year.",
      sourceUrl: 'https://www.billboard.com/pro/taylor-swift-willow-debut-number-one-hot-100/',
      thumbnailUrl: 'https://lede-admin.stereogum.com/wp-content/uploads/sites/64/2025/12/Taylor-Swift-Willow.jpg?w=2880',
      moment: {
        context:
          'On charts dated Dec. 26, 2020, "willow" opened at No. 1 with 30 million U.S. streams and 59,000 downloads while evermore launched atop the Billboard 200 — an exact repeat of what "cardigan" and folklore had done that August, and no other artist had ever pulled off the double debut twice.\n\nIt was her seventh Hot 100 No. 1 and only her third No. 1 debut, after "Shake It Off" and "cardigan." The chart footnote is almost as good: "willow" fell to No. 38 the following week, at the time the steepest drop from a No. 1 debut in Hot 100 history.',
        sources: [
          {
            outlet: 'Billboard',
            url: 'https://www.billboard.com/pro/taylor-swift-willow-debut-number-one-hot-100/',
          },
          {
            outlet: 'Stereogum',
            url: 'https://stereogum.com/2482727/the-number-ones-taylor-swifts-willow/columns/the-number-ones',
          },
        ],
        photos: [
          {
            url: 'https://lede-admin.stereogum.com/wp-content/uploads/sites/64/2025/12/Taylor-Swift-Willow.jpg?w=2880',
            credit: 'Stereogum',
            // Focal point set by viewing: she stands center-frame in the field,
            // face just below the tree line at ~57% height.
            focalPoint: '50% 57%',
          },
          // Photo pass #762 (2026-07-18): still from the official "willow"
          // music video — the glass-box scene, the single whose No. 1 debut
          // made this chart double. oEmbed-verified the video (RsEZmictANA)
          // belongs to the official @TaylorSwift channel; i.ytimg.com is
          // YouTube's own CDN; curl 200 image/jpeg 1280x720, downloaded and
          // vision-confirmed.
          {
            url: 'https://i.ytimg.com/vi/RsEZmictANA/maxresdefault.jpg',
            credit: 'Still from the official "willow" music video (dir. Taylor Swift), Republic Records, via YouTube',
            caption: 'Inside the glass box in the self-directed "willow" video — the single that opened at No. 1 the same week evermore topped the Billboard 200.',
            kind: 'archival',
            // Focal point set by viewing: both faces sit in the top quarter of
            // the frame — hers left, his right — so bias the crop high.
            focalPoint: '48% 20%',
          },
        ],
      },
    },
    {
      year: 2020,
      month: 12,
      day: 11,
      category: 'music',
      slug: 'willow-and-the-spell-its-supposed-to-sound-like',
      title: "willow, and the spell it's supposed to sound like",
      snippet: 'Taylor\'s own description: it "sounds like casting a spell to make someone fall in love with you."',
      sourceUrl: 'https://en.wikipedia.org/wiki/Willow_(song)',
      thumbnailUrl: 'https://upload.wikimedia.org/wikipedia/en/9/9a/Taylor_Swift_-_Willow.png',
      moment: {
        context:
          'Full quote: "Willow is about intrigue, desire, and the complexity that goes into wanting someone." The music arrived almost by accident: Aaron Dessner had an instrumental sketch he called "Westerly," named for Taylor\'s Rhode Island home, and sent it over without expecting anything back — she wrote the entire song to it within the hour.\n\nThe self-directed video (her third) picks up exactly where "cardigan" left off, following a golden thread through an enchanted forest, and the single later spawned a full coven of official remixes: "dancing witch," "lonely witch," and "moonlit witch" versions.',
        sources: [
          { outlet: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Willow_(song)' },
          {
            outlet: 'Rolling Stone',
            url: 'https://www.rollingstone.com/music/music-features/aaron-dessner-interview-taylor-swift-evermore-1105853/',
          },
        ],
        photos: [
          {
            url: 'https://upload.wikimedia.org/wikipedia/en/9/9a/Taylor_Swift_-_Willow.png',
            focalPoint: '47% 52%',
            credit: 'Republic Records',
          },
        ],
      },
    },
    {
      year: 2020,
      month: 12,
      day: 11,
      category: 'music',
      slug: 'no-body-no-crime-a-murder-ballad-with-haim',
      title: 'no body, no crime, a murder ballad with HAIM',
      snippet:
        'A fictional murder mystery, complete with a cheating husband, a framed mistress, and a sister for an alibi.',
      sourceUrl: 'https://en.wikipedia.org/wiki/No_Body,_No_Crime',
      thumbnailUrl: 'https://i.ytimg.com/vi/IEPomqor2A8/hqdefault.jpg',
      // Video backfill 2026-12-02: the official upload on Taylor Swift's own channel
      // (oEmbed-verified: HTTP 200, allowlisted author).
      video: {
        youtubeId: 'IEPomqor2A8',
        title: 'Taylor Swift - no body, no crime (Official Lyric Video) ft. HAIM',
      },
      moment: {
        context:
          'The victim is named Este, after Este Haim — Taylor sent her the track and asked if she and sister Danielle would sing on it. They said yes immediately.\n\nTaylor had written the song entirely alone while deep in a true-crime documentary and podcast phase, then sent Aaron Dessner a voice memo of the finished thing; the production leans all the way into its country staging, harmonica courtesy of Josh Kaufman. It even went to country radio as a single in January 2021, and when HAIM opened Eras Tour shows in 2023, it bumped "\'tis the damn season" to become the evermore set\'s opener.',
        sources: [
          { outlet: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/No_Body,_No_Crime' },
          {
            outlet: 'Rolling Stone',
            url: 'https://www.rollingstone.com/music/music-features/aaron-dessner-interview-taylor-swift-evermore-1105853/',
          },
          // Merged (issue #616 dedup) from the now-deleted duplicate
          // `evermore-no-body-no-crime` stub — backs the Eras Tour
          // live-debut photo below.
          {
            outlet: 'Guitar.com',
            url: 'https://guitar.com/news/music-news/taylor-swift-haim-no-body-no-crime/',
            source_title: 'Watch Taylor Swift\'s live debut of No Body, No Crime with Haim',
            publisher: 'Guitar.com',
            source_type: 'reputable_press',
            accessed_at: '2026-08-11',
            reliability_score: 3,
          },
          {
            outlet: 'YouTube — Taylor Swift',
            url: 'https://www.youtube.com/watch?v=IEPomqor2A8',
            source_title: 'Taylor Swift - no body, no crime (Official Lyric Video) ft. HAIM',
            publisher: 'Taylor Swift',
            source_type: 'official',
            accessed_at: '2026-12-02',
            reliability_score: 5,
            notes:
              "The channel's own upload, the moment's `video`. oEmbed-verified 2026-12-02 (HTTP 200, author Taylor Swift).",
          },
        ],
        // Official lyric-video still from the oEmbed-verified Taylor Swift
        // channel, downloaded and vision-confirmed.
        photos: [
          {
            url: 'https://i.ytimg.com/vi/IEPomqor2A8/hqdefault.jpg',
            focalPoint: '50% 50%',
            credit: 'Republic Records / YouTube (official "no body, no crime" lyric video still)',
            kind: 'video-still',
          },
          // Merged (issue #616 dedup) from the now-deleted duplicate
          // `evermore-no-body-no-crime` stub, where photo pass #762
          // (2026-07-31) had verified it: the song's live debut with HAIM,
          // billboard.com's own CDN (outlet-CDN rule), curl HTTP 200 +
          // image/jpeg, vision-confirmed — matches the Eras Tour opener
          // detail in the context above.
          {
            url: 'https://www.billboard.com/wp-content/uploads/2023/07/taylor-swift-haim-eras-tour-2023-billboard-1548.jpg',
            focalPoint: '55% 22%',
            credit: 'Mat Hayward/TAS23/Getty Images, via Billboard',
            caption:
              'Taylor Swift performs "no body, no crime" with HAIM (Este on bass, Danielle on electric guitar) at Lumen Field in Seattle, July 22, 2023 — the song\'s live debut.',
            kind: 'primary',
          },
        ],
      },
    },
    {
      year: 2020,
      month: 12,
      day: 11,
      category: 'music',
      // Cross-link (crosslink-opportunity, 2026-08-13): the song page for
      // "marjorie" — same subject (grandmother Marjorie Finlay), same day.
      relatedIds: ['moment:vault-evermore-marjorie-for-her-grandmother'],
      slug: 'marjorie-sung-back-by-her-grandmothers-own-voice',
      title: "marjorie, sung back by her grandmother's own voice",
      snippet: "A tribute to her grandmother, the opera singer Marjorie Finlay — and, in the outro, literally her voice.",
      sourceUrl: 'https://en.wikipedia.org/wiki/Marjorie_(song)',
      thumbnailUrl: 'https://i.ytimg.com/vi/hP6QpMeSG6s/hqdefault.jpg',
      // Video backfill 2026-12-02: the official upload on Taylor Swift's own channel
      // (oEmbed-verified: HTTP 200, allowlisted author).
      video: {
        youtubeId: 'hP6QpMeSG6s',
        title: 'Taylor Swift - marjorie (Official Lyric Video)',
      },
      moment: {
        context:
          "Taylor gave producer Aaron Dessner her grandmother's old opera recordings to build the track around; Marjorie's soprano appears woven into the song itself, answering the line \"if I didn't know better, I'd think you were singing to me now.\"\n\nDessner called it \"one of the most experimental songs on the album — it doesn't sound that way, but when you pick apart the layers underneath it, it's pretty interesting\": beneath the hush sit synthesizers, pizzicato strings, and a rhythm bed built from software that reshuffles sampled sounds into randomized patterns. On the Eras Tour, crowds raised their phone flashlights for it nightly — a tribute to a grandmother most of them never heard sing.",
        sources: [
          { outlet: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Marjorie_(song)' },
          {
            outlet: 'Rolling Stone',
            url: 'https://www.rollingstone.com/music/music-features/aaron-dessner-interview-taylor-swift-evermore-1105853/',
          },
          {
            outlet: 'YouTube — Taylor Swift',
            url: 'https://www.youtube.com/watch?v=hP6QpMeSG6s',
            source_title: 'Taylor Swift - marjorie (Official Lyric Video)',
            publisher: 'Taylor Swift',
            source_type: 'official',
            accessed_at: '2026-12-02',
            reliability_score: 5,
            notes:
              "The channel's own upload, the moment's `video`. oEmbed-verified 2026-12-02 (HTTP 200, author Taylor Swift).",
          },
        ],
        // Real-photo pass (2026-07-09): official lyric video still, id verified
        // via YouTube oEmbed (title + @TaylorSwift channel). The thumbnail is a
        // photograph of Marjorie Finlay herself. URL verified HTTP 200 + image/jpeg.
        photos: [
          {
            url: 'https://i.ytimg.com/vi/hP6QpMeSG6s/hqdefault.jpg',
            focalPoint: '33% 40%',
            credit: 'Republic Records / YouTube (official lyric video still)',
            caption:
              'Still from the official "marjorie" lyric video — a photograph of Marjorie Finlay herself — via the video\'s YouTube thumbnail.',
            kind: 'archival',
          },
        ],
      },
    },
    {
      // Cross-link (Stage 3, 2026-08-13): the William Bowery pseudonym thread
      // — the title track he wrote the bridge for, and the Kimmel interview
      // that confirmed his identity.
      relatedIds: [
        'moment:vault-evermore-the-evermore-title-tracks-bridge-written-after-the-fact-by-b',
        'moment:vault-evermore-on-kimmel-three-days-after-evermore-how-the-secret-held',
      ],
      year: 2020,
      month: 12,
      day: 11,
      category: 'music',
      slug: 'champagne-problems-a-fictional-proposal-gone-wrong',
      title: 'champagne problems, a fictional proposal gone wrong',
      snippet: 'A Christmas-party engagement, planned in secret and turned down on the spot — entirely invented, co-written with Joe Alwyn under his William Bowery pseudonym.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Champagne_Problems_(Taylor_Swift_song)',
      thumbnailUrl: 'https://i.ytimg.com/vi/wMpqCRF7TKg/hqdefault.jpg',
      // Video backfill 2026-12-02: the official upload on Taylor Swift's own channel
      // (oEmbed-verified: HTTP 200, allowlisted author).
      video: {
        youtubeId: 'wMpqCRF7TKg',
        title: 'Taylor Swift - champagne problems (Official Lyric Video)',
      },
      moment: {
        context:
          'Taylor described it simply as a story about "two college sweethearts" — a character study, not autobiography. She wrote it with Joe Alwyn (as William Bowery) during the September 2020 sessions at Long Pond that were being filmed for the folklore documentary, with Aaron Dessner producing the spare, oom-pah-tinged piano ballad.\n\nDespite never being released as a single, it reached No. 21 on the Hot 100 — and on the Eras Tour it became a nightly event anyway, consistently drawing extended ovations from the crowd.',
        sources: [
          { outlet: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Champagne_Problems_(Taylor_Swift_song)' },
          {
            outlet: 'Slate',
            url: 'https://slate.com/culture/2020/12/taylor-swift-evermore-review-new-album-track-by-track.html',
          },
          {
            outlet: 'YouTube — Taylor Swift',
            url: 'https://www.youtube.com/watch?v=wMpqCRF7TKg',
            source_title: 'Taylor Swift - champagne problems (Official Lyric Video)',
            publisher: 'Taylor Swift',
            source_type: 'official',
            accessed_at: '2026-12-02',
            reliability_score: 5,
            notes:
              "The channel's own upload, the moment's `video`. oEmbed-verified 2026-12-02 (HTTP 200, author Taylor Swift).",
          },
        ],
        // Real-photo pass (2026-07-09): official lyric video still, id verified
        // via YouTube oEmbed (title + @TaylorSwift channel). URL verified
        // HTTP 200 + image/jpeg.
        photos: [
          {
            url: 'https://i.ytimg.com/vi/wMpqCRF7TKg/hqdefault.jpg',
            credit: 'Republic Records / YouTube (official lyric video still)',
            caption: 'Still from the official "champagne problems" lyric video, via the video\'s YouTube thumbnail.',
            kind: 'archival',
            // Focal point set by viewing: the champagne flute stands just left
            // of center, its bowl at mid-frame.
            focalPoint: '46% 52%',
          },
          // Photo pass #762 (2026-07-18): the song's co-writer — Joe Alwyn
          // wrote it with her under the William Bowery pseudonym (era context;
          // a 2018 portrait, not from the sessions). Commons license
          // API-verified CC BY-SA 2.0 (Greg2600); curl 200 image/jpeg
          // 1249x1665, downloaded and vision-confirmed.
          {
            url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/ff/Joe_Alwyn-2018.jpg/960px-Joe_Alwyn-2018.jpg',
            credit: 'Greg2600, Wikimedia Commons (CC BY-SA 2.0) — Joe Alwyn, December 2018',
            caption: 'Joe Alwyn — credited as "William Bowery," he wrote the fictional turned-down proposal with her during the September 2020 Long Pond sessions.',
            kind: 'archival',
            // Focal point set by viewing: tight head-and-shoulders portrait,
            // face filling the frame, eyes just above center.
            focalPoint: '50% 45%',
          },
        ],
      },
    },
    {
      year: 2020,
      month: 12,
      day: 11,
      category: 'music',
      slug: 'coney-island-a-duet-built-for-the-national',
      title: 'coney island, a duet built for The National',
      snippet: 'A breakup told from both sides, with The National\'s Matt Berninger trading verses with her over a slow, aching duet.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Coney_Island_(Taylor_Swift_song)',
      thumbnailUrl: 'https://upload.wikimedia.org/wikipedia/en/c/c7/Coney_island_cover.jpeg',
      moment: {
        context:
          'The Dessner brothers built the instrumental and heard Berninger\'s voice in it immediately; Berninger recorded his half at Knobworld in Los Angeles while Taylor recorded hers at Long Pond in the Hudson Valley, never in the same room.\n\nThe words are another William Bowery co-write — Joe Alwyn trading breakup perspectives with her — and Aaron Dessner happily conceded the result cuts both ways: "it does really feel like Taylor, obviously, since she and William Bowery wrote all the words, but it also feels like a National song in a good way." She performed it live only three times on the Eras Tour, including a Sydney mashup with "White Horse" alongside Sabrina Carpenter.',
        sources: [
          { outlet: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Coney_Island_(Taylor_Swift_song)' },
          {
            outlet: 'Rolling Stone',
            url: 'https://www.rollingstone.com/music/music-features/aaron-dessner-interview-taylor-swift-evermore-1105853/',
          },
        ],
        photos: [
          {
            url: 'https://upload.wikimedia.org/wikipedia/en/c/c7/Coney_island_cover.jpeg',
            focalPoint: '50% 42%',
            credit: 'Republic Records',
          },
        ],
      },
    },
    {
      year: 2021,
      month: 4,
      day: 18,
      category: 'business',
      significance: 'defining', // the first proof the Taylor's Version project would actually work commercially (docs/decisions.md, 2026-07-19)
      threadIds: ['taylors-version'],
      // Cross-link (Stage 3, 2026-07-27): sibling "Fearless (Taylor's
      // Version)" moments.
      relatedIds: [
        'moment:vault-reputation-my-worst-case-scenario-scooter-braun-buys-big-machine-and-he',
        'moment:vault-ttpd-all-of-the-music-ive-ever-made-now-belongs-to-me',
        'moment:vault-evermore-a-sepia-fearless-taylors-version-cover-with-a-love-story-eas',
        'moment:vault-evermore-fearless-taylors-version-26-songs-six-from-the-vault',
        'moment:vault-evermore-red-gets-its-do-over-red-taylors-version-opens-at-no-1',
      ],
      slug: 'fearless-taylors-version-is-the-first-re-recorded-album-ever-to-hit-no-1',
      title: 'Fearless (Taylor\'s Version) is the first re-recorded album ever to hit No. 1',
      // Era-timeline milestone (stage 2b, 2026-07-19): derived MILESTONES
      // now come from these markers — legacy id kept for stability.
      milestone: { id: "m-ever-2", label: "First re-record hits #1", kind: "award" },
      snippet:
        '291,000 units in week one — her ninth No. 1 album, tying Madonna, and the first re-recorded album in Billboard 200 history to top the chart.',
      sourceUrl: 'https://www.billboard.com/articles/news/9558306/taylor-swift-fearless-taylors-version-tops-billboard-200/',
      thumbnailUrl:
        'https://www.billboard.com/wp-content/uploads/2021/04/Taylor-Swift-fearless-album-art-cr-Beth-Garrabrant-billboard-1548-1617974680.jpg?w=942&h=628&crop=1',
      moment: {
        context:
          'Beyond the headline record, the numbers were era-defining: 179,000 of the 291,000 units were pure album sales — the biggest sales week for any album since folklore — and its 143 million on-demand streams gave a country album by a woman its largest streaming week ever.\n\nIt also made her the first woman in the Billboard 200\'s 65-year history to land three new No. 1 albums in under 12 months, following folklore and evermore. The Madonna tie put her at nine chart-toppers, second among women only to Barbra Streisand\'s eleven.\n\nThe six From the Vault tracks weren\'t announced in a press release: days ahead of release, she posted a 30-second video of scrambled letters, and fans decoded the full track list — Keith Urban feature included — hours before she confirmed it herself.\n\nThe record mattered as much for what it started as for the chart line. Released April 9, 2021 — less than two years after Scooter Braun\'s Big Machine purchase took her original masters — Fearless (Taylor\'s Version) was the first of the note-for-note re-recordings she had pledged to make, and its No. 1 debut was the proof of concept the whole project needed: fans would follow her to the new versions in numbers big enough to top the chart. It rebuilt the 2008 album across 26 tracks, six of them "From the Vault" songs written in the Fearless era but never released, and brought in guests the original never had — Keith Urban on "That\'s When" and "We Were Happy," Maren Morris on "You All Over Me." Every re-recording that followed — Red, Speak Now, 1989 — measured itself against the template this one set.',
        sources: [
          {
            outlet: 'Billboard',
            url: 'https://www.billboard.com/articles/news/9558306/taylor-swift-fearless-taylors-version-tops-billboard-200/',
          },
          {
            outlet: 'Forbes',
            url: 'https://www.forbes.com/sites/hughmcintyre/2021/04/18/taylor-swift-charts-her-ninth-no-1-album-in-the-us-with-fearless-taylors-version/',
          },
          {
            outlet: 'Rolling Stone',
            url: 'https://www.rollingstone.com/music/music-news/taylor-swift-fearless-taylors-version-track-list-keith-urban-1150599/',
            source_title: "Taylor Swift Reveals 'Fearless (Taylor's Version)' Track List, Including Keith Urban Duet",
            publisher: 'Rolling Stone',
            source_type: 'reputable_press',
            accessed_at: '2026-07-19',
            reliability_score: 4,
          },
        ],
        // Photo-depth pass (2026-07-18, #ten-defining-events-round-2): this was a
        // chart-only story with no accompanying live event, so the real, on-topic,
        // non-duplicate photo pool is genuinely thin — one additional Beth
        // Garrabrant press portrait from the same era, used by Billboard in its
        // own Fearless (Taylor's Version) chart coverage. Verified HTTP 200 +
        // image/jpeg this session; other outlets' "Fearless" chart-story photos
        // (Forbes in particular) turned out to be unrelated stock shots from
        // other eras when checked visually, so they were left out rather than
        // used misleadingly.
        photos: [
          {
            url: 'https://www.billboard.com/wp-content/uploads/2021/04/Taylor-Swift-fearless-album-art-cr-Beth-Garrabrant-billboard-1548-1617974680.jpg?w=942&h=628&crop=1',
            credit: 'Beth Garrabrant',
            // Focal point set by viewing: Billboard's wide crop of the sepia
            // cover art — her profile sits right of center, eyes at ~40% height,
            // hair streaming left.
            focalPoint: '63% 40%',
          },
          // Photo pass #762 (2026-07-18): still from the official "Mr.
          // Perfectly Fine" lyric video — the tuxedo-in-fog title card of the
          // biggest From the Vault track of this record-setting release week.
          // oEmbed-verified the video (rFjJs6ZjPe8) belongs to the official
          // @TaylorSwift channel; i.ytimg.com is YouTube's own CDN; curl 200
          // image/jpeg 1280x720, downloaded and vision-confirmed.
          {
            url: 'https://i.ytimg.com/vi/rFjJs6ZjPe8/maxresdefault.jpg',
            credit: 'Still from the official "Mr. Perfectly Fine (Taylor\'s Version) (From The Vault)" lyric video, Republic Records, via YouTube',
            caption: 'The faceless tuxedo of "Mr. Perfectly Fine" — the vault cut that led the album\'s 291,000-unit record week.',
            kind: 'archival',
            // Focal point set by viewing: the tuxedo stands dead center in the
            // fog with the title above; crop reads best just above center.
            focalPoint: '50% 45%',
          },
          {
            url: 'https://www.billboard.com/wp-content/uploads/2020/12/03-taylor-swift-press-cr-Beth-Garrabrant-2020-billboard-1548-1607617377.jpg?w=1024',
            focalPoint: '60% 26%',
            credit: 'Beth Garrabrant, via Billboard',
            caption:
              "A Beth Garrabrant press portrait of Taylor from the same era, used by Billboard to illustrate its coverage of Fearless (Taylor's Version) holding its chart position months after release.",
            kind: 'archival',
          },
          // Photo pass 2026-07-19 (bulk-to-6+, docs/decisions.md): the prior
          // pass called this pool "genuinely thin" — re-challenged per
          // Joey's direction. 4 more real, verified, on-topic photos found:
          // the two featured vault-track guests, the official cover, and
          // the original 2010 era this record re-recorded. All curl 200.
          {
            url: 'https://upload.wikimedia.org/wikipedia/en/5/5b/Fearless_%28Taylor%27s_Version%29_%282021_album_cover%29_by_Taylor_Swift.png',
            focalPoint: '55% 50%',
            credit: 'Republic Records (official album cover)',
            caption: 'The official Fearless (Taylor\'s Version) cover art, released April 9, 2021.',
            kind: 'primary',
          },
          {
            url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1d/FearlessPrudentialCentMay2010.jpg/330px-FearlessPrudentialCentMay2010.jpg',
            focalPoint: '58% 20%',
            credit: 'itslex94, Wikimedia Commons (CC BY-SA 2.0)',
            caption: 'Taylor on the original Fearless Tour in May 2010 — the era this record-breaking 2021 re-record revisited eleven years later.',
            kind: 'archival',
          },
          {
            url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/d7/Keith_Urban_2020.jpg/1280px-Keith_Urban_2020.jpg',
            focalPoint: '52% 16%',
            credit: 'Shawn Miller / Library of Congress (CC0)',
            caption: 'Keith Urban in 2020, months before joining Taylor on "That\'s When," one of six From the Vault tracks that drove the record-setting week.',
            kind: 'reference',
          },
          {
            url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/65/Maren_Morris_2019_by_Glenn_Francis.jpg/1280px-Maren_Morris_2019_by_Glenn_Francis.jpg',
            focalPoint: '54% 20%',
            credit: '© Glenn Francis, PacificProDigital.com (CC BY-SA 4.0)',
            caption: 'Maren Morris in 2019, featured on the vault track "You All Over Me," released ahead of the full album.',
            kind: 'reference',
          },
        ],
      },
    },
    {
      year: 2021,
      month: 11,
      day: 22,
      category: 'business',
      significance: 'defining', // an unprecedented chart record for a song fans had wanted for a decade (docs/decisions.md, 2026-07-19)
      relatedIds: ['moment:vault-midnights-all-too-well-the-short-film-wins-the-grammy-that-makes-her-a', 'moment:vault-evermore-red-gets-its-do-over-red-taylors-version-opens-at-no-1'],
      slug: 'all-too-well-10-minute-version-becomes-the-longest-song-ever-to-hit-no-1',
      title: 'All Too Well (10 Minute Version) becomes the longest song ever to hit No. 1',
      // Era-timeline milestone (stage 2b, 2026-07-19): derived MILESTONES
      // now come from these markers — legacy id kept for stability.
      milestone: { id: "m-ever-3", label: "ATW (10 Min) hits #1", kind: "award" },
      snippet:
        '10 minutes and 13 seconds — beating a nearly 50-year-old record held by Don McLean\'s "American Pie." Taylor\'s own reaction: "You guys sent a 10-minute song to Number One for the first time in history."',
      sourceUrl: 'https://www.guinnessworldrecords.com/news/2021/11/taylor-swifts-10-minute-all-too-well-is-longest-song-to-reach-no-1-683614',
      thumbnailUrl:
        'https://i.ytimg.com/vi/tollGa3S0o8/maxresdefault.jpg',
      moment: {
        context:
          'At 10:13 it dethroned Don McLean\'s 8:37 "American Pie," which had held the mark since January 1972 — and the record fell as part of a broader rout, with Red (Taylor\'s Version) landing 26 songs on the Hot 100 at once, the most simultaneous new entries since the chart began in 1958 — a mark that stood until 2023. The two versions of "All Too Well" combined for 54.4 million U.S. Spotify streams in the debut week alone.\n\nThe momentum was carefully built: an SNL performance, the self-directed short film starring Sadie Sink and Dylan O\'Brien, and a surprise acoustic appearance at a Manhattan theater screening all landed within days of the album.\n\nBoth the song and its parent album debuted at No. 1 in the same week — "twin No. 1 chart debuts," per Variety — with Red (Taylor\'s Version) entering the Billboard 200 on top and the ten-minute cut bowing at No. 1 on the Hot 100, an unusually direct payoff for a track fans had spent nearly a decade asking her to release in full. The version was a "From the Vault" recording, a restored expansion of the 5:29 song from 2012\'s Red, and Taylor leaned the entire promotional push on it: she performed the full ten minutes on Saturday Night Live on Nov. 13, 2021 — one of the longest musical performances in the show\'s history — premiered the self-directed short film in New York, and surprised the theater audience with an acoustic set. The record it broke had stood since January 1972, so a fifty-year-old benchmark fell to a song most listeners already knew by heart.',
        sources: [
          {
            outlet: 'Guinness World Records',
            url: 'https://www.guinnessworldrecords.com/news/2021/11/taylor-swifts-10-minute-all-too-well-is-longest-song-to-reach-no-1-683614',
          },
          {
            outlet: 'Rolling Stone',
            url: 'https://www.rollingstone.com/music/music-news/taylor-swift-all-too-well-longest-number-one-billboard-1261579/',
          },
          {
            outlet: 'Billboard',
            url: 'https://www.billboard.com/music/chart-beat/morgan-wallen-single-week-hot-100-record-36-songs-one-thing-at-a-time-1235285241/',
          },
          {
            outlet: 'Variety',
            url: 'https://variety.com/2021/music/news/taylor-swift-charts-album-single-all-too-well-red-taylors-version-1235117515/',
          },
          // YouTube-appearances research pass (2026-08-12): the SNL
          // performance this context already narrates, on Taylor's own
          // channel — oEmbed-verified. Sourced here rather than split into a
          // separate moment; Nov. 13, 2021 SNL is already covered by this
          // item, the Alaïa jumpsuit fashion item and the sketch-cameo item.
          // The performance also has its own videos/evermore.mjs record.
          {
            outlet: 'Billboard',
            url: 'https://www.billboard.com/music/pop/taylor-swift-snl-all-too-well-10-minute-version-performance-video-9659774/',
          },
          {
            outlet: 'YouTube — Taylor Swift',
            url: 'https://www.youtube.com/watch?v=nJr_8l0AEWE',
          },
        ],
        // Image-fix pass (2026-07-10): tickets #193/#147 — old Guinness URL was
        // a two-panel news collage (visible seam between the Red TV cover and a
        // premiere photo). Replaced with the Red (Taylor's Version) cover art
        // (single image, verified HTTP 200 + image/png this session).
        //
        // Photo-depth pass (2026-07-18, #ten-defining-events-round-2): added real
        // photos from the three promotional beats named in the context above (SNL
        // performance, short film, premiere). Every URL below downloaded and
        // viewed directly this session to confirm it shows what its caption
        // claims and isn't a placeholder/collage — the Guinness World Records
        // article's own photo was checked and rejected for exactly that reason
        // (the same two-panel collage flagged in the 2026-07-10 note above).
        // Each URL verified HTTP 200 + a real image/* content-type via curl.
        photos: [
          // Photo pass #762 (2026-07-18): still from All Too Well: The Short
          // Film — Sadie Sink and Dylan O'Brien forehead-to-forehead in the
          // car; the self-directed film is named in this page's context as a
          // driver of the record week (distinct image from the film's poster
          // used on the premiere page). oEmbed-verified the video
          // (tollGa3S0o8) belongs to the official @TaylorSwift channel;
          // i.ytimg.com is YouTube's own CDN; curl 200 image/jpeg 1280x720,
          // downloaded and vision-confirmed.
          {
            url: 'https://i.ytimg.com/vi/tollGa3S0o8/maxresdefault.jpg',
            credit: 'Still from "All Too Well: The Short Film" (dir. Taylor Swift), Republic Records, via YouTube',
            caption: "Sadie Sink and Dylan O'Brien in All Too Well: The Short Film — the self-directed film that helped push a 10-minute song to No. 1.",
            kind: 'archival',
            // Focal point set by viewing: the two faces meet at center frame,
            // slightly above the midline.
            focalPoint: '50% 40%',
          },
          {
            url: 'https://www.billboard.com/wp-content/uploads/2021/11/taylor-swift-snl-all-too-well-11142021-billboard-1548-1636905415.jpg?w=942&h=628&crop=1',
            focalPoint: '42% 42%',
            credit: 'Will Heath/NBC',
            caption:
              'Taylor performs "All Too Well (10 Minute Version)" for the first time on television, as musical guest on Saturday Night Live, Nov. 13, 2021 — part of the promotional run that carried the song to No. 1.',
            kind: 'primary',
          },
          {
            url: 'https://www.billboard.com/wp-content/uploads/2021/11/taylor-swift-all-too-well-premiere-2021-billboard-1548-1636758898.png?w=942&h=628&crop=1',
            focalPoint: '58% 28%',
            credit: 'Dimitrios Kambouris/Getty Images',
            caption:
              'Taylor at the "All Too Well" short film premiere, AMC Lincoln Square, New York City, Nov. 12, 2021 — the night she performed the 10-minute version live for the first time, before it played on SNL the next night.',
            kind: 'primary',
          },
          {
            url: 'https://jj-justjaredjr-media.s3.amazonaws.com/wp-content/uploads/2021/11/dylan-sadie-taylor/dylan-obrien-sadie-sink-join-taylor-swift-at-all-too-well-premiere-02.jpg',
            focalPoint: '48% 22%',
            credit: 'Evan Agostini/Invision/AP, via Just Jared Jr',
            caption:
              "Dylan O'Brien, Taylor Swift, and Sadie Sink together at the \"All Too Well\" short film premiere, Nov. 12, 2021.",
            kind: 'archival',
          },
          {
            url: 'https://jj-justjaredjr-media.s3.amazonaws.com/wp-content/uploads/2021/11/dylan-sadie-taylor/dylan-obrien-sadie-sink-join-taylor-swift-at-all-too-well-premiere-01.jpg',
            focalPoint: '50% 20%',
            credit: 'Dimitrios Kambouris/Getty Images, via Just Jared Jr',
            caption:
              'Sadie Sink, who starred opposite Dylan O\'Brien in the short film built around the song, on the premiere carpet.',
            kind: 'archival',
          },
          {
            url: 'https://jj-justjaredjr-media.s3.amazonaws.com/wp-content/uploads/2021/11/dylan-sadie-taylor/dylan-obrien-sadie-sink-join-taylor-swift-at-all-too-well-premiere-03.jpg',
            focalPoint: '32% 16%',
            credit: 'Dimitrios Kambouris/Getty Images, via Just Jared Jr',
            caption: 'Taylor on the "All Too Well" short film premiere red carpet, Nov. 12, 2021.',
            kind: 'archival',
          },
          {
            url: 'https://www.rollingstone.com/wp-content/uploads/2021/11/taylor-swift-all-too-well-car.jpg?w=1600&h=900&crop=1',
            focalPoint: '50% 38%',
            credit: 'Republic Records / Taylor Swift (All Too Well: The Short Film still)',
            caption:
              "A still from All Too Well: The Short Film, the Sadie Sink/Dylan O'Brien-led film Taylor wrote and directed and released alongside the 10-minute version — central to the promotional push that took the song to No. 1.",
            kind: 'archival',
          },
        ],
      },
    },
    {
      year: 2021,
      month: 11,
      day: 23,
      category: 'business',
      slug: 'evermore-gets-an-album-of-the-year-nod-its-only-nomination',
      title: 'evermore gets an Album of the Year nod, its only nomination',
      snippet:
        "Nominated for the Grammys' biggest award, with no other nods for the album — it lost to Jon Batiste's We Are at the 64th ceremony.",
      sourceUrl: 'https://www.forbes.com/sites/hughmcintyre/2021/12/05/taylor-swift-just-lost-one-of-her-album-of-the-year-grammy-nominations/',
      thumbnailUrl: 'https://upload.wikimedia.org/wikipedia/en/0/0a/Taylor_Swift_-_Evermore.png',
      moment: {
        context:
          'The nomination came with an asterisk-shaped subplot: Taylor was briefly up for Album of the Year twice that cycle, credited on Olivia Rodrigo\'s Sour because two of its songs drew on previously released Taylor material — until the Recording Academy ruled that only writers of new material count in the category and struck her (along with Jack Antonoff and St. Vincent) from the Sour nomination, leaving evermore as her lone shot.\n\nThe album then lost to the night\'s great upset: Jon Batiste\'s We Are, which had peaked at No. 86 on the Billboard 200 but rode in on 11 nominations, the most of any artist that year.',
        sources: [
          {
            outlet: 'Forbes',
            url: 'https://www.forbes.com/sites/hughmcintyre/2021/12/05/taylor-swift-just-lost-one-of-her-album-of-the-year-grammy-nominations/',
          },
          {
            outlet: 'Billboard',
            url: 'https://www.billboard.com/music/awards/jon-batiste-album-of-the-year-2022-grammys-why-it-won-1235054841/',
          },
        ],
        // Real-photo pass (2026-07-09): album cover art from Wikipedia's stable
        // upload.wikimedia.org copy (exact filename from the article HTML).
        // URL verified HTTP 200 + image/png this session.
        photos: [
          {
            url: 'https://upload.wikimedia.org/wikipedia/en/0/0a/Taylor_Swift_-_Evermore.png',
            credit: 'Republic Records (album cover art)',
            caption: "evermore's album cover — the album's lone nomination at the 64th Grammys was for the night's biggest award.",
            kind: 'archival',
            // Focal point set by viewing: the French braid runs down the upper
            // half of the frame between her plaid-coated shoulders.
            focalPoint: '50% 35%',
          },
          // Photo pass #762 (2026-07-18): Jon Batiste — whose We Are took the
          // Album of the Year upset this page turns on (era context; a June
          // 2022 portrait from the TIME 100 Gala, two months after the
          // ceremony). Commons license API-verified CC BY 2.0 (lev radin);
          // canonical 1280px render from the Commons API; curl 200 image/jpeg
          // 1280x2139, downloaded full-res and vision-confirmed.
          {
            url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/8b/Batiste%2C_Jon.jpg/1280px-Batiste%2C_Jon.jpg',
            credit: 'lev radin, Wikimedia Commons (CC BY 2.0) — Jon Batiste at the TIME 100 Gala, June 2022',
            caption: "Jon Batiste, months after his We Are — a No. 86 peak on the Billboard 200 — beat evermore in the night's great Album of the Year upset.",
            kind: 'archival',
            // Focal point set by viewing: tall portrait; his smiling face sits
            // high in the frame, slightly left of center.
            focalPoint: '46% 20%',
          },
        ],
      },
    },

    // --- Active-tier batch (2026-07-04), per docs/decisions.md.
    {
      year: 2021,
      month: 3,
      day: 14,
      category: 'fashion',
      slug: 'a-folklore-medley-staged-like-a-cabin-in-an-enchanted-forest',
      title: 'A folklore medley, staged like a cabin in an enchanted forest',
      snippet: 'A blue-and-gold Etro "nap dress," performing "cardigan," "august," and "willow" from a set built to look like a tiny forest cabin.',
      sourceUrl: 'https://www.billboard.com/music/pop/taylor-swift-floral-2021-grammy-awards-dress-video-9540868/',
      // Image-fix pass (2026-07-10): ticket #215 — old Bustle URL was the
      // separate red-carpet Oscar de la Renta photo (also used by, and a
      // duplicate of, this era's "3D-floral Oscar de la Renta mini dress"
      // item), not the medley performance itself. Swapped to the official
      // performance still (verified HTTP 200 + image/jpeg).
      thumbnailUrl: 'https://i.ytimg.com/vi/Uzii44SDYFA/hqdefault.jpg',
      // Video backfill 2026-12-02: the official upload on Taylor Swift's own channel
      // (oEmbed-verified: HTTP 200, allowlisted author).
      video: {
        youtubeId: 'Uzii44SDYFA',
        title: 'Taylor Swift - cardigan / august / willow (Live From The 63rd GRAMMYs ® / 2021)',
      },
      moment: {
        context:
          'She opened "cardigan" from the roof of the mossy cabin, surrounded by trees against a nighttime backdrop, then slipped inside to join Aaron Dessner and Jack Antonoff — the two producers behind both lockdown albums — for "august," before all three stepped out into the lit-up forest for "willow."\n\nIt was her first awards-show performance of the era\'s material since a solo acoustic "betty" at the September 2020 ACM Awards — and the first TV performance of "cardigan," "august" and "willow" — and the night ended with folklore taking Album of the Year, her third career win in the category. On the red carpet beforehand: a floral-appliqué Oscar de la Renta mini, covered separately by the outlets below.',
        sources: [
          {
            outlet: 'Billboard',
            url: 'https://www.billboard.com/music/pop/taylor-swift-floral-2021-grammy-awards-dress-video-9540868/',
          },
          {
            outlet: 'Rolling Stone',
            url: 'https://www.rollingstone.com/music/music-news/taylor-swift-performed-folklore-evermore-medley-2021-grammy-awards-1140876/',
          },
          {
            outlet: 'Elite Daily',
            url: 'https://www.elitedaily.com/p/taylor-swifts-2021-grammys-dress-is-cottagecore-princesscore-come-to-life-65951509',
          },
          {
            outlet: 'Rolling Stone',
            url: 'https://www.rollingstone.com/music/music-country/taylor-swift-betty-2020-acm-awards-1058897/',
          },
          {
            outlet: 'YouTube — Taylor Swift',
            url: 'https://www.youtube.com/watch?v=Uzii44SDYFA',
            source_title: 'Taylor Swift - cardigan / august / willow (Live From The 63rd GRAMMYs ® / 2021)',
            publisher: 'Taylor Swift',
            source_type: 'official',
            accessed_at: '2026-12-02',
            reliability_score: 5,
            notes:
              "The channel's own upload, the moment's `video`. oEmbed-verified 2026-12-02 (HTTP 200, author Taylor Swift).",
          },
        ],
        // Image-fix pass (2026-07-10): ticket #215 — old Bustle URL was the
        // separate red-carpet Oscar de la Renta look (no cabin/forest set
        // visible), and a duplicate of the photo already used on this era's
        // "3D-floral Oscar de la Renta mini dress" item. Replaced with the
        // official performance still, id verified via YouTube oEmbed (title:
        // "Taylor Swift - cardigan / august / willow (Live From The 63rd
        // GRAMMYs / 2021)", channel: Taylor Swift). URL verified HTTP 200 +
        // image/jpeg; visually confirmed Swift on the moss-covered cabin set
        // in the blue-and-gold Etro gown.
        photos: [
          {
            url: 'https://i.ytimg.com/vi/Uzii44SDYFA/hqdefault.jpg',
            credit: 'Republic Records / YouTube (official performance still)',
            caption: 'Taylor on the moss-covered cabin set during the folklore/evermore medley at the 2021 Grammys.',
            kind: 'archival',
          },
        ],
        // Shop pass (2026-07-20): same custom Etro gown as the equivalent
        // item in folklore.mjs (this is the folklore-medley performance,
        // cross-listed here) — same alternative, curl/WebFetch blocked on
        // etro.com, verified live in-browser.
        products: [
          {
            brand: 'Etro',
            item: 'Peau D\'Ange Silk Maxi Dress with Flower and Bee Motif',
            retailer: 'etro.com',
            url: 'https://www.etro.com/us-en/peau-d-ange-silk-long-dress-with-floral-motif-WRHA056599SP1L7X0808.html',
            // Photo pass (t_fa7bfb57 round 2, 2026-08-31): retailer PDP image,
            // curl-verified 200 image/* response.
            imageUrl: 'https://content.etro.com/Adaptations/900/WRHA056599SP1L7X0808_WF_01.jpg',
            matchTier: 'unscored',
            kind: 'dress',
            price: '$2,880.00',
            isAlternative: true,
            altNote:
              'Her gown was custom-built; this was Etro\'s closest long silk gown, but as of 2026-10-25 its page redirects to a category listing — no longer live.',
            inStock: false,
            verifiedAt: '2026-10-25T19:30:00.000Z'
          },
        ],
      },
    },

    // --- Fashion/photo depth pass (2026-07-04)
    {
      year: 2020,
      month: 12,
      day: 11,
      category: 'fashion',
      slug: 'the-ivory-zimmermann-gown-from-the-willow-video',
      title: 'The ivory Zimmermann gown from the "willow" video',
      snippet:
        'A lace-paneled Zimmermann "Charm Star" dress that read as bridal to fans within hours — paired with a Jennifer Behr tiara and antique diamond earrings.',
      sourceUrl: 'https://www.refinery29.com/en-us/2020/12/10221082/shop-taylor-swift-evermore-willow-dress',
      thumbnailUrl:
        'https://www.redcarpet-fashionawards.com/wp-content/uploads/2020/12/Taylor-Swift-Wore-Zimmermann-For-Her-Willow-Music-Video-819x1024.jpg',
      moment: {
        context:
          'The ivory gown — Zimmermann\'s Fall \'20 "Charm Star" silk-organza and guipure lace maxi dress, retailing around $2,650 — features a V-neck, lace paneling and a tonal velvet bow at one shoulder.\n\nFans immediately speculated it was a wedding dress; Zimmermann said the collection was instead inspired by "lucky charms and fortune telling." She wore it with a Jennifer Behr Priscilla tiara and antique diamond and pearl earrings.',
        sources: [
          {
            outlet: 'Refinery29',
            url: 'https://www.refinery29.com/en-us/2020/12/10221082/shop-taylor-swift-evermore-willow-dress',
          },
          {
            outlet: 'Red Carpet Fashion Awards',
            url: 'https://www.redcarpet-fashionawards.com/2020/12/11/taylor-swift-wore-zimmermann-for-her-willow-music-video/',
          },
        ],
        photos: [
          {
            url: 'https://www.redcarpet-fashionawards.com/wp-content/uploads/2020/12/Taylor-Swift-Wore-Zimmermann-For-Her-Willow-Music-Video-819x1024.jpg',
            focalPoint: '50% 36%',
            credit: 'Republic Records',
          },
        ],
        // Shop pass (2026-07-20): the Zimmermann Charm Star dress itself is
        // sold out everywhere checked (Zimmermann, Moda Operandi, David
        // Jones all return dead/404 listings for this 2020 style) — but the
        // Priscilla Tiara is a live product, and Jennifer Behr's own site
        // names this exact "willow" video appearance in its copy.
        products: [
          {
            brand: 'Jennifer Behr',
            item: 'Priscilla Tiara',
            retailer: 'jenniferbehr.com',
            url: 'https://www.jenniferbehr.com/products/priscilla-tiara-champagne',
            matchTier: 'close',
            matchScore: 72,
            kind: 'accessory',
            imageUrl: 'https://cdn.shopify.com/s/files/1/0431/9543/3119/files/115UD5-champagne-web-1_3c228763-eaf8-4906-88fc-55d817a9932b.jpg?v=1697757765',
            price: '$1,225.00',
            verifiedAt: '2026-09-13T19:02:13.189Z'
          },
        ],
      },
    },
    {
      year: 2021,
      month: 2,
      day: 11,
      category: 'fashion',
      // Cross-link (Stage 3, 2026-07-27): the "Fearless (Taylor's Version)"
      // cluster — the cover reveal, the No. 1 debut, and the tracklist —
      // now interlink.
      relatedIds: [
        'moment:vault-evermore-fearless-taylors-version-is-the-first-re-recorded-album-ever',
        'moment:vault-evermore-fearless-taylors-version-26-songs-six-from-the-vault',
      ],
      slug: 'a-sepia-fearless-taylors-version-cover-with-a-love-story-easter-egg',
      title: "A sepia Fearless (Taylor's Version) cover, with a Love Story Easter egg",
      snippet:
        'Revealed on Good Morning America, the cover recreates her original 2008 pose in sepia tone — in a cream Ulla Johnson blouse fans clocked as a nod to Romeo\'s shirt from the "Love Story" video.',
      sourceUrl: 'https://www.marieclaire.com/celebrity/a35498019/taylor-swift-outfit-new-fearless-cover-easter-egg/',
      thumbnailUrl:
        'https://upload.wikimedia.org/wikipedia/en/5/5b/Fearless_%28Taylor%27s_Version%29_%282021_album_cover%29_by_Taylor_Swift.png',
      moment: {
        context:
          'The cover, revealed on Good Morning America on February 11, 2021 — the same morning she announced the re-recording project, with "Love Story (Taylor\'s Version)" arriving that night — recreates the original 2008 album\'s windswept pose in warm sepia tone. The blouse she wears in it is a cream satin "Fernanda" top from Ulla Johnson ($395).\n\nFans noted the top closely resembles the Shakespearean-style shirt worn by actor Justin Gaston as the Romeo character in the 2008 "Love Story" video, reading it as a symbolic callback: she no longer needs a knight in shining armor because she is her own.',
        sources: [
          {
            outlet: 'Marie Claire',
            url: 'https://www.marieclaire.com/celebrity/a35498019/taylor-swift-outfit-new-fearless-cover-easter-egg/',
          },
        ],
        photos: [
          {
            url: 'https://upload.wikimedia.org/wikipedia/en/5/5b/Fearless_%28Taylor%27s_Version%29_%282021_album_cover%29_by_Taylor_Swift.png',
            credit: 'Republic Records',
          },
        ],
        // Shop pass (2026-07-20): the exact named piece, Ulla Johnson's
        // Fernanda Blouse, curl-verified live.
        products: [
          {
            brand: 'Ulla Johnson',
            item: 'Fernanda Blouse',
            retailer: 'garmentory.com',
            url: 'https://www.garmentory.com/sale/ulla-johnson/tops-blouses/976294-fernanda-blouse',
            // Photo pass (t_fa7bfb57, 2026-08-31): retailer PDP image, curl-verified
            // 200 image/* response.
            imageUrl: 'https://images.garmentory.com/images/3984947/large/Ulla-Johnson-Fernanda-Blouse-20200713175800.jpg?1594663082',
            matchTier: 'unscored',
            kind: 'top',
            price: '$237.00',
            verifiedAt: '2026-09-13T19:02:13.189Z'
          },
        ],
      },
    },
    {
      year: 2021,
      month: 6,
      day: 18,
      category: 'fashion',
      slug: 'a-vintage-chevrolet-a-burgundy-cap-and-the-red-taylors-version-cover',
      title: "A vintage Chevrolet, a burgundy cap, and the Red (Taylor's Version) cover",
      snippet:
        'Beige peacoat, red lipstick, and a sold-out-within-hours burgundy velvet "Mattie" cap by independent designer Janessa Leoné, shot in a 1932 Chevrolet Cabriolet.',
      sourceUrl: 'https://www.billboard.com/articles/columns/pop/9589789/taylor-swift-red-taylors-version-hat-album-cover-janessa-leone/',
      thumbnailUrl:
        'https://upload.wikimedia.org/wikipedia/en/4/47/Taylor_Swift_-_Red_%28Taylor%27s_Version%29.png',
      moment: {
        context:
          'Leoné had no advance notice her "Mattie" cap would appear on the cover, telling Billboard: "It came as a total surprise to see her sport Mattie on the album cover — we were genuinely shocked, but thrilled."\n\nShe said the shoot was not a team collaboration — Taylor\'s stylist chose the piece independently — and the cap sold out on Leoné\'s site immediately after the reveal on June 18, 2021.',
        sources: [
          {
            outlet: 'Billboard',
            url: 'https://www.billboard.com/articles/columns/pop/9589789/taylor-swift-red-taylors-version-hat-album-cover-janessa-leone/',
          },
        ],
        photos: [
          {
            url: 'https://upload.wikimedia.org/wikipedia/en/4/47/Taylor_Swift_-_Red_%28Taylor%27s_Version%29.png',
            credit: 'Republic Records',
          },
        ],
        // Shop pass (2026-07-20): the exact burgundy "Mattie" sold out
        // immediately in 2021 and never restocked — this is the same
        // Janessa Leoné "Mattie" style, in its Rust colorway, curl/WebFetch
        // blocked on revolve.com, verified live in-browser.
        products: [
          {
            brand: 'Janessa Leoné',
            item: 'Mattie Fisherman Cap',
            retailer: 'revolve.com',
            url: 'https://www.revolve.com/janessa-leone-mattie-fisherman-cap-in-rust/dp/JNES-WA15/',
            // Photo pass (t_fa7bfb57 round 2, 2026-08-31): retailer PDP image,
            // curl-verified 200 image/* response.
            imageUrl: 'https://is4.revolveassets.com/images/p4/n/d/JNES-WA15_V1.jpg',
            matchTier: 'unscored',
            kind: 'hat',
            price: '$260.00',
            inStock: false,
            isAlternative: true,
            altNote:
              'The burgundy colorway from the cover sold out in 2021 and never restocked — this is the same Mattie cap in Rust.',
            verifiedAt: '2026-08-30T19:22:10.691Z'
          },
        ],
      },
    },
    {
      year: 2021,
      month: 11,
      category: 'fashion',
      // Cross-link (Stage 3, 2026-08-10): another Red (TV) release-week look,
      // the same week.
      relatedIds: ['moment:vault-evermore-a-crystal-strewn-david-koma-mini-dress-for-late-night-with-s'],
      slug: 'the-siren-red-lip-and-cat-eye-that-came-to-define-the-red-tv-era',
      title: "The 'siren red' lip and cat eye that came to define the Red (TV) era",
      snippet:
        'Overlined red-liner-and-matte-lipstick "siren red" mouth, a fine-tipped black liquid cat eye, and flat-ironed, straight-across bangs — the signature beauty look of the re-release run.',
      sourceUrl: 'https://www.bustle.com/style/taylor-swift-red-beauty-look',
      // Image-fix pass (2026-07-10): ticket #212 — old URL's Getty asset
      // (155669360) is a 2012 original-Red-era photo (bangs/curls/backdrop
      // don't match Nov 2021), mismatched despite Bustle's own caption.
      // Swapped to the Nov 11, 2021 Tonight Show photo (red lip + bangs
      // visible), already verified live (HTTP 200 + image/jpeg) elsewhere
      // in this file.
      thumbnailUrl:
        'https://www.redcarpet-fashionawards.com/wp-content/uploads/2021/11/Taylor-Swift-Wore-Zuhair-Murad-On-Jimmy-Fallon-.jpg',
      moment: {
        context:
          'Bustle\'s breakdown of the look starts at the mouth: red lip liner as a base with matte red lipstick layered on top and slightly overlined at the cupid\'s bow — the "siren red" lip she wore to nearly every appearance of the re-release run.\n\nThe rest of the formula: a "minimal yet striking" black liquid cat eye with a fine-tipped flick, straight-across bangs re-created with a flat iron and angled at 45 degrees for dimension, plus an inner-corner highlight to open the eyes.',
        sources: [{ outlet: 'Bustle', url: 'https://www.bustle.com/style/taylor-swift-red-beauty-look' }],
        // Image-fix pass (2026-07-10): ticket #212 — old Bustle imgix URL
        // (Getty asset 155669360) is a decade-old 2012 original-Red-era photo,
        // not the Nov 2021 re-release run described here. Replaced with the
        // Nov 11, 2021 Tonight Show appearance (red lip and bangs both
        // visible), verified HTTP 200 + image/jpeg this session.
        photos: [
          {
            url: 'https://www.redcarpet-fashionawards.com/wp-content/uploads/2021/11/Taylor-Swift-Wore-Zuhair-Murad-On-Jimmy-Fallon-.jpg',
            credit: 'NBC',
            focalPoint: '42% 13%',
            caption:
              'Taylor on The Tonight Show Starring Jimmy Fallon, Nov. 11, 2021 — the "siren red" lip and blunt bangs of the Red (TV) beauty look, the night before the album\'s release.',
            kind: 'archival',
          },
        ],
        // Shop pass (2026-07-20): no exact product is named for the "siren
        // red" lip — offering a real matte red lipstick matching the look.
        products: [
          {
            brand: 'NARS',
            item: 'Lipstick in Ravishing Red (Matte)',
            retailer: 'amazon.com',
            url: 'https://www.amazon.com/Lipstick-Ravishing-Matte-3-5g-0-12oz/dp/B082P4X6FV',
            // Photo pass (t_fa7bfb57 round 2, 2026-08-31): retailer PDP image,
            // curl-verified 200 image/* response.
            imageUrl: 'https://m.media-amazon.com/images/I/5142r+0MfkL._SL1024_.jpg',
            matchTier: 'unscored',
            kind: 'beauty',
            isAlternative: true,
            altNote: 'No exact shade is named for this look — a real matte red lipstick matching the overlined "siren red" mouth described.',
            verifiedAt: '2026-09-13T19:02:13.189Z'
          },
        ],
      },
    },
    {
      year: 2021,
      month: 11,
      day: 13,
      category: 'fashion',
      slug: 'a-skin-tight-alaia-jumpsuit-for-all-too-well-on-snl',
      title: 'A skin-tight Alaïa jumpsuit for "All Too Well" on SNL, then a houndstooth blazer after',
      snippet:
        'An off-the-shoulder Alaïa knit jumpsuit for the 10-minute "All Too Well" performance on SNL, swapped for an Anine Bing houndstooth blazer and Aquazzura platform boots at the after-party with Blake Lively.',
      sourceUrl: 'https://www.shefinds.com/collections/taylor-swift-turned-heads-in-this-skintight-bodysuit-on-snl-you-can-see-everything/',
      thumbnailUrl: 'https://www.shefinds.com/files/2021/11/taylor-swift-snl-performance.jpg',
      // Video backfill 2026-12-02: the official upload on Taylor Swift's own channel
      // (oEmbed-verified: HTTP 200, allowlisted author).
      video: {
        youtubeId: 'nJr_8l0AEWE',
        title: 'Taylor Swift - All Too Well (10 Minute Version) (Live on Saturday Night Live)',
      },
      moment: {
        context:
          'For her November 13, 2021 SNL performance of "All Too Well (10 Minute Version)," Taylor wore a skin-tight off-the-shoulder Alaïa stretch-knit jumpsuit (about $3,590) with Jennifer Zeuner Holland earrings and Loeffler Randall ankle booties.\n\nAt the after-party that night at L\'Avenue in New York with Blake Lively, she layered a houndstooth blazer by Anine Bing and platform boots by Aquazzura over the same jumpsuit.',
        sources: [
          {
            outlet: 'SheFinds',
            url: 'https://www.shefinds.com/collections/taylor-swift-turned-heads-in-this-skintight-bodysuit-on-snl-you-can-see-everything/',
          },
          {
            outlet: 'Nylon',
            url: 'https://www.nylon.com/fashion/taylor-swift-snl-after-party-outfit-houndstooth-blazer-platform-boots/amp',
          },
          {
            outlet: 'YouTube — Taylor Swift',
            url: 'https://www.youtube.com/watch?v=nJr_8l0AEWE',
            source_title: 'Taylor Swift - All Too Well (10 Minute Version) (Live on Saturday Night Live)',
            publisher: 'Taylor Swift',
            source_type: 'official',
            accessed_at: '2026-12-02',
            reliability_score: 5,
            notes:
              "The channel's own upload, the moment's `video`. oEmbed-verified 2026-12-02 (HTTP 200, author Taylor Swift).",
          },
        ],
        photos: [
          {
            url: 'https://www.shefinds.com/files/2021/11/taylor-swift-snl-performance.jpg',
            credit: 'Will Heath/NBC',
          },
          // Image-fix pass (2026-07-10): ticket #200 — same imgix asset, but
          // dropped the 'duotone=000000,ff6813' query param that was baking a
          // black/orange tint into every pixel. Verified HTTP 200 + image/jpeg
          // and visually confirmed natural color (Swift in the houndstooth
          // coat with Blake Lively, both masked, at the SNL after-party).
          {
            url: 'https://imgix.bustle.com/uploads/getty/2021/11/15/5927994a-87f7-41ae-9f97-576f50f1747f-getty-1353171506.jpg?w=414&h=736&fit=crop&crop=faces&dpr=2',
            credit: 'Getty Images',
          },
        ],
        // Shop pass (2026-07-21): the exact jumpsuit + all 4 named
        // accessories (Anine Bing, Aquazzura, Jennifer Zeuner, Loeffler
        // Randall) hit dead links across every official/retailer site
        // checked this pass -- offering a current real Alaïa piece in the
        // same off-the-shoulder stretch-knit silhouette as an honest
        // partial match, curl-blocked, verified live in-browser.
        products: [
          {
            brand: 'Alaïa',
            item: 'Second Skin Knit Off-Shoulder Bodysuit',
            retailer: 'ssense.com',
            url: 'https://www.ssense.com/en-us/women/product/alaia/brown-second-skin-knit-off-shoulder-bodysuit/17916981',
            // Photo pass (t_fa7bfb57, 2026-08-31): retailer PDP image, curl-verified
            // 200 image/* response.
            imageUrl: 'https://img.ssensemedia.com/images/w_640/252483F358001_1/alaia-brown-second-skin-knit-off-shoulder-bodysuit.jpg',
            matchTier: 'unscored',
            kind: 'top',
            price: '$1,900.00',
            isAlternative: true,
            altNote: 'Her exact jumpsuit hit dead links everywhere checked -- this is a current Alaïa off-the-shoulder stretch-knit bodysuit, same house and silhouette, though not a full jumpsuit.',
            verifiedAt: '2026-08-30T19:22:10.691Z'
          },
        ],
      },
    },

    // --- Fashion/photo depth pass 2 (2026-07-04)
    {
      year: 2020,
      month: 12,
      day: 11,
      category: 'fashion',
      slug: 'the-willow-videos-final-scene-a-gucci-liberty-print-floral-maxi-dress',
      title: 'The "willow" video\'s final scene: a Gucci Liberty-print floral maxi dress',
      snippet:
        'Beyond the Zimmermann "bridal" gown, the video\'s closing scene puts her in a $4,800 Gucci maxi dress made from Liberty London floral fabric — a third, lesser-discussed look from the same shoot.',
      sourceUrl: 'https://stealherstyle.net/2020/12/11/taylor-swift-willow-music-video/',
      // Image-fix pass (2026-07-10 retry): ticket #194 — broadened search
      // (Wikimedia Commons, Getty editorial, official TaylorSwiftVEVO/BRIT-style
      // YouTube thumbnails in all resolutions, Billboard's storyboard-vs-frame
      // piece, taylorswiftstyle.com) turned up no clean single still of this
      // specific "final scene" Gucci look — every YouTube auto-thumbnail/
      // storyboard frame checked (maxresdefault, hqdefault, sddefault, 0-3.jpg)
      // shows a different scene (the Zimmermann bridal moment or the cloak/
      // witch scene), and press coverage of this look doesn't exist beyond
      // this one fan-style-blog composite. No verified replacement found;
      // left as the record's only photo per protocol fallback. SKIPPED-FINAL.
      thumbnailUrl: 'https://stealherstyle.net/wp-content/uploads/2020/12/taylorswift_w3-500x350.jpg',
      moment: {
        context:
          'Steal Her Style\'s breakdown of the "willow" video counts three distinct looks: a Magnolia Pearl "Layla" tank dress over her own "cardigan" merch sweater for the opening scene; the Zimmermann "Charm Star" lace gown with Jennifer Behr tiara for the "wedding" scene.\n\nFor the video\'s final scene: a Gucci maxi dress made from Liberty of London floral-print fabric, retailing around $4,800 — a look far less discussed by fans than the "bridal" Zimmermann gown but confirmed as part of the same December 2020 shoot.',
        sources: [
          {
            outlet: 'Steal Her Style',
            url: 'https://stealherstyle.net/2020/12/11/taylor-swift-willow-music-video/',
          },
          {
            outlet: 'Social Media Style',
            url: 'https://www.socialmediastyle.org/post/taylor-swift-s-beige-lace-panel-dress-from-the-willow-music-video-off-of-the-evermore-album',
          },
        ],
        photos: [
          {
            url: 'https://stealherstyle.net/wp-content/uploads/2020/12/taylorswift_w3-500x350.jpg',
            credit: 'Republic Records',
          },
        ],
        // Shop pass (2026-07-20/21): the exact 2020 Liberty-print collab
        // piece is long gone from resale and official channels — offering
        // a current real Gucci floral silk dress, verified live in-browser.
        products: [
        ],
      },
    },
    {
      year: 2021,
      month: 3,
      day: 14,
      category: 'fashion',
      slug: 'a-3d-floral-oscar-de-la-renta-mini-dress-for-the-2021-grammys-red-carpet',
      title: 'A 3D-floral Oscar de la Renta mini dress for the 2021 Grammys red carpet',
      snippet:
        'A separate look from her Etro performance gown: a vividly floral Oscar de la Renta Spring \'21 mini dress with mesh bell sleeves and individually tacked-on botanical appliqués, worn to arrive at the (pandemic-scaled) red carpet before her folklore/evermore medley.',
      sourceUrl: 'https://www.redcarpet-fashionawards.com/2021/03/15/taylor-swift-wore-oscar-de-la-renta-etro-to-the-2021-grammy-awards/',
      thumbnailUrl:
        'https://www.redcarpet-fashionawards.com/wp-content/uploads/2021/03/Taylor-Swift-Wore-Oscar-de-la-Renta-To-The-2021-Grammy-Awards-731x1024.jpg',
      moment: {
        context:
          'For her red-carpet arrival at the March 14, 2021 Grammys — where folklore won Album of the Year — Taylor wore a mini dress from Oscar de la Renta\'s Spring 2021 collection: long mesh bell sleeves, a mock neck, and bold 3D floral embroidery with botanical appliqués tacked on individually.\n\nShe paired it with pink Christian Louboutin "Rose Amelie" peep-toe ankle-strap heels and Cathy Waterman jewelry — a separate outfit from the navy-and-gold Etro paisley gown she changed into to perform the folklore/evermore medley later that night.',
        sources: [
          {
            outlet: 'Red Carpet Fashion Awards',
            url: 'https://www.redcarpet-fashionawards.com/2021/03/15/taylor-swift-wore-oscar-de-la-renta-etro-to-the-2021-grammy-awards/',
          },
          {
            outlet: 'E! News',
            url: 'https://www.eonline.com/news/1248131/taylor-swift-brought-the-flower-power-to-the-2021-grammys-and-were-here-for-it',
          },
        ],
        photos: [
          {
            url: 'https://www.redcarpet-fashionawards.com/wp-content/uploads/2021/03/Taylor-Swift-Wore-Oscar-de-la-Renta-To-The-2021-Grammy-Awards-731x1024.jpg',
            credit: 'Getty Images',
            focalPoint: '45% 10%',
          },
        ],
        // Shop pass (2026-07-20): the exact Spring '21 mini is long sold out
        // — offering a comparable current Oscar de la Renta floral mini,
        // curl-verified live.
        products: [
          {
            brand: 'Oscar de la Renta',
            item: 'Floral-Embroidered Tulle Mini Dress',
            retailer: 'modaoperandi.com',
            url: 'https://www.modaoperandi.com/women/p/oscar-de-la-renta/floral-embroidered-tulle-mini-dress/493975',
            // Photo pass (t_fa7bfb57 round 2, 2026-08-31): retailer PDP image,
            // curl-verified 200 image/* response.
            imageUrl: 'https://cdn.modaoperandi.com/assets/images/products/865319/493975/large_oscar-de-la-renta-floral-floral-embroidered-tulle-mini-dress.jpg?_v=0',
            matchTier: 'unscored',
            kind: 'dress',
            price: '$8,990.00',
            inStock: false,
            isAlternative: true,
            altNote: 'Her exact Spring \'21 mini is long sold out — this is a comparable current Oscar de la Renta floral-appliquéd mini dress.',
            verifiedAt: '2026-09-13T19:02:13.189Z'
          },
        ],
      },
    },
    {
      year: 2021,
      month: 11,
      day: 12,
      category: 'fashion',
      slug: 'a-purple-velvet-etro-pantsuit-for-the-all-too-well-short-film-premiere',
      title: 'A purple velvet Etro pantsuit for the "All Too Well" short film premiere',
      snippet:
        'A double-breasted, gold-buttoned Etro velvet suit with contrast black lapels, worn to the November 12, 2021 New York premiere of her self-directed "All Too Well" short film with Dylan O\'Brien and Sadie Sink.',
      sourceUrl: 'https://www.redcarpet-fashionawards.com/2021/11/12/taylor-swift-wore-etro-to-the-all-too-well-new-york-premiere/',
      thumbnailUrl:
        'https://www.redcarpet-fashionawards.com/wp-content/uploads/2021/11/Taylor-Swift-Wore-Etro-To-The-All-Too-Well-New-York-Premiere.jpg',
      moment: {
        context:
          'At the AMC Lincoln Square 13 premiere of her self-written-and-directed "All Too Well" short film, Taylor wore a purple velvet Etro pantsuit with padded shoulders and contrasting black lapels, styled with Melinda Maria jewelry.\n\nCo-stars Dylan O\'Brien and Sadie Sink joined her on the carpet for the film built around the 10-minute version of "All Too Well" from Red (Taylor\'s Version), released that week.',
        sources: [
          {
            outlet: 'Red Carpet Fashion Awards',
            url: 'https://www.redcarpet-fashionawards.com/2021/11/12/taylor-swift-wore-etro-to-the-all-too-well-new-york-premiere/',
          },
          {
            outlet: 'Just Jared',
            url: 'https://www.justjared.com/2021/11/12/taylor-swift-walks-red-carpet-at-all-too-well-short-film-premiere-with-dylan-obrien-sadie-sink/',
          },
        ],
        photos: [
          {
            url: 'https://www.redcarpet-fashionawards.com/wp-content/uploads/2021/11/Taylor-Swift-Wore-Etro-To-The-All-Too-Well-New-York-Premiere.jpg',
            credit: 'Getty Images',
          },
        ],
        // Shop pass (2026-07-20): the exact suit is one-off custom — offering
        // Etro's current velvet blazer (curl/WebFetch blocked on etro.com,
        // verified live in-browser; sold as part of a matching pantsuit look).
        products: [
          {
            brand: 'Etro',
            item: 'Single-Breasted Velvet Jacket',
            retailer: 'etro.com',
            url: 'https://www.etro.com/us-en/single-breasted-velvet-jacket-WRCA008199TUEI1B0904.html',
            // Photo pass (t_fa7bfb57 round 2, 2026-08-31): retailer PDP image,
            // curl-verified 200 image/* response.
            imageUrl: 'https://content.etro.com/Adaptations/900/WRCA008199TUEI1B0904_WF_01.jpg',
            matchTier: 'unscored',
            kind: 'outerwear',
            price: '$1,350.00',
            isAlternative: true,
            altNote: 'Her exact purple suit was custom — this is Etro\'s current velvet blazer (shown styled as a pantsuit), in blue rather than purple.',
            verifiedAt: '2026-09-27T00:00:00.000Z'
          },
        ],
      },
    },
    {
      // Cross-link (Stage 3, 2026-07-30): sibling "Zuhair Murad" moment.
      // (issue #722, 2026-08-24: the Vanity Fair Oscar-party look was routed
      // off the Speak Now timeline into the Runway thread, so that leg of
      // the cluster no longer resolves to a moment id.)
      relatedIds: ['moment:vault-red-a-zuhair-murad-mini-dress-and-a-bright-pink-lip-at-the-billb'],
      year: 2021,
      month: 11,
      day: 11,
      category: 'fashion',
      slug: 'a-gold-beaded-zuhair-murad-shift-dress-for-the-tonight-show',
      title: 'A gold-beaded Zuhair Murad shift dress for The Tonight Show',
      snippet:
        'An ivory mod-style mini dress from Zuhair Murad\'s Resort 2022 collection, gold beaded trim at the neckline and sleeves, worn to promote Red (Taylor\'s Version) on Jimmy Fallon\'s show days before the album\'s release.',
      sourceUrl: 'https://www.redcarpet-fashionawards.com/2021/11/12/taylor-swift-wore-zuhair-murad-david-koma-on-jimmy-fallon-seth-meyers/',
      thumbnailUrl:
        'https://www.redcarpet-fashionawards.com/wp-content/uploads/2021/11/Taylor-Swift-Wore-Zuhair-Murad-On-Jimmy-Fallon-.jpg',
      moment: {
        context:
          'Promoting Red (Taylor\'s Version) on The Tonight Show Starring Jimmy Fallon, Taylor wore an ivory shift dress from Lebanese couturier Zuhair Murad\'s Resort 2022 collection, with gold beaded trim at the neckline and sleeves and oversized pockets. She paired it with gold Christian Louboutin "So Kate" pumps, Lark & Berry jewelry, and her signature red lip.\n\nIt was one of two late-night looks from the same release-week press blitz — the crystal-covered David Koma she changed into for Late Night with Seth Meyers, covered separately in this era\'s fashion items, was the other.',
        sources: [
          {
            outlet: 'Red Carpet Fashion Awards',
            url: 'https://www.redcarpet-fashionawards.com/2021/11/12/taylor-swift-wore-zuhair-murad-david-koma-on-jimmy-fallon-seth-meyers/',
          },
          {
            outlet: 'Vogue Arabia',
            url: 'https://web.archive.org/web/20240917152259/https://en.vogue.me/fashion/taylor-swift-zuhair-murad-white-dress-red-the-tonight-show-starring-jimmy-fallon/',
          },
        ],
        photos: [
          {
            url: 'https://www.redcarpet-fashionawards.com/wp-content/uploads/2021/11/Taylor-Swift-Wore-Zuhair-Murad-On-Jimmy-Fallon-.jpg',
            credit: 'NBC',
            focalPoint: '42% 13%',
          },
        ],
        // Shop pass (2026-07-22): Zuhair Murad has no accessible direct
        // e-commerce -- a current made-to-order ivory beaded dress,
        // closest verified match.
        products: [
        ],
      },
    },
    {
      // Cross-link (Stage 3, 2026-08-06): the "David Koma" designer cluster.
      // (2026-08-10): + the "siren red" beauty look from the same release week.
      // Cross-link (Stage 3, 2026-08-17): + the TLOAS-era Late Night with
      // Seth Meyers appearance, same show across eras.
      relatedIds: [
        'moment:vault-evermore-a-david-koma-sequin-mini-dress-for-her-surprise-three-sad-vi',
        'moment:vault-evermore-the-siren-red-lip-and-cat-eye-that-came-to-define-the-red-tv',
        'moment:vault-tloas-a-sole-guest-tay-kover-of-late-night-with-seth-meyers',
      ],
      year: 2021,
      month: 11,
      day: 11,
      category: 'fashion',
      slug: 'a-crystal-strewn-david-koma-mini-dress-for-late-night-with-seth-meyers',
      title: 'A crystal-strewn David Koma mini dress for Late Night with Seth Meyers',
      snippet:
        'An off-the-shoulder David Koma mini dress worked in the designer\'s signature crystal embellishment, paired with Aquazzura "Love Link" crystal slingbacks for a same-week Red (TV) promo stop on Seth Meyers\' show.',
      sourceUrl: 'https://www.redcarpet-fashionawards.com/2021/11/12/taylor-swift-wore-zuhair-murad-david-koma-on-jimmy-fallon-seth-meyers/',
      thumbnailUrl:
        'https://www.redcarpet-fashionawards.com/wp-content/uploads/2021/11/latenightseth-254951110_1087887028417877_8037280291044973019_n.jpg',
      moment: {
        context:
          'For her Late Night with Seth Meyers stop the same week she released Red (Taylor\'s Version), Taylor changed into an off-the-shoulder David Koma mini dress covered in the designer\'s signature structured crystal embellishment, worn with Aquazzura "Love Link" crystal-embellished slingback pumps.\n\nIt was a different David Koma piece from the navy sequin dress she\'d wear days later in her "Three Sad Virgins" SNL sketch cameo — the same designer twice in one promo week, both covered by Red Carpet Fashion Awards\' roundup of the album\'s late-night circuit.',
        sources: [
          {
            outlet: 'Red Carpet Fashion Awards',
            url: 'https://www.redcarpet-fashionawards.com/2021/11/12/taylor-swift-wore-zuhair-murad-david-koma-on-jimmy-fallon-seth-meyers/',
          },
        ],
        photos: [
          {
            url: 'https://www.redcarpet-fashionawards.com/wp-content/uploads/2021/11/latenightseth-254951110_1087887028417877_8037280291044973019_n.jpg',
            credit: 'NBC',
          },
        ],
        // Shop pass (2026-07-20): the exact 2021 piece is gone from resale
        // and official channels — offering a real current David Koma
        // crystal-embellished mini in the same spirit, curl-verified live.
        products: [
        ],
      },
    },
    {
      // Cross-link (Stage 3, 2026-08-06): the "David Koma" designer cluster.
      relatedIds: [
        'moment:vault-evermore-a-crystal-strewn-david-koma-mini-dress-for-late-night-with-s',
      ],
      year: 2021,
      month: 11,
      day: 13,
      category: 'fashion',
      slug: 'david-koma-sequin-mini-dress-for-her-three-sad-virgins-snl-cameo',
      title: 'A David Koma sequin mini dress for her surprise "Three Sad Virgins" SNL cameo',
      snippet:
        'A navy one-shoulder sequined David Koma mini dress, worn for her surprise sung cameo in the "Please Don\'t Destroy" trio\'s viral "Three Sad Virgins" sketch on the same November 13, 2021 SNL episode as her "All Too Well" performance.',
      sourceUrl: 'https://www.nbc.com/nbc-insider/three-sad-virgins-snl-taylor-swift-cast-lyrics',
      // Image-fix pass (2026-07-10): ticket #195 — old Steal Her Style URL
      // was a watermarked, 500x350 two-panel collage (sketch still + a
      // separate product shot). Swapped to the official SNL sketch still
      // (verified HTTP 200 + image/jpeg).
      thumbnailUrl: 'https://i.ytimg.com/vi/21Ki96Lsxhc/hqdefault.jpg',
      // Video backfill 2026-12-02: the official upload on Saturday Night Live's own channel
      // (oEmbed-verified: HTTP 200, allowlisted author).
      video: {
        youtubeId: '21Ki96Lsxhc',
        title: 'Please Don’t Destroy - Three Sad Virgins (ft. Taylor Swift) - SNL',
      },
      moment: {
        context:
          'On the same episode where she performed "All Too Well (10 Minute Version)," Taylor also made a surprise appearance in "Please Don\'t Destroy" — the SNL writing trio of John Higgins, Ben Marshall and Martin Herlihy\'s musical sketch "Three Sad Virgins," starring Pete Davidson.\n\nPer the writers, they doubted she\'d agree to do it, but she said yes immediately when asked; she appears at the sketch\'s bridge, in a navy one-shoulder sequined David Koma mini dress, singing comedic insults about the trio. The sketch went on to rack up tens of millions of YouTube views.',
        sources: [
          {
            outlet: 'NBC Insider',
            url: 'https://www.nbc.com/nbc-insider/three-sad-virgins-snl-taylor-swift-cast-lyrics',
          },
          {
            outlet: 'Steal Her Style',
            url: 'https://stealherstyle.net/2021/11/14/taylor-swift-saturday-night-live-outfits/',
          },
          {
            outlet: 'YouTube — Saturday Night Live',
            url: 'https://www.youtube.com/watch?v=21Ki96Lsxhc',
            source_title: 'Please Don’t Destroy - Three Sad Virgins (ft. Taylor Swift) - SNL',
            publisher: 'Saturday Night Live',
            source_type: 'official',
            accessed_at: '2026-12-02',
            reliability_score: 5,
            notes:
              "The channel's own upload, the moment's `video`. oEmbed-verified 2026-12-02 (HTTP 200, author Saturday Night Live).",
          },
        ],
        // Image-fix pass (2026-07-10): ticket #195 — old Steal Her Style URL
        // was a watermarked ("Steal Her Style" logo), 500x350 two-panel
        // collage (sketch still + a separate product shot of the dress).
        // Replaced with the official NBC Saturday Night Live YouTube still,
        // id verified via oEmbed (title: "Please Don't Destroy - Three Sad
        // Virgins (ft. Taylor Swift) - SNL", channel: Saturday Night Live).
        // URL verified HTTP 200 + image/jpeg; visually confirmed Swift
        // alongside Pete Davidson in the sketch (the sequin dress is only
        // partly visible at this camera angle, but the subject/event/date
        // are correct and the image is a single unwatermarked frame).
        photos: [
          {
            url: 'https://i.ytimg.com/vi/21Ki96Lsxhc/hqdefault.jpg',
            credit: 'NBC / Saturday Night Live (YouTube sketch still)',
            caption: 'Taylor with Pete Davidson in the "Three Sad Virgins" sketch, SNL, Nov. 13, 2021.',
            kind: 'archival',
          },
        ],
        // Shop pass (2026-07-20): the exact 2021 dress isn't currently
        // listed anywhere verifiable — offering a comparable current David
        // Koma one-shoulder sequin mini, curl-verified live.
        products: [
          {
            brand: 'David Koma',
            item: 'Flounce One Sleeve Sequin Mini Dress',
            retailer: 'fwrd.com',
            url: 'https://www.fwrd.com/product-david-koma-flounce-one-sleeve-sequin-mini-dress-in-blue/DAVF-WD195/',
            matchTier: 'unscored',
            kind: 'dress',
            price: '$998.00',
            inStock: false,
            isAlternative: true,
            altNote: 'Her exact navy dress isn\'t currently listed anywhere verifiable — this is a comparable David Koma one-shoulder sequin mini, in blue.',
            verifiedAt: '2026-08-30T19:22:10.691Z'
          },
        ],
      },
    },

    // --- Sightings pass (2026-07-05): first candid-sighting items for this era.
    {
      year: 2021,
      month: 9,
      day: 9,
      category: 'sighting',
      slug: 'a-belfast-weekend-a-restaurant-selfie-then-a-three-hour-bar-set',
      title: 'A Belfast weekend: a restaurant selfie, then a three-hour bar set',
      snippet:
        "While Joe Alwyn wrapped filming in Belfast, she turned up at Shu Restaurant for staff selfies one night, then stayed for a local busker's entire three-hour set at The Tipsy Bird the next.",
      sourceUrl: 'https://www.rte.ie/entertainment/2021/0913/1246573-taylor-swift-thrills-fans-at-a-belfast-bar/',
      thumbnailUrl: 'https://www.rte.ie/images/001825a9-1000.jpg',
      moment: {
        context:
          'Taylor was in Belfast to support Joe Alwyn as he finished filming the BBC/Hulu adaptation of Sally Rooney\'s "Conversations with Friends." On Thursday, September 9, 2021, she dined at Shu Restaurant on the Lisburn Road and posed for selfies with staff, who posted that she "was so lovely and really is a beautiful person inside and out."\n\nThe next night, Friday September 10, she turned up at The Tipsy Bird cocktail bar in the city centre and stayed for musician Tiernán Heffron\'s full three-hour set, joining a singalong and tipping him afterward; Heffron said, "It\'s not everyday Taylor Swift walks into your gig and stays for your whole three hour set. She was the most lovely person!" The bar confirmed her visit and posed for a photo with its team.',
        sources: [
          { outlet: 'RTÉ', url: 'https://www.rte.ie/entertainment/2021/0913/1246573-taylor-swift-thrills-fans-at-a-belfast-bar/' },
          { outlet: 'Irish News', url: 'https://www.irishnews.com/magazine/entertainment/2021/09/13/news/taylor-swift-thrills-fans-at-a-belfast-bar-2447182/' },
          { outlet: 'NME', url: 'https://www.nme.com/news/music/taylor-swift-watches-young-singer-songwriters-set-at-belfast-bar-3045454' },
        ],
        photos: [
          {
            url: 'https://www.rte.ie/images/001825a9-1000.jpg',
            credit: 'The Tipsy Bird via Facebook',
          },
        ],
      },
    },
    {
      year: 2022,
      month: 7,
      day: 21,
      category: 'sighting',
      slug: 'a-surprise-cameo-at-haims-sold-out-o2-arena-show',
      title: "A surprise cameo at HAIM's sold-out O2 Arena show",
      snippet:
        'Fans spotted her walk out mid-set for a "Gasoline"/"Love Story" mashup with her old 1989 tourmates — a rare return to a concert stage.',
      sourceUrl: 'https://www.rollingstone.com/music/music-news/taylor-swift-haim-love-story-gasoline-mashup-o2-arena-1386538/',
      // Image-fix pass (2026-07-10): ticket #201 — old CloudFront URL was a
      // two-panel news-header composite (HAIM selfie + separate Taylor shot,
      // visible seam). Swapped to a single fan-recorded still of the actual
      // performance (verified HTTP 200 + image/jpeg; visually confirmed
      // Swift singing with a HAIM sister, matching date/venue/outfit).
      thumbnailUrl: 'https://i.ytimg.com/vi/3TrVA4kYTrQ/hqdefault.jpg',
      moment: {
        context:
          'At HAIM\'s sold-out show at London\'s O2 Arena on July 21, 2022 — their last UK date before heading to US tour dates — Taylor walked out mid-set, telling the crowd of roughly 20,000: "I heard that my girls were playing in London at the O2 and I thought, \'I\'m gonna have to see that.\' And it looks like there\'s about 20,000 other people that also thought that, too."\n\nShe joined the sisters, who opened for her 1989 World Tour in 2015, for a mashup of their collaboration "Gasoline" with her own "Love Story," wearing a black sports bra and the same custom Louis Vuitton trousers HAIM had worn throughout their tour. She added: "I haven\'t been on stage in a very long time. It\'s nice…it\'s nice, it\'s very nice [to be back]."',
        sources: [
          { outlet: 'Rolling Stone', url: 'https://www.rollingstone.com/music/music-news/taylor-swift-haim-love-story-gasoline-mashup-o2-arena-1386538/' },
          { outlet: 'E! Online', url: 'https://www.eonline.com/news/1339032/taylor-swift-joins-haim-for-a-surprise-performance-and-its-the-love-story-we-always-needed' },
        ],
        // Image-fix pass (2026-07-10): ticket #201 — old CloudFront URL was a
        // two-panel composite (HAIM backstage selfie without Taylor + a
        // separate fan shot, visible seam). Replaced with a single frame from
        // fan concert footage of the actual "Gasoline"/"Love Story" mashup,
        // id verified via YouTube oEmbed (title: "Taylor Swift & HAIM
        // performing Gasoline/Love Story Mashup - Live at O2 Arena in
        // London"). URL verified HTTP 200 + image/jpeg; visually confirmed
        // Swift in black crop top/leather pants singing with a HAIM sister.
        photos: [
          {
            url: 'https://i.ytimg.com/vi/3TrVA4kYTrQ/hqdefault.jpg',
            credit: 'stolenmidnights / YouTube (concert footage still)',
            caption: 'Taylor performing "Gasoline"/"Love Story" with HAIM at London\'s O2 Arena, July 21, 2022.',
            kind: 'archival',
          },
        ],
      },
    },
    {
      year: 2022,
      month: 7,
      day: 14,
      category: 'sighting',
      slug: 'a-paparazzi-caught-coffee-stroll-through-a-london-park-with-joe-alwyn',
      title: 'A paparazzi-caught coffee stroll through a London park with Joe Alwyn',
      snippet:
        'Caught on a hot London day in baseball caps and sunglasses, iced coffees in hand — a rare candid, unposed sighting of the notoriously private couple out together.',
      sourceUrl: 'https://www.eonline.com/news/1338054/taylor-swift-and-joe-alwyn-enjoy-cute-coffee-date-while-out-in-london',
      thumbnailUrl: 'https://www.etonline.com/sites/default/files/images/2022-07/Taylor-Swift-Joe-Alwyn-BGUS_2422721_001.jpg',
      moment: {
        context:
          'On July 14, 2022, a hot day in London, paparazzi photographed Taylor and Alwyn strolling through a park with iced coffees.\n\nBoth wore shorts, baseball caps and sneakers. E! Online reported the photos were credited to Backgrid.',
        sources: [
          { outlet: 'E! Online', url: 'https://www.eonline.com/news/1338054/taylor-swift-and-joe-alwyn-enjoy-cute-coffee-date-while-out-in-london' },
          { outlet: 'Entertainment Tonight', url: 'https://www.etonline.com/taylor-swift-and-joe-alwyn-enjoy-a-hot-summer-stroll-in-london-187419' },
        ],
        photos: [
          {
            url: 'https://www.etonline.com/sites/default/files/images/2022-07/Taylor-Swift-Joe-Alwyn-BGUS_2422721_001.jpg',
            credit: 'Backgrid, via Entertainment Tonight',
            caption: 'Taylor and Joe Alwyn walk through a London park with iced coffees, July 2022.',
            kind: 'primary',
            focalPoint: '48% 14%',
          },
        ],
      },
    },
    {
      year: 2022,
      month: 8,
      day: 28,
      category: 'sighting',
      slug: 'spotted-leaving-the-vmas-in-a-midnights-teasing-star-romper',
      title: 'Spotted leaving the VMAs in a Midnights-teasing star romper',
      snippet:
        "Straight from the ceremony where she announced her next album, she was photographed arriving at the after-party in a Moschino romper embroidered with silver stars — a color and motif nodding to Midnights.",
      sourceUrl: 'https://www.nylon.com/fashion/taylor-swift-2022-mtv-vmas-after-party-outfit',
      thumbnailUrl:
        'https://imgix.bustle.com/uploads/getty/2022/8/29/c270e9b7-cdb5-445c-ba9b-07504db79dc8-getty-1418938506.jpg?w=653&h=980&fit=crop&crop=faces&dpr=2',
      moment: {
        context:
          'Hours after revealing her tenth studio album, Midnights, during her Video of the Year acceptance speech at the 2022 MTV VMAs, Taylor was photographed arriving at Republic Records\' post-show party at the Fleur Room in New York City on August 28, 2022.\n\nShe wore a royal blue silk mini romper by Moschino embroidered with glittery stars — a glittery nod to the album title landing months before fans would put it together, per Nylon\'s take: "channeling \'midnight\'" — paired with a fuzzy jacket, platform sparkly sandals from Alexander McQueen, ANANYA jewelry, and her signature red lip.',
        sources: [
          { outlet: 'Nylon', url: 'https://www.nylon.com/fashion/taylor-swift-2022-mtv-vmas-after-party-outfit' },
          { outlet: 'Billboard', url: 'https://www.billboard.com/music/music-news/taylor-swift-2022-mtv-vmas-afterparty-outfit-midnights-1235132508/' },
        ],
        photos: [
          {
            url: 'https://imgix.bustle.com/uploads/getty/2022/8/29/c270e9b7-cdb5-445c-ba9b-07504db79dc8-getty-1418938506.jpg?w=653&h=980&fit=crop&crop=faces&dpr=2',
            credit: 'Getty Images',
            // Focal point set by viewing (photo pass #762, 2026-07-19):
            // full-length street shot, her face in the top sixth of frame,
            // just left of center.
            focalPoint: '49% 16%',
          },
          // Photo pass #762 (2026-07-19): second Getty frame from the same
          // cited Nylon article's own CDN (imgix.bustle.com) — a distinct
          // head-on angle of the same Fleur Room arrival, the McQueen platform
          // sandals fully in frame. curl 200 image/jpeg 980x1470, downloaded
          // and vision-confirmed (same Moschino star romper + fur coat).
          {
            url: 'https://imgix.bustle.com/uploads/getty/2022/8/29/fdcc3cbd-5c3b-47f7-8469-a2a3836de5a0-getty-1418938602.jpg?w=980&fit=max',
            credit: 'Getty Images',
            caption: 'Arriving at the Fleur Room after-party in the star-embroidered Moschino romper, hours after announcing Midnights.',
            kind: 'primary',
            // Focal point set by viewing: face top-of-frame, dead center.
            focalPoint: '50% 13%',
          },
        ],
      },
    },

    // --- Music/business/sightings depth pass (2026-07-05)
    {
      year: 2020,
      month: 12,
      day: 11,
      category: 'music',
      slug: 'cowboy-like-me-cut-at-marcus-mumfords-home-studio',
      title: "cowboy like me, cut at Marcus Mumford's home studio",
      snippet:
        'Taylor recorded this late-album duet during the pandemic at Marcus Mumford\'s home studio in Devon, where he called her "the most phenomenal houseguest" before she asked him to sing on it: "I chose Cowboy Like Me. Man, I love that song."',
      sourceUrl: 'https://www.billboard.com/music/music-news/marcus-mumford-taylor-swift-phenomenal-houseguest-studio-1236112442/',
      thumbnailUrl:
        'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2a/Marcus_Mumford_at_Newport_Folk_Festival_2018_by_Sachyn_Mital.jpg/1280px-Marcus_Mumford_at_Newport_Folk_Festival_2018_by_Sachyn_Mital.jpg',
      moment: {
        context:
          'Taylor finished much of evermore\'s second half at Scarlet Pimpernel, the home studio of Mumford & Sons\' Marcus Mumford in Devon, England, working there with producer Aaron Dessner. On the Table Manners podcast, Mumford recalled Dessner asking to borrow his studio for an artist he was producing — Mumford joked, "Beyoncé or something?" — before learning it was Taylor, who arrived "right at the end of COVID." He called her "the most phenomenal houseguest," joking that he "burned a lot of vegetables for her" and that "her candle game was excellent."\n\nIn a separate interview with The Sunday Times, Mumford said: "Taylor came to my studio, played me some music and asked if I wanted to sing on anything. I chose Cowboy Like Me. Man, I love that song." Asked whether she arrived with heavy security, he said: "Ha, no, none of that. She stayed over and was a great house guest. Straightforward, easy-going. She ate my cauliflower salad."\n\nJustin Vernon also played drums on the track, and Josh Kaufman added lap steel, harmonica and mandolin.',
        sources: [
          {
            outlet: 'Billboard',
            url: 'https://www.billboard.com/music/music-news/marcus-mumford-taylor-swift-phenomenal-houseguest-studio-1236112442/',
          },
          {
            outlet: 'Yahoo News UK (The Sunday Times)',
            url: 'https://uk.news.yahoo.com/taylor-swift-stayed-over-marcus-013726926.html',
          },
          { outlet: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Cowboy_like_Me' },
        ],
        photos: [
          {
            url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2a/Marcus_Mumford_at_Newport_Folk_Festival_2018_by_Sachyn_Mital.jpg/1280px-Marcus_Mumford_at_Newport_Folk_Festival_2018_by_Sachyn_Mital.jpg',
            credit: 'Sachyn Mital via Wikimedia Commons',
            // Focal point set by viewing: his sunglassed face sits upper-left
            // of center, above the mic and guitar neck.
            focalPoint: '43% 22%',
          },
          // Photo pass #762 (2026-07-18): still from the official "cowboy like
          // me" lyric video — the song this page is about. oEmbed-verified the
          // video (YPlNBb6I8qU) belongs to the official @TaylorSwift channel;
          // i.ytimg.com is YouTube's own CDN; curl 200 image/jpeg 1280x720,
          // downloaded and vision-confirmed.
          {
            url: 'https://i.ytimg.com/vi/YPlNBb6I8qU/maxresdefault.jpg',
            credit: 'Still from the official "cowboy like me" lyric video, Republic Records, via YouTube',
            caption: 'The dim gambling-parlor set of the official "cowboy like me" lyric video — leather chesterfields, old books and low lamplight.',
            kind: 'archival',
            // Focal point set by viewing: the title sits centered over the
            // couch backs, the lit shelves just above the midline.
            focalPoint: '50% 45%',
          },
        ],
      },
    },
    {
      // Cross-link (Stage 3, 2026-08-13): the William Bowery pseudonym thread
      // — the other song he co-wrote, and the Kimmel interview that
      // confirmed his identity.
      relatedIds: [
        'moment:vault-evermore-champagne-problems-a-fictional-proposal-gone-wrong',
        'moment:vault-evermore-on-kimmel-three-days-after-evermore-how-the-secret-held',
      ],
      year: 2020,
      month: 12,
      day: 11,
      category: 'music',
      slug: 'evermore-title-tracks-bridge-written-after-the-fact-by-justin-vernon',
      title: "the evermore title track's bridge, written after the fact by Bon Iver's Justin Vernon",
      snippet:
        'Aaron Dessner: "Taylor wrote \'Evermore\' with William Bowery, and then we sent it to Justin, who wrote the bridge, and all of a sudden, that\'s when it started to become clear that there was a sister record."',
      sourceUrl: 'https://www.rollingstone.com/music/music-features/aaron-dessner-interview-taylor-swift-evermore-1105853/',
      thumbnailUrl: 'https://i.ytimg.com/vi/EXLgZZE072g/hqdefault.jpg',
      // Video backfill 2026-12-02: the official upload on Taylor Swift's own channel
      // (oEmbed-verified: HTTP 200, allowlisted author).
      video: {
        youtubeId: 'EXLgZZE072g',
        title: 'Taylor Swift - evermore (Official Lyric Video) ft. Bon Iver',
      },
      moment: {
        context:
          'In a Rolling Stone interview, producer Aaron Dessner described writing the closing title track: "At some point, Taylor wrote \'Evermore\' with William Bowery [Joe Alwyn\'s songwriting pseudonym], and then we sent it to Justin, who wrote the bridge, and all of a sudden, that\'s when it started to become clear that there was a sister record" to folklore. Dessner said the run of collaboration felt like "weird alchemy," arriving after "seven or eight or nine" songs written in quick succession.\n\nPer Wikipedia, the piano ballad progresses into a dramatic bridge with a tempo shift, where Taylor is joined midway by Vernon\'s multitracked falsetto in a call-and-response. Taylor has said the lyrics were shaped by 2016 — a year she described as one where "all those times were just taking it day by day to get through" — along with the uncertainty of the 2020 U.S. election.',
        sources: [
          {
            outlet: 'Rolling Stone',
            url: 'https://www.rollingstone.com/music/music-features/aaron-dessner-interview-taylor-swift-evermore-1105853/',
          },
          { outlet: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Evermore_(Taylor_Swift_song)' },
          {
            outlet: 'YouTube — Taylor Swift',
            url: 'https://www.youtube.com/watch?v=EXLgZZE072g',
            source_title: 'Taylor Swift - evermore (Official Lyric Video) ft. Bon Iver',
            publisher: 'Taylor Swift',
            source_type: 'official',
            accessed_at: '2026-12-02',
            reliability_score: 5,
            notes:
              "The channel's own upload, the moment's `video`. oEmbed-verified 2026-12-02 (HTTP 200, author Taylor Swift).",
          },
        ],
        // Real-photo pass (2026-07-09): official lyric video still, id verified
        // via YouTube oEmbed (title + @TaylorSwift channel). URL verified
        // HTTP 200 + image/jpeg.
        photos: [
          {
            url: 'https://i.ytimg.com/vi/EXLgZZE072g/hqdefault.jpg',
            credit: 'Republic Records / YouTube (official lyric video still)',
            caption: 'Still from the official "evermore" lyric video, featuring Bon Iver, via the video\'s YouTube thumbnail.',
            kind: 'archival',
            // Focal point set by viewing: the frosted branch fills the center
            // of the frame — this one genuinely reads best centered.
            focalPoint: '50% 50%',
          },
          // Photo pass #762 (2026-07-18): Justin Vernon fronting Bon Iver — the
          // voice and writer of the bridge this page is about (era context; a
          // November 2011 live shot). Commons license API-verified CC BY 2.0
          // (danieljordahl); curl 200 image/jpeg 1024x680, downloaded and
          // vision-confirmed.
          {
            url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/46/Bon_Iver_2011.jpg/960px-Bon_Iver_2011.jpg',
            credit: 'danieljordahl, Wikimedia Commons (CC BY 2.0) — Justin Vernon performing with Bon Iver, November 2011',
            caption: "Justin Vernon on stage with Bon Iver — the multitracked falsetto that answers her in the title track's bridge, written after the song was sent to him.",
            kind: 'archival',
            // Focal point set by viewing: Vernon stands at the mic left of
            // center, face in the upper third of the frame.
            focalPoint: '38% 33%',
          },
        ],
      },
    },
    {
      year: 2020,
      month: 12,
      day: 11,
      category: 'music',
      slug: 'tolerate-it-the-10-8-track-dessner-almost-didnt-send-her',
      title: "tolerate it, the 10/8 track Dessner almost didn't send her",
      snippet:
        'Aaron Dessner: "This song is intense. It\'s in 10/8, which is an odd time signature... maybe I shouldn\'t send it to her." He sent it anyway — and: "I think I cried when I first heard it."',
      sourceUrl: 'https://www.rollingstone.com/music/music-features/aaron-dessner-interview-taylor-swift-evermore-1105853/',
      thumbnailUrl: 'https://i.ytimg.com/vi/ukxEKY_7MOc/hqdefault.jpg',
      moment: {
        context:
          'In the same Rolling Stone interview, Dessner recalled writing the piano instrumental for "tolerate it": "I remember when I wrote the piano track to \'Tolerate It,\' right before I sent it to her, I thought, This song is intense. It\'s in 10/8, which is an odd time signature. And I did think for a second, \'Maybe I shouldn\'t send it to her, she won\'t be into it.\' But I sent it to her, and it conjured a scene in her mind, and she wrote this crushingly beautiful song to it and sent it back. I think I cried when I first heard it."\n\nPer Wikipedia, Taylor has said the song explores "ambivalent toleration" in a relationship, drawing on Daphne du Maurier\'s 1938 novel Rebecca, in which a young woman is undervalued by an older, emotionally distant husband.',
        sources: [
          {
            outlet: 'Rolling Stone',
            url: 'https://www.rollingstone.com/music/music-features/aaron-dessner-interview-taylor-swift-evermore-1105853/',
          },
          { outlet: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Tolerate_It' },
        ],
        // Real-photo pass (2026-07-09): official lyric video still, id verified
        // via YouTube oEmbed (title + @TaylorSwift channel). URL verified
        // HTTP 200 + image/jpeg.
        photos: [
          {
            url: 'https://i.ytimg.com/vi/ukxEKY_7MOc/hqdefault.jpg',
            focalPoint: '42% 70%',
            credit: 'Republic Records / YouTube (official lyric video still)',
            caption: 'Still from the official "tolerate it" lyric video, via the video\'s YouTube thumbnail.',
            kind: 'archival',
          },
        ],
      },
    },
    {
      year: 2021,
      month: 11,
      day: 27,
      category: 'business',
      slug: 'red-taylors-version-sets-a-new-hot-100-record-26-debuts-in-a-single-week',
      title: "Red (Taylor's Version) sets a new Hot 100 record: 26 debuts in a single week",
      snippet:
        "Every re-recorded and vault track hit the Hot 100 at once — Billboard: \"the 26 arrivals set a new record for the most single-week debuts by an artist in the Hot 100's history.\"",
      sourceUrl: 'https://www.billboard.com/music/chart-beat/taylor-swift-26-songs-hot-100-red-taylors-version-1235001484/',
      thumbnailUrl:
        'https://i.ytimg.com/vi/5UMCrq-bBCg/maxresdefault.jpg',
      moment: {
        context:
          'In the week ending Nov. 27, 2021, 26 tracks from Red (Taylor\'s Version) debuted on the Hot 100 simultaneously. Billboard: "Notably, with all the songs above new to the survey, the 26 arrivals set a new record for the most single-week debuts by an artist in the Hot 100\'s history."\n\nThe same week, Taylor also extended her own record for the most simultaneously charted Hot 100 entries among women — a mark Summer Walker had tied just a week earlier. At the time, only Drake — with 27 total titles charted after Scorpion\'s 2018 release — had ever had more entries from one act on a single week\'s survey; Morgan Wallen has since surpassed both marks, with 36 songs in 2023 and 37 in 2025.',
        sources: [
          {
            outlet: 'Billboard',
            url: 'https://www.billboard.com/music/chart-beat/taylor-swift-26-songs-hot-100-red-taylors-version-1235001484/',
          },
          { outlet: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Red_(Taylor%27s_Version)' },
          {
            outlet: 'Billboard',
            url: 'https://www.billboard.com/music/chart-beat/morgan-wallen-record-breaking-songs-hot-100-simultaneously-1235981641/',
          },
        ],
        photos: [
          // Photo pass #762 (2026-07-18): still from the official "I Bet You
          // Think About Me" video, released Nov. 15, 2021 — inside the very
          // chart week this page covers; it's one of the 26 debuting tracks.
          // oEmbed-verified the video (5UMCrq-bBCg) belongs to the official
          // @TaylorSwift channel; i.ytimg.com is YouTube's own CDN; curl 200
          // image/jpeg 1280x720, downloaded and vision-confirmed.
          {
            url: 'https://i.ytimg.com/vi/5UMCrq-bBCg/maxresdefault.jpg',
            credit: 'Still from the official "I Bet You Think About Me (Taylor\'s Version)" music video (dir. Blake Lively), Republic Records, via YouTube',
            caption: 'Wedding-crashing in red in the Blake Lively–directed "I Bet You Think About Me" video — one of the 26 tracks that hit the Hot 100 in a single week.',
            kind: 'archival',
            // Focal point set by viewing: she stands center-frame in the red
            // gown with guitar, face just above the midline, chandelier above.
            focalPoint: '50% 42%',
          },
        ],
      },
    },
    {
      significance: 'notable', // a real industry-body first, though a narrower-audience honor than the BRITs/AMA recognitions this era also carries (docs/decisions.md, 2026-07-19)
      year: 2022,
      month: 9,
      day: 20,
      category: 'business',
      slug: 'nashville-songwriters-name-her-songwriter-artist-of-the-decade',
      title: 'Nashville Songwriters name her Songwriter-Artist of the Decade — and she debuts her "pen" framework',
      snippet:
        'Accepting NSAI\'s Songwriter-Artist of the Decade award, Taylor publicly explained her three lyric-writing styles for the first time: "Quill," "Fountain Pen" and "Glitter Gel Pen."',
      sourceUrl: 'https://www.billboard.com/music/country/taylor-swift-nashville-songwriter-awards-full-speech-1235142144/',
      thumbnailUrl:
        'https://www.billboard.com/wp-content/uploads/2022/09/taylor-swift-performs-nsai-nashville-songwriter-awards-2022-billboard-1548.png?w=1024',
      moment: {
        context:
          'At the 5th annual Nashville Songwriter Awards at the Ryman Auditorium on September 20, 2022, the Nashville Songwriters Association International named Taylor its Songwriter-Artist of the Decade. Accepting the honor, she said: "This award celebrates my family and my co-writers and my team. My friends and my fiercest fans and my harshest detractors and everyone who entered my life or left it."\n\nShe also revealed, publicly for the first time, a framework she uses to sort her own lyrics: "Quill" lyrics lean on antiquated, literary language (she cited "ivy"); "Fountain Pen" lyrics — "most of my lyrics fall into this category" — pair a modern storyline with "a poetic twist" (she cited "All Too Well"); and "Glitter Gel Pen" lyrics are "frivolous, carefree, bouncy, syncopated perfectly to the beat" (she cited "Shake It Off"). She admitted she\'d "never talked about this publicly before, because, well, it\'s dorky."',
        sources: [
          {
            outlet: 'Billboard',
            url: 'https://www.billboard.com/music/country/taylor-swift-nashville-songwriter-awards-full-speech-1235142144/',
          },
          {
            outlet: 'WSMV',
            url: 'https://www.wsmv.com/2022/09/20/taylor-swift-receives-songwriter-artist-decade/',
          },
        ],
        photos: [
          {
            url: 'https://www.billboard.com/wp-content/uploads/2022/09/taylor-swift-performs-nsai-nashville-songwriter-awards-2022-billboard-1548.png?w=1024',
            credit: 'Terry Wyatt/Getty Images',
            // She stands with the white guitar on the right side of the frame; her face sits upper-right.
            focalPoint: '60% 25%',
          },
          // Photo pass #762 (2026-07-27): a second, distinct angle — the
          // step-and-repeat arrival, not the onstage performance shot above.
          // Verified via khak.com's own CDN (townsquare.media, the
          // Townsquare Media radio-group infrastructure that hosts the
          // station's own galleries — not a watermarked comp): HTTP 200 +
          // image/webp, 1600x2400, downloaded and viewed — the "Nashville
          // Songwriter Awards" step-and-repeat is visible behind her.
          {
            url: 'https://townsquare.media/site/204/files/2022/09/attachment-taylor-swift-songwriter-2.jpg',
            focalPoint: '51% 14%',
            credit: 'Townsquare Media',
            caption: 'Taylor on the step-and-repeat at the 2022 Nashville Songwriter Awards, where she accepted Songwriter-Artist of the Decade.',
            kind: 'reference',
          },
        ],
      },
    },
    {
      year: 2022,
      month: 5,
      day: 18,
      category: 'sighting',
      slug: 'an-honorary-nyu-doctorate-and-a-graduation-cap-first',
      title: "An honorary NYU doctorate, and a graduation-cap 'first'",
      snippet:
        'She wore a cap and gown "for the very first time," per her own Instagram caption, to receive an honorary Doctor of Fine Arts from NYU and deliver its 2022 commencement address at Yankee Stadium.',
      sourceUrl: 'https://www.cbsnews.com/news/taylor-swift-nyu-honorary-degree-commencement-address-2022/',
      thumbnailUrl:
        'https://assets1.cbsnewsstatic.com/hub/i/r/2022/05/18/066b689c-0e18-49aa-966a-7f08eeddd78d/thumbnail/1200x630/333d073afd2d380fa574745fdb2e40e7/gettyimages-1240747838-1.jpg',
      moment: {
        // The post this page is ABOUT (issue #762 Part B). Shortcode taken
        // from the permalink Uproxx embeds, and verified by rendering
        // instagram.com/p/Cds4SYElpYz/embed/captioned: the taylorswift
        // verified account, caption "Wearing a cap and gown for the very
        // first time - see you soon NYU 🥺🥰🗽", the NYU-torch-patch gown clip
        // set to Beabadoobee's "See You Soon" (matches the secondary line the
        // embed itself shows). Embedded rather than hotlinked because
        // Instagram CDN urls are signed/expiring and the host is not on the
        // image allowlist.
        socialPost: {
          platform: 'instagram',
          shortcode: 'Cds4SYElpYz',
          label:
            'The post itself: Swift getting into her cap and gown for the first time, captioned "Wearing a cap and gown for the very first time - see you soon NYU."',
          postedOn: '2022-05-18',
        },
        context:
          'On May 18, 2022, Taylor received an honorary Doctor of Fine Arts from New York University and delivered the commencement address to its graduating class at Yankee Stadium, captioning an Instagram post ahead of the ceremony: "Wearing a cap and gown for the very first time."\n\nIn her speech she joked, "I\'m 90% sure the main reason I\'m here is because I have a song called \'22,\'" and told graduates she "never got to have the normal college experience" because she was homeschooled while touring. She described writing as her constant: "Everything I do is just an extension of my writing, whether it\'s directing videos or a short film." Her closing advice: "Never be ashamed of trying. Effortlessness is a myth," and "my mistakes led to the best things in my life."',
        sources: [
          {
            outlet: 'CBS News',
            url: 'https://www.cbsnews.com/news/taylor-swift-nyu-honorary-degree-commencement-address-2022/',
          },
          {
            outlet: 'Billboard',
            url: 'https://www.billboard.com/music/music-news/taylor-swift-nyu-commencement-speech-full-transcript-1235072824/',
          },
          // The full commencement address on NYU's own channel —
          // oEmbed-verified 2026-08-12 (see candidates/youtube-appearances.mjs).
          {
            outlet: 'YouTube — New York University',
            url: 'https://www.youtube.com/watch?v=OBG50aoUwlI',
          },
        ],
        photos: [
          {
            url: 'https://assets1.cbsnewsstatic.com/hub/i/r/2022/05/18/066b689c-0e18-49aa-966a-7f08eeddd78d/thumbnail/1200x630/333d073afd2d380fa574745fdb2e40e7/gettyimages-1240747838-1.jpg',
            credit: 'Getty Images',
          },
        ],
      },
    },
    {
      year: 2022,
      month: 6,
      day: 11,
      category: 'sighting',
      // Cross-link (Stage 3, 2026-08-10): the "Blake Lively and Ryan
      // Reynolds" recurring-friends cluster.
      relatedIds: ['moment:vault-lover-blake-lively-and-ryan-reynolds-help-her-ring-in-30-at-oscar-'],
      slug: 'a-tribeca-q-and-a-ends-in-a-surprise-all-too-well-singalong',
      title: "A Tribeca Q&A ends in a surprise \"All Too Well\" singalong, Blake Lively and Ryan Reynolds in the crowd",
      snippet:
        'At the Beacon Theatre for a live conversation about her short film, Taylor revealed easter eggs, talked directing ambitions, and broke into an unplanned performance of the 10-minute song — with Lively and Reynolds singing along from the audience.',
      sourceUrl: 'https://variety.com/2022/film/news/taylor-swift-all-too-well-tribeca-festival-1235291648/',
      // Image-fix pass (2026-07-10): ticket #213 — old Variety URL was a
      // recycled Nov 2021 "All Too Well" premiere file photo (same Etro suit
      // and step-and-repeat used elsewhere in this era), not this June 2022
      // event. Swapped to a same-night arrival still outside the Beacon
      // Theatre (verified HTTP 200 + image/jpeg; visually confirmed).
      thumbnailUrl: 'https://i.ytimg.com/vi/_ptL-dwudyw/hqdefault.jpg',
      moment: {
        context:
          'On June 11, 2022, Taylor appeared at the Tribeca Festival\'s Beacon Theatre for "A Conversation with Taylor Swift," screening her self-written-and-directed "All Too Well" short film and discussing its making with filmmaker Mike Mills.\n\nPer Variety: "the notoriously private pop star also revealed easter eggs in the short film, discussed her ambitions to direct a movie and treated fans to a surprise performance of \'All Too Well.\' Seated near the stage, Blake Lively and Ryan Reynolds were among the many in the crowd who enthusiastically sung along, clapped and took videos of Swift throughout the lengthy track."',
        sources: [
          {
            outlet: 'Variety',
            url: 'https://variety.com/2022/film/news/taylor-swift-all-too-well-tribeca-festival-1235291648/',
          },
        ],
        // Image-fix pass (2026-07-10): ticket #213 — old Variety URL was a
        // Nov 12, 2021 "All Too Well" premiere file photo (identical Etro
        // suit/backdrop to this era's premiere fashion item), not an actual
        // June 11, 2022 Tribeca photo. Replaced with a same-night arrival
        // still outside the Beacon Theatre, id verified via YouTube oEmbed
        // (title: "Taylor Swift Is Greeted By A Mob Of Adoring Fans At The
        // Beacon Theater For The Tribeca Film Festival", channel: The
        // Hollywood Fix). URL verified HTTP 200 + image/jpeg; visually
        // confirmed Swift arriving at the venue.
        photos: [
          {
            url: 'https://i.ytimg.com/vi/_ptL-dwudyw/hqdefault.jpg',
            credit: 'The Hollywood Fix / YouTube (arrival footage still)',
            caption: 'Taylor arriving at the Beacon Theatre for the Tribeca Festival "All Too Well" conversation, June 11, 2022.',
            kind: 'archival',
          },
        ],
      },
    },

    // --- Thin-era top-up (2026-07-08, audit rollout PR 2): the era's empty
    // release and relationship categories, filled with public record. Tour
    // stays genuinely empty — no touring happened between the pandemic and
    // the Eras Tour announcement (which falls in the Midnights era). New
    // items carry the audit's additive provenance fields.
    {
      slug: 'evermore-deluxe-bonus-tracks',
      year: 2021,
      month: 1,
      day: 7,
      category: 'release',
      title: 'The deluxe edition surfaces "right where you left me" — a narrator frozen in a restaurant',
      snippet:
        'evermore\'s two bonus tracks, "right where you left me" and "it\'s time to go," arrived digitally Jan. 7, 2021 with the deluxe edition — one about staying stuck at the table where it ended, the other about knowing when to leave.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Right_Where_You_Left_Me',
      thumbnailUrl: 'https://i.ytimg.com/vi/Ur_wAcYDnuA/hqdefault.jpg',
      moment: {
        context:
          'The pairing reads as a deliberate diptych — the girl who never left the restaurant versus the voice listing every time walking away was the right call: "right where you left me" traps its narrator mid-heartbreak in the booth where it ended, while "it\'s time to go" runs the ledger the other way, through an unhappy marriage, a toxic workplace, and a greedy adversary.\n\nFans and press immediately read that last scenario — "fifteen years, fifteen million tears, begging \'til my knees bled" — as the Big Machine masters dispute, the decision to walk rather than re-sign. Both tracks were written with Aaron Dessner and had shipped on physical editions before going wide digitally on Jan. 7, 2021.',
        sources: [
          {
            outlet: 'Wikipedia',
            url: 'https://en.wikipedia.org/wiki/Right_Where_You_Left_Me',
            source_title: 'Right Where You Left Me',
            publisher: 'Wikipedia',
            source_type: 'wiki',
            accessed_at: '2026-07-08',
            reliability_score: 2,
          },
          {
            outlet: 'Wikipedia',
            url: 'https://en.wikipedia.org/wiki/Evermore_(Taylor_Swift_album)',
            source_title: 'Evermore (Taylor Swift album)',
            publisher: 'Wikipedia',
            source_type: 'wiki',
            accessed_at: '2026-07-08',
            reliability_score: 2,
          },
          {
            outlet: 'Entertainment Tonight',
            url: 'https://www.etonline.com/why-taylor-swift-fans-think-shes-calling-out-scooter-braun-on-evermore-bonus-track-158708',
            source_title: "Why Taylor Swift Fans Think She's Calling Out Scooter Braun on 'Evermore' Bonus Track",
            publisher: 'Entertainment Tonight',
            source_type: 'reputable_press',
            accessed_at: '2026-07-09',
            reliability_score: 3,
          },
        ],
        // Real-photo pass (2026-07-09): official lyric video still, id verified
        // via YouTube oEmbed (title + @TaylorSwift channel). URL verified
        // HTTP 200 + image/jpeg.
        // Photo-enrichment pass (2026-07-29): focalPoint added (downloaded +
        // vision-confirmed); added the second bonus track's ("it's time to
        // go") official lyric-video still, oEmbed-verified.
        photos: [
          {
            url: 'https://i.ytimg.com/vi/Ur_wAcYDnuA/hqdefault.jpg',
            focalPoint: '55% 55%',
            credit: 'Republic Records / YouTube (official lyric video still)',
            caption:
              'Still from the official "right where you left me" lyric video, released with the deluxe edition, via the video\'s YouTube thumbnail.',
            kind: 'archival',
          },
          {
            url: 'https://i.ytimg.com/vi/1iRbIYkccgw/hqdefault.jpg',
            focalPoint: '50% 50%',
            credit: 'Republic Records / YouTube (official "it\'s time to go" lyric video still)',
            caption: 'Still from the official "it\'s time to go" lyric video, the deluxe edition\'s second bonus track.',
            kind: 'archival',
          },
        ],
      },
    },
    {
      slug: 'mr-perfectly-fine-from-the-vault',
      year: 2021,
      month: 4,
      day: 7,
      category: 'release',
      // Cross-link (Stage 3, 2026-08-10): the album the vault-track format
      // it introduced went on to define.
      relatedIds: ['moment:vault-evermore-fearless-taylors-version-26-songs-six-from-the-vault'],
      title: 'Mr. Perfectly Fine opens the vault',
      snippet:
        'The first From the Vault track ever released, out April 7, 2021 ahead of Fearless (Taylor\'s Version) — a 2008 castoff fans immediately read as a Joe Jonas song. Sophie Turner\'s Instagram verdict: "It\'s not NOT a bop."',
      sourceUrl: 'https://en.wikipedia.org/wiki/Mr._Perfectly_Fine',
      thumbnailUrl:
        'https://www.billboard.com/wp-content/uploads/2021/04/Taylor-Swift-and-Sophie-Turner-billboard-1548-1617818770.jpg',
      // Video backfill 2026-12-02: the official upload on Taylor Swift's own channel
      // (oEmbed-verified: HTTP 200, allowlisted author).
      video: {
        youtubeId: 'rFjJs6ZjPe8',
        title: 'Taylor Swift - Mr. Perfectly Fine (Taylor’s Version) (From The Vault) (Lyric Video)',
      },
      moment: {
        context:
          'Written solo when she was 18 and left off the original Fearless, it introduced the vault-track format that became the re-recording project\'s signature: finished songs from each album\'s original sessions, released as new. Produced with Jack Antonoff for the 2021 release, it debuted at No. 90 on the Hot 100 and climbed to No. 30, reaching No. 2 on Hot Country Songs — remarkable mileage for a thirteen-year-old castoff.\n\nThen there was the subplot: fans immediately read the song as a Joe Jonas post-mortem, and Turner — married to Jonas at the time — posted it to her Instagram story with the now-famous verdict, "It\'s not NOT a bop." Taylor reposted her with a Game of Thrones bow, writing that she was "forever bending the knee" for the queen of the north.',
        sources: [
          {
            outlet: 'Wikipedia',
            url: 'https://en.wikipedia.org/wiki/Mr._Perfectly_Fine',
            source_title: 'Mr. Perfectly Fine',
            publisher: 'Wikipedia',
            source_type: 'wiki',
            accessed_at: '2026-07-08',
            reliability_score: 2,
          },
          {
            outlet: 'Billboard',
            url: 'https://www.billboard.com/articles/columns/pop/9552800/taylor-swift-responds-sophie-turner-reaction-mr-perfectly-fine',
            source_title: "Taylor Swift Responds to Sophie Turner's 'Mr. Perfectly Fine' Reaction",
            publisher: 'Billboard',
            source_type: 'reputable_press',
            accessed_at: '2026-07-09',
            reliability_score: 4,
          },
          {
            outlet: 'YouTube — Taylor Swift',
            url: 'https://www.youtube.com/watch?v=rFjJs6ZjPe8',
            source_title: 'Taylor Swift - Mr. Perfectly Fine (Taylor’s Version) (From The Vault) (Lyric Video)',
            publisher: 'Taylor Swift',
            source_type: 'official',
            accessed_at: '2026-12-02',
            reliability_score: 5,
            notes:
              "The channel's own upload, the moment's `video`. oEmbed-verified 2026-12-02 (HTTP 200, author Taylor Swift).",
          },
        ],
        // Real-photo pass (2026-07-09): single cover art from Wikipedia's stable
        // upload.wikimedia.org copy (exact filename from the article HTML).
        // URL verified HTTP 200 + image/png this session.
        // Photo-enrichment pass (2026-07-29): focalPoint added (downloaded +
        // vision-confirmed); added a Billboard-hosted (billboard.com/wp-content
        // CDN, not a Getty comp) Swift/Turner side-by-side from the same
        // article that covers the Instagram-Story exchange this moment
        // describes.
        // Photo pass #762 (2026-08-21): no `socialPost` — both posts this page
        // describes (Turner's reaction, Taylor's repost) were Instagram
        // Stories, which have no permalink and expired within 24 hours;
        // nothing exists to embed.
        photos: [
          {
            url: 'https://www.billboard.com/wp-content/uploads/2021/04/Taylor-Swift-and-Sophie-Turner-billboard-1548-1617818770.jpg',
            focalPoint: '50% 28%',
            credit: 'Billboard',
            caption: 'Taylor Swift and Sophie Turner, whose Instagram Story reaction to the song prompted Taylor\'s "bending the knee" reply.',
            kind: 'archival',
          },
        ],
      },
    },
    {
      slug: 'all-too-well-short-film-premiere',
      significance: 'notable', // her feature directorial debut, the artistic follow-through on the 10-minute version's record-setting run (docs/decisions.md, 2026-07-19)
      // Cross-link (Stage 3, 2026-07-30): + the Grammy win the short film
      // later earned.
      relatedIds: [
          'moment:vault-midnights-six-for-six-at-the-amas-and-past-40-career-wins','moment:vault-evermore-all-too-well-10-minute-version-becomes-the-longest-song-ever',
          'moment:vault-midnights-all-too-well-the-short-film-wins-the-grammy-that-makes-her-a'],
      year: 2021,
      month: 11,
      day: 12,
      category: 'release',
      title: 'All Too Well: The Short Film premieres — she wrote it, she directed it',
      snippet:
        'Released Nov. 12, 2021 alongside Red (Taylor\'s Version): a 15-minute film starring Sadie Sink and Dylan O\'Brien, built on the 10-minute version of the song, premiered at a fan event in New York with Sink and O\'Brien on hand.',
      sourceUrl: 'https://en.wikipedia.org/wiki/All_Too_Well:_The_Short_Film',
      thumbnailUrl: 'https://upload.wikimedia.org/wikipedia/en/6/69/All_Too_Well_short_film_poster.jpg',
      // Video backfill 2026-12-02: the official upload on Taylor Swift's own channel
      // (oEmbed-verified: HTTP 200, allowlisted author).
      video: {
        youtubeId: 'tollGa3S0o8',
        title: 'Taylor Swift - All Too Well: The Short Film',
      },
      moment: {
        context:
          'Her most ambitious directing work to date — shot on 35mm by cinematographer Rina Yang and chaptered like a short story, ending with Taylor herself as the older writer reading from the book of it. Sadie Sink and Dylan O\'Brien carry the film as the couple; Taylor has said she would not have gone ahead with making it had Sink turned the part down.\n\nIt went on to win the Grammy for Best Music Video — with Taylor as the sole credited director — and gave the era its defining visual: the scarf, finally on screen. Its VMAs sweep the following summer — Video of the Year, plus an album announcement from the podium — is covered in this era\'s business items. (The premiere-night Etro pantsuit is covered separately in this era\'s fashion items.)',
        sources: [
          {
            outlet: 'Wikipedia',
            url: 'https://en.wikipedia.org/wiki/All_Too_Well:_The_Short_Film',
            source_title: 'All Too Well: The Short Film',
            publisher: 'Wikipedia',
            source_type: 'wiki',
            accessed_at: '2026-07-08',
            reliability_score: 2,
          },
          {
            outlet: 'YouTube — Taylor Swift',
            url: 'https://www.youtube.com/watch?v=tollGa3S0o8',
            source_title: 'Taylor Swift - All Too Well: The Short Film',
            publisher: 'Taylor Swift',
            source_type: 'official',
            accessed_at: '2026-12-02',
            reliability_score: 5,
            notes:
              "The channel's own upload, the moment's `video`. oEmbed-verified 2026-12-02 (HTTP 200, author Taylor Swift).",
          },
        ],
        // Real-photo pass (2026-07-09): the film's poster from Wikipedia's stable
        // upload.wikimedia.org copy (exact filename from the article HTML).
        // URL verified HTTP 200 + image/jpeg this session.
        photos: [
          {
            url: 'https://upload.wikimedia.org/wikipedia/en/6/69/All_Too_Well_short_film_poster.jpg',
            credit: 'Republic Records (film poster)',
            caption: 'Poster for All Too Well: The Short Film, starring Sadie Sink and Dylan O\'Brien.',
            kind: 'primary',
            // Two faces foreheads-together across the upper third, title text just below; keep the crop high.
            focalPoint: '50% 32%',
          },
        ],
      },
    },
    {
      slug: 'carolina-crawdads',
      year: 2022,
      month: 6,
      day: 24,
      category: 'release',
      title: 'Carolina: a one-take murder-ballad for the marsh',
      snippet:
        'Written alone for Where the Crawdads Sing and produced with Aaron Dessner using only instruments available before 1953, "Carolina" arrived June 24, 2022 — evermore\'s swampy ghost, one last time.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Carolina_(Taylor_Swift_song)',
      thumbnailUrl: 'https://upload.wikimedia.org/wikipedia/en/2/2c/Taylor_Swift_-_Carolina.png',
      moment: {
        context:
          'Taylor revealed she had written it "alone in the middle of the night" about a year and a half before its release, keeping its existence secret; she and Aaron Dessner then, in her words, "meticulously worked on a sound that we felt would be authentic to the moment when this story takes place." The period constraint was strict — recorded in a single take, using only instruments that existed before 1953, fiddle and mandolin and acoustic guitar among them — keeping it deliberately spare and eerie.\n\nIt earned a Golden Globe nomination for Best Original Song and a Grammy nomination for Best Song Written for Visual Media, and made the Oscars\' Best Original Song shortlist — the folklore/evermore sound\'s formal goodbye before Midnights rebooted everything that October.',
        sources: [
          {
            outlet: 'Wikipedia',
            url: 'https://en.wikipedia.org/wiki/Carolina_(Taylor_Swift_song)',
            source_title: 'Carolina (Taylor Swift song)',
            publisher: 'Wikipedia',
            source_type: 'wiki',
            accessed_at: '2026-07-08',
            reliability_score: 2,
          },
          {
            outlet: 'Variety',
            url: 'https://variety.com/2022/music/news/taylor-swift-drops-carolina-track-released-where-crawdads-sing-movie-1235302333/',
            source_title: "Taylor Swift Treats 'Carolina' Like 'Folklore' in 'Where the Crawdads Sing' End Credits Theme",
            publisher: 'Variety',
            source_type: 'reputable_press',
            accessed_at: '2026-07-09',
            reliability_score: 4,
          },
        ],
        photos: [
          {
            url: 'https://upload.wikimedia.org/wikipedia/en/2/2c/Taylor_Swift_-_Carolina.png',
            focalPoint: '58% 68%',
            credit: 'Republic Records (single cover art)',
            caption: 'Cover artwork for "Carolina," from the Where the Crawdads Sing soundtrack.',
            kind: 'primary',
          },
        ],
      },
    },
    {
      slug: 'grammys-2021-joe-thank-you',
      year: 2021,
      month: 3,
      day: 14,
      category: 'relationship',
      title: '"Joe, who is the first person that I play every single song that I write"',
      snippet:
        'The Album of the Year speech doubled as the relationship\'s most public moment yet — thanking Joe by first name on the Grammy stage: "I had the best time writing songs with you in quarantine."',
      sourceUrl: 'https://www.grammy.com/news/taylor-swift-folklore-album-of-the-year-win-2021-grammys-acceptance-speech-video-joe-alwyn-collaborators-rewind/',
      thumbnailUrl: 'https://i.ytimg.com/vi/JPmvsG3iSF4/hqdefault.jpg',
      moment: {
        context:
          'Four months after the William Bowery reveal, the March 14, 2021 speech acknowledged the co-writing partnership out loud on live TV, by first name and in full: "Joe, who is the first person that I play every single song that I write... I had the best time writing songs with you in quarantine."\n\nThe win itself was history — folklore made her the first woman with three Album of the Year Grammys — but the thank-you is the part fans clipped and kept. It stayed the couple\'s most public exchange until the relationship ended two years later.',
        sources: [
          {
            outlet: 'Grammy.com',
            url: 'https://www.grammy.com/news/taylor-swift-folklore-album-of-the-year-win-2021-grammys-acceptance-speech-video-joe-alwyn-collaborators-rewind/',
            source_title: 'GRAMMY Rewind: Taylor Swift Thanks Joe Alwyn For Being Her Quarantine Co-Writer',
            publisher: 'The Recording Academy',
            source_type: 'official',
            accessed_at: '2026-07-08',
            reliability_score: 5,
          },
          {
            outlet: 'Entertainment Tonight',
            url: 'https://www.etonline.com/taylor-swift-makes-history-with-2021-album-of-the-year-grammy-win-gives-shout-out-to-boyfriend-joe',
            source_title: 'Taylor Swift Makes History With 2021 Album of the Year GRAMMY Win, Gives Shout-Out to Boyfriend Joe Alwyn',
            publisher: 'Entertainment Tonight',
            source_type: 'reputable_press',
            accessed_at: '2026-07-08',
            reliability_score: 4,
          },
        ],
        // Real-photo pass (2026-07-09): still from the Recording Academy's own
        // GRAMMY Rewind upload of the speech, id verified via YouTube oEmbed
        // (title + GRAMMYS channel). URL verified HTTP 200 + image/jpeg;
        // thumbnail visually confirmed (Swift holding the AOTY Grammy).
        photos: [
          {
            url: 'https://i.ytimg.com/vi/JPmvsG3iSF4/hqdefault.jpg',
            credit: 'Recording Academy / YouTube (GRAMMY Rewind still)',
            caption:
              "Taylor with the Album of the Year Grammy for folklore, from the Recording Academy's GRAMMY Rewind clip of the March 14, 2021 speech.",
            kind: 'archival',
            focalPoint: '57% 33%',
          },
        ],
      },
    },
    {
      slug: 'joe-alwyn-pound-coins',
      year: 2022,
      month: 4,
      day: 20,
      category: 'relationship',
      title: '"If I had a pound for every time I think I\'ve been told I\'ve been engaged…"',
      snippet:
        'Joe Alwyn finally addressed the constant engagement rumors in an April 2022 WSJ. Magazine interview: "…then I\'d have a lot of pound coins. The truth is, if the answer was yes, I wouldn\'t say, and if the answer was no, I wouldn\'t say."',
      sourceUrl: 'https://www.billboard.com/music/music-news/joe-alwyn-taylor-swift-engagement-rumors-response-1235061173/',
      thumbnailUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/ff/Joe_Alwyn_at_the_2022_TIFF_Premiere_of_Catherine_Called_Birdy_%2852358881656%29_%28cropped%29.jpg/960px-Joe_Alwyn_at_the_2022_TIFF_Premiere_of_Catherine_Called_Birdy_%2852358881656%29_%28cropped%29.jpg',
      moment: {
        context:
          'The line landed in a WSJ. Magazine profile published April 20, 2022, while he promoted Conversations with Friends, and the non-answer was the most he ever said publicly about the relationship\'s status: "The truth is, if the answer was yes, I wouldn\'t say, and if the answer was no, I wouldn\'t say."\n\nHe explained the reflex in the same interview: "We live in a culture that people expect so much to be given. So that if you\'re not posting all the time about what you\'re doing... does that make you a recluse?" It was consistent with the privacy pact the couple described in Miss Americana — and a line fans quoted for years afterward whenever the rumors resurfaced.',
        sources: [
          {
            outlet: 'Billboard',
            url: 'https://www.billboard.com/music/music-news/joe-alwyn-taylor-swift-engagement-rumors-response-1235061173/',
            source_title: 'Joe Alwyn Is Finally Addressing Those Taylor Swift Engagement Rumors',
            publisher: 'Billboard',
            source_type: 'reputable_press',
            accessed_at: '2026-07-08',
            reliability_score: 4,
          },
        ],
        // Real-photo pass (2026-07-09): freely licensed Commons photo of Alwyn;
        // license (CC BY-SA 2.0) verified on the file page. URL verified
        // HTTP 200 + image/jpeg this session.
        photos: [
          {
            url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/ff/Joe_Alwyn_at_the_2022_TIFF_Premiere_of_Catherine_Called_Birdy_%2852358881656%29_%28cropped%29.jpg/960px-Joe_Alwyn_at_the_2022_TIFF_Premiere_of_Catherine_Called_Birdy_%2852358881656%29_%28cropped%29.jpg',
            credit: 'GabboT (CC BY-SA 2.0) via Wikimedia Commons',
            caption:
              'Joe Alwyn at the Toronto International Film Festival, September 2022 — a few months after the WSJ. Magazine interview.',
            kind: 'archival',
            focalPoint: '50% 32%',
          },
        ],
      },
    },
    // --- Deep timeline fill (2026-07-08, content/deep-c): remaining evermore
    // song stories, the Taylor's Version release train that ran through this
    // era (announcements, drops, videos, one-off TV tracks), the era's odd
    // business wavetops (theme-park lawsuits, the BRITs first, the VMA-stage
    // Midnights handoff), and the fullest on-record relationship moment (the
    // GQ Hype co-writing interview). Tour stays genuinely empty — no touring
    // happened between the pandemic and the Eras Tour announcement (which
    // falls in the Midnights era). New items carry the audit's additive
    // provenance fields. (Thumbnails were originally null under the 2026-07-08
    // no-new-hotlinks policy; the 2026-07-09 T16 pass filled them in under the
    // relaxed image policy — see docs/decisions.md 2026-07-09.)
    {
      slug: 'gold-rush-daydream',
      year: 2020,
      month: 12,
      day: 11,
      category: 'music',
      title: 'gold rush, a jealousy fantasy that dismisses itself',
      snippet:
        'Produced with Jack Antonoff — pop shimmer amid the Dessner woodwork — its narrator falls for someone everyone falls for, spirals about her own ordinariness, then snaps out of the daydream and decides not to pursue it at all.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Evermore_(Taylor_Swift_album)',
      thumbnailUrl: 'https://i.ytimg.com/vi/Pz-f9mM3Ms8/hqdefault.jpg',
      moment: {
        context:
          'The whole song happens inside that single reverie — the fantasy assembles itself, curdles into insecurity, and gets shelved by the final chorus. It became a fan-favorite precisely for admitting the ugly-feeling side of wanting someone universally wanted.\n\nIt\'s a structural outlier too: the only track on evermore that Jack Antonoff co-wrote and produced, and critics heard the difference — Slate\'s track-by-track review called it "a subdued take on the spirit of 1989-style pop" that gave the album back some necessary energy.',
        sources: [
          {
            outlet: 'Wikipedia',
            url: 'https://en.wikipedia.org/wiki/Evermore_(Taylor_Swift_album)',
            source_title: 'Evermore (Taylor Swift album)',
            publisher: 'Wikipedia',
            source_type: 'wiki',
            accessed_at: '2026-07-08',
            reliability_score: 2,
          },
          {
            outlet: 'Slate',
            url: 'https://slate.com/culture/2020/12/taylor-swift-evermore-review-new-album-track-by-track.html',
            source_title: "Taylor Swift's Evermore review: Your track-by-track guide to the new album",
            publisher: 'Slate',
            source_type: 'reputable_press',
            accessed_at: '2026-07-09',
            reliability_score: 4,
          },
        ],
        // Real-photo pass (2026-07-09): official lyric video still, id verified
        // via YouTube oEmbed (title + @TaylorSwift channel). URL verified
        // HTTP 200 + image/jpeg.
        photos: [
          {
            url: 'https://i.ytimg.com/vi/Pz-f9mM3Ms8/hqdefault.jpg',
            focalPoint: '50% 48%',
            credit: 'Republic Records / YouTube (official lyric video still)',
            caption: 'Still from the official "gold rush" lyric video, via the video\'s YouTube thumbnail.',
            kind: 'archival',
          },
        ],
      },
    },
    {
      slug: 'tis-the-damn-season-overnight',
      year: 2020,
      month: 12,
      day: 11,
      category: 'music',
      title: "'tis the damn season, written overnight during the folklore film shoot",
      snippet:
        'Staying at Long Pond to film the folklore sessions, she stayed up late over wine on the first night, wrote the whole song, and sang it to Aaron Dessner the next day — Dorothea\'s hometown-holiday fling, done by breakfast.',
      sourceUrl: 'https://en.wikipedia.org/wiki/%27Tis_the_Damn_Season',
      thumbnailUrl: 'https://i.ytimg.com/vi/WuvhOD-mP8M/hqdefault.jpg',
      moment: {
        context:
          'The music was an existing Dessner instrumental he\'d never found a voice for — one he later ranked among his own career highlights: "one of my favorite things I\'ve ever made, even though it\'s an incredibly simple musical sketch."\n\nIts narrator is Dorothea — the same character whose namesake track sits later on the album — home for the holidays and weighing a "so much for auld lang syne" weekend with the one who stayed.',
        sources: [
          {
            outlet: 'Wikipedia',
            url: 'https://en.wikipedia.org/wiki/%27Tis_the_Damn_Season',
            source_title: "'Tis the Damn Season",
            publisher: 'Wikipedia',
            source_type: 'wiki',
            accessed_at: '2026-07-08',
            reliability_score: 2,
          },
          {
            outlet: 'Rolling Stone',
            url: 'https://www.rollingstone.com/music/music-features/aaron-dessner-interview-taylor-swift-evermore-1105853/',
            source_title: 'Aaron Dessner on the Making of Evermore',
            publisher: 'Rolling Stone',
            source_type: 'interview',
            accessed_at: '2026-07-08',
            reliability_score: 4,
          },
        ],
        // Real-photo pass (2026-07-09): official lyric video still, id verified
        // via YouTube oEmbed (title + @TaylorSwift channel). URL verified
        // HTTP 200 + image/jpeg.
        photos: [
          {
            url: 'https://i.ytimg.com/vi/WuvhOD-mP8M/hqdefault.jpg',
            focalPoint: '32% 45%',
            credit: 'Republic Records / YouTube (official lyric video still)',
            caption: 'Still from the official "\'tis the damn season" lyric video, via the video\'s YouTube thumbnail.',
            kind: 'archival',
          },
        ],
      },
    },
    {
      slug: 'happiness-week-before',
      year: 2020,
      month: 12,
      day: 11,
      category: 'music',
      title: 'happiness, the last song finished — days before the album dropped',
      snippet:
        'The final track written for evermore, completed just days before release: a divorce ballad insisting "there\'ll be happiness after you, but there was happiness because of you." Both true at once — that\'s the whole trick.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Happiness_(Taylor_Swift_song)',
      thumbnailUrl: 'https://i.ytimg.com/vi/tP4TTgt4nb0/hqdefault.jpg',
      moment: {
        context:
          'After the wedding fantasies and murder ballads, it\'s the record\'s most adult song: no villain, just two accurate memories of the same marriage refusing to cancel each other out. Aaron Dessner had composed the instrumental back in 2019; Taylor added the words just days before the album was finished — the same last-minute tradition as folklore\'s "the 1" and "hoax."\n\nThe lyrics thread references to F. Scott Fitzgerald\'s The Great Gatsby through the wreckage, and it\'s the kind of songwriting critics couldn\'t help singling out immediately — Stereogum critic Tom Breihan called it "a masterful piece of recording and songwriting." It charted at No. 54 on the Hot 100 on album-week streams alone, without ever being a single.',
        sources: [
          {
            outlet: 'Wikipedia',
            url: 'https://en.wikipedia.org/wiki/Happiness_(Taylor_Swift_song)',
            source_title: 'Happiness (Taylor Swift song)',
            publisher: 'Wikipedia',
            source_type: 'wiki',
            accessed_at: '2026-07-08',
            reliability_score: 2,
          },
        ],
        // Real-photo pass (2026-07-09): official lyric video still, id verified
        // via YouTube oEmbed (title + @TaylorSwift channel). URL verified
        // HTTP 200 + image/jpeg.
        photos: [
          {
            url: 'https://i.ytimg.com/vi/tP4TTgt4nb0/hqdefault.jpg',
            credit: 'Republic Records / YouTube (official lyric video still)',
            caption: 'Still from the official "happiness" lyric video, via the video\'s YouTube thumbnail.',
            kind: 'archival',
            // Focal point set by viewing: rocky shoreline in the lower half,
            // sea and horizon above — reads best slightly above center.
            focalPoint: '50% 40%',
          },
          // Photo pass #762 (2026-07-18): Aaron Dessner — he composed the
          // instrumental back in 2019, and the words landed days before the
          // deadline (era context; a March 2016 live shot). Commons license
          // API-verified CC BY 2.0 (Bruce Baker); canonical 1920px render from
          // the Commons API; curl 200 image/jpeg 1920x1346, downloaded
          // full-res and vision-confirmed.
          {
            url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/17/Aaron_Dessner_%28March_25%2C_2016%29.jpg/1920px-Aaron_Dessner_%28March_25%2C_2016%29.jpg',
            credit: 'Bruce Baker, Wikimedia Commons (CC BY 2.0) — Aaron Dessner performing, March 2016',
            caption: 'Aaron Dessner, who composed the "happiness" instrumental back in 2019 — Taylor added the words just days before the album was finished.',
            kind: 'archival',
            // Focal point set by viewing: his face sits left of center in the
            // upper third, mic angled in from the right.
            focalPoint: '44% 28%',
          },
        ],
      },
    },
    // evermore↔folklore parity fill (2026-07-30, content-shift, #1141): four
    // of evermore's standard tracks had song items already, but ivy, dorothea,
    // long story short and closure did not — and the era file dangles at two of
    // them (the NSAI-speech item cites "ivy" as Taylor's flagship Quill lyric;
    // "'tis the damn season" names Dorothea as a character "whose namesake
    // track sits later on the album"). This pass authors ivy, dorothea and long
    // story short so those hooks land somewhere. Sources: Wikipedia's evermore
    // coverage (or the song page where one exists) + Slate's track-by-track
    // (already trusted in this file, see gold rush). closure remains for a later
    // run. Photos deferred to Photo
    // Enrichment: no lyric-video still could be id-verified in this headless env.
    {
      slug: 'ivy-clandestine-affair',
      year: 2020,
      month: 12,
      day: 11,
      category: 'music',
      title: "ivy, a clandestine affair that grows like the vine it's named for",
      snippet:
        'A married woman drawn into a secret affair that creeps from winter into spring like ivy — and the one song Taylor later named as her flagship "Quill" lyric, the most literary pen she owns.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Evermore_(album)',
      thumbnailUrl: 'https://i.ytimg.com/vi/9nIOx-ezlzA/hqdefault.jpg',
      moment: {
        context:
          'Track 10, and the record at its most literary: a married woman pulled into a clandestine affair that spreads from winter into spring the way ivy winds and tightens around whatever it climbs. Taylor wrote it with Aaron Dessner and Jack Antonoff, Dessner producing the folk arrangement of guitar, faint sleigh bells and banjo. Slate\'s track-by-track called it "overrun with metaphors but mostly in an enticing, thematically fitting way" — "good Swiftian dark-fairytale grist" whose tangle of images conceals "the secret… an engaged woman being drawn into a clandestine affair."\n\nIt is also the song Taylor points to when she explains her own craft. Accepting the NSAI Songwriter-Artist of the Decade honor in 2022, she sorted her lyrics into "Quill," "Fountain Pen" and "Glitter Gel Pen" pens — and named "ivy" as her flagship "Quill" lyric, the antiquated, literary register she reaches for least often and loves most. On evermore it is the purest example of that pen on the whole record.',
        sources: [
          {
            outlet: 'Wikipedia',
            url: 'https://en.wikipedia.org/wiki/Evermore_(album)',
            source_title: 'Evermore (album)',
            publisher: 'Wikipedia',
            source_type: 'wiki',
            accessed_at: '2026-08-24',
            reliability_score: 2,
          },
          {
            outlet: 'Slate',
            url: 'https://slate.com/culture/2020/12/taylor-swift-evermore-review-new-album-track-by-track.html',
            source_title: "Taylor Swift's Evermore review: Your track-by-track guide to the new album",
            publisher: 'Slate',
            source_type: 'reputable_press',
            accessed_at: '2026-07-30',
            reliability_score: 4,
          },
          {
            outlet: 'NME',
            url: 'https://www.nme.com/news/music/taylor-swift-nsai-songwriter-artist-decade-award-2022-speech-all-too-well-3314076',
            source_title: "Taylor Swift wins NSAI's Songwriter-Artist of the Decade Award",
            publisher: 'NME',
            source_type: 'reputable_press',
            accessed_at: '2026-08-24',
            reliability_score: 4,
          },
        ],
        // Photo pass (2026-08-01, #762/#1141): official "ivy" lyric-video
        // still. oEmbed-verified the video (9nIOx-ezlzA) is titled "Taylor
        // Swift - ivy (Official Lyric Video)" on the @TaylorSwift channel;
        // i.ytimg.com is YouTube's own CDN; curl 200 image/jpeg 480x360,
        // downloaded and vision-confirmed (foggy moss-roofed cottage).
        photos: [
          {
            url: 'https://i.ytimg.com/vi/9nIOx-ezlzA/hqdefault.jpg',
            focalPoint: '44% 58%',
            credit: 'Republic Records / YouTube (official lyric video still)',
            caption: 'Still from the official "ivy" lyric video — a moss-roofed cottage in the fog, via the video\'s YouTube thumbnail.',
            kind: 'archival',
          },
        ],
      },
    },
    {
      slug: 'dorothea-the-one-who-stayed',
      year: 2020,
      month: 12,
      day: 11,
      category: 'music',
      title: 'dorothea, sung by the one who stayed behind',
      snippet:
        'The hometown girl who left for Hollywood, sung by the lover who stayed — the same character as "\'tis the damn season," told from the other side. The album\'s plainest act of tenderness.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Dorothea_(song)',
      thumbnailUrl: 'https://i.ytimg.com/vi/zI4DS5GmQWE/hqdefault.jpg',
      moment: {
        context:
          'Track 8, and the answer to a question the album asks earlier: who is Dorothea? She is the hometown girl who left Tupelo, Mississippi for Hollywood and never quite came back, and this song is sung by the one who stayed — happy for her success, certain he\'d always take her call. It is the same character and the same small town as "\'tis the damn season," which Taylor wrote from Dorothea\'s own point of view; together the two tracks tell one story from both ends. She wrote it with Aaron Dessner, who produced it and felt it carried folklore\'s world forward into evermore.\n\nSlate heard "a welcome lack of fuss," Taylor reaching for "her old high-school-romance-songs vocal tone to reminisce," and critics warmed to it fast — "luminous" is the word The Guardian\'s Alexis Petridis reached for on the melody. After the murder ballads and divorce songs elsewhere on the record, dorothea is its plainest act of tenderness: a love that asks for nothing back.',
        sources: [
          {
            outlet: 'Wikipedia',
            url: 'https://en.wikipedia.org/wiki/Dorothea_(song)',
            source_title: 'Dorothea (song)',
            publisher: 'Wikipedia',
            source_type: 'wiki',
            accessed_at: '2026-07-30',
            reliability_score: 2,
          },
          {
            outlet: 'Slate',
            url: 'https://slate.com/culture/2020/12/taylor-swift-evermore-review-new-album-track-by-track.html',
            source_title: "Taylor Swift's Evermore review: Your track-by-track guide to the new album",
            publisher: 'Slate',
            source_type: 'reputable_press',
            accessed_at: '2026-07-30',
            reliability_score: 4,
          },
        ],
        // Photo pass (2026-08-01, #762/#1141): official "dorothea" lyric-video
        // still. oEmbed-verified the video (zI4DS5GmQWE) is titled "Taylor
        // Swift - dorothea (Official Lyric Video)" on the @TaylorSwift channel;
        // i.ytimg.com is YouTube's own CDN; curl 200 image/jpeg 480x360,
        // downloaded and vision-confirmed (prairie field at golden hour).
        photos: [
          {
            url: 'https://i.ytimg.com/vi/zI4DS5GmQWE/hqdefault.jpg',
            focalPoint: '50% 48%',
            credit: 'Republic Records / YouTube (official lyric video still)',
            caption: 'Still from the official "dorothea" lyric video — a prairie at golden hour, via the video\'s YouTube thumbnail.',
            kind: 'archival',
          },
        ],
      },
    },
    {
      slug: 'long-story-short-i-survived',
      year: 2020,
      month: 12,
      day: 11,
      category: 'music',
      title: 'long story short — "I survived"',
      snippet:
        'The reputation era seen from the far side: over golden gates and pedestals she looks back at 2016 and, instead of re-litigating it, shrugs — "long story short, I survived."',
      sourceUrl: 'https://en.wikipedia.org/wiki/Long_Story_Short_(Taylor_Swift_song)',
      thumbnailUrl: 'https://i.ytimg.com/vi/rqQHa2HcGtM/hqdefault.jpg',
      moment: {
        context:
          'Track 12 is the reputation era seen from the far side of it. Over golden gates and pedestals, Taylor looks back at the 2016–17 stretch when she was knocked off her footing in public — and instead of re-litigating it, she shrugs it off in the refrain: "long story short, it was a bad time… long story short, I survived." She wrote it with Aaron Dessner, who also produced it.\n\nIt reframes an entire era as something to move past rather than avenge. "The best track of evermore" — Billboard\'s Jason Lipshutz\'s call; Slate, more measured, landed on the same note — "a fairly slight song but an earned valedictory address." Where reputation itself answered the backlash with armor, "long story short" answers it years later with peace.',
        sources: [
          {
            outlet: 'Wikipedia',
            url: 'https://en.wikipedia.org/wiki/Long_Story_Short_(Taylor_Swift_song)',
            source_title: 'Long Story Short (Taylor Swift song)',
            publisher: 'Wikipedia',
            source_type: 'wiki',
            accessed_at: '2026-07-30',
            reliability_score: 2,
          },
          {
            outlet: 'Slate',
            url: 'https://slate.com/culture/2020/12/taylor-swift-evermore-review-new-album-track-by-track.html',
            source_title: "Taylor Swift's Evermore review: Your track-by-track guide to the new album",
            publisher: 'Slate',
            source_type: 'reputable_press',
            accessed_at: '2026-07-30',
            reliability_score: 4,
          },
        ],
        // Photo pass (2026-08-01, #762/#1141): official "long story short"
        // lyric-video still. oEmbed-verified the video (rqQHa2HcGtM) is titled
        // "Taylor Swift - long story short (Official Lyric Video)" on the
        // @TaylorSwift channel; i.ytimg.com is YouTube's own CDN; curl 200
        // image/jpeg 480x360, downloaded and vision-confirmed (a coffee mug and
        // open journal on a warm-lit desk).
        photos: [
          {
            url: 'https://i.ytimg.com/vi/rqQHa2HcGtM/hqdefault.jpg',
            focalPoint: '46% 60%',
            credit: 'Republic Records / YouTube (official lyric video still)',
            caption: 'Still from the official "long story short" lyric video — a coffee mug and an open journal, via the video\'s YouTube thumbnail.',
            kind: 'archival',
          },
        ],
      },
    },
    // evermore↔folklore parity fill, part 2 (2026-08-01, content-shift, #1141):
    // completes Part A of the ticket — the fourth of the four storyless standard
    // tracks. ivy, dorothea and long story short landed on 2026-07-30 (#1637);
    // closure is authored here. Same sourcing pattern: the song's Wikipedia page
    // + Slate's evermore track-by-track (already trusted in this file, see gold
    // rush). Photo deferred to Photo Enrichment. Part B of the ticket — a native
    // surprise-drop "defining" beat for the album's December 2020 release — is
    // still open after this pass.
    {
      slug: 'closure-no-closure-needed',
      year: 2020,
      month: 12,
      day: 11,
      category: 'music',
      title: 'closure, the 5/4 kiss-off that turns down the tidy ending',
      snippet:
        'evermore\'s most experimental track: an off-kilter 5/4 song wrapped in clattering, industrial drums, where Taylor takes an olive branch from someone who wronged her and hands it straight back — "I don\'t need your closure."',
      sourceUrl: 'https://en.wikipedia.org/wiki/Evermore_(album)',
      thumbnailUrl: 'https://i.ytimg.com/vi/AIFnKqIeEdY/hqdefault.jpg',
      moment: {
        context:
          'Track 14, and the strangest thing on the record. Built in an off-kilter 5/4 meter and dressed in clattering, industrial electro-rock drums lurching against a plain acoustic piano, "closure" is the song critics reach for when they call evermore experimental. Taylor wrote it with Aaron Dessner and cut it with him and co-producers BJ Burton and James McAlister; Dessner has pointed to it as the track that opened the album up — the one where they refused to set themselves any limits. Slate called it an "electroacoustic kiss-off" and, whatever it made of the words, granted that sonically it was "a real ear-cleaner" this deep into the album.\n\nThe lyric is the sharp part. Someone who wronged her has sent a letter dressed up as an olive branch, and the whole song is Taylor declining it: she\'s doing better, she knows it\'s over, and she can see the gesture is really for their peace of mind, not hers — so, pointedly, "I don\'t need your closure." Slate, less charmed by the words, filed it under her "tedious public airings of some music-industry grudge"; the other read is that refusing a hollow reconciliation is its own kind of resolution. Either way it is the rare Taylor song that turns down the tidy ending on purpose.',
        sources: [
          {
            outlet: 'Wikipedia',
            url: 'https://en.wikipedia.org/wiki/Evermore_(album)',
            source_title: 'Evermore (album)',
            publisher: 'Wikipedia',
            source_type: 'wiki',
            accessed_at: '2026-08-24',
            reliability_score: 2,
          },
          {
            outlet: 'Slate',
            url: 'https://slate.com/culture/2020/12/taylor-swift-evermore-review-new-album-track-by-track.html',
            source_title: "Taylor Swift's Evermore review: Your track-by-track guide to the new album",
            publisher: 'Slate',
            source_type: 'reputable_press',
            accessed_at: '2026-08-01',
            reliability_score: 4,
          },
        ],
        // Photo pass (2026-08-01, #762/#1141): official "closure" lyric-video
        // still. oEmbed-verified the video (AIFnKqIeEdY) is titled "Taylor
        // Swift - closure (Official Lyric Video)" on the @TaylorSwift channel;
        // i.ytimg.com is YouTube's own CDN; curl 200 image/jpeg 480x360,
        // downloaded and vision-confirmed (aged letters and a lit candle).
        photos: [
          {
            url: 'https://i.ytimg.com/vi/AIFnKqIeEdY/hqdefault.jpg',
            focalPoint: '52% 46%',
            credit: 'Republic Records / YouTube (official lyric video still)',
            caption: 'Still from the official "closure" lyric video — aged letters and a single candle, via the video\'s YouTube thumbnail.',
            kind: 'archival',
          },
        ],
      },
    },
    {
      slug: 'love-story-tv-first-rerecording',
      year: 2021,
      month: 2,
      day: 11,
      category: 'release',
      title: "Love Story (Taylor's Version): the first re-recording arrives at midnight",
      snippet:
        'Announced on Good Morning America on Feb. 11, 2021 and out that night — the first finished piece of the re-recording project, 13 years after the original, sounding almost eerily identical on purpose.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Love_Story_(Taylor%27s_Version)',
      thumbnailUrl: 'https://i.ytimg.com/vi/aXzVF3XeS8M/maxresdefault.jpg',
      // Video backfill 2026-12-02: the official upload on Taylor Swift's own channel
      // (oEmbed-verified: HTTP 200, allowlisted author).
      video: {
        youtubeId: 'aXzVF3XeS8M',
        title: 'Taylor Swift - Love Story (Taylor’s Version) [Official Lyric Video]',
      },
      moment: {
        context:
          'The announcement letter set the template the whole project would follow: a full album (Fearless) coming, vault tracks from the original sessions — and stray capital letters hiding the release date in plain sight for fans to decode.\n\nFans had technically heard the new recording already, via a snippet in a Match.com ad the previous December. The finished single debuted at No. 1 on Hot Country Songs, making her only the second artist ever — after Dolly Parton — to top a Billboard chart with both the original and re-recorded versions of the same song.',
        sources: [
          {
            outlet: 'Wikipedia',
            url: 'https://en.wikipedia.org/wiki/Love_Story_(Taylor%27s_Version)',
            source_title: "Love Story (Taylor's Version)",
            publisher: 'Wikipedia',
            source_type: 'wiki',
            accessed_at: '2026-07-08',
            reliability_score: 2,
          },
          {
            outlet: 'Wikipedia',
            url: 'https://en.wikipedia.org/wiki/Fearless_(Taylor%27s_Version)',
            source_title: "Fearless (Taylor's Version)",
            publisher: 'Wikipedia',
            source_type: 'wiki',
            accessed_at: '2026-07-08',
            reliability_score: 2,
          },
          {
            outlet: 'YouTube — Taylor Swift',
            url: 'https://www.youtube.com/watch?v=aXzVF3XeS8M',
            source_title: 'Taylor Swift - Love Story (Taylor’s Version) [Official Lyric Video]',
            publisher: 'Taylor Swift',
            source_type: 'official',
            accessed_at: '2026-12-02',
            reliability_score: 5,
            notes:
              "The channel's own upload, the moment's `video`. oEmbed-verified 2026-12-02 (HTTP 200, author Taylor Swift).",
          },
        ],
        // Real-photo pass (2026-07-09): single cover art from Wikipedia's stable
        // upload.wikimedia.org copy (exact filename from the article HTML).
        // URL verified HTTP 200 + image/png this session.
        photos: [
          // Photo pass #762 (2026-07-18): still from the official "Love Story
          // (Taylor's Version)" lyric video — built from vintage fan-club
          // footage; this frame is a 2008-era clip of her making heart hands.
          // oEmbed-verified the video (aXzVF3XeS8M) belongs to the official
          // @TaylorSwift channel; i.ytimg.com is YouTube's own CDN; curl 200
          // image/jpeg 1280x720, downloaded and vision-confirmed.
          {
            url: 'https://i.ytimg.com/vi/aXzVF3XeS8M/maxresdefault.jpg',
            credit: 'Still from the official "Love Story (Taylor\'s Version)" lyric video, Republic Records, via YouTube',
            caption: 'From the official lyric video, cut from vintage Fearless-era fan footage — "With love to all of my fans," heart hands and all, 13 years on.',
            kind: 'archival',
            // Focal point set by viewing: the framed archival clip sits left of
            // center, her face at the upper-left third.
            focalPoint: '29% 32%',
          },
        ],
      },
    },
    {
      slug: 'fearless-tv-release-day',
      threadIds: ['taylors-version'],
      year: 2021,
      month: 4,
      day: 9,
      category: 'release',
      significance: 'notable', // the re-record project's actual proof of concept, but the chart-record item nine days later (m-ever-2, same era) already anchors this stretch on the scrubber (docs/decisions.md, 2026-07-19)
      // No new MILESTONES entry: "m-ever-2" (this same era file, Apr. 18,
      // 2021 — Fearless (TV) hits #1) already marks this release week on the
      // scrubber, 9 days out.
      // Cross-link (Stage 3, 2026-07-27): sibling "Fearless (Taylor's
      // Version)" moments.
      relatedIds: [
        'moment:vault-evermore-a-sepia-fearless-taylors-version-cover-with-a-love-story-eas',
        'moment:vault-evermore-fearless-taylors-version-is-the-first-re-recorded-album-ever',
        // Cross-link (Stage 3, 2026-08-10): the vault-track format's debut.
        'moment:vault-evermore-mr-perfectly-fine-opens-the-vault',
        // Cross-link (issue #719, item 3): back to the original 2008 release
        // on a fearless surface — this era page is titled "Fearless
        // (Taylor's Version)" but carried no link to the actual TV story.
        'moment:vault-fearless-fearless-arrives-and-debuts-at-no-1-on-the-billboard-200',
      ],
      title: "Fearless (Taylor's Version): 26 songs, six from the vault",
      snippet:
        'Out April 9, 2021: the original era re-cut top to bottom, plus six From the Vault songs — with Keith Urban and Maren Morris turning up on tracks that never made the 2008 album.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Fearless_(Taylor%27s_Version)',
      thumbnailUrl: 'https://upload.wikimedia.org/wikipedia/en/5/5b/Fearless_%28Taylor%27s_Version%29_%282021_album_cover%29_by_Taylor_Swift.png',
      moment: {
        context:
          'She chased faithful-but-grown versions of songs she first sang at 18: the twenty re-recordings were produced with Christopher Rowe, and critics heard sharper instrumentation and a deeper, stronger voice — though some reviewers missed the teenage earnestness of the originals.\n\nThe six From the Vault cuts, produced with Jack Antonoff and Aaron Dessner, proved the project could generate new canon, not just replacements — "Mr. Perfectly Fine" chief among them (covered separately in this era), plus "You All Over Me" with Maren Morris and "That\'s When" with Keith Urban. The chart history it made is covered in this era\'s business items.\n\nFans clocked the vault tracks before the label did: a scrambled-letter anagram video Taylor posted days ahead of the formal reveal let fans decode the six titles (and the Keith Urban feature) hours early, and the release timing carried her own numerology — Feb. 11 and Apr. 9 each reduce to her lucky 13 (2+11, 4+9) (Fearless (Taylor\'s Version), Wikipedia).',
        sources: [
          {
            outlet: 'Wikipedia',
            url: 'https://en.wikipedia.org/wiki/Fearless_(Taylor%27s_Version)',
            source_title: "Fearless (Taylor's Version)",
            publisher: 'Wikipedia',
            source_type: 'wiki',
            accessed_at: '2026-07-08',
            reliability_score: 2,
          },
        ],
        // Real-photo pass (2026-07-09): album cover art from Wikipedia's stable
        // upload.wikimedia.org copy — same file already used by this era's
        // Fearless TV cover-reveal fashion item. URL verified HTTP 200 + image/png.
        photos: [
          {
            url: 'https://upload.wikimedia.org/wikipedia/en/5/5b/Fearless_%28Taylor%27s_Version%29_%282021_album_cover%29_by_Taylor_Swift.png',
            credit: 'Republic Records / Beth Garrabrant (album cover)',
            caption: "Album artwork for Fearless (Taylor's Version), released April 9, 2021.",
            kind: 'primary',
            // Focal point set 2026-07-18 by viewing (300x300): sepia profile,
            // face upper-center-right with hair sweeping across the left.
            focalPoint: '56% 30%',
          },
          // Photo pass #762 (2026-07-18): title card from the official
          // "You All Over Me (From The Vault)" lyric video — one of the six
          // vault tracks this page is about. oEmbed-verified the video
          // (XKaMUm7YwZc) belongs to the official @TaylorSwift channel;
          // i.ytimg.com is YouTube's own CDN; curl 200 image/jpeg 1280x720,
          // downloaded and vision-confirmed.
          {
            url: 'https://i.ytimg.com/vi/XKaMUm7YwZc/maxresdefault.jpg',
            credit: 'Still from the official "You All Over Me (From The Vault)" lyric video, Republic Records, via YouTube',
            caption: 'The vault opens: the "You All Over Me" lyric video title card, featuring Maren Morris — proof the re-recordings could mint new canon, not just replacements.',
            kind: 'archival',
            // Focal point set by viewing: gravel-and-glitter title card with
            // the text just left of center, mid-frame.
            focalPoint: '50% 45%',
          },
          // Photo pass (2026-07-19, defining-events-31-50): 5 more added —
          // title cards from four of the album's six official From the Vault
          // lyric videos on the @TaylorSwift channel (oEmbed-verified each),
          // rounding out the vault-track set this item's own text describes.
          {
            url: 'https://i.ytimg.com/vi/rFjJs6ZjPe8/maxresdefault.jpg',
            credit: 'Still from the official "Mr. Perfectly Fine (From The Vault)" lyric video, Republic Records, via YouTube',
            caption: 'The "Mr. Perfectly Fine" title card — a headless tuxedo figure in fog, the vault track that became the era\'s biggest surprise hit.',
            kind: 'archival',
            focalPoint: '50% 40%',
          },
          {
            url: 'https://i.ytimg.com/vi/aOa6D6ku3dM/maxresdefault.jpg',
            credit: 'Still from the official "That\'s When (From The Vault)" lyric video, Republic Records, via YouTube',
            caption: 'The "That\'s When" title card, crediting Keith Urban\'s feature.',
            kind: 'archival',
            focalPoint: '50% 55%',
          },
          {
            url: 'https://i.ytimg.com/vi/dHdAN4FXzmc/maxresdefault.jpg',
            credit: 'Still from the official "Don\'t You (From The Vault)" lyric video, Republic Records, via YouTube',
            caption: 'The "Don\'t You" title card.',
            kind: 'archival',
            focalPoint: '50% 45%',
          },
          {
            url: 'https://i.ytimg.com/vi/yuFuwXd-B9E/maxresdefault.jpg',
            credit: 'Still from the official "Bye Bye Baby (From The Vault)" lyric video, Republic Records, via YouTube',
            caption: 'The "Bye Bye Baby" title card, closing out the six-song vault.',
            kind: 'archival',
            focalPoint: '50% 45%',
          },
        ],
      },
    },
    {
      slug: 'red-tv-announcement',
      year: 2021,
      month: 6,
      day: 18,
      category: 'release',
      title: 'Red (Taylor\'s Version) announced: "And hey, one of them is even ten minutes long"',
      snippet:
        'The June 18, 2021 announcement promised "all 30 songs that were meant to go on Red" — and slipped the fandom\'s white whale into a parenthetical: the 10-minute "All Too Well" was real, and it was coming.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Red_(Taylor%27s_Version)',
      thumbnailUrl: 'https://upload.wikimedia.org/wikipedia/en/4/47/Taylor_Swift_-_Red_%28Taylor%27s_Version%29.png',
      moment: {
        context:
          'Her note described the original Red as the album of "a fractured mosaic of feelings" — happiness and freedom sitting next to devastation and torment — and set the date at Nov. 19, which later jumped forward a week to Nov. 12, a near-unheard-of move.\n\nThe timing was no accident either: it came just two months after Fearless (Taylor\'s Version) proved the whole re-recording model with a 291,000-unit No. 1 week. The Janessa Leoné-hat cover reveal from the same day is covered in this era\'s fashion items.',
        sources: [
          {
            outlet: 'Wikipedia',
            url: 'https://en.wikipedia.org/wiki/Red_(Taylor%27s_Version)',
            source_title: "Red (Taylor's Version)",
            publisher: 'Wikipedia',
            source_type: 'wiki',
            accessed_at: '2026-07-08',
            reliability_score: 2,
          },
          {
            outlet: 'Billboard',
            url: 'https://www.billboard.com/articles/columns/pop/9589369/taylor-swift-red-taylors-version-november-release-date/',
            source_title: "Taylor Swift Announces 'Red (Taylor's Version),' Reveals November Release Date",
            publisher: 'Billboard',
            source_type: 'reputable_press',
            accessed_at: '2026-07-09',
            reliability_score: 4,
          },
        ],
        // Real-photo pass (2026-07-09): album cover art from Wikipedia's stable
        // upload.wikimedia.org copy — same file already used by this era's
        // Red TV cover fashion item. URL verified HTTP 200 + image/png.
        photos: [
          {
            url: 'https://upload.wikimedia.org/wikipedia/en/4/47/Taylor_Swift_-_Red_%28Taylor%27s_Version%29.png',
            focalPoint: '35% 28%',
            credit: 'Republic Records / Beth Garrabrant (album cover)',
            caption: "The Red (Taylor's Version) cover, revealed with the June 18, 2021 announcement.",
            kind: 'primary',
          },
        ],
      },
    },
    {
      slug: 'renegade-big-red-machine',
      year: 2021,
      month: 7,
      day: 2,
      category: 'release',
      title: 'Renegade: guesting on Big Red Machine, the Dessner–Vernon mothership',
      snippet:
        'Out July 2, 2021 — Taylor fronting Aaron Dessner and Justin Vernon\'s own band on "How Long Do You Think It\'s Gonna Last?", repaying the folklore/evermore collaboration in kind.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Renegade_(Big_Red_Machine_song)',
      thumbnailUrl: 'https://upload.wikimedia.org/wikipedia/en/c/ca/Big_Red_Machine_-_Renegade_%28ft._Taylor_Swift%29.png',
      moment: {
        context:
          'A rare Taylor feature where she\'s the guest in someone else\'s house: an anxious, galloping track about loving someone who won\'t get out of their own way, written with Aaron Dessner and recorded across the project\'s home bases — Long Pond in the Hudson Valley, Kitty Committee in Los Angeles, and April Base in Eau Claire, Wisconsin.\n\nDessner\'s own account: "Taylor\'s words hit me so hard when I heard her first voice memo and still do, every time. Justin lifted the song further into the heavens." The single gave Big Red Machine their first-ever Hot 100 entry, peaking at No. 73 — and she appears twice on the album, since "Birch" carries her vocals too.',
        sources: [
          {
            outlet: 'Wikipedia',
            url: 'https://en.wikipedia.org/wiki/Renegade_(Big_Red_Machine_song)',
            source_title: 'Renegade (Big Red Machine song)',
            publisher: 'Wikipedia',
            source_type: 'wiki',
            accessed_at: '2026-07-08',
            reliability_score: 2,
          },
        ],
        // Real-photo pass (2026-07-09): single cover art from Wikipedia's stable
        // upload.wikimedia.org copy (exact filename from the article HTML).
        // URL verified HTTP 200 + image/png this session.
        photos: [
          {
            url: 'https://upload.wikimedia.org/wikipedia/en/c/ca/Big_Red_Machine_-_Renegade_%28ft._Taylor_Swift%29.png',
            focalPoint: '50% 42%',
            credit: '37d03d / Jagjaguwar (single cover art)',
            caption: 'Cover artwork for Big Red Machine\'s "Renegade," featuring Taylor Swift.',
            kind: 'primary',
          },
        ],
      },
    },
    {
      slug: 'wildest-dreams-tv-tiktok',
      year: 2021,
      month: 9,
      day: 17,
      category: 'release',
      title: "Wildest Dreams (Taylor's Version), rushed out because TikTok wouldn't wait",
      snippet:
        'When a viral slow-zoom trend sent the original "Wildest Dreams" surging on TikTok, she surprise-dropped the re-recorded version on Sept. 17, 2021 — posting that if the song was trending, fans should have her version of it.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Wildest_Dreams_(Taylor_Swift_song)',
      thumbnailUrl: 'https://i.ytimg.com/vi/vtW_4j7SsZk/hqdefault.jpg',
      moment: {
        context:
          'It jumped the 1989 (Taylor\'s Version) queue entirely — the second standalone TV track after "Love Story" — and marked the first time the re-recording project visibly rerouted around a meme. Snippets had already surfaced in trailers for DreamWorks\' Spirit Untamed that spring, but it was TikTok\'s slow-zoom trend sending the original surging that pushed the full version out on Sept. 17, 2021.\n\nProduced with Shellback and Christopher Rowe — original co-producer Max Martin did not return — it pulled more than two million Spotify streams within four hours, beating the original\'s single-day record, and debuted at No. 37 on the Hot 100. The full album wouldn\'t follow for another two years.',
        sources: [
          {
            outlet: 'Wikipedia',
            url: 'https://en.wikipedia.org/wiki/Wildest_Dreams_(Taylor_Swift_song)',
            source_title: 'Wildest Dreams (Taylor Swift song)',
            publisher: 'Wikipedia',
            source_type: 'wiki',
            accessed_at: '2026-07-08',
            reliability_score: 2,
          },
        ],
        // Real-photo pass (2026-07-09): official lyric video still, id verified
        // via YouTube oEmbed (title + @TaylorSwift channel). URL verified
        // HTTP 200 + image/jpeg.
        photos: [
          {
            url: 'https://i.ytimg.com/vi/vtW_4j7SsZk/hqdefault.jpg',
            credit: 'Republic Records / YouTube (official lyric video still)',
            caption: 'Still from the official Wildest Dreams (Taylor\'s Version) lyric video, via the video\'s YouTube thumbnail.',
            kind: 'archival',
            // Focal point set 2026-07-18 by viewing (480x360): starry blue
            // dreamscape with the handwritten title dead center — genuinely
            // reads best centered; no face or subject to protect.
            focalPoint: '50% 50%',
          },
        ],
      },
    },
    {
      slug: 'i-bet-you-think-about-me-video',
      year: 2021,
      month: 11,
      day: 15,
      category: 'release',
      // Cross-link (Stage 3, 2026-08-10): the "Blake Lively" recurring-friend
      // cluster.
      relatedIds: ['moment:vault-midnights-a-crescent-moon-dress-for-her-34th-birthday-with-blake-livel'],
      title: 'Blake Lively directs "I Bet You Think About Me" — wedding-cake carnage included',
      snippet:
        'The vault track got a Nov. 15, 2021 video directed by Blake Lively in her directing debut, with Miles Teller as the groom and Taylor as the red-dressed ghost of relationships past, cheerfully ruining a wedding.',
      sourceUrl: 'https://en.wikipedia.org/wiki/I_Bet_You_Think_About_Me',
      thumbnailUrl: 'https://i.ytimg.com/vi/5UMCrq-bBCg/hqdefault.jpg',
      // Video backfill 2026-12-02: the official upload on Taylor Swift's own channel
      // (oEmbed-verified: HTTP 200, allowlisted author).
      video: {
        youtubeId: '5UMCrq-bBCg',
        title: "Taylor Swift ft. Chris Stapleton - I Bet You Think About Me (Taylor's Version) (Official Video)",
      },
      moment: {
        context:
          'Taylor and Lively co-wrote the video\'s concept, and the song itself carries Chris Stapleton\'s harmonies — the twangiest thing in the entire vault.\n\nThe casting kept it in the family: Miles Teller\'s bride is played by his real-life wife, Keleigh Sperry, and Taylor\'s own announcement framed the collaboration as overdue — "I finally got to work with the brilliant, brave, & wickedly funny @blakelively on her directorial debut. Join us as we raise a toast, and a little hell." It was the friends\' first official creative project together, years after Taylor borrowed the names of Lively and Ryan Reynolds\' daughters for folklore\'s "betty."',
        sources: [
          {
            outlet: 'Wikipedia',
            url: 'https://en.wikipedia.org/wiki/I_Bet_You_Think_About_Me',
            source_title: 'I Bet You Think About Me',
            publisher: 'Wikipedia',
            source_type: 'wiki',
            accessed_at: '2026-07-08',
            reliability_score: 2,
          },
          {
            outlet: 'The Hollywood Reporter',
            url: 'https://www.hollywoodreporter.com/music/music-news/taylor-swift-blake-lively-music-video-red-taylors-version-1235047645/',
            source_title: 'Taylor Swift Releases Music Video Directed by Blake Lively',
            publisher: 'The Hollywood Reporter',
            source_type: 'reputable_press',
            accessed_at: '2026-07-09',
            reliability_score: 4,
          },
          {
            outlet: 'YouTube — Taylor Swift',
            url: 'https://www.youtube.com/watch?v=5UMCrq-bBCg',
            source_title: "Taylor Swift ft. Chris Stapleton - I Bet You Think About Me (Taylor's Version) (Official Video)",
            publisher: 'Taylor Swift',
            source_type: 'official',
            accessed_at: '2026-12-02',
            reliability_score: 5,
            notes:
              "The channel's own upload, the moment's `video`. oEmbed-verified 2026-12-02 (HTTP 200, author Taylor Swift).",
          },
        ],
        // Real-photo pass (2026-07-09): official music video still, id verified
        // via YouTube oEmbed (title + @TaylorSwift channel). URL verified
        // HTTP 200 + image/jpeg; thumbnail visually confirmed (Swift in the
        // red gown at the wedding reception).
        photos: [
          {
            url: 'https://i.ytimg.com/vi/5UMCrq-bBCg/hqdefault.jpg',
            credit: 'Republic Records / YouTube (official music video still)',
            caption:
              'Still from the Blake Lively-directed "I Bet You Think About Me" video — Taylor as the red-dressed wedding crasher — via the video\'s YouTube thumbnail.',
            kind: 'archival',
            // Focal point set 2026-07-18 by viewing (480x360 letterboxed):
            // Swift center frame in the red gown with guitar, face just left
            // of center in the upper-mid frame, chandelier above.
            focalPoint: '48% 40%',
          },
          // Photo pass #762 (2026-07-18): Commons portrait of Blake Lively,
          // the video's director (era context; a TIFF red carpet, not the
          // video shoot). Commons license API-verified CC BY-SA 2.0 (Josh
          // Jensen, Sept. 2010); curl 200 image/jpeg 500x751, downloaded and
          // vision-confirmed (Lively in a red sequined dress, TIFF backdrop).
          {
            url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/59/Blake_Lively_%284994696823%29.jpg/500px-Blake_Lively_%284994696823%29.jpg',
            credit: 'Josh Jensen, Wikimedia Commons (CC BY-SA 2.0) — Blake Lively, 2010 (archival, era context; not the video shoot)',
            caption: 'Blake Lively — the friend Taylor finally got to work with, in Lively\'s directorial debut.',
            kind: 'archival',
            // Focal point set by viewing: tall portrait, her face high in the
            // frame, dress filling the lower two-thirds.
            focalPoint: '50% 16%',
          },
        ],
      },
    },
    {
      slug: 'joker-and-the-queen-remix',
      year: 2022,
      month: 2,
      day: 11,
      category: 'release',
      // Cross-link (Stage 3, 2026-07-30): + the Red Tour's Omaha opening
      // night, which put Ed Sheeran on the road with her right after
      // "Everything Has Changed" was written.
      relatedIds: [
        'moment:vault-red-everything-has-changed-written-on-a-trampoline-with-ed-sheer',
        'moment:vault-red-the-red-tour-opens-with-ed-sheeran-in-omaha',
      ],
      title: 'The Joker and the Queen: an Ed Sheeran duet with a nine-year Easter egg',
      snippet:
        'Out Feb. 11, 2022 — her verse added to Sheeran\'s piano ballad, with a video that reunites the two kids from 2013\'s "Everything Has Changed" video, now teenagers, finding each other again at college.',
      sourceUrl: 'https://en.wikipedia.org/wiki/The_Joker_and_the_Queen',
      thumbnailUrl: 'https://upload.wikimedia.org/wikipedia/en/1/17/Ed_Sheeran_-_The_Joker_and_the_Queen.png',
      moment: {
        context:
          'Their fourth collaboration — after "Everything Has Changed," "End Game," and the vault duet "Run" — and the most sentimental: the video brings back Ava Ames and Jack Lewis, the child actors from the 2013 "Everything Has Changed" video, now teenagers finding each other again at college.\n\nThe Easter eggs run deeper than the casting: the text-message exchange shown in the video is a real one between Sheeran and Taylor that she had shared publicly back in 2015, and a framed photo from the original video sits in frame. It landed in the era\'s quietest stretch, a reminder the two write to each other\'s timelines, not the industry\'s.',
        sources: [
          {
            outlet: 'Wikipedia',
            url: 'https://en.wikipedia.org/wiki/The_Joker_and_the_Queen',
            source_title: 'The Joker and the Queen',
            publisher: 'Wikipedia',
            source_type: 'wiki',
            accessed_at: '2026-07-08',
            reliability_score: 2,
          },
        ],
        // Real-photo pass (2026-07-09): single cover art from Wikipedia's stable
        // upload.wikimedia.org copy (exact filename from the article HTML).
        // URL verified HTTP 200 + image/png this session.
        photos: [
          {
            url: 'https://upload.wikimedia.org/wikipedia/en/1/17/Ed_Sheeran_-_The_Joker_and_the_Queen.png',
            focalPoint: '50% 50%',
            credit: 'Asylum / Atlantic Records (single cover art)',
            caption: 'Cover artwork for Ed Sheeran\'s "The Joker and the Queen," featuring Taylor Swift.',
            kind: 'primary',
          },
        ],
      },
    },
    {
      slug: 'this-love-tv-summer-i-turned-pretty',
      year: 2022,
      month: 5,
      day: 6,
      category: 'release',
      title: "This Love (Taylor's Version) arrives early, care of a TV trailer",
      snippet:
        'The second 1989 re-recording (after "Wildest Dreams (Taylor\'s Version)"), released May 6, 2022 after soundtracking the trailer for Amazon\'s The Summer I Turned Pretty — whose author-showrunner Jenny Han made Taylor songs the show\'s sonic signature.',
      sourceUrl: 'https://en.wikipedia.org/wiki/This_Love_(Taylor_Swift_song)',
      thumbnailUrl: 'https://upload.wikimedia.org/wikipedia/en/b/be/This_Love_%28Taylor%27s_Version%29.png',
      moment: {
        context:
          'Like "Wildest Dreams (Taylor\'s Version)" before it, it leapfrogged its parent album — 1989 (Taylor\'s Version) was still 17 months away — after a snippet soundtracked the first trailer for Amazon\'s The Summer I Turned Pretty on May 5, 2022; she announced the full track on her socials the day the trailer dropped, and it arrived the next day.\n\nCritics heard a gentler remake: more subdued synths, vocals less processed and more resonant, with a lean toward indie rock. The re-recording reached No. 42 on the Hot 100 — a significantly stronger showing than the original 2014 album cut ever managed.',
        sources: [
          {
            outlet: 'Wikipedia',
            url: 'https://en.wikipedia.org/wiki/This_Love_(Taylor_Swift_song)',
            source_title: 'This Love (Taylor Swift song)',
            publisher: 'Wikipedia',
            source_type: 'wiki',
            accessed_at: '2026-07-08',
            reliability_score: 2,
          },
        ],
        // Real-photo pass (2026-07-09): single cover art from Wikipedia's stable
        // upload.wikimedia.org copy (exact filename from the article HTML).
        // URL verified HTTP 200 + image/png this session.
        photos: [
          {
            url: 'https://upload.wikimedia.org/wikipedia/en/b/be/This_Love_%28Taylor%27s_Version%29.png',
            credit: 'Republic Records (single cover art)',
            caption: 'Cover artwork for "This Love (Taylor\'s Version)," the second 1989 re-recording released.',
            kind: 'primary',
            // Focal point set 2026-07-18 by viewing (300x300): extreme
            // close-up, eyes and lips in the upper-right quadrant, hair
            // filling the lower half.
            focalPoint: '58% 26%',
          },
          // Photo pass #762 (2026-07-18): Commons portrait of Jenny Han —
          // author-showrunner of The Summer I Turned Pretty, whose trailer
          // premiered the re-record (era context; BookCon 2019, not the show).
          // Commons license API-verified CC BY-SA 4.0 (Rhododendrites);
          // curl 200 image/jpeg 500x482, downloaded and vision-confirmed
          // (Han at a BookCon signing table).
          {
            url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/7c/Jenny_Han_at_BookCon_-_2019_%2826746%29_%28cropped%29.jpg/500px-Jenny_Han_at_BookCon_-_2019_%2826746%29_%28cropped%29.jpg',
            credit: 'Rhododendrites, Wikimedia Commons (CC BY-SA 4.0) — Jenny Han, BookCon 2019 (archival, era context)',
            caption: 'Jenny Han, whose Amazon adaptation of The Summer I Turned Pretty carried the re-recorded "This Love" out into the world a night early.',
            kind: 'archival',
            // Focal point set by viewing: face upper-center, BookCon banner
            // behind, folded arms along the bottom edge.
            focalPoint: '45% 24%',
          },
        ],
      },
    },
    {
      slug: 'evermore-park-lawsuits',
      year: 2021,
      month: 2,
      day: 2,
      category: 'business',
      title: 'evermore vs. Evermore: the theme-park lawsuit that ended in a draw',
      snippet:
        'A Utah fantasy park sued over the album\'s name on Feb. 2, 2021; her company countersued three weeks later over the park\'s costumed performers singing "Love Story" and "Bad Blood" without a license. By late March, both sides dropped everything — no money exchanged.',
      sourceUrl: 'https://variety.com/2021/music/news/taylor-swift-evermore-park-lawsuits-drop-utah-theme-park-trademark-1234937782/',
      thumbnailUrl: 'https://upload.wikimedia.org/wikipedia/en/0/0a/Taylor_Swift_-_Evermore.png',
      moment: {
        context:
          'Evermore Park alleged trademark infringement and "actual confusion" with its brand, seeking up to $2 million per counterfeit mark plus attorney fees; TAS Rights Management\'s countersuit answered that the park\'s costumed performers had been singing three Taylor songs in shows while ignoring numerous licensing notices from BMI.\n\nOn March 24, 2021 — barely seven weeks after the first filing — both sides dropped and dismissed everything, with a Taylor spokesperson confirming no money changed hands. One of the odder footnotes in the album\'s history.',
        sources: [
          {
            outlet: 'Variety',
            url: 'https://variety.com/2021/music/news/taylor-swift-evermore-park-lawsuits-drop-utah-theme-park-trademark-1234937782/',
            source_title: 'Taylor Swift and Evermore Park Drop Lawsuits Against One Another, With No Money Exchanged',
            publisher: 'Variety',
            source_type: 'reputable_press',
            accessed_at: '2026-07-08',
            reliability_score: 4,
          },
          {
            outlet: 'Rolling Stone',
            url: 'https://www.rollingstone.com/music/music-news/taylor-swift-evermore-park-copyright-infringement-lawsuits-dropped-1146582/',
            source_title: 'Taylor Swift, Evermore Park Drop Respective Copyright Infringement Lawsuits',
            publisher: 'Rolling Stone',
            source_type: 'reputable_press',
            accessed_at: '2026-07-08',
            reliability_score: 4,
          },
        ],
        // Real-photo pass (2026-07-09): no freely usable photo of Evermore Park
        // itself was found (Wikimedia Commons has none), so the album art at the
        // center of the dispute stands in, labeled honestly. URL verified
        // HTTP 200 + image/png this session.
        photos: [
          {
            url: 'https://upload.wikimedia.org/wikipedia/en/0/0a/Taylor_Swift_-_Evermore.png',
            credit: 'Republic Records (album cover art)',
            caption:
              "evermore's album art — the name at the center of the dueling suits. (No usable photo of the Utah park itself; the album artwork stands in.)",
            kind: 'archival',
            // Focal point set 2026-07-18 by viewing (300x300): back of head
            // with the french braid running down the center; keep the braid
            // and coat collar in frame. Photo pass #762: no second photo
            // added — Commons has no imagery of the Utah park or its founder,
            // and no on-hook alternative could be verified.
            focalPoint: '48% 30%',
          },
        ],
      },
    },
    {
      slug: 'brits-global-icon',
      significance: 'notable', // a genuine "first woman ever" record from a major international awards body (docs/decisions.md, 2026-07-19)
      year: 2021,
      month: 5,
      day: 11,
      category: 'business',
      title: 'First woman ever to take the BRITs Global Icon award',
      snippet:
        'May 11, 2021: the BRITs\' highest honor — previously given only to Elton John, David Bowie and Robbie Williams — goes to its first woman, first non-British recipient, and youngest winner.',
      sourceUrl: 'https://www.cnn.com/2021/05/10/entertainment/taylor-swift-brits-global-icon-intl-scli-gbr/index.html',
      // Image-fix pass (2026-07-10 retry): ticket #216 — old YouTube still had
      // a 'billboard NEWS' channel-branding logo baked into the frame (cosmetic
      // only per the checker; subject/era were already correct). Broadened
      // search found E! Online's own hosted copy of the Ian West/PA Images via
      // Getty Images wire photo from the ceremony — a clean editorial shot with
      // no logo overlay. URL verified HTTP 200 + image/jpeg; visually confirmed
      // (Swift on the BRITs 2021 stage in the Miu Miu two-piece, holding up the
      // Global Icon trophy, Mastercard-branded podium visible as event signage
      // — not an added watermark).
      thumbnailUrl:
        'https://akns-images.eonline.com/eol_images/Entire_Site/2021411/rs_1200x1200-210511142237-1200..2-taylor-swift-brit-awards-2021.jpg',
      moment: {
        context:
          'The ceremony doubled as a UK live-events pilot, with an O2 Arena crowd of roughly 4,000 made up largely of frontline workers — one of the first big indoor shows of the reopening — and she was there in person to accept, mid-re-recording-era, with no album of her own to promote.\n\nGame of Thrones\' Maisie Williams presented the award, and Taylor aimed her speech at the room\'s newer artists: "If you\'re being met with resistance, that probably means doing something new. If you\'re experiencing turbulence or pressure, that probably means you\'re rising."',
        sources: [
          {
            outlet: 'Billboard',
            url: 'https://www.billboard.com/music/awards/taylor-swift-inspires-with-brit-awards-2021-speech-video-9570789/',
            source_title: 'Taylor Swift Offers Inspiration in Brit Awards 2021 Speech',
            publisher: 'Billboard',
            source_type: 'reputable_press',
            accessed_at: '2026-07-09',
            reliability_score: 4,
          },
          {
            outlet: 'CNN',
            url: 'https://www.cnn.com/2021/05/10/entertainment/taylor-swift-brits-global-icon-intl-scli-gbr/index.html',
            source_title: 'Taylor Swift becomes first woman to win BRITs Global Icon award',
            publisher: 'CNN',
            source_type: 'reputable_press',
            accessed_at: '2026-07-08',
            reliability_score: 4,
          },
          {
            outlet: 'BRIT Awards',
            url: 'https://www.brits.co.uk/news/2021/taylor-swift-to-receive-global-icon-award/',
            source_title: 'Taylor Swift to receive Global Icon Award!',
            publisher: 'BRIT Awards (official)',
            source_type: 'official',
            accessed_at: '2026-07-08',
            reliability_score: 5,
          },
        ],
        // Image-fix pass (2026-07-10 retry): ticket #216 — replaced the
        // logo-overlaid YouTube still with the Ian West/PA Images via Getty
        // Images wire photo (hosted on eonline.com's own CDN), a clean shot
        // with no channel-branding overlay. URL verified HTTP 200 + image/jpeg;
        // visually confirmed (Swift on the BRITs 2021 stage, Miu Miu two-piece,
        // holding the Global Icon trophy aloft).
        photos: [
          {
            url: 'https://akns-images.eonline.com/eol_images/Entire_Site/2021411/rs_1200x1200-210511142237-1200..2-taylor-swift-brit-awards-2021.jpg',
            focalPoint: '53% 28%',
            credit: 'Ian West/PA Images via Getty Images',
            caption: 'Taylor holds up the Global Icon trophy on stage at the 2021 BRIT Awards.',
            kind: 'archival',
          },
          // Photo pass 2026-07-20 (#762): +1 verified. Maisie Williams
          // presented the Global Icon award; this media-room frame shows the
          // two together with their trophies. Billboard's own CDN; verified
          // HTTP 200 + image/jpeg, downloaded and vision-confirmed (BRIT
          // Awards 2021 step-and-repeat, Swift's silver crop-top look, holding
          // the colorful Global Icon statue). Faces sit high — focal biased up.
          {
            url: 'https://www.billboard.com/wp-content/uploads/2021/05/Taylor-Swift-and-Maisie-Williams-brit-awards-2021-billboard-1548-1620846105.jpg?w=942&h=628&crop=1',
            focalPoint: '48% 26%',
            credit: 'Getty Images, via Billboard',
            caption: 'Taylor with Maisie Williams, who presented the Global Icon Award, in the media room at the 2021 BRIT Awards.',
            kind: 'archival',
          },
        ],
      },
    },
    {
      slug: 'vmas-2022-midnights-handoff',
      // Cross-link (candidate #1409): the first of the Video-of-the-Year
      // streak the 2024 VMAs page turns into a first-ever third straight win.
      relatedIds: [
        'moment:vault-ttpd-seven-more-vmas-and-a-tie-with-beyonc-at-30',
      ],
      year: 2022,
      month: 8,
      day: 28,
      category: 'business',
      title: 'Video of the Year for All Too Well — then she announces Midnights from the podium',
      snippet:
        'Aug. 28, 2022: the short film takes the VMAs\' top prize, and mid-acceptance she drops it — "I thought it might be a fun moment to tell you that my brand-new album comes out October 21." The evermore era ended live on camera.',
      sourceUrl: 'https://en.wikipedia.org/wiki/2022_MTV_Video_Music_Awards',
      // Image-fix pass (2026-07-10): ticket #202 — old ET thumbnail was a
      // side-by-side composite (Swift at the mic + a separate Midnights
      // album-art panel), not a single photograph. Swapped to Access
      // Hollywood's single podium-speech still (verified HTTP 200 +
      // image/jpeg; visually confirmed Swift alone with the VMA statuette).
      thumbnailUrl: 'https://i.ytimg.com/vi/x_c_1qsnZ28/hqdefault.jpg',
      moment: {
        context:
          'The short film swept its categories that night — Video of the Year plus Best Longform Video and Best Direction, the direction prize for Taylor\'s own work behind the camera.\n\nAt midnight her socials revealed the title, Midnights — "the stories of 13 sleepless nights scattered throughout my life." The Moschino star romper she wore to the after-party, already reading as a teaser, is covered in this era\'s sighting items.',
        sources: [
          {
            outlet: 'Wikipedia',
            url: 'https://en.wikipedia.org/wiki/2022_MTV_Video_Music_Awards',
            source_title: '2022 MTV Video Music Awards',
            publisher: 'Wikipedia',
            source_type: 'wiki',
            accessed_at: '2026-07-08',
            reliability_score: 2,
          },
          // Two independent outlets on the announcement ITSELF. Needed: this
          // record is `business`, and its other citations are Wikipedia (weak
          // — contributes nothing) plus a Billboard piece about the
          // after-party outfit, so without these the two-outlet bar would have
          // been cleared by the YouTube link alone. `independentOutlets()`
          // counts by host, so any youtube.com link reads as one outlet
          // regardless of channel — it must never be what carries a claim.
          {
            outlet: 'Variety',
            url: 'https://variety.com/2022/music/news/taylor-swift-announces-all-new-album-for-fall-2022-1235352890/',
            source_title: "Taylor Swift Announces All-New Album, 'Midnights' for Fall 2022",
            publisher: 'Variety',
            source_type: 'reputable_press',
            accessed_at: '2026-08-12',
            reliability_score: 4,
          },
          {
            outlet: 'NPR',
            url: 'https://www.npr.org/2022/08/28/1119845749/mtv-vmas-ready-to-host-and-honor-some-of-musics-biggest-acts',
            source_title: 'Taylor Swift says a new album is coming, after winning the top award at the MTV VMAs',
            publisher: 'NPR',
            source_type: 'reputable_press',
            accessed_at: '2026-08-12',
            reliability_score: 5,
          },
          // The announcement moment on Entertainment Tonight's channel —
          // oEmbed-verified 2026-08-12 (see candidates/youtube-appearances.mjs).
          {
            outlet: 'YouTube — Entertainment Tonight',
            url: 'https://www.youtube.com/watch?v=0H4Bhf-KPZ0',
          },
          {
            outlet: 'Billboard',
            url: 'https://www.billboard.com/music/music-news/taylor-swift-2022-mtv-vmas-afterparty-outfit-midnights-1235132508/',
            source_title: "Taylor Swift's 2022 VMAs After-Party Outfit Channels Midnights",
            publisher: 'Billboard',
            source_type: 'reputable_press',
            accessed_at: '2026-07-08',
            reliability_score: 4,
          },
        ],
        // Image-fix pass (2026-07-10): ticket #202 — old ET thumbnail was a
        // side-by-side composite (Swift at the mic + a separate Midnights
        // album-art panel, per the checker's pixel read). Replaced with Access
        // Hollywood's official YouTube still, id verified via oEmbed (title:
        // "Taylor Swift Announces NEW ALBUM 'Midnights' After 2022 VMAs
        // Acceptance Speech", channel: Access Hollywood). URL verified HTTP
        // 200 + image/jpeg; visually confirmed a single photo of Swift alone
        // at the podium holding the VMA statuette.
        photos: [
          {
            url: 'https://i.ytimg.com/vi/x_c_1qsnZ28/hqdefault.jpg',
            credit: 'Access Hollywood / YouTube (press coverage still)',
            caption:
              'Taylor accepting Video of the Year at the 2022 VMAs, moments before announcing Midnights — from Access Hollywood\'s coverage of the speech.',
            kind: 'archival',
            // Focal point set 2026-07-18 by viewing (480x360): Swift at the
            // podium mid-speech, face just left of center in the upper third,
            // moon-person trophy lower right. Photo pass #762: no second
            // photo added — Commons has no 2022-VMAs Swift imagery, and MTV's
            // own speech-compilation thumbnail shows other artists, so no
            // verifiable second still of this exact moment was found.
            focalPoint: '47% 30%',
          },
        ],
      },
    },
    {
      slug: 'joe-gq-hype-accidental',
      year: 2022,
      month: 5,
      day: 9,
      category: 'relationship',
      title: '"The most accidental thing to happen in lockdown": Joe on the co-writes',
      snippet:
        'In a May 2022 GQ Hype profile, Joe Alwyn finally talked about William Bowery\'s workload — "It was just messing around on a piano and singing badly and being overheard" — five credits across folklore and evermore, all by accident.',
      sourceUrl: 'https://www.justjared.com/2022/05/09/joe-alwyn-says-writing-songs-with-taylor-swift-was-the-most-accidental-thing-to-happen-in-lockdown/',
      thumbnailUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1e/Joe_Alwyn_during_an_interview%2C_August_2018.png/500px-Joe_Alwyn_during_an_interview%2C_August_2018.png',
      moment: {
        context:
          'He\'d spent two years deflecting questions about the pseudonym; this was the fullest account he ever gave: "It was really the most accidental thing to happen in lockdown. It wasn\'t like, \'It\'s three o\'clock, it\'s time to write a song!\'"\n\nThe rest of the origin story stayed just as casual — "messing around on a piano and singing badly," being overheard, "and then thinking, you know, what if we tried to get to the end of it together?" No schedule, no sessions. His credits: "exile," "betty," "champagne problems," "coney island," and "evermore."',
        sources: [
          {
            outlet: 'Just Jared',
            url: 'https://www.justjared.com/2022/05/09/joe-alwyn-says-writing-songs-with-taylor-swift-was-the-most-accidental-thing-to-happen-in-lockdown/',
            source_title: "Joe Alwyn Says Writing Songs with Taylor Swift Was 'The Most Accidental Thing to Happen in Lockdown'",
            publisher: 'Just Jared',
            source_type: 'reputable_press',
            accessed_at: '2026-07-08',
            reliability_score: 3,
          },
          {
            outlet: 'iHeart',
            url: 'https://www.iheart.com/content/2022-05-09-joe-alwyn-opens-up-about-accidentally-writing-songs-with-taylor-swift/',
            source_title: "Joe Alwyn Opens Up About 'Accidentally' Writing Songs With Taylor Swift",
            publisher: 'iHeartRadio',
            source_type: 'reputable_press',
            accessed_at: '2026-07-08',
            reliability_score: 3,
          },
        ],
        // Real-photo pass (2026-07-09): freely licensed Commons still of Alwyn
        // mid-interview; license (CC BY-SA 3.0) verified on the file page.
        // URL verified HTTP 200 + image/png this session.
        photos: [
          {
            url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1e/Joe_Alwyn_during_an_interview%2C_August_2018.png/500px-Joe_Alwyn_during_an_interview%2C_August_2018.png',
            // Face centered, eyes ~1/3 down; keep it framed under a wide crop.
            focalPoint: '50% 32%',
            credit: 'Collider Video (CC BY-SA 3.0) via Wikimedia Commons',
            caption: 'Joe Alwyn during a 2018 interview — years into the same press-shy stretch the GQ Hype profile finally opened up.',
            kind: 'archival',
          },
        ],
      },
    },

    // ── Migrated from content.ts RAW (consolidation stage 2a, 2026-07-19) ──
    {
      // Migrated 2026-07-19 from apps/web/lib/longlive/content.ts (RAW —
      // consolidation stage 2a): text unchanged; legacy id kept as slug.
      slug: "evermore-album",
      // Cross-link (candidate #1400): the folklore surprise-drop template this
      // record reused five months later — this is literally "folklore's sister."
      relatedIds: [
        "moment:vault-lover-sixteen-hours-notice-the-announcement-that-invented-the-surp",
      ],
      year: 2020,
      month: 12,
      day: 11,
      category: "music",
      title: "folklore’s sister arrives",
      // Era-timeline milestone (stage 2b, 2026-07-19): derived MILESTONES
      // now come from these markers — legacy id kept for stability.
      milestone: { id: "m-ever-1", label: "evermore surprise drop", kind: "album" },
      snippet: "A second surprise album in five months — warmer, rustier, and just as literary.",
      moment: {
        sources: [
          {
            outlet: 'The Recording Academy',
            url: 'https://www.grammy.com/news/taylor-swift-albums-guide-eras-discography/',
            source_title: 'Songbook: An Era-By-Era Breakdown Of Taylor Swift\'s Journey From Country Starlet To Pop Phenomenon',
            publisher: 'The Recording Academy',
            source_type: 'official',
            accessed_at: '2026-08-11',
            reliability_score: 5,
          },
          {
            outlet: 'Entertainment Tonight',
            url: 'https://www.etonline.com/taylor-swift-announces-evermore-the-surprise-sister-record-to-folklore-157598',
            source_title: 'Taylor Swift Announces \'evermore,\' the Surprise \'Sister Record\' to \'folklore\'',
            publisher: 'Entertainment Tonight',
            source_type: 'reputable_press',
            accessed_at: '2026-08-11',
            reliability_score: 3,
          },
        ],
        context: "evermore extended the folklore universe into late autumn: flannel, firelight, and some of her most intricate storytelling.\n\nTaylor announced it with a note calling folklore's \"sister record\" not a spillover of extra songs but a natural continuation she \"couldn't stop writing.\"",
        // Photo pass #762 (2026-07-19): alternate official frame of the
        // "willow" video, which premiered alongside the album at midnight —
        // video ID verified via YouTube oEmbed (author "Taylor Swift",
        // @TaylorSwift) this session; curl 200 image/jpeg 1280x720;
        // Read-viewed: hooded Swift in the snowy night bonfire scene.
        // (The video's default thumbnail is used on the "willow" page —
        // distinct URL per the no-duplicates rule.)
        photos: [
          {
            url: 'https://i.ytimg.com/vi/RsEZmictANA/maxres3.jpg',
            credit: 'YouTube / Taylor Swift',
            caption: 'The "willow" video — released with the album at midnight — carried evermore\'s wintry, firelit look.',
            kind: 'archival',
            focalPoint: '60% 25%',
          },
          {
            // Photo pass (issue #1721, 2026-08-25).
            url: 'https://upload.wikimedia.org/wikipedia/en/0/0a/Taylor_Swift_-_Evermore.png',
            credit: 'Republic Records / Beth Garrabrant',
            caption: 'Official evermore album cover art.',
            kind: 'primary',
          },
        ],
      },
    },
    {
      // Migrated 2026-07-19 from apps/web/lib/longlive/content.ts (RAW —
      // consolidation stage 2a): text unchanged; legacy id kept as slug.
      slug: "evermore-willow",
      year: 2020,
      month: 12,
      day: 11,
      category: "music",
      title: "\"willow\" leads the era",
      snippet: "The lead single doubles as the album's only official single release.",
      video: { youtubeId: "RsEZmictANA", title: "Taylor Swift - willow" },
      moment: {
        sources: [
          {
            outlet: 'NME',
            url: 'https://www.nme.com/news/music/watch-taylor-swifts-music-video-for-willow-2836507',
            source_title: 'Watch Taylor Swift\'s fantastical new music video for \'Willow\'',
            publisher: 'NME',
            source_type: 'reputable_press',
            accessed_at: '2026-08-11',
            reliability_score: 4,
          },
          {
            outlet: 'The Recording Academy',
            url: 'https://www.grammy.com/news/taylor-swift-brings-folklore-album-life-2021-grammys-medley-2021-grammy-awards-show/',
            source_title: 'Taylor Swift Brings \'Folklore\' Album to Life With 2021 GRAMMYs Medley',
            publisher: 'The Recording Academy',
            source_type: 'official',
            accessed_at: '2026-08-11',
            reliability_score: 5,
          },
        ],
        context: "\"willow\" was released same-day as the album as its lead single and only Hot 100 top-10 hit from evermore — later performed live for the first time at the 2021 Grammys.",
        // Photo pass #762 (2026-07-19): official video still — ID RsEZmictANA
        // (already cited by this entry's video field) verified via YouTube
        // oEmbed (author "Taylor Swift"); curl 200 image/jpeg 1280x720;
        // Read-viewed: Swift in the glass-box carnival scene.
        photos: [
          {
            url: 'https://i.ytimg.com/vi/RsEZmictANA/maxresdefault.jpg',
            credit: 'YouTube / Taylor Swift',
            caption: 'The glass-box scene from the self-directed "willow" video.',
            kind: 'archival',
            focalPoint: '45% 20%',
          },
          {
            // Photo pass (issue #1721, 2026-08-25): verified live via the
            // content-engine's own probe() despite requiring no special
            // headers in that check.
            url: 'https://akns-images.eonline.com/eol_images/Entire_Site/2021214/rs_1200x1200-210314182056-1200.-taylor-swift-performance-2021-grammy-awards-red-carpet-fashion.jpg',
            credit: 'E! News / Getty Images',
            caption: '"willow" performed live for the first time at the 2021 Grammy Awards, March 14, 2021.',
            kind: 'archival',
          },
        ],
      },
    },
    // Two duplicate stubs removed here (issue #616, 2026-07-29):
    // - "evermore-no-body-no-crime" told the same HAIM-featuring murder
    //   ballad as the richer, sourced item above.
    // - "evermore-champagne-problems" told the same failed-proposal song as
    //   the richer, sourced "champagne problems, a fictional proposal gone
    //   wrong" item above — which already carries the identical lyric-video
    //   still photo this stub also had, so nothing unique was lost.
    {
      // Migrated 2026-07-19 from apps/web/lib/longlive/content.ts (RAW —
      // consolidation stage 2a): text unchanged; legacy id kept as slug.
      slug: "evermore-right-where-you-left-me",
      year: 2021,
      month: 1,
      day: 7,
      category: "music",
      title: "The deluxe edition adds two tracks",
      snippet: "\"right where you left me\" and \"it's time to go\" arrive a month after the album.",
      moment: {
        sources: [
          {
            outlet: 'NME',
            url: 'https://www.nme.com/news/music/taylor-swift-releases-digital-deluxe-edition-of-evermore-featuring-two-bonus-songs-2851027',
            source_title: 'Stream Taylor Swift\'s deluxe edition of \'Evermore\', featuring two bonus songs',
            publisher: 'NME',
            source_type: 'reputable_press',
            accessed_at: '2026-08-11',
            reliability_score: 4,
          },
          {
            outlet: 'Consequence',
            url: 'https://consequence.net/2021/01/stream-taylor-swift-evermore-deluxe-edition-bonus-tracks/',
            source_title: 'Taylor Swift Releases evermore Deluxe Edition Bonus Tracks "Right Where You Left Me" and "It\'s Time to Go": Stream',
            publisher: 'Consequence',
            source_type: 'reputable_press',
            accessed_at: '2026-08-11',
            reliability_score: 3,
          },
        ],
        // Corrected 2026-08-11: the deluxe shipped on CD and vinyl alongside
        // the original in December; only the two bonus tracks' STREAMING
        // release was later (2021-01-07, four weeks on). Both citations below
        // say so, and "three weeks" also contradicted this item's own snippet.
        context:
          "The two deluxe-edition bonus tracks reached streaming four weeks after the original — \"right where you left me\" and \"it's time to go\", both later folded into the era's standard track list.",
        // Photo pass #762 (2026-07-19): official lyric-video still — ID
        // Ur_wAcYDnuA verified via YouTube oEmbed ("Taylor Swift - right
        // where you left me (Official Lyric Video)", author "Taylor Swift");
        // curl 200 image/jpeg 1280x720; Read-viewed: the empty-table scene.
        photos: [
          {
            url: 'https://i.ytimg.com/vi/Ur_wAcYDnuA/maxresdefault.jpg',
            credit: 'YouTube / Taylor Swift',
            caption: 'The empty restaurant table of the official lyric video — "right where you left me."',
            kind: 'archival',
            focalPoint: '52% 55%',
          },
          {
            // Photo pass (issue #1721, 2026-08-25).
            url: 'https://consequence.net/wp-content/uploads/2021/01/streaming-taylor-swift-evermore-deluxe-bonus-tracks.jpg?quality=80',
            credit: 'Beth Garrabrant / Consequence',
            caption: 'Taylor Swift in an evermore-era promotional photo, used to announce the deluxe edition\'s two bonus tracks.',
            kind: 'reference',
          },
        ],
      },
    },
    {
      // Migrated 2026-07-19 from apps/web/lib/longlive/content.ts (RAW —
      // consolidation stage 2a): text unchanged; legacy id kept as slug.
      slug: "evermore-marjorie",
      coveredBy: 'marjorie-sung-back-by-her-grandmothers-own-voice',
      year: 2020,
      month: 12,
      day: 11,
      category: "music",
      tags: ["Lore"],
      // Cross-link (crosslink-opportunity, 2026-08-13): the moment page that
      // foregrounds Marjorie Finlay's own archival vocals in the outro.
      relatedIds: ['moment:vault-evermore-marjorie-sung-back-by-her-grandmothers-own-voice'],
      title: "\"marjorie,\" for her grandmother",
      snippet: "A tribute built partly from archival recordings of Taylor's late grandmother, opera singer Marjorie Finlay.",
      moment: {
        sources: [
          {
            outlet: 'South China Morning Post',
            url: 'https://www.scmp.com/magazines/style/entertainment/article/3244204/who-was-taylor-swifts-opera-singer-grandma-marjorie-finlay-pop-stars-lookalike-relative-was-star',
            source_title: 'Who was Taylor Swift\'s opera singer grandma, Marjorie Finlay?',
            publisher: 'South China Morning Post',
            source_type: 'reputable_press',
            accessed_at: '2026-08-11',
            reliability_score: 4,
          },
          {
            outlet: 'Capital FM',
            url: 'https://www.capitalfm.com/features/taylor-swift-grandmother-marjorie-opera-singer-evermore-vocals/',
            source_title: 'Taylor Swift Features Grandmother\'s Opera Singing Vocals On Evermore Track \'Marjorie\'',
            publisher: 'Capital FM',
            source_type: 'reputable_press',
            accessed_at: '2026-08-11',
            reliability_score: 3,
          },
        ],
        context: "The song incorporates real vocal recordings of Marjorie Finlay, Taylor's grandmother and a professional opera singer who died in 2003 — Taylor has spoken about writing it as a way of \"bringing her back.\"",
        // Photo pass #762 (2026-07-19): official lyric-video still — ID
        // hP6QpMeSG6s verified via YouTube oEmbed ("Taylor Swift - marjorie
        // (Official Lyric Video)", author "Taylor Swift"); curl 200 image/jpeg
        // 1280x720; Read-viewed: an archival black-and-white portrait of
        // Marjorie Finlay from the video itself.
        photos: [
          {
            url: 'https://i.ytimg.com/vi/hP6QpMeSG6s/maxresdefault.jpg',
            credit: 'YouTube / Taylor Swift',
            caption: 'Marjorie Finlay, in an archival portrait from the official lyric video.',
            kind: 'archival',
            focalPoint: '40% 40%',
          },
          {
            // Photo pass (issue #1721, 2026-08-25).
            url: 'https://images.hellomagazine.com/horizon/original_aspect_ratio/bac8a4aab69b-screenshot-2025-04-17-091133.png',
            credit: 'HELLO! Magazine',
            caption: 'A black-and-white studio portrait of Marjorie Finlay, Taylor Swift\'s grandmother and a professional opera singer, from the early 1950s.',
            kind: 'archival',
          },
        ],
      },
    },

    // ── YouTube-appearances research pass (2026-08-12) ──
    // Links oEmbed-verified; see supabase/seed/candidates/youtube-appearances.mjs
    // and docs/research/2026-08-12-youtube-appearances-manifest.md.
    {
      // Cross-link (Stage 3, 2026-08-13): the William Bowery pseudonym thread
      // — the two songs he's credited on.
      relatedIds: [
        'moment:vault-evermore-champagne-problems-a-fictional-proposal-gone-wrong',
        'moment:vault-evermore-the-evermore-title-tracks-bridge-written-after-the-fact-by-b',
      ],
      year: 2020,
      month: 12,
      day: 14,
      category: 'music',
      slug: 'on-kimmel-three-days-after-evermore-how-the-secret-held',
      title: 'On Kimmel, three days after evermore: how the secret held',
      snippet:
        'A talk-show stop days after evermore\'s surprise drop and the night after she turned 31 — keeping an album secret in quarantine, fan theories, and the "William Bowery" pseudonym question.',
      sourceUrl: 'https://www.rollingstone.com/music/music-news/taylor-swift-jimmy-kimmel-live-folklore-evermore-1104051/',
      thumbnailUrl: 'https://i.ytimg.com/vi/ionfV_r8s40/hqdefault.jpg',
      // Video backfill 2026-12-02: the official upload on Jimmy Kimmel Live's own channel
      // (oEmbed-verified: HTTP 200, allowlisted author).
      video: {
        youtubeId: 'ionfV_r8s40',
        title: 'Taylor Swift on Turning 31, New Album, Fan Theories, Documentary & Boyfriend’s Pseudonym',
      },
      moment: {
        context:
          'The remote sit-down with Jimmy Kimmel covered the folklore/evermore surprise-album playbook from the inside: how the second secret held, what the fans had already decoded, and the songwriting credit — "William Bowery" — which she had confirmed as Joe Alwyn three weeks earlier in the Long Pond Studio Sessions film (covered in the folklore era). The full interview is on the show\'s official channel.',
        sources: [
          {
            outlet: 'Rolling Stone',
            url: 'https://www.rollingstone.com/music/music-news/taylor-swift-jimmy-kimmel-live-folklore-evermore-1104051/',
            source_title: "Taylor Swift Debunks 'Woodvale' Third Album Theory on 'Kimmel'",
            publisher: 'Rolling Stone',
            source_type: 'reputable_press',
            accessed_at: '2026-08-12',
            reliability_score: 4,
          },
          {
            outlet: 'YouTube — Jimmy Kimmel Live',
            url: 'https://www.youtube.com/watch?v=ionfV_r8s40',
            source_title: 'Taylor Swift on Turning 31, New Album, Fan Theories, Documentary & Boyfriend’s Pseudonym',
            publisher: 'Jimmy Kimmel Live',
            source_type: 'official',
            accessed_at: '2026-12-02',
            reliability_score: 5,
            notes:
              "The channel's own upload, the moment's `video`. oEmbed-verified 2026-12-02 (HTTP 200, author Jimmy Kimmel Live).",
          },
        ],
        // Photo pass (issue #1721, 2026-08-25).
        photos: [
          {
            url: 'https://www.rollingstone.com/wp-content/uploads/2020/12/Kimmtaylor.jpg?w=1600&h=900&crop=1',
            // Focal point set 2026-08-31 (photo-enrichment, #762) by viewing:
            // split-screen frame; Taylor's face sits in the right panel, upper-third.
            focalPoint: '78% 32%',
            credit: 'Rolling Stone / ABC',
            caption: 'Taylor Swift\'s December 14, 2020 remote appearance on Jimmy Kimmel Live discussing the folklore/evermore surprise albums.',
            kind: 'reference',
          },
        ],
      },
    },

    {
      year: 2021,
      month: 3,
      day: 14,
      category: 'business',
      significance: 'defining', // a historic Grammy record on its own, and the middle link in her eventual record 4 (docs/decisions.md, 2026-07-19)
      relatedIds: [
        'moment:vault-lover-sixteen-hours-notice-the-announcement-that-invented-the-surp',
        'moment:vault-midnights-a-record-fourth-album-of-the-year-grammy-for-midnights',
        'moment:vault-1989-1989-wins-album-of-the-year-making-her-the-first-woman-to-wi',
        'moment:vault-fearless-fearless-makes-her-the-youngest-album-of-the-year-winner-for',
      ],
      slug: 'folklore-makes-her-the-first-woman-to-win-album-of-the-year-three-times',
      title: 'folklore makes her the first woman to win Album of the Year three times',
      snippet:
        'A third Grammy for Album of the Year — joining Frank Sinatra, Paul Simon, and Stevie Wonder as the only artists ever to do it three times.',
      sourceUrl: 'https://www.cbsnews.com/news/taylor-swift-first-woman-win-album-of-the-year-grammy-awards-three-times/',
      thumbnailUrl:
        'https://assets3.cbsnewsstatic.com/hub/i/r/2021/03/15/e53c1cc2-5b66-4cc7-8ffe-4143fd3635cc/thumbnail/620x445g2/fc83de0ccaff91d78c6330439a42f406/gettyimages-1307122849.jpg',
      moment: {
        context:
          'The March 14, 2021 win — after Fearless in 2010 and 1989 in 2016 — made her the first woman with three Album of the Year Grammys, in a field that included Dua Lipa, Post Malone, HAIM, and Coldplay.\n\nAccepting at the pandemic-limited ceremony, she thanked Jack Antonoff, Aaron Dessner, and engineers Laura Sisk and Jonathan Low ("I had the best time writing songs with you in quarantine"), told Justin Vernon — whom she still had never met in person — "I\'m so excited to meet you someday," and thanked fans for meeting her in "this imaginary world that we created." It was her only win of the night from six nominations, and the one that mattered.\n\nThe 63rd Grammys were a pandemic ceremony — staged part-indoors, part-outdoors around the Los Angeles Convention Center and hosted by Trevor Noah, with nominees seated at spaced tables rather than a packed arena. Earlier in the night Taylor gave one of the show\'s signature performances: a hushed folklore/evermore medley — "cardigan," "august," and "willow" — that opened with her perched atop a moss-covered cabin built in a fairy-lit indoor forest, then moved inside the cabin and out onto its lawn alongside the album\'s co-producers Antonoff and Dessner, the first time the three had performed the songs together before an audience. folklore had been recorded remotely during lockdown and finished 2020 as the best-selling album of the year in the United States, so its Album of the Year win doubled as the pandemic\'s defining critical statement. The three-time distinction placed her beside Frank Sinatra, Paul Simon, and Stevie Wonder — the only artists who had ever done it — and no woman before her; three years later she would pass all of them, taking a record-setting fourth with Midnights in 2024, the most Album of the Year wins by anyone in Grammy history.',
        sources: [
          {
            outlet: 'CBS News',
            url: 'https://www.cbsnews.com/news/taylor-swift-first-woman-win-album-of-the-year-grammy-awards-three-times/',
          },
          {
            outlet: 'Billboard',
            url: 'https://www.billboard.com/music/awards/taylor-swift-wins-album-of-the-year-2021-grammy-awards-folklore-9540496/',
          },
          {
            outlet: 'Rolling Stone',
            url: 'https://www.rollingstone.com/music/music-news/taylor-swift-performed-folklore-evermore-medley-2021-grammy-awards-1140876/',
            source_title: "Watch Taylor Swift Perform a 'Folklore,' 'Evermore' Medley in the Shire at 2021 Grammy Awards",
            publisher: 'Rolling Stone',
            source_type: 'reputable_press',
            accessed_at: '2026-08-13',
            reliability_score: 4,
          },
        ],
        // Photo-enrichment run 16 (2026-07-18, #762): focal points only — the
        // page already carries two distinct verified photos. Both downloaded
        // and viewed this session; values set per image, by eye.
        // Photo pass 2026-07-19 (bulk-to-6+, docs/decisions.md): 4 more real,
        // verified photos of the people and performance the context text
        // names directly. Stopped at 6, not 7+ — the folklore cover art
        // (the obvious 7th) is already used on 4 other items in this file,
        // at the image-overuse checker's limit; several other candidate
        // outlet CDNs 404'd or resolved through an unrecognized mirror
        // domain this pass declined to trust rather than hotlink blind.
        photos: [
          {
            url: 'https://assets3.cbsnewsstatic.com/hub/i/r/2021/03/15/e53c1cc2-5b66-4cc7-8ffe-4143fd3635cc/thumbnail/620x445g2/fc83de0ccaff91d78c6330439a42f406/gettyimages-1307122849.jpg',
            credit: 'Kevin Mazur/Getty Images for The Recording Academy',
            caption: 'At the 63rd Grammy Awards, March 14, 2021, where folklore won Album of the Year.',
            kind: 'primary',
            focalPoint: '53% 22%',
          },
          {
            url: 'https://www.billboard.com/wp-content/uploads/2021/03/Taylor-Swift-grammy-award-2021-billboard-1548-1615778248.jpg?w=942&h=628&crop=1',
            credit: 'Kevin Winter/Getty Images for The Recording Academy',
            caption: 'Accepting the Album of the Year Grammy — her third, a first for any woman.',
            kind: 'primary',
            focalPoint: '45% 25%',
          },
          {
            url: 'https://www.billboard.com/wp-content/uploads/2021/03/taylor-swift-2021-grammy-performance-billboard-1548-1615770993.jpg',
            focalPoint: '57% 42%',
            credit: 'Getty Images for The Recording Academy, via Billboard',
            caption: 'Jack Antonoff, Taylor, and Aaron Dessner perform the folklore/evermore medley earlier the same night.',
            kind: 'archival',
          },
          {
            url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ad/Jack_Antonoff_at_Electric_Lady_Studios_2023_%28cropped%29.jpg/1280px-Jack_Antonoff_at_Electric_Lady_Studios_2023_%28cropped%29.jpg',
            focalPoint: '48% 25%',
            credit: 'Alex Lockett, Wikimedia Commons (CC BY-SA 4.0)',
            caption: "Jack Antonoff, whom Taylor thanked first in her acceptance speech — folklore's co-producer.",
            kind: 'reference',
          },
          {
            url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a3/Aaron_Dessner_at_Way_Out_West_2014.jpg/1280px-Aaron_Dessner_at_Way_Out_West_2014.jpg',
            focalPoint: '55% 22%',
            credit: 'Kim Metso (Slackernrrd), Wikimedia Commons (CC BY-SA 4.0)',
            caption: 'Aaron Dessner of The National, folklore\'s other co-producer, thanked in the same speech.',
            kind: 'reference',
          },
          {
            url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c4/Primavera19_-6_%2848986116446%29_%28cropped%29.jpg/500px-Primavera19_-6_%2848986116446%29_%28cropped%29.jpg',
            focalPoint: '48% 33%',
            credit: 'Raph_PH, Wikimedia Commons (CC BY 2.0)',
            caption: 'Justin Vernon (Bon Iver), whom Taylor told "I\'m so excited to meet you someday" — the two had never met in person despite co-writing "exile."',
            kind: 'reference',
          },
          {
            url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/Guests_at_the_2026_Met_Gala_435_%28Blake_Lively%29.jpg/500px-Guests_at_the_2026_Met_Gala_435_%28Blake_Lively%29.jpg',
            focalPoint: '48% 20%',
            credit: 'SWinxy, Wikimedia Commons (CC BY 4.0)',
            caption: 'Blake Lively, whom Taylor thanked in the same speech alongside Ryan Reynolds and their children — James, Inez, and Betty each lend their names to folklore songs.',
            kind: 'reference',
          },
        ],
      },
    },
    {
      year: 2021,
      month: 3,
      day: 14,
      category: 'fashion',
      slug: 'a-custom-etro-gown-for-the-folklore-evermore-medley',
      title: 'A custom Etro gown for the folklore/evermore medley',
      snippet:
        'A blue-and-gold Etro gown for a Grammy-night medley of "cardigan," "august," and "willow" with Aaron Dessner and Jack Antonoff.',
      sourceUrl: 'https://www.shefinds.com/collections/taylor-swift-etro-grammys-performance-dress/',
      // Image-fix pass (2026-07-10): ticket #227 — the shefinds.com image was
      // the January 2020 Sundance red-carpet look (SUNDANCE step-and-repeat
      // visible in frame), wrong event/year/outfit for this record. Replaced
      // with Billboard's photo of the actual 2021 Grammys folklore/evermore
      // medley performance (moss-covered cabin staging, Jack Antonoff on
      // guitar, Swift in the gold/blue Etro gown) — verified HTTP 200 +
      // image/jpeg, downloaded and confirmed by eye, credit line from the
      // Billboard article caption.
      thumbnailUrl:
        'https://www.billboard.com/wp-content/uploads/2021/03/taylor-swift-2021-grammy-performance-billboard-1548-1615770993.jpg?w=942&h=628&crop=1',
      moment: {
        context:
          'The floor-length blue-and-gold Etro gown — high slit, seventies lines — was built for the night\'s most theatrical staging: a moss-covered cabin on a woodland hillside set, where she moved through "cardigan," "august," and "willow" with Aaron Dessner and Jack Antonoff. Etro posted a sketch of the design after the show.\n\nIt was one half of a two-look night: on the red carpet she wore a custom floral Oscar de la Renta mini with botanical appliqués tacked on individually — plus a matching mask — a look Oscar de la Renta itself billed as "Floral Folklore."',
        sources: [
          {
            outlet: 'SheFinds',
            url: 'https://www.shefinds.com/collections/taylor-swift-etro-grammys-performance-dress/',
          },
          {
            outlet: 'Billboard',
            url: 'https://www.billboard.com/music/pop/taylor-swift-floral-2021-grammy-awards-dress-video-9540868/',
          },
        ],
        photos: [
          {
            // Image-fix pass (2026-07-10): ticket #227 — same replacement as
            // thumbnailUrl above (see comment there for verification detail).
            url: 'https://www.billboard.com/wp-content/uploads/2021/03/taylor-swift-2021-grammy-performance-billboard-1548-1615770993.jpg?w=942&h=628&crop=1',
            credit: 'TAS Rights Management 2021, via Getty Images / Billboard',
            caption: 'The custom Etro gown during the folklore medley staging at the 2021 Grammys.',
            kind: 'primary',
            // Focal point set by viewing (photo pass #762, 2026-07-19): wide
            // cabin-set stage shot, Swift standing in the lit doorway right
            // of center, her face just above the vertical midline.
            focalPoint: '59% 42%',
          },
          // Photo pass #762 (2026-07-19): stays at 1 photo — the cited
          // Billboard article's only other asset is a "Billboard News"
          // branded video still, and it shows the Oscar de la Renta
          // red-carpet mini, not this page's Etro performance gown
          // (downloaded and viewed to check). The SheFinds image was already
          // rejected as wrong-event by ticket #227.
        ],
        // Shop pass (2026-07-20): the gown was custom-built for this
        // performance — no product page exists — offering Etro's current
        // long silk gown, verified live in-browser (curl/WebFetch are
        // blocked on etro.com).
        products: [
          {
            brand: 'Etro',
            item: 'Peau D\'Ange Silk Maxi Dress with Flower and Bee Motif',
            retailer: 'etro.com',
            url: 'https://www.etro.com/us-en/peau-d-ange-silk-long-dress-with-floral-motif-WRHA056599SP1L7X0808.html',
            // Photo pass (t_fa7bfb57 round 2, 2026-08-31): retailer PDP image,
            // curl-verified 200 image/* response.
            imageUrl: 'https://content.etro.com/Adaptations/900/WRHA056599SP1L7X0808_WF_01.jpg',
            matchTier: 'unscored',
            kind: 'dress',
            price: '$2,880.00',
            isAlternative: true,
            altNote:
              'Her gown was custom-built; this was Etro\'s closest long silk gown, but as of 2026-10-25 its page redirects to a category listing — no longer live.',
            inStock: false,
            verifiedAt: '2026-10-25T19:30:00.000Z'
          },
        ],
      },
    },
    // Three duplicate stubs removed here (issue #616, 2026-07-29):
    // - "folklore-cardigan" told the same cardigan/cottagecore fashion story
    //   as the richer, sourced "cardigan" video item above; its unique
    //   shoppable product (the cardigan itself) was merged there.
    // - "folklore-teenage-love-triangle" told the same fictional cardigan/
    //   august/betty love triangle as the richer, sourced item at the top of
    //   this file, in two sentences with no sources.
    // - "folklore-william-bowery" told the same Nov. 25, 2020 William Bowery
    //   reveal as the richer, sourced `william-bowery-is-joe` item — whose
    //   sourcing also corrects this stub's "Bowery Hotel" origin claim
    //   (it's the Bowery neighborhood; fans' hotel theory was wrong), so
    //   removing it also removes a factual error.
    {
      // Migrated 2026-07-19 from apps/web/lib/longlive/content.ts (RAW —
      // consolidation stage 2a): text unchanged; legacy id kept as slug.
      slug: "folklore-aoty",
      year: 2021,
      month: 3,
      day: 14,
      category: "music",
      // Cross-link (Stage 3, 2026-08-17): the richer telling of the same
      // Grammy Album of the Year win.
      relatedIds: [
        "moment:vault-evermore-folklore-makes-her-the-first-woman-to-win-album-of-the-year-",
      ],
      title: "A third Album of the Year",
      // Era-timeline milestone (stage 2b, 2026-07-19): derived MILESTONES
      // now come from these markers — legacy id kept for stability.
      milestone: { id: "m-folk-2", label: "folklore wins AOTY", kind: "award" },
      snippet: "folklore wins the Grammy for Album of the Year, her third — the most by a woman.",
      // Video backfill 2026-12-02: the official upload on GRAMMYS's own channel
      // (oEmbed-verified: HTTP 200, allowlisted author).
      video: {
        youtubeId: 'JPmvsG3iSF4',
        title: "Watch Taylor Swift Win Album Of The Year For 'Folklore' In 2021 | GRAMMY Rewind",
      },
      moment: {
        sources: [
          {
            outlet: 'The Recording Academy',
            url: 'https://www.grammy.com/news/taylor-swift-wins-album-year-folklore-2021-grammys/',
            source_title: 'Taylor Swift Wins Album Of The Year For \'Folklore\' | 2021 GRAMMY Awards Show',
            publisher: 'The Recording Academy',
            source_type: 'awards_database',
            accessed_at: '2026-08-11',
            reliability_score: 5,
          },
          {
            outlet: 'CBS News',
            url: 'https://www.cbsnews.com/news/taylor-swift-first-woman-win-album-of-the-year-grammy-awards-three-times/',
            source_title: 'Taylor Swift becomes first woman to win Album of the Year Grammy 3 times',
            publisher: 'CBS News',
            source_type: 'reputable_press',
            accessed_at: '2026-08-11',
            reliability_score: 4,
          },
          {
            outlet: 'YouTube — GRAMMYS',
            url: 'https://www.youtube.com/watch?v=JPmvsG3iSF4',
            source_title: "Watch Taylor Swift Win Album Of The Year For 'Folklore' In 2021 | GRAMMY Rewind",
            publisher: 'GRAMMYS',
            source_type: 'official',
            accessed_at: '2026-12-02',
            reliability_score: 5,
            notes:
              "The channel's own upload, the moment's `video`. oEmbed-verified 2026-12-02 (HTTP 200, author GRAMMYS).",
          },
        ],
        context: "At the 63rd Annual Grammy Awards, folklore won Album of the Year — Taylor's third win in the category, after Fearless and 1989, making her the first woman to win it three times.\n\nShe performed a acoustic-lawn medley of \"cardigan,\" \"august,\" and \"willow\" (evermore's lead single) at the ceremony.",
        // Photo pass #762 (2026-07-19): lead image of Billboard's own AOTY-win
        // story (billboard.com/wp-content, EXIF copyright "2021 Recording
        // Academy"); curl 200 image/jpeg 1548x1024; Read-viewed: Swift in the
        // floral Oscar de la Renta dress accepting the award onstage with
        // Laura Sisk, Jack Antonoff, and Aaron Dessner holding the gramophone.
        photos: [
          {
            url: 'https://www.billboard.com/wp-content/uploads/2021/03/Taylor-Swift-grammy-award-2021-billboard-1548-1615778248.jpg',
            credit: 'Recording Academy, via Billboard',
            caption: 'Accepting Album of the Year for folklore with Laura Sisk, Jack Antonoff, and Aaron Dessner — her record third win.',
            focalPoint: '44% 18%',
          },
          {
            // Salvaged 2026-07-19 from photo-enrichment PR #886 (otherwise
            // superseded by a racing run): the press-room shot from NME's own
            // report on this win — a distinct frame from the onstage
            // acceptance above. Re-verified 200 image/jpeg (548KB,
            // 2000x1270, unwatermarked); credit per the article.
            url: 'https://www.nme.com/wp-content/uploads/2021/03/taylor-swift-grammys-2021-1.jpg',
            credit: 'Kevin Mazur/Getty Images for The Recording Academy, via NME',
            caption: 'Holding the Album of the Year Grammy for folklore in the press room, March 14, 2021 — her third, a first for any woman.',
            kind: 'primary',
            // Face upper right of center.
            focalPoint: '57% 25%',
          },
        ],
      },
    },

    // --- Music-backstory + chart-record depth pass (2026-07-05): the album's
    // music backstories were thin (3 items) relative to its 13-plus track
    // list, so this batch digs into song-by-song writing stories with
    // on-record Taylor/collaborator quotes, plus two chart records verified
    // with a working second source this session — including the entire-
    // Hot-100-top-10 record flagged as parked in this file's header note
    // (a second source, Wikipedia's Anti-Hero page, was reachable this time).
    // Every claim below verified against its cited source(s) directly.
    {
      year: 2022,
      month: 10,
      day: 7,
      category: 'music',
      slug: 'a-mad-men-rerun-gave-midnights-its-opening-track',
      title: 'A Mad Men rerun gave Midnights its opening track',
      snippet:
        'She found "lavender haze" watching Mad Men, looked up its 1950s meaning — "an all-encompassing love glow" — and turned it into an opening track defending her relationship from tabloid noise.',
      sourceUrl:
        'https://www.rollingstone.com/music/music-news/taylor-swift-reveals-lavender-haze-midnights-inspiration-joe-alwyn-1234607000/',
      thumbnailUrl: null,
      moment: {
        context:
          'In an Instagram video explaining the song, Taylor said: "I happened upon the phrase \'lavender haze\' when I was watching Mad Men. And I looked it up because I thought it sounded cool, and it turns out that it\'s a common phrase used in the \'50s where they would just describe being in love... If you were in the lavender haze, then that meant that you were in that all-encompassing love glow."\n\nShe tied it directly to her own six-year relationship with Joe Alwyn: "My relationship for six years, we\'ve had to dodge weird rumors, tabloid stuff, and we just ignore it... this song is sort of about the act of ignoring that stuff to protect the real stuff."',
        sources: [
          {
            outlet: 'Rolling Stone',
            url: 'https://www.rollingstone.com/music/music-news/taylor-swift-reveals-lavender-haze-midnights-inspiration-joe-alwyn-1234607000/',
          },
        ],
        // Real-photo pass (2026-07-09): single artwork from Wikipedia's stable
        // upload.wikimedia.org copy. Verified HTTP 200 + image/png this session.
        photos: [
          {
            url: 'https://upload.wikimedia.org/wikipedia/en/a/af/Taylor_Swift_-_Lavender_Haze.png',
            // Photo pass #762 (2026-08-08): downloaded and viewed — her face
            // sits lower-center of the purple-water artwork, below the title.
            focalPoint: '48% 72%',
            credit: 'Republic Records',
            caption: 'Single artwork for "Lavender Haze," the Mad Men-inspired opening track.',
            kind: 'primary',
          },
        ],
      },
    },

    // --- Deep timeline fill (2026-07-08, content/deep-d): rollout, records,
    // Eras Tour milestones, and era-spanning moments the corpus was missing.
    // Every claim verified against its cited source(s) this session; new items
    // carry the audit's additive provenance fields (slug + publisher/
    // source_type/accessed_at/reliability_score) alongside legacy {outlet,url}.
    {
      slug: 'midnights-mayhem-with-me',
      // Cross-link (Stage 3, 2026-08-06) removed with its target (issue
      // #616 dedup): the other Mayhem item told the same TikTok series this
      // item already covers end to end, so the "cluster" was a duplicate pair.
      year: 2022,
      month: 10,
      day: 7,
      category: 'release',
      title: 'Midnights Mayhem with Me: a bingo cage announces the tracklist',
      snippet:
        'No cryptic clues this time — a TikTok series where a bingo cage picked the order and she announced each track title into a vintage phone. Thirteen episodes, capped by a middle-of-the-night finale blitz.',
      sourceUrl: 'https://www.elitedaily.com/entertainment/taylor-swift-midnights-mayhem-with-me-tracklist-tiktoks-explained',
      thumbnailUrl: null,
      moment: {
        context:
          'The mechanic was pure chance theater: a spinning bingo cage held 13 ping-pong balls numbered 1-13, one per track. Taylor drew a ball, then read that track\'s title into a red rotary phone — held upside-down in episodes 2 and 6, a wink fans caught. The opener on Sept. 21, 2022 drew number 13: "Mastermind," the album\'s closer, revealed first.\n\nEpisodes dropped Monday, Wednesday and Friday — Meredith the cat cameoed in episode 2 — until the finale. On the night of Oct. 7, 2022 she blitzed the rest, releasing the last episodes an hour apart from midnight, and the full order landed: "Lavender Haze," "Maroon," "Anti-Hero," "Snow on the Beach" (with Lana Del Rey), "You\'re on Your Own, Kid," "Midnight Rain," "Question...?," "Vigilante Shit," "Bejeweled," "Labyrinth," "Karma," "Sweet Nothing," and "Mastermind."\n\nIt flipped her usual Easter-egg hunt on its head: instead of fans decoding clues, a bingo cage decided which title she revealed next — chance, not cryptography, running the rollout. Fans still suspected a mastermind behind the "random" draw — "Mastermind" itself surfacing first fueled the joke — though Taylor never confirmed it was staged; the golden cage later got an afterlife as an official-store "Bingo Roller" ornament.',
        sources: [
          {
            outlet: 'Elite Daily',
            url: 'https://www.elitedaily.com/entertainment/taylor-swift-midnights-mayhem-with-me-tracklist-tiktoks-explained',
            source_title: "Taylor Swift's 'Midnights Mayhem With Me' Tracklist TikToks, Explained",
            publisher: 'Elite Daily',
            source_type: 'reputable_press',
            accessed_at: '2026-07-08',
            reliability_score: 3,
          },
          // Depth pass (ledger #1293, 2026-07-24): the first-ball "Mastermind"
          // reveal and the ping-pong-ball/rotary-phone mechanic; per-episode
          // reveal order.
          {
            outlet: 'Billboard',
            url: 'https://www.billboard.com/music/music-news/taylor-swift-midnights-song-title-track-13-mastermind-1235142141/',
            source_title: "Taylor Swift Reveals First 'Midnights' Song Title: 'Mastermind'",
            publisher: 'Billboard',
            source_type: 'reputable_press',
            accessed_at: '2026-07-24',
            reliability_score: 4,
          },
          {
            outlet: 'iHeartRadio',
            url: 'https://www.iheart.com/content/2022-09-26-every-midnights-track-taylor-swift-has-revealed-so-far/',
            source_title: "Every 'Midnights' Track Taylor Swift Has Revealed So Far",
            publisher: 'iHeartRadio',
            source_type: 'reputable_press',
            accessed_at: '2026-07-24',
            reliability_score: 3,
          },
          {
            outlet: 'Taylor Swift on TikTok',
            url: 'https://www.tiktok.com/@taylorswift/video/7151677137337208110',
            source_title: 'Our LAST EPISODE! The season finale of Midnights Mayhem with Me',
            publisher: 'Taylor Swift (official TikTok)',
            source_type: 'social',
            accessed_at: '2026-07-08',
            reliability_score: 3,
          },
          // Depth pass (ledger #1293, 2026-07-24): the draw mechanic (numbered
          // balls + red phone, upside-down in eps 2/6), the Sept. 21 first reveal
          // (track 13 "Mastermind"), the Mon/Wed/Fri cadence and Oct. 7 finale,
          // and the full revealed track order.
          {
            outlet: 'TODAY',
            url: 'https://www.today.com/popculture/music/taylor-swift-midnights-tracklist-song-names-rcna50738',
            source_title: "'Midnights' tracklist: Song names of Taylor Swift's new album",
            publisher: 'TODAY',
            source_type: 'reputable_press',
            accessed_at: '2026-07-24',
            reliability_score: 4,
          },
          {
            outlet: 'Wikipedia',
            url: 'https://en.wikipedia.org/wiki/Midnights',
            source_title: 'Midnights',
            publisher: 'Wikipedia',
            source_type: 'wiki',
            accessed_at: '2026-07-24',
            reliability_score: 2,
          },
        ],
        // Real-photo pass (2026-07-09): album artwork (the tracklist being
        // announced); Wikipedia's stable copy, verified HTTP 200 + image/png.
        photos: [
          {
            url: 'https://upload.wikimedia.org/wikipedia/en/9/9f/Midnights_-_Taylor_Swift.png',
            // Photo-enrichment pass #762 (2026-08-11): same cover art as other
            // Midnights pages in this file — downloaded and viewed; her face
            // sits upper-right of center.
            focalPoint: '54% 45%',
            credit: 'Republic Records',
            caption: 'The Midnights cover — the 13-track list a bingo cage announced, one title at a time, on TikTok.',
            kind: 'archival',
          },
        ],
      },
    },

    // --- Content Shift pass (2026-07-15, ticket #654): the era's cold open.
    // Aug + Sep 2022 were the only empty months in the era's span — the VMAs
    // announcement and Midnights Mayhem are the two beats that start the
    // story. Sourcing note: direct page fetches were proxy-blocked this
    // session (every outlet host returned 403), so each claim below was
    // cross-confirmed across multiple independent web-search results instead
    // of a single fetched page; source URLs are real and search-verified.
    // No thumbnails/photos — hotlinks can't be liveness-checked this session
    // (house rule: verify before hotlinking).
    {
      year: 2022,
      month: 8,
      day: 28,
      category: 'release',
      slug: 'meet-me-at-midnight-a-new-album-announced-mid-acceptance-speech',
      title: '"Meet me at midnight": a new album, announced mid-acceptance-speech',
      snippet:
        'Accepting Video of the Year at the VMAs — her record third — Taylor drops it almost as an aside: the brand-new album is out October 21, and she\'ll "tell you more at midnight." She did.',
      sourceUrl: 'https://www.billboard.com/music/pop/taylor-swift-new-album-announcement-vmas-speech-1235132031/',
      thumbnailUrl: null,
      moment: {
        context:
          'The Aug. 28, 2022 VMAs at Newark\'s Prudential Center gave All Too Well: The Short Film the night\'s top prize — Taylor\'s third career Video of the Year win, a VMAs record — and she spent the speech\'s last beat on something else entirely: "I thought it might be a fun moment to tell you that my brand new album comes out October 21. I will tell you more at midnight."\n\nAt midnight the reveal landed on her socials: Midnights, "the stories of 13 sleepless nights scattered throughout my life" — pitched as "a collection of music written in the middle of the night, a journey through terrors and sweet dreams," her first all-new album since folklore and evermore in 2020. The announcement itself was staged as lore: the stroke-of-midnight timing was the album\'s concept, performed in real time.',
        sources: [
          {
            outlet: 'Billboard',
            url: 'https://www.billboard.com/music/pop/taylor-swift-new-album-announcement-vmas-speech-1235132031/',
          },
          {
            outlet: 'Deadline',
            url: 'https://deadline.com/2022/08/taylor-swift-new-album-release-date-mtv-vma-video-of-the-year-1235101906/',
          },
          {
            outlet: 'Rolling Stone',
            url: 'https://www.rollingstone.com/music/music-news/taylor-swift-announces-new-album-1234583475/',
          },
        ],
        // Photo-enrichment pass (2026-07-18): the section note above predates
        // this session — these hotlinks WERE liveness-checked this run
        // (curl 200 + image/jpeg) and vision-confirmed against the VMAs 2022
        // set (MTV moonman backdrop visible in both). Both are from the page's
        // own cited articles.
        photos: [
          {
            url: 'https://www.billboard.com/wp-content/uploads/2022/08/01-taylor-swift-2022-mtv-vmas-rc-billboard-1548.jpg?w=1024',
            credit: 'Getty Images via Billboard',
            caption:
              'The crystal-mesh Oscar de la Renta on the 2022 VMAs carpet — the night the Video of the Year speech turned into an album announcement.',
            kind: 'primary',
            focalPoint: '48% 15%',
          },
          {
            url: 'https://www.rollingstone.com/wp-content/uploads/2022/08/taylor-swift-new-album.jpg?w=1600&h=900&crop=1',
            credit: 'Getty Images via Rolling Stone',
            caption:
              'In the VMAs press room minutes later — jeweled eye makeup, and a brand-new album on the calendar for October 21.',
            kind: 'primary',
            focalPoint: '50% 40%',
          },
        ],
      },
    },
    {
      slug: 'red-taylors-version-number-one',
      threadIds: ['taylors-version'],
      year: 2021,
      month: 11,
      day: 21,
      category: 'business',
      significance: 'notable', // a real chart record (fastest to four #1s, breaking a 46-year-old Elton John mark), but one of four TV chart debuts rather than a career-wide top-40 event (docs/decisions.md, 2026-07-19)
      // Era-timeline milestone (stage 2b, 2026-07-19): derived MILESTONES
      // now come from these markers — legacy id kept for stability.
      milestone: { id: "m-red-3", label: "Red (TV) opens at #1", kind: "album" },
      relatedIds: ['moment:vault-reputation-my-worst-case-scenario-scooter-braun-buys-big-machine-and-he'],
      title: 'Red gets its do-over: Red (Taylor\'s Version) opens at No. 1',
      snippet:
        "Nine years later, the re-recording debuted atop the Billboard 200 with 605,000 units — 2021's biggest sales week for any album to that point, her tenth No. 1, and the fastest run to four chart-toppers by a solo artist, breaking Elton John's 1975 record.",
      sourceUrl: 'https://www.billboard.com/music/chart-beat/taylor-swift-tenth-number-one-album-billboard-200-red-taylors-version-1235000860/',
      thumbnailUrl:
        'https://upload.wikimedia.org/wikipedia/en/4/47/Taylor_Swift_-_Red_%28Taylor%27s_Version%29.png',
      moment: {
        context:
          'Of the 605,000 first-week units (week ending Nov. 18, 2021), 369,000 were pure album sales — 2021\'s biggest sales week for any album to that point, a mark Adele\'s 30 topped a week later — including 114,000 on vinyl, at the time the largest vinyl sales week of the modern chart era. The 30-track set, including nine from-the-vault songs and the 10-minute "All Too Well," gave Taylor her tenth Billboard 200 No. 1 and made her the fastest solo artist ever to notch four chart-toppers, in under 16 months — breaking a 46-year-old Elton John record.\n\nThe streaming side told the same story: 303 million on-demand streams, the biggest streaming week ever recorded for a country album. The tenth No. 1 also put her in company only Barbra Streisand (with 11) had reached among women — a chart footnote that doubled as vindication for the re-recording project itself.',
        sources: [
          {
            outlet: 'Billboard',
            url: 'https://www.billboard.com/music/chart-beat/taylor-swift-tenth-number-one-album-billboard-200-red-taylors-version-1235000860/',
            source_title: "Taylor Swift's 'Red (Taylor's Version)' Debuts at No. 1 on Billboard 200",
            publisher: 'Billboard',
            source_type: 'chart_database',
            accessed_at: '2026-07-08',
            reliability_score: 5,
          },
          {
            outlet: 'Forbes',
            url: 'https://www.forbes.com/sites/hughmcintyre/2021/11/21/taylor-swift-earns-her-milestone-tenth-no-1-album-with-red-taylors-version/',
            source_title: "Taylor Swift Earns Her Milestone Tenth No. 1 Album With 'Red (Taylor's Version)'",
            publisher: 'Forbes',
            source_type: 'reputable_press',
            accessed_at: '2026-07-08',
            reliability_score: 4,
          },
          {
            outlet: 'Billboard',
            url: 'https://www.billboard.com/music/chart-beat/adele-30-billboard-200-albums-chart-debut-1235003213/',
            source_title: "Adele's '30' Debuts Atop the Billboard 200 With 2021's Biggest Sales Week",
            publisher: 'Billboard',
            source_type: 'chart_database',
            accessed_at: '2026-07-08',
            reliability_score: 5,
          },
        ],
        // Photo-enrichment pass (2026-07-18, #762): added the official All Too Well: The
        // Short Film frame (Sadie Sink and Dylan O'Brien) — the campaign centerpiece of this
        // exact chart week, released Nov 12, 2021, and the vehicle for the 10-minute track
        // this page's context credits for the record. Official Taylor Swift channel
        // thumbnail via i.ytimg.com (same pattern as the vault's other official-video
        // stills), curl-verified 200 + image/jpeg, vision-confirmed.
        photos: [
          {
            url: 'https://upload.wikimedia.org/wikipedia/en/4/47/Taylor_Swift_-_Red_%28Taylor%27s_Version%29.png',
            credit: 'Republic Records',
            focalPoint: '45% 42%',
          },
          {
            url: 'https://i.ytimg.com/vi/tollGa3S0o8/maxresdefault.jpg',
            credit: 'Republic Records / Taylor Swift via YouTube',
            caption: 'Sadie Sink and Dylan O\'Brien in All Too Well: The Short Film, released with Red (Taylor\'s Version) the same chart week.',
            kind: 'archival',
            focalPoint: '52% 40%',
          },
        ],
      },
    },
  ],
};
