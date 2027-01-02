// Vault track guide — Midnights era (Midnights 2022, 3am Edition, Til Dawn
// additions). Original prose only — never lyrics; unconfirmed readings are
// labeled. Provenance per docs/content/content-audit-2026-07-08.md §5 (URLs
// verified 2026-07-08). Concept per Swift's announcement: thirteen sleepless
// nights scattered across her life. Grammy Album of the Year, 2024.

const ACCESSED = '2026-07-08';
// Depth pass (ledger #1256, 2026-07-24): accessed date for newly added sources.
const ACCESSED_DEPTH = '2026-07-24';
const wiki = (title, path, notes) => ({
  source_url: `https://en.wikipedia.org/wiki/${path}`,
  source_title: `${title} — Wikipedia`,
  publisher: 'Wikipedia',
  source_type: 'wiki',
  accessed_at: ACCESSED,
  reliability_score: 2,
  notes,
});
const ALBUM = wiki(
  'Midnights',
  'Midnights',
  'album article: release facts, credits, and cited interviews',
);

const ERA = {
  eraSlug: 'midnights',
  tracks: [
    {
      slug: 'lavender-haze',
      trackNumber: 1,
      trackTitle: 'Lavender Haze',
      youtubeId: 'h8DLofLM7No', // oEmbed-verified official Taylor Swift channel
      release: 'Midnights',
      releaseDate: '2022-10-21',
      writers: [
        'Taylor Swift',
        'Jack Antonoff',
        'Zoë Kravitz',
        'Sounwave',
        'Jahaan Sweet',
        'Sam Dew',
      ],
      producers: ['Taylor Swift', 'Jack Antonoff', 'Sounwave', 'Jahaan Sweet', 'Braxton Cook'],
      singleReleaseDate: '2023-01-27',
      note: 'Named for 1950s slang for being in love that she heard on Mad Men — an opener about protecting a relationship from the marriage-plot press cycle.',
      summary:
        'Staying inside the glow and ignoring the questions: she confirmed the song is about deflecting constant engagement speculation and tabloid scrutiny to keep the real thing intact. Zoë Kravitz’s co-write is the era’s celebrity-friend credit — she added sonic embellishments to a groove Sounwave and Jack Antonoff built from Braxton Cook’s wordless vocal coos, with Sam Dew shaping the melodies. As the album opener it went to pop radio on Nov. 29, 2022 and peaked at No. 2 on the Hot 100 — kept off the top only by her own “Anti-Hero” during the week she swept the chart’s entire top 10 — and reached No. 5 on Pop Airplay. Swift wrote and directed the music video herself, a “sultry sleepless ’70s fever dream” that premiered Jan. 27, 2023 and cast trans model and activist Laith Ashley as her love interest, drawing praise for its inclusive casting — GLAAD called it “so incredible” to see an out trans man co-star, and Ashley publicly thanked Swift (“Thank you for being an ally. Representation matters”). It opened the Midnights act of the Eras Tour across the tour’s run, surviving the May 2024 Paris setlist overhaul that folded in TTPD material. Critics were warm: Rolling Stone’s Brittany Spanos called the production “restrained and muted,” and NPR’s Ann Powers likened its layered vocals and synth drums to Whitney Houston. It spawned an official “Lavender Haze (Remixes)” EP (Felix Jaehn, Tensnake, Snakehips and Jungle, March 3, 2023) plus an acoustic version, peaked at No. 2 on the Billboard Global 200 — the first time an artist held that chart’s entire top five in a single week — and is certified Platinum by the BPI, 4× Platinum in Australia, and Platinum in Canada, Brazil, Mexico and New Zealand.',
      inspiration:
        'Confirmed: Swift explained the Mad Men origin of the phrase and the guarding-the-relationship meaning in her own announcement video.',
      themes: ['protecting love from scrutiny', 'refusing the marriage plot', 'the glow'],
      easterEggs:
        'Fan reading (not confirmed by Swift): the song’s lavender imagery echoes the era’s purple color-coding and the video’s lavender-drenched palette, tying the opener’s “protect the glow” theme to the Midnights visual identity.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Lavender_Haze',
      sources: [
        wiki('Lavender Haze', 'Lavender_Haze', 'song article: confirmed origin story, video, charts, reception'),
        {
          source_url:
            'https://www.billboard.com/music/chart-beat/taylor-swift-all-hot-100-top-10-anti-hero-1235163664/',
          source_title:
            "Taylor Swift Makes History as First Artist With Entire Top 10 on Billboard Hot 100, Led by ‘Anti-Hero’ at No. 1",
          publisher: 'Billboard',
          source_type: 'reputable_press',
          accessed_at: ACCESSED_DEPTH,
          reliability_score: 4,
          notes: '“Lavender Haze” peaked at No. 2, held off No. 1 by “Anti-Hero”',
        },
        ALBUM,
      ],
      dossier: {
        // Dossier body added 2026-07-25 (ledger #1422): remix/chart/single/video
        // facts verified against the linked Wikipedia article this pass. Sub-facts
        // Wikipedia does not document (video DP/production company, first-24h view
        // count, a specific RIAA tier, named LGBTQ+ outlet coverage of the casting)
        // are left unstated rather than invented — those ledger sub-questions stay
        // open, not answered.
        whyItMatters: [
          "It opens Midnights by naming the album's private-life thesis: 'lavender haze' is a 1950s phrase for the all-consuming glow of new love, which Swift found in Mad Men and turned into a song about guarding a relationship from the tabloid weather around it.",
          "It was also the record's second-biggest hit and a genuine collaborative outlier — a co-write that pulled in Zoë Kravitz and a Kendrick-adjacent production team, then arrived with a self-directed video whose casting became part of the story.",
        ],
        meaning: {
          confirmed: [
            "Written by Swift with Jack Antonoff, Zoë Kravitz, Sam Dew, Mark 'Sounwave' Spears and Jahaan Sweet, and produced by Swift, Antonoff and Sounwave. Per Sounwave, the track started when he built the beat in about fifteen minutes and an accidental button-press played a Braxton Cook voice-memo melody; the R&B groove grew from there, with 'Dew [coming] up with the melodies and Kravitz [adding] some sonic embellishments.'",
            "It peaked at No. 2 on the Hot 100 — held off the top only by album-mate 'Anti-Hero' — and reached No. 2 in Australia, Canada and on the Billboard Global 200, and No. 3 on the UK Singles chart. Swift wrote and directed the music video (premiered January 27, 2023), casting Dominican-American transgender model and activist Laith Ashley as her love interest.",
          ],
          supported: [
            "Its single campaign ran behind 'Anti-Hero': it went to US contemporary-hit (pop) radio on November 29, 2022 and to hot adult-contemporary radio on January 10, 2023 — placing it as a later single in the Midnights rollout, not the lead. An official remix package followed the video, led by a Felix Jaehn remix (February 10, 2023) and then Tensnake, Snakehips and Jungle remixes (March 3, 2023), issued to digital and streaming.",
            "The casting of Laith Ashley was widely read as a deliberately inclusive choice and drew attention as such; the specific outlet write-ups and any on-record comments from Ashley are not captured here, so that thread is noted rather than quoted.",
          ],
          fanTheories: [
            "Beyond opening the Midnights act on the 2023–24 Eras Tour, no TV, awards-show, late-night, or surprise-song performance of 'Lavender Haze' is documented — the live footprint is the tour slot, stated here so the absence is explicit rather than silent.",
          ],
        },
        live: [
          {
            date: '2023',
            event: 'The Eras Tour',
            note: "Opened the Midnights act across the 2023–24 run; no separate TV/awards or surprise-song performance is documented.",
          },
        ],
        connections: [
          {
            relatedId: "song:anti-hero",
            label: "Anti-Hero",
            why: "The song that kept Lavender Haze at No. 2 — Anti-Hero held the No. 1 the same record-setting chart week."
          },
          {
            relatedId: "moment:vault-midnights-every-spot-in-the-hot-100-top-10-all-at-once",
            label: "Every spot in the Hot 100 top 10, all at once",
            why: "Lavender Haze was the No. 2 record in the week Swift filled the entire Hot 100 top 10."
          }
        ],
        sources: [
          { name: 'Lavender Haze — Wikipedia', url: 'https://en.wikipedia.org/wiki/Lavender_Haze' },
          { name: 'Midnights (Taylor Swift album) — Wikipedia', url: 'https://en.wikipedia.org/wiki/Midnights' },
        ],
      },
    },
    {
      slug: 'maroon',
      trackNumber: 2,
      trackTitle: 'Maroon',
      youtubeId: 'lvHZjvIyqsk', // oEmbed-verified official Taylor Swift channel
      release: 'Midnights',
      releaseDate: '2022-10-21',
      writers: ['Taylor Swift', 'Jack Antonoff'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      note: 'The grown-up sequel to Red in the fans’ color theory — the same shade, darker, drier, and stained into everything.',
      summary:
        'A New York almost-love remembered through its palette — spilled wine, rust, scarlet, deeper colors for a deeper cut. Critics read the lyric as a relationship told through deepening reds (the pink of cheap rosé, the burgundy of a wine stain, the maroon of what remains), several hearing the “rust that grew between telephones” as a long-distance love that dissolved from silence. Written and produced by Swift and Jack Antonoff, it was cut at Rough Customer (Brooklyn) and Electric Lady (New York), mixed by Serban Ghenea with Bryce Bordone and mastered by Randy Merrill; a single sustained note from an EBow-played guitar oscillates under a reverb-thick, layered-vocal ballad critics filed as dream/synth-pop. It debuted and peaked at No. 3 on the Hot 100 (dated Nov. 5, 2022) — behind “Anti-Hero” and “Lavender Haze” in the week Swift became the first artist to hold the chart’s entire top 10 — reached No. 4 on the Global 200, and is certified Platinum in Australia, Brazil, Canada and New Zealand and Gold in the UK. It was never in the Eras Tour’s regular set: it surfaced only as a surprise song, performed ten times — four solo piano renditions and six mashups, among them a “Cornelia Street” × “Maroon” piano blend at Liverpool’s Anfield on the tour’s 100th show (June 13, 2024) and a “Cowboy Like Me” pairing in Indianapolis (Nov. 2, 2024). It was among the album’s best-reviewed tracks — Rolling Stone called it a “gorgeous ballad” (Rob Sheffield ranked it No. 25 among all her songs) and The Guardian “superb.” No official music video exists, only a lyric video.',
      inspiration: null,
      themes: ['color-coded memory', 'adult heartbreak', 'what lingers'],
      easterEggs:
        'The red-to-maroon progression is the fandom’s favorite proof of the catalog aging in real time with her — a fan/press color-theory reading Swift has never confirmed as an intentional sequel to “Red.”',
      sourceUrl: 'https://en.wikipedia.org/wiki/Maroon_(song)',
      sources: [
        wiki('Maroon (song)', 'Maroon_(song)', 'song article: credits, charts, reception, live history'),
        {
          source_url:
            'https://www.billboard.com/music/chart-beat/taylor-swift-charts-20-midnights-tracks-billboard-hot-100-1235163740/',
          source_title: "Taylor Swift Charts All 20 Songs From ‘Midnights’ on Billboard Hot 100",
          publisher: 'Billboard',
          source_type: 'reputable_press',
          accessed_at: ACCESSED_DEPTH,
          reliability_score: 4,
          notes: 'chart: “Maroon” debut/peak No. 3 within the all-top-10 sweep',
        },
        {
          source_url:
            'https://au.rollingstone.com/music/music-lists/taylor-swift-all-247-songs-ranked-58660/maroon-2022-3-58985',
          source_title: '“Maroon” (2022) - Rolling Stone Australia',
          publisher: 'Rolling Stone Australia',
          source_type: 'reputable_press',
          accessed_at: ACCESSED_DEPTH,
          reliability_score: 4,
          notes: 'reception: “gorgeous ballad,” ranked No. 25',
        },
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "Maroon is Midnights' New York chapter and its most direct conversation with Swift's own catalog. It narrates a dead romance through shades of red - a cheap rosé, a wine stain, flushed cheeks - and then names the color of what is left. Rolling Stone's Rob Sheffield read it as the New York romance in which the heartache feared in “Cornelia Street” comes true, and, in his review of the album, as a “gorgeous ballad” in the tradition of the New York love story every Swift album seems to need, set ten years after “Holy Ground.”",
          "It also earned its place on the chart. Maroon debuted and peaked at No. 3 on the Billboard Hot 100 behind “Anti-Hero” and “Lavender Haze,” in the week Swift became the first artist to hold the entire top 10, and reached No. 4 on the Billboard Global 200. Critics were not unanimous - some heard an evocative standout, others a derivative one - which is part of why it stays a lively argument in the fandom.",
        ],
        meaning: {
          confirmed: [
            "Written and produced by Swift and Jack Antonoff, who programmed it and played percussion, Juno 6 and modular synths, piano, electric and bass guitars; Evan Smith played organ, saxophone, flute and clarinet. Per the Midnights credits as summarized in the song's Wikipedia article, it was recorded at Rough Customer Studio (Brooklyn) and Electric Lady Studios (New York), mixed by Serban Ghenea and mastered by Randy Merrill. It runs 3:38.",
            "Chart facts: No. 3 on the Hot 100 (Billboard's list of all 20 Midnights debuts ranks it behind “Anti-Hero” and “Lavender Haze”) and No. 4 on the Global 200. Swift performed it ten times as an Eras Tour surprise song - four standalone piano performances (East Rutherford, May 26, 2023; Inglewood, Aug. 3, 2023; Mexico City, Aug. 27, 2023; Paris, May 11, 2024) and six piano mashups.",
          ],
          supported: [
            "The lyric reminisces about a former lover from the narrator's New York days; the refrain assigns shades of red to moments of the romance and uses maroon for what remains. Several commentators, per the song's Wikipedia article, read the image of rusting telephone wires as a long-distance relationship that fell apart for lack of communication - a reading of the imagery, not a statement from Swift.",
            "Sheffield, in Rolling Stone's ranking of Swift's songs (No. 25), calls it a New York romance where the heartache feared in “Cornelia Street” comes true, leaving her haunted by a love that was burning red. Other critics connected it to Red (Slate's Carl Wilson called it a “more melancholy and experienced version” of that album's themes, per Wikipedia).",
            "The sound is built on an EBow guitar note that sustains and slowly oscillates, thick reverb, layered vocals and trap-style drums. The Guardian's Alexis Petridis heard shoegaze in the guitar and called the song “superb”; The New York Times' Jon Caramanica, by contrast, found the vocals stacked “to the point of suffocation,” and Pitchfork's Quinn Moreland heard the production as “oddly impersonal, bordering on numb” (all as summarized by Wikipedia).",
          ],
          fanTheories: [
            "The idea that Maroon is a deliberate, grown-up sequel to Red's color-coded heartbreak is a press-and-fandom reading (some reviewers noted a probable reference to Red); Swift has not confirmed it as an intentional sequel.",
            "Swift has not explained who or what the song is about, and no fetched source documents a real-world subject, so any identification of the New York love interest is speculation and is not recorded here.",
          ],
        },
        live: [
          {
            date: "May 26, 2023",
            event: "The Eras Tour, East Rutherford",
            note: "The earliest of four standalone piano performances listed by Wikipedia (the others: Aug. 3, 2023 in Inglewood; Aug. 27, 2023 in Mexico City; May 11, 2024 in Paris).",
          },
          {
            date: "June 13, 2024",
            event: "The Eras Tour, Liverpool",
            note: "Piano mashup with “Cornelia Street.”",
          },
          {
            date: "November 2, 2024",
            event: "The Eras Tour, Indianapolis",
            note: "Piano mashup with “Cowboy Like Me.”",
          },
        ],
        connections: [
          {
            relatedId: "song:red",
            label: "Red",
            why: "The song fans read Maroon as the grown-up echo of — the same color pushed darker and drier a decade on."
          },
          {
            relatedId: "song:cornelia-street",
            label: "Cornelia Street",
            why: "Its most-repeated Eras Tour surprise pairing — the two New York almost-loves mashed together on piano in Liverpool (June 13, 2024)."
          },
          {
            relatedId: "song:cowboy-like-me",
            label: "Cowboy Like Me",
            why: "The Indianapolis surprise-song mashup partner (Nov. 2, 2024)."
          }
        ],
        sources: [
          {
            name: "Maroon (song) — Wikipedia",
            url: "https://en.wikipedia.org/wiki/Maroon_(song)"
          },
          {
            name: "Taylor Swift Charts All 20 Songs From ‘Midnights’ on Billboard Hot 100",
            url: "https://www.billboard.com/music/chart-beat/taylor-swift-charts-20-midnights-tracks-billboard-hot-100-1235163740/"
          },
          {
            name: "Welcome to the Lavender Labyrinth: Taylor Swift’s ‘Midnights’ Is the Mastermind’s Ultimate Power Move",
            url: "https://www.rollingstone.com/music/music-features/taylor-swift-midnights-sheffield-1234615239/"
          },
          {
            name: "“Maroon” (2022) - Rolling Stone Australia",
            url: "https://au.rollingstone.com/music/music-lists/taylor-swift-all-247-songs-ranked-58660/maroon-2022-3-58985"
          }
        ]
      },
    },
    {
      slug: 'anti-hero',
      trackNumber: 3,
      trackTitle: 'Anti-Hero',
      youtubeId: 'b1kbLwvqugk', // oEmbed-verified official Taylor Swift channel
      release: 'Midnights',
      releaseDate: '2022-10-21',
      writers: ['Taylor Swift', 'Jack Antonoff'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      singleReleaseDate: '2022-10-24',
      note: 'The lead single she called a guided tour of everything she hates about herself — it anchored the record week when she claimed all Hot 100 top ten spots at once.',
      summary:
        'Insecurity given a monster-movie budget: sleepless self-loathing, a daydreamed daughter-in-law murder trial, and the self-accusing chorus that became a global catchphrase within days.',
      inspiration:
        'Taylor introduced it in a confessional Instagram video as one of her favorite songs she has written, saying she had not delved this far into her insecurities before.',
      themes: ['self-loathing', 'anxiety at 3 a.m.', 'being your own problem'],
      easterEggs:
        'The all-top-ten Hot 100 week (a chart first) is the era stat every future record gets measured against.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Anti-Hero_(song)',
      sources: [
        {
          source_url: 'https://www.billboard.com/lists/taylor-swift-midnights-everything-we-know/',
          source_title: 'Everything We Know About Taylor Swift’s ‘Midnights’ So Far',
          publisher: 'Billboard',
          source_type: 'reputable_press',
          accessed_at: '2026-10-09',
          reliability_score: 4,
          notes: 'Taylor introduced the track in a confessional Instagram video about her insecurities',
        },
        wiki(
          'Anti-Hero (song)',
          'Anti-Hero_(song)',
          'song article: confirmed self-commentary and chart records',
        ),
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "Anti-Hero is the most culturally load-bearing song of the Midnights era and Swift's own stated favorite on the record. Released with the album on October 21, 2022, it became her longest-running Billboard Hot 100 No. 1 to that point — eight weeks on top, six of them consecutive before Mariah Carey's holiday perennial interrupted the run and it returned for two more weeks in January 2023 — surpassing 'Blank Space.' On its opening day it drew about 17.4 million Spotify streams, at the time the biggest single-day for a song in the platform's history, and its 'it's me, hi' hook became a global catchphrase within days.",
          "It also anchored a chart first: the week it debuted at No. 1, the nine other Midnights tracks filled out the rest of the Hot 100's top 10, making Swift the first artist ever to hold the entire top 10 at once. The self-directed video and its self-loathing imagery kept the song in the culture for months, and it was nominated for Record of the Year, Song of the Year and Best Pop Solo Performance at the 2024 Grammys."
        ],
        meaning: {
          confirmed: [
            "The lead single from Midnights (October 21, 2022), written and produced by Swift and Jack Antonoff; Swift introduced it in an Instagram video as a guided tour of the things she dislikes and fears about herself. Antonoff built the track over an OB-8 synth with tremolo applied to a LinnDrum beat (E major, ~97 BPM).",
            "It spent eight weeks at No. 1 on the Hot 100 — her longest-running chart-topper up to then — and set a Spotify single-day streaming record on release. The Swift-written-and-directed music video premiered October 21, 2022; a version featuring Bleachers (Jack Antonoff's band) followed on November 7-8, 2022, reworking the album cut as a duet."
          ],
          supported: [
            "The video literalizes the song's intrusive thoughts — Swift confronted by an 'anti-hero' version of herself — including a bathroom-scale shot reading 'fat.' After criticism that the scene equated fatness with failure, Swift edited the video to remove that specific shot. The will-reading/funeral sequence, where a scheming family divides her estate, was played by Mike Birbiglia, John Early and Mary Elizabeth Ellis as her sons and daughter-in-law.",
            "It received three 2024 Grammy nominations (Record of the Year, Song of the Year, Best Pop Solo Performance) and won none, in a field where Miley Cyrus's 'Flowers' took Record of the Year and Best Pop Solo Performance and Billie Eilish's 'What Was I Made For?' took Song of the Year. Its live debut came on January 12, 2023, when Swift joined The 1975 as a surprise guest at their London show; it then held a fixed spot in the Midnights section of the Eras Tour."
          ],
          fanTheories: [
            "The 'sexy baby / monster on the hill' line is widely read as invoking the sitcom 30 Rock, but Swift has not confirmed the reference, so the reading stays fan/press interpretation rather than a stated source."
          ]
        },
        connections: [
          {
            relatedId: "moment:vault-midnights-every-spot-in-the-hot-100-top-10-all-at-once",
            label: "Every spot in the Hot 100 top 10, all at once",
            why: "Anti-Hero is the No. 1 that led the record — the week it debuted atop the chart, the other nine Midnights tracks filled out the top 10, the first time one artist ever monopolized it, and this song's 59.7 million-stream week sat at the front of it."
          },
          {
            relatedId: "song:youre-on-your-own-kid",
            label: "You're on Your Own, Kid",
            why: "The album's two self-portraits — Anti-Hero itemizes the self-loathing, You're on Your Own, Kid answers it with hard-won self-reliance; the record's problem statement and its resolution."
          },
          {
            relatedId: "song:mastermind",
            label: "Mastermind",
            why: "Two sides of Swift narrating her own reputation — Anti-Hero the anxious confession of being her own worst problem, Mastermind the wink that every bit of the image was calculated on purpose."
          }
        ],
        live: [
          {
            date: "January 12, 2023",
            event: "The 1975 — 'At Their Very Best' Tour, London (The O2)",
            note: "Live debut, performed as a surprise guest during The 1975's set before the Eras Tour began; it then ran as a fixture of the tour's Midnights section from opening night."
          }
        ],
        sources: [
          {
            name: "Anti-Hero (song) — Wikipedia",
            url: "https://en.wikipedia.org/wiki/Anti-Hero_(song)"
          },
          {
            name: "Anti-Hero — biggest single-day Spotify streams and Hot 100 records (Wikipedia, cited)",
            url: "https://en.wikipedia.org/wiki/Anti-Hero_(song)#Commercial_performance"
          }
        ]
      },
    },
    {
      slug: 'snow-on-the-beach',
      trackNumber: 4,
      trackTitle: 'Snow on the Beach',
      youtubeId: '_p0jeMjTccw', // oEmbed-verified official Taylor Swift channel
      release: 'Midnights',
      releaseDate: '2022-10-21',
      writers: ['Taylor Swift', 'Lana Del Rey', 'Jack Antonoff'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      note: 'The Lana Del Rey collaboration fans demanded more Lana from — so loudly that a More Lana Del Rey version was actually released later.',
      summary:
        'Two people falling for each other at the same instant, framed as weather too improbable to trust — Swift’s own release note describes it as the feeling of realizing “someone feels exactly the same way that you feel, at the same time. It’s like if you were to see snow falling on a beach,” landing on the hook “weird but fucking beautiful.” A shimmering “snow-globe” dream-pop ballad of twinkling synths and plucked violin (Bobby Hawk), with actor Dylan O’Brien on drums from the session. It debuted and peaked at No. 4 on the Hot 100 (dated Nov. 5, 2022) as one of the ten Midnights tracks that seized the entire top 10 at once — Lana Del Rey’s highest-ever placement as a featured artist — and reached No. 3 on the Global 200. First played live as an Eras Tour surprise song at the Las Vegas opener (Mar. 24, 2023) and reprised since, always solo; Del Rey has never joined her for it onstage.',
      inspiration:
        'The collaboration was routed through Jack Antonoff, who works with both artists; Del Rey came in mainly as co-writer and later said she “had no idea I was the only feature” and would have sung the whole second verse had she known. That famously buried Del Rey vocal became the storyline: Rolling Stone’s Brittany Spanos called it the album’s lone disappointment (the Guardian’s Alexis Petridis praised the restrained blend anyway), and the outcry drove a re-cut — “Snow on the Beach (feat. More Lana Del Rey)” on Midnights (The Til Dawn Edition) (May 26, 2023) gives Del Rey the full second verse.',
      themes: ['mutual falling', 'improbability', 'wonder'],
      easterEggs:
        'The bridge line “now I’m all for you, like Janet” name-checks Janet Jackson’s 2001 hit “All for You” — a lyrical nod, not a musical sample.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Snow_on_the_Beach',
      sources: [
        wiki('Snow on the Beach', 'Snow_on_the_Beach', 'song article: credits, versions, charts, reception'),
        {
          source_url:
            'https://www.billboard.com/music/chart-beat/taylor-swift-all-hot-100-top-10-anti-hero-1235163664/',
          source_title:
            "Taylor Swift Makes History as First Artist With Entire Top 10 on Billboard Hot 100, Led by ‘Anti-Hero’ at No. 1",
          publisher: 'Billboard',
          source_type: 'reputable_press',
          accessed_at: ACCESSED_DEPTH,
          reliability_score: 4,
          notes: 'chart: “Snow on the Beach” debut/peak No. 4 within the all-top-10 sweep',
        },
        {
          source_url:
            'https://www.rollingstone.com/music/music-news/taylor-swift-snow-on-the-beach-lana-del-rey-midnights-deluxe-1234742442/',
          source_title:
            "Hear Taylor Swift Update ‘Snow on the Beach’ With Extra Lana Del Rey",
          publisher: 'Rolling Stone',
          source_type: 'reputable_press',
          accessed_at: ACCESSED_DEPTH,
          reliability_score: 4,
          notes: 'the “More Lana Del Rey” re-cut on the Til Dawn Edition; reception context',
        },
        {
          source_url:
            'https://americansongwriter.com/meaning-behind-taylor-swift-snow-on-the-beach/',
          source_title: "The Warmer Meaning Behind Taylor Swift’s ‘Midnights’ Track “Snow on the Beach”",
          publisher: 'American Songwriter',
          source_type: 'reputable_press',
          accessed_at: ACCESSED_DEPTH,
          reliability_score: 3,
          notes: 'self-source: Swift’s release note framing the oxymoron',
        },
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "\"Snow on the Beach\" was one of the most anticipated tracks on Midnights because Swift had called Lana Del Rey 'the most influential artist in pop' in a 2019 Billboard speech; the collaboration was revealed only in the final episode of Swift's 'Midnights Mayhem with Me' rollout series.",
          "The song became a flashpoint in Midnights' reception because Del Rey's vocals were largely relegated to harmonies rather than a true co-lead duet, prompting Swift to release a 'More Lana Del Rey' version on the Til Dawn Edition seven months later."
        ],
        meaning: {
          confirmed: [
            "Swift explained in a promotional Instagram video that the song 'is about falling in love with someone at the same time as they're falling in love with you,' a 'cataclysmic, fated moment,' comparable to the rarity of snow falling on a beach.",
            "Swift called collaborating with Del Rey 'an honor and a privilege.'",
            "Del Rey told Billboard she 'had no idea' she was the album's only featured artist and would have sung more of verse two had she known; in Harper's Bazaar she said she felt she was 'all over' the track and considered it 'perfect' as released."
          ],
          supported: [
            "Rolling Stone's Brittany Spanos called Del Rey's contribution the album's 'only true disappointment' for falling short of a true duet, while The Guardian and Variety praised the restrained blending of voices as deliberate and effective.",
            "Critics read the 'aurora borealis green' and 'once saw on a screen' imagery as evoking a dreamlike, disbelieving state of new romantic infatuation.",
            "The Janet Jackson 'All for You' reference in the bridge has been read as Swift signaling total devotion once she allows herself to believe the relationship is real."
          ]
        },
        connections: [
          {
            relatedId: "song:mirrorball",
            label: "Mirrorball",
            why: "Rolling Stone's Brittany Spanos noted both songs share a hazy, reverb-drenched dream pop production style with Jack Antonoff."
          },
          {
            relatedId: "song:lavender-haze",
            label: "Lavender Haze",
            why: "Both explore the disorienting, almost unbelievable feeling of newly mutual love."
          },
          {
            relatedId: "song:call-it-what-you-want",
            label: "Call It What You Want",
            why: "Both describe a relationship that feels miraculous and too good to be true after personal turmoil."
          },
          {
            relatedId: "song:long-story-short",
            label: "long story short",
            why: "The opening verse's discovery of unexpected love against personal upheaval echoes this earlier storytelling approach."
          }
        ],
        sources: [
          { name: "Snow on the Beach — Wikipedia", url: "https://en.wikipedia.org/wiki/Snow_on_the_Beach" },
          { name: "Taylor Swift explains the meaning behind her Snow on the Beach lyrics with Lana Del Rey — Capital FM", url: "https://www.capitalfm.com/artists/taylor-swift/snow-on-the-beach-lyrics-meaning-lana-del-rey/" },
          { name: "The Warmer Meaning Behind Taylor Swift's 'Midnights' Track 'Snow on the Beach' — American Songwriter", url: "https://americansongwriter.com/meaning-behind-taylor-swift-snow-on-the-beach/" }
        ]
      },
    },
    {
      slug: 'youre-on-your-own-kid',
      trackNumber: 5,
      trackTitle: "You're on Your Own, Kid",
      youtubeId: '7Gbg6Z70J7E', // oEmbed-verified official Taylor Swift channel
      release: 'Midnights',
      releaseDate: '2022-10-21',
      writers: ['Taylor Swift', 'Jack Antonoff'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      note: 'Track 5, on tradition — a whole autobiography in one crescendo, whose friendship-bracelet line singlehandedly created the Eras Tour’s defining ritual.',
      summary:
        'From hometown crushes to industry disillusionment to hard-won self-reliance: the loneliness of self-madeness, resolved by the instruction to make something by hand, share it and face the fear. Fans took the bracelet line literally, by the millions.',
      inspiration:
        'The friendship-bracelet exchange phenomenon at the Eras Tour is the documented cultural output — a lyric that manufactured a real-world tradition.',
      themes: ['self-reliance', 'growing up in the machine', 'seizing the moment'],
      easterEggs:
        'Every trading-bead bracelet at every Eras Tour night traces back to this bridge — the era’s biggest lyric-to-life Easter egg.',
      sourceUrl: "https://en.wikipedia.org/wiki/You're_on_Your_Own%2C_Kid",
      sources: [
        wiki(
          "You're on Your Own, Kid",
          "You're_on_Your_Own%2C_Kid",
          'song article: bracelet tradition',
        ),
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "The fifth-track confessional of Midnights, which critics singled out as a highlight and a fan favorite. Per its Wikipedia entry it opened at No. 8 on the Hot 100 in the week she became the first artist to hold the entire top 10, peaked at No. 7 on the Billboard Global 200, and reached No. 6 on the Canadian Hot 100. Variety's Chris Willman put it at No. 49 on his ranking of her 50 best songs.",
          "Its second life came on stage. According to Wikipedia, the lyric about handmade bracelets prompted Eras Tour concertgoers to make bracelets spelling out song titles and other phrases; the song itself was a surprise song on several dates and in the concert film."
        ],
        meaning: {
          confirmed: [
            "Track 5 of Midnights (October 21, 2022), written and produced by Swift and Jack Antonoff.",
            "Antonoff told Vulture: 'the stuff that shocks me the most is someone's vulnerability in a song. The end of \"You're on Your Own, Kid\" is one of those moments for me. I remember, she wrote that right in front of me and then we put it down, and I was completely punched in the gut.'"
          ],
          supported: [
            "Reviewers have widely heard it as a memoir of her rise: unrequited teenage love, writing alone in her room, the realization that 'my dreams aren't rare,' and a closing turn to hope. Time's Shannon Carlin tied the early verses to the unrequited-love theme of 'You Belong with Me' and 'Hey Stephen'; Atwood Magazine's Nic Nichols noted shared themes with 'Fifteen' (all per Wikipedia).",
            "The Guardian's Alexis Petridis read the image of a ruined, bloodied dress as evoking the 1976 horror film Carrie (per Wikipedia)."
          ]
        },
        live: [
          {
            date: "April 14, 2023",
            event: "The Eras Tour, Tampa",
            note: "Its first live performance, as a surprise song, per Songfacts and Wikipedia."
          },
          {
            date: "2023",
            event: "The Eras Tour, Los Angeles and Mexico City",
            note: "More surprise-song outings on August 5 and August 26, 2023, per Wikipedia."
          },
          {
            date: "February 10, 2024",
            event: "The Eras Tour, Tokyo",
            note: "Performed as a full song, as it was again in Dublin on June 30, 2024; other nights folded it into mashups with 'Fifteen', 'Long Live', 'State of Grace', 'The Archer' and 'Long Story Short', per Wikipedia."
          }
        ],
        connections: [
          {
            relatedId: "song:fifteen",
            label: "Fifteen",
            why: "Atwood Magazine linked the shared themes, and Swift paired the two as a mashup in Singapore and Lyon on the Eras Tour."
          },
          {
            relatedId: "song:hey-stephen",
            label: "Hey Stephen",
            why: "Time's Shannon Carlin heard the first verse's patient, unrequited crush as in line with this earlier Fearless song."
          },
          {
            relatedId: "song:tolerate-it",
            label: "Tolerate It",
            why: "Songfacts lists both among the fifth tracks on her albums, her habit of placing a most emotionally charged song in the fifth slot."
          }
        ],
        voices: [
          {
            who: "Jack Antonoff",
            context: "Speaking to Vulture",
            note: "'The stuff that shocks me the most is someone's vulnerability in a song,' he said, calling the end of this song one of those moments."
          }
        ],
        sources: [
          {
            name: "Jack Antonoff on the Best of Taylor Swift, Lana & Bleachers - Vulture",
            url: "https://www.vulture.com/2024/02/jack-antonoff-best-taylor-swift-lana-bleachers.html"
          },
          {
            name: "You're on Your Own, Kid - Wikipedia",
            url: "https://en.wikipedia.org/wiki/You%27re_on_Your_Own,_Kid"
          },
          {
            name: "You're On Your Own, Kid by Taylor Swift - Songfacts",
            url: "https://www.songfacts.com/facts/taylor-swift/youre-on-your-own-kid"
          }
        ]
      },
    },
    {
      slug: 'midnight-rain',
      trackNumber: 6,
      trackTitle: 'Midnight Rain',
      youtubeId: 'Odh9ddPUkEY', // oEmbed-verified official Taylor Swift channel
      release: 'Midnights',
      releaseDate: '2022-10-21',
      writers: ['Taylor Swift', 'Jack Antonoff'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      note: 'The pitched-down voice that startled everyone on first listen — a sunshine boy, a storm girl, and the ambition that chose for her.',
      summary:
        'He wanted comfortable and settled; she wanted the whole loud world — a breakup with no villain, revisited from hotel rooms years later with mild, unresolved wondering. Swift only ever revealed the title (on “Midnights Mayhem With Me”) and never explained the song, so that ambition-versus-comfort read is the popular one, not a confirmed statement. Its signature is the startling low, pitched-down hook: Jack Antonoff modulated Swift’s own vocal down roughly an octave using the Soundtoys and iZotope VocalSynth plug-ins — by his account the first time he had reached for such devices — cut with engineer Laura Sisk at Rough Customer (Brooklyn) and Electric Lady (New York). Never released as a single, it still debuted and peaked at No. 5 on the Hot 100 (dated Nov. 5, 2022) as one of the ten Midnights tracks that seized the chart’s entire top 10 at once, and reached No. 5 on the Global 200 and No. 7 on the UK Audio Streaming chart. On the Eras Tour it ran in the main Midnights act — the silver-shirt-to-rhinestone-bodysuit number — rather than as an acoustic surprise song. Reception split on the vocal effect: Billboard’s Jason Lipshutz ranked it fifth-best on the album and called the shifted hook “rock-solid,” while critics at Spin, Slant and Consequence heard the pitched processing as dated.',
      inspiration: null,
      themes: ['ambition versus comfort', 'diverging paths', 'the one who wanted quiet'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Midnight_Rain',
      sources: [
        wiki('Midnight Rain', 'Midnight_Rain', 'song article: production credits, chart peaks, reception'),
        {
          source_url:
            'https://www.billboard.com/music/chart-beat/taylor-swift-charts-20-midnights-tracks-billboard-hot-100-1235163740/',
          source_title: "Taylor Swift Charts All 20 Songs From ‘Midnights’ on Billboard Hot 100",
          publisher: 'Billboard',
          source_type: 'reputable_press',
          accessed_at: ACCESSED_DEPTH,
          reliability_score: 4,
          notes: 'chart: “Midnight Rain” debut/peak No. 5 within the all-top-10 sweep',
        },
        {
          source_url:
            'https://www.musicradar.com/news/jack-antonoff-interview-taylor-swift-midnights-oberheim',
          source_title:
            "Jack Antonoff on vintage gear, analogue synths and Taylor Swift’s Midnights: \"The Oberheim OB-8 was the star of that album\"",
          publisher: 'MusicRadar',
          source_type: 'reputable_press',
          accessed_at: ACCESSED_DEPTH,
          reliability_score: 4,
          notes: 'production: Antonoff on the Soundtoys / iZotope VocalSynth vocal processing',
        },
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "Midnight Rain is the Midnights song several critics treat as the album's emotional centerpiece. The narrator looks back on a love left behind in her hometown and on the domestic life she gave up for a career and fame, told in fragments of memory rather than a straight story. The New York Times' Lindsay Zoladz set it against “Love Story”: where that 2008 single treated marriage as the happy ending, Midnight Rain, she argued, expresses ambivalence about marriage and the traditional timelines of adulthood (per Wikipedia's summary of the reviews).",
          "It is also the album's most audible production gamble. The hook is Swift's own voice dropped about an octave, and Jack Antonoff told MusicRadar he got those vocal sounds mostly with Soundtoys or iZotope VocalSynth, then reprocessed and bounced them. Reviews split on the result, but it did not hurt the chart run: Midnight Rain debuted and peaked at No. 5 on the Hot 100 and No. 5 on the Billboard Global 200, one of five Midnights songs that made Swift the first artist to hold the Global 200's entire top five.",
        ],
        meaning: {
          confirmed: [
            "Written and produced by Swift and Jack Antonoff (modular synths, Juno 6, Moog, Prophet 5, drums, programming, percussion), recorded at Rough Customer Studio (Brooklyn) and Electric Lady Studios (New York) with Laura Sisk, mixed by Serban Ghenea and mastered by Randy Merrill, per the Midnights liner-note credits as summarized in the song's Wikipedia article. It runs 2:54.",
            "Swift revealed the title in the Sept. 28, 2022 episode of her TikTok series “Midnights Mayhem with Me.” Antonoff told MusicRadar that the vocal processing on this song and “Question...?” was done mostly with Soundtoys or iZotope VocalSynth, processing the vocals with plugins, bouncing them and taking them elsewhere. Billboard's list of the 20 Midnights debuts has it at No. 5 on the Hot 100; it also peaked at No. 5 on the Global 200 and No. 7 on the UK streaming chart.",
          ],
          supported: [
            "As described in Wikipedia's summary of the lyric, the narrator reflects on a hometown boyfriend who stays the same while she changed and chased fame, and ends with regret. Esquire's Alan Light read this as Swift's mature view of the “determination, ambition, and sacrifices” behind her career; The A.V. Club's Saloni Gajjar and Vox's Rebecca Jennings compared the leaving-a-small-town-love theme to evermore songs such as “Champagne Problems” and “Dorothea.” Swift announced only the title and, in the sources reviewed here, did not annotate the story, so these are critics' readings.",
            "The shifting between a lowered and a natural voice has been read as storytelling: Billboard's Jason Lipshutz described it as a call and response, while musicologist Phoebe E. Hughes and NPR's Ann Powers read it as a narrative device marking the subject's and the narrator's perspectives (Powers felt the effect diminished the songwriting). Lipshutz ranked it fifth of the 13 standard tracks and called the shifted hook “rock-solid”; Spin's Al Shipley called the effects “an embarrassing relic of 2010s SoundCloud production trends,” and Consequence's Mary Siroky found them overwhelming (all as summarized by Wikipedia).",
          ],
          fanTheories: [
            "Attempts to identify the lost hometown love as a specific real person are speculation: Swift has not said whether the song is autobiographical, and no fetched source documents a real-world subject, so none is recorded here.",
          ],
        },
        live: [
          {
            date: "2023",
            event: "The Eras Tour",
            note: "A fixture of the Midnights act, not a surprise song: Swift opened in an oversize silver shirt on a raised platform with rain-style visuals and umbrella choreography, then changed into a rhinestone bodysuit mid-song while dancers shielded her with umbrellas (Wikipedia).",
          },
        ],
        connections: [
          {
            relatedId: "song:labyrinth",
            label: "Labyrinth",
            why: "The album's two pitched-down-vocal experiments — Labyrinth drops Swift's voice near the end; Midnight Rain runs the whole hook an octave low."
          },
          {
            relatedId: "moment:vault-midnights-every-spot-in-the-hot-100-top-10-all-at-once",
            label: "Every spot in the Hot 100 top 10, all at once",
            why: "Midnight Rain debuted at No. 5 in the week Swift became the first artist to hold the chart's entire top 10."
          }
        ],
        sources: [
          {
            name: "Midnight Rain — Wikipedia",
            url: "https://en.wikipedia.org/wiki/Midnight_Rain"
          },
          {
            name: "Taylor Swift Charts All 20 Songs From ‘Midnights’ on Billboard Hot 100",
            url: "https://www.billboard.com/music/chart-beat/taylor-swift-charts-20-midnights-tracks-billboard-hot-100-1235163740/"
          },
          {
            name: "Jack Antonoff on vintage gear, analogue synths and Taylor Swift’s Midnights: “The Oberheim OB-8 was the star of that album”",
            url: "https://www.musicradar.com/news/jack-antonoff-interview-taylor-swift-midnights-oberheim"
          }
        ]
      },
    },
    {
      slug: 'question',
      trackNumber: 7,
      trackTitle: 'Question...?',
      youtubeId: 'xxrf_QBD5DE', // oEmbed-verified official Taylor Swift channel
      release: 'Midnights',
      releaseDate: '2022-10-21',
      writers: ['Taylor Swift', 'Jack Antonoff'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      note: 'Opens by sampling her own Out of the Woods — then interrogates an ex about one unresolved kiss with a party looking on.',
      summary:
        'A cross-examination disguised as a pop song: did it mean what she thinks it meant, does he regret the crowd, the timing, the girl he settled for. The self-sample makes the 1989 connection explicit.',
      inspiration: null,
      themes: ['unresolved moments', 'interrogating the past', 'what-ifs'],
      easterEggs:
        'The Out of the Woods interpolation is credited — her catalog quoting itself is the era’s favorite trick.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Question...%3F',
      sources: [
        wiki('Question...?', 'Question...%3F', 'song article: self-interpolation credit'),
        ALBUM,
      ],
    },
    {
      slug: 'vigilante-shit',
      trackNumber: 8,
      trackTitle: 'Vigilante Shit',
      youtubeId: 'Uoey4W_3bos', // oEmbed-verified official Taylor Swift channel
      release: 'Midnights',
      releaseDate: '2022-10-21',
      writers: ['Taylor Swift'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      note: 'The album’s lone solo write — revenge served through paperwork: she puts on her sharpest look with payback in mind and helps a wronged wife collect the evidence.',
      summary:
        'Noir minimalism about ruining a bad man lawfully: no keys scratched, just documents forwarded and a widow-to-be empowered. Fans hunt for real-world targets; Swift has named none.',
      inspiration: null,
      themes: ['revenge by receipt', 'female alliance', 'cold precision'],
      fanLore:
        'Fan reading (unconfirmed): popular mappings onto her documented business adversaries — none acknowledged.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Vigilante_Shit',
      sources: [
        wiki('Vigilante Shit', 'Vigilante_Shit', 'song article: solo credit, BPM/key, chart peaks, reception'),
        // Depth pass (ledger #1461, 2026-07-24): production technique, the No. 10
        // sweep spot, the split critical read.
        {
          source_url:
            'https://www.musicradar.com/news/jack-antonoff-interview-taylor-swift-midnights-oberheim',
          source_title: "Jack Antonoff on vintage gear, analogue synths and Taylor Swift’s Midnights: \"The Oberheim OB-8 was the star of that album\"",
          publisher: 'MusicRadar',
          source_type: 'reputable_press',
          accessed_at: ACCESSED_DEPTH,
          reliability_score: 4,
          notes: 'Antonoff on building the buzzy, minimalist Vigilante Shit beat from tape transients',
        },
        {
          source_url:
            'https://www.billboard.com/music/chart-beat/taylor-swift-all-hot-100-top-10-anti-hero-1235163664/',
          source_title:
            "Taylor Swift Makes History as First Artist With Entire Top 10 on Billboard Hot 100, Led by ‘Anti-Hero’ at No. 1",
          publisher: 'Billboard',
          source_type: 'reputable_press',
          accessed_at: ACCESSED_DEPTH,
          reliability_score: 4,
          notes: '"Vigilante Shit" debuted at No. 10, the lowest rung of the all-top-10 sweep',
        },
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "The only song on Midnights that Swift wrote entirely by herself — the record's cold-revenge set piece, 'revenge served through paperwork' rather than a keyed car. Produced with Jack Antonoff in A minor at about 80 BPM, its 2:44 of noir minimalism became one of the album's most-discussed tracks on release.",
          "On the Eras Tour it turned into a signature moment: a burlesque chair number in the Midnights act that fans and critics repeatedly compared to Chicago, staged from opening night in Glendale. On the chart dated Nov. 5, 2022 it debuted at No. 10 — the lowest rung of the historic week Swift became the first artist to hold the entire Hot 100 top 10 at once."
        ],
        meaning: {
          confirmed: [
            "Written solely by Taylor Swift (the album's lone solo credit) and produced with Jack Antonoff. Antonoff described building its buzzy, minimalist beat from tape transients in a MusicRadar interview — 'smashing everything into a Copicat,' then panning 808s and carving out low end 'to get that buzz.' It runs about 80 BPM in A minor and is 2 minutes 44 seconds long.",
            "Only an official lyric video was released (October 2022); Swift made no standalone music video or visualizer for the track, so its visual footprint is the Eras Tour staging rather than a film."
          ],
          supported: [
            "Reception split on the same axis critics still argue: Variety's Chris Willman predicted it would be the album's 'most talked-about song,' Vulture's Justin Curto called it Swift at her 'venomous best,' and The New York Times' Jon Caramanica read the narrator as 'funny, wry, slightly perturbing.' Pitchfork's Quinn Moreland dissented — the revenge-fantasy 'edginess' plays like a 'costume' next to the album's deeper cuts."
          ],
          fanTheories: [
            "Fans and press widely map the song onto Taylor's documented business adversaries. Taylor has named no subject, and this guide doesn't name anyone; the lyric's literal story is a fictional wife-and-mistress revenge plot, and every real-world target is fan/critic reading, not confirmed fact."
          ]
        },
        connections: [
          {
            relatedId: "song:mastermind",
            label: "Mastermind",
            why: "Two Midnights self-portraits of control — Mastermind is the wink that she engineered everything on purpose, Vigilante Shit the cold execution of a plan against someone who wronged a friend."
          },
          {
            relatedId: "song:karma",
            label: "Karma",
            why: "The album's other reckoning track — Karma savors comeuppance arriving on its own, Vigilante Shit hurries it along with forwarded paperwork; a matched pair on the record's justice theme."
          },
          {
            relatedId: "song:look-what-you-made-me-do",
            label: "Look What You Made Me Do",
            why: "reputation's public, theatrical revenge is the precedent critics reached for; Vigilante Shit reruns the vengeance instinct in a colder, quieter, procedural register — the 'reputation-adjacent' read made concrete."
          },
          {
            relatedId: "song:mad-woman",
            label: "mad woman",
            why: "folklore's study of a woman weaponizing the anger she's been provoked into is the clearest thematic ancestor — female rage turned deliberate rather than unhinged."
          }
        ],
        live: [
          {
            date: "March 17, 2023",
            event: "Eras Tour opening night — State Farm Stadium, Glendale, AZ",
            note: "Staged in the Midnights act as a chair-dance number (widely likened to Chicago); a fixture of the main set from the tour's first night, not a surprise song."
          }
        ],
        sources: [
          {
            name: "Vigilante Shit (song) — Wikipedia",
            url: "https://en.wikipedia.org/wiki/Vigilante_Shit"
          },
          {
            name: "MusicRadar: Jack Antonoff on building the Midnights tracks (tape-transient technique)",
            url: "https://www.musicradar.com/news/jack-antonoff-interview-taylor-swift-midnights-oberheim"
          },
          {
            name: "Billboard: Taylor Swift Makes History as First Artist to Claim Entire Hot 100 Top 10",
            url: "https://www.billboard.com/music/chart-beat/taylor-swift-all-hot-100-top-10-anti-hero-1235163664/"
          }
        ]
      },
    },
    {
      slug: 'bejeweled',
      trackNumber: 9,
      trackTitle: 'Bejeweled',
      youtubeId: 'b7QlX3yR2xs', // oEmbed-verified official Taylor Swift channel
      release: 'Midnights',
      releaseDate: '2022-10-21',
      writers: ['Taylor Swift', 'Jack Antonoff'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      isSingle: true,
      note: 'The sparkle-reclamation anthem whose Cinderella video was a confirmed Easter-egg vault — including the Speak Now announcement hiding in plain sight.',
      summary:
        'Taken for granted at home, she remembers she can still light up a room and goes to prove it. The self-directed video buried era clues Swift confirmed were deliberate — fans decoded the purple wardrobe correctly.',
      inspiration:
        'Confirmed: Swift said the video was loaded with intentional Easter eggs; the Speak Now re-record announcement later validated the fan decoding.',
      themes: ['self-worth reclaimed', 'shimmer as defiance', 'walking out the door'],
      easterEggs:
        'The video’s bell chimes, purple gown, and floor numbers were all confirmed clues pointing at Speak Now (Taylor’s Version).',
      sourceUrl: 'https://en.wikipedia.org/wiki/Bejeweled_(song)',
      sources: [
        wiki('Bejeweled (song)', 'Bejeweled_(song)', 'song article: charts, certifications, production, rollout'),
        // Depth pass (ledger #1477, 2026-07-24): No. 6 debut/peak, production and
        // gear, the promotional-single rollout, and named critical reception.
        {
          source_url:
            'https://www.rollingstone.com/music/music-features/taylor-swift-midnights-sheffield-1234615239/',
          source_title: 'Welcome to the Lavender Labyrinth: Taylor Swift’s ‘Midnights’ Is the Mastermind’s Ultimate Power Move',
          publisher: 'Rolling Stone',
          source_type: 'reputable_press',
          accessed_at: ACCESSED_DEPTH,
          reliability_score: 4,
          notes: 'Sheffield reads Bejeweled as folklore’s "Mirrorball" grown into disco self-assurance',
        },
        {
          source_url: 'https://www.nme.com/reviews/album/taylor-swift-midnights-review-3332805',
          source_title: "Taylor Swift – ‘Midnights’ review: a shimmering return to pure pop",
          publisher: 'NME',
          source_type: 'reputable_press',
          accessed_at: ACCESSED_DEPTH,
          reliability_score: 4,
          notes: 'Holds up Bejeweled as emblematic of a self-assured pop return',
        },
        {
          source_url:
            'https://www.setlist.fm/setlist/taylor-swift/2023/state-farm-stadium-glendale-az-bbb91ce.html',
          source_title: "Taylor Swift Setlist at State Farm Stadium, Glendale, AZ, USA",
          publisher: 'setlist.fm',
          source_type: 'primary',
          accessed_at: ACCESSED_DEPTH,
          reliability_score: 3,
          notes: 'Bejeweled fifth in the Midnights act from opening night; a main-set number',
        },
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "A sparkle-pop highlight of Midnights and, in the record's all-top-10 week, the No. 6 song in the sweep — debuting and peaking at No. 6 on the Hot 100 and No. 8 on the Billboard Global 200. It reached the top 10 in Canada (No. 7) and Australia (No. 7, later 3× Platinum there) on streaming and sales alone.",
          "It anchored its own staged segment in the Midnights act of the Eras Tour from opening night, and its self-directed video — cameos by Laura Dern, HAIM and Dita Von Teese — hid the Speak Now (Taylor's Version) announcement in plain sight, making the song a rare case where the track and its video each carry a distinct piece of era lore."
        ],
        meaning: {
          confirmed: [
            "Written and produced by Taylor Swift and Jack Antonoff: synth- and bubblegum-pop with disco and electronica in the mix, about 82 BPM, built on deep Moog bass, Juno-6 arpeggios, kalimba and DX7/OB-1 synths, and tracked at Rough Customer Studio in Brooklyn and Electric Lady Studios in New York.",
            "Released as a promotional single on October 25, 2022 (a limited-time download via Swift's site), with an instrumental version two days later. It was never serviced to radio as an official single — the album's radio single was 'Anti-Hero' — so 'Bejeweled' charted purely on streaming and sales off the album.",
            "Swift has described the song as self-reassurance about returning to pop after the folklore/evermore years — the 'you're still bejeweled' idea of pumping herself back up to prove she could still light up a room. The broader sparkle-as-defiance reading builds on that stated intent."
          ],
          supported: [
            "Critics singled out its disco lift and self-worth swagger. Rolling Stone's Rob Sheffield heard it as 'the anxious dance-floor poseur of Mirrorball grown up'; Rolling Stone UK called it Swift's 'swaggiest showstopper' since 'The Man'; NME (rating Midnights four stars) held up its chorus as emblematic of a self-assured pop return. Dissenters — the NYT's Jon Caramanica ('metallic and tense,' the lyrics 'underwhelming') and the AP's Elise Ryan ('a bit too candy sweet') — found it slight."
          ]
        },
        connections: [
          {
            relatedId: "song:mirrorball",
            label: "mirrorball",
            why: "The comparison a critic actually drew: Rolling Stone's Rob Sheffield heard Bejeweled as folklore's anxious 'Mirrorball' grown into disco self-assurance — the same performer's fragility, now defiant."
          },
          {
            relatedId: "song:the-man",
            label: "The Man",
            why: "Rolling Stone UK ranked Bejeweled Swift's 'swaggiest showstopper' since 'The Man' — the two are her clearest struts of self-worth-as-power, a decade of the era's confidence songs bracketed."
          },
          {
            relatedId: "moment:vault-midnights-bejeweled-arrives-with-a-psychotic-amount-of-easter-eggs",
            label: "The 'Bejeweled' video and its Easter eggs",
            why: "The song's self-directed video is its own documented item — the Laura Dern / HAIM / Dita Von Teese Cinderella fantasy whose clues pointed at Speak Now (Taylor's Version)."
          },
          {
            relatedId: "moment:vault-midnights-speak-now-taylors-version-announced-onstage-in-nashville",
            label: "Speak Now (Taylor's Version) announced in Nashville",
            why: "The re-record the Bejeweled video predicted: fans decoded its purple wardrobe and floor numbers correctly, and this is the announcement that proved them right."
          }
        ],
        live: [
          {
            date: "March 17, 2023",
            event: "Eras Tour opening night — State Farm Stadium, Glendale, AZ",
            note: "A standing number in the Midnights act (fifth in that section on opening night), with choreography drawn from the song's viral TikTok dance; a main-set fixture, not a surprise song."
          }
        ],
        sources: [
          {
            name: "Bejeweled (song) — Wikipedia",
            url: "https://en.wikipedia.org/wiki/Bejeweled_(song)"
          },
          {
            name: "Rolling Stone: Rob Sheffield on Midnights (Bejeweled / Mirrorball read)",
            url: "https://www.rollingstone.com/music/music-features/taylor-swift-midnights-sheffield-1234615239/"
          },
          {
            name: "NME: Taylor Swift — Midnights review (four stars)",
            url: "https://www.nme.com/reviews/album/taylor-swift-midnights-review-3332805"
          },
          {
            name: "setlist.fm: Eras Tour opening night, Glendale (Midnights-act order)",
            url: "https://www.setlist.fm/setlist/taylor-swift/2023/state-farm-stadium-glendale-az-bbb91ce.html"
          }
        ]
      },
    },
    {
      slug: 'labyrinth',
      trackNumber: 10,
      trackTitle: 'Labyrinth',
      youtubeId: 'xTXsKMXUi7w', // oEmbed-verified official Taylor Swift channel
      release: 'Midnights',
      releaseDate: '2022-10-21',
      writers: ['Taylor Swift', 'Jack Antonoff'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      note: 'The weightless one — a new romance arriving mid-heartbreak and being terrified of the elevator drop.',
      summary:
        'Breath held in an emotional stairwell: she talks herself through panic as new feelings arrive faster than the old damage healed. Antonoff’s production floats for two-thirds on dense synths and almost no percussion before a beat suddenly drops in, her vocal pitched down near the end. It debuted at No. 14 on the Hot 100 the week Swift became the first artist to hold the chart’s entire top 10 (dated Nov. 5, 2022) and reached No. 12 on the Global 200; critics filed it as a quiet grower — Rolling Stone’s Rob Sheffield called it a “stealth classic,” while a handful — Spin, The Times, and NPR’s Ann Powers — found its pitched, processed vocals dated. Long a fan favorite left off the setlist, it finally arrived as a standalone piano surprise song in Buenos Aires (Nov. 9, 2023), then returned — always on piano — as second-surprise-song mashups: with “this is me trying” in Gelsenkirchen (July 18, 2024), where she fused both hooks into “I just wanted you to know I’m falling in love again,” and with “State of Grace” in Toronto (Nov. 21, 2024). All three of its live outings were on piano.',
      inspiration:
        'Swift revealed only the title on “Midnights Mayhem With Me” and never explained the song; the closest self-sourced thread is the “breathe in, breathe through, breathe deep, breathe out” line, a near-verbatim lift from her 2022 NYU commencement address (“we will breathe in, breathe through, breathe deep, breathe out”). The widely repeated falling-in-love-again-after-heartbreak reading is critics’ interpretation, not a confirmed statement.',
      themes: ['falling again', 'fear after loss', 'gentleness with oneself'],
      easterEggs:
        'Fan and critic reading (unconfirmed by Swift): the “elevator”/about-to-fall imagery as the vertigo of new love, and the “it only hurts this much right now” turn as the pivot from dread toward acceptance.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Labyrinth_(Taylor_Swift_song)',
      sources: [
        wiki(
          'Labyrinth (Taylor Swift song)',
          'Labyrinth_(Taylor_Swift_song)',
          'song article: composition, chart peaks, reception, live performances',
        ),
        {
          source_url:
            'https://www.rollingstone.com/music/music-features/taylor-swift-midnights-sheffield-1234615239/',
          source_title: 'Welcome to the Lavender Labyrinth: Taylor Swift’s ‘Midnights’ Is the Mastermind’s Ultimate Power Move',
          publisher: 'Rolling Stone',
          source_type: 'reputable_press',
          accessed_at: ACCESSED_DEPTH,
          reliability_score: 4,
          notes: 'review: calls Labyrinth a “stealth classic”',
        },
        {
          source_url:
            'https://www.today.com/popculture/music/taylor-swift-labyrinth-surprise-song-argentina-rcna124660',
          source_title: 'Taylor Swift resumes the ‘Eras Tour’ and her surprise song was about ‘falling in love again’',
          publisher: 'Today',
          source_type: 'reputable_press',
          accessed_at: ACCESSED_DEPTH,
          reliability_score: 4,
          notes: 'live history: Eras Tour surprise-song debut, Buenos Aires',
        },
        {
          source_url:
            'https://www.billboard.com/music/music-news/taylor-swift-nyu-commencement-speech-full-transcript-1235072824/',
          source_title: 'Taylor Swift’s NYU Commencement Speech: Read the Full Transcript',
          publisher: 'Billboard',
          source_type: 'reputable_press',
          accessed_at: ACCESSED_DEPTH,
          reliability_score: 4,
          notes: 'self-source: “breathe in, breathe through, breathe deep, breathe out” verbatim in the 2022 NYU address',
        },
        {
          source_url:
            'https://www.rollingstone.com/music/music-news/taylor-swift-the-very-first-night-labyrinth-live-debuts-1234874614/',
          source_title:
            '‘The Very First Night’ and ‘Labyrinth’ Get Live Debuts as Taylor Swift Resumes Eras Tour',
          publisher: 'Rolling Stone',
          source_type: 'reputable_press',
          accessed_at: ACCESSED_DEPTH,
          reliability_score: 4,
          notes: 'live history: standalone Buenos Aires debut; later piano mashups in 2024',
        },
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "Labyrinth is the Midnights track critics say sneaks up on you. Rolling Stone's Rob Sheffield wrote that he barely noticed it for the first few listens, then it “knocked me sideways,” and described it as the album's loveliest melody over dazzling synth sparkles and a hushed vocal. He placed it in the “head-spinning” run of “Vigilante Shit,” “Bejeweled” and “Labyrinth” that he called the heart of Midnights, and elsewhere labeled it a “stealth classic.”",
          "It is also one of the album's most minimal songs lyrically: a woman talking herself through the vertigo of a new romance so soon after heartbreak, with the sparse arrangement carrying the feeling. Its afterlife on the Eras Tour is part of its story - it stayed out of the show until it became the piano surprise song when the tour resumed in Buenos Aires in November 2023, then returned twice more in mashups.",
        ],
        meaning: {
          confirmed: [
            "Written and produced by Swift and Jack Antonoff (Juno 6, Realistic synth, OB8, Moog, electric guitars, programming, percussion), mixed by Serban Ghenea and mastered by Randy Merrill, per the Midnights liner-note credits as summarized in the song's Wikipedia article. It runs 4:07, and the outro, from about 2:55, repeats its refrains in Swift's voice pitched down about an octave.",
            "Swift revealed the title in the Oct. 7, 2022 episode of her TikTok series “Midnights Mayhem with Me.” It debuted and peaked at No. 14 on the Hot 100 (Billboard's list of the 20 Midnights debuts) and reached No. 12 on the Global 200. The four-part breathing phrase in the lyric also appears in Swift's 2022 NYU commencement speech, where she told graduates they would “breathe in, breathe through, breathe deep, breathe out” (Billboard's transcript); Swift has not publicly tied the song to the speech, so the overlap is documented, the connection is not.",
          ],
          supported: [
            "As summarized by Wikipedia, the lyric is about anxiety at a new romantic beginning after a breakup, using plane and elevator imagery. Critics disagree on where it lands: Annie Zaleski heard the refrain's smoother groove as the narrator calming into acceptance, while Rolling Stone's Brittany Spanos thought the romance in question is “potentially lost.” Vox's Rebecca Jennings linked the plane image to uncertainty across Swift's catalog, and Esquire's Alan Light heard her fame-related pressure in the song.",
            "Reception was largely warm on the writing and divided on the vocal effects. Billboard's Jason Lipshutz placed it sixth of 13 standard tracks and called it the prettiest and most intimate; The A.V. Club's Mary Kate Carr called it “deceptively simple yet hauntingly beautiful.” NPR's Ann Powers, The Times' Will Hodgkinson and Spin's Al Shipley were cooler on the processed vocals (as summarized by Wikipedia).",
          ],
          fanTheories: [
            "When Swift chose Labyrinth as her Buenos Aires surprise song in Nov. 2023, many fans read the choice as a comment on her own new relationship; Today reported that Swift had not publicly commented on her relationship status, so that remains a fan reading of a setlist choice.",
          ],
        },
        live: [
          {
            date: "November 9, 2023",
            event: "The Eras Tour, Buenos Aires",
            note: "Live debut, a piano surprise song when the tour resumed after a nearly three-month break; Rolling Stone reported it alongside the first-ever live “The Very First Night.”",
          },
          {
            date: "July 18, 2024",
            event: "The Eras Tour, Gelsenkirchen",
            note: "Piano mashup with “this is me trying.”",
          },
          {
            date: "November 21, 2024",
            event: "The Eras Tour, Toronto",
            note: "Piano mashup with “State of Grace.”",
          },
        ],
        connections: [
          {
            relatedId: "song:this-is-me-trying",
            label: "this is me trying",
            why: "The folklore track Swift fused with Labyrinth into a single piano mashup in Gelsenkirchen (July 18, 2024) — one hook flowing into 'I just wanted you to know I'm falling in love again.'"
          },
          {
            relatedId: "song:state-of-grace",
            label: "State of Grace",
            why: "The Red song she mashed with Labyrinth on piano in Toronto (Nov. 21, 2024) — the other of its two surprise-song pairings."
          },
          {
            relatedId: "song:youre-on-your-own-kid",
            label: "You're on Your Own, Kid",
            why: "Its Midnights sibling in fragile hope after damage — talking yourself through the fear toward the next step."
          }
        ],
        sources: [
          {
            name: "Labyrinth (Taylor Swift song) — Wikipedia",
            url: "https://en.wikipedia.org/wiki/Labyrinth_(Taylor_Swift_song)"
          },
          {
            name: "Welcome to the Lavender Labyrinth: Taylor Swift’s ‘Midnights’ Is the Mastermind’s Ultimate Power Move",
            url: "https://www.rollingstone.com/music/music-features/taylor-swift-midnights-sheffield-1234615239/"
          },
          {
            name: "‘The Very First Night’ and ‘Labyrinth’ Get Live Debuts as Taylor Swift Resumes Eras Tour",
            url: "https://www.rollingstone.com/music/music-news/taylor-swift-the-very-first-night-labyrinth-live-debuts-1234874614/"
          },
          {
            name: "Taylor Swift resumes the ‘Eras Tour’ and her surprise song was about ‘falling in love again’",
            url: "https://www.today.com/popculture/music/taylor-swift-labyrinth-surprise-song-argentina-rcna124660"
          },
          {
            name: "Taylor Swift’s NYU Commencement Speech: Read the Full Transcript",
            url: "https://www.billboard.com/music/music-news/taylor-swift-nyu-commencement-speech-full-transcript-1235072824/"
          },
          {
            name: "Taylor Swift Charts All 20 Songs From ‘Midnights’ on Billboard Hot 100",
            url: "https://www.billboard.com/music/chart-beat/taylor-swift-charts-20-midnights-tracks-billboard-hot-100-1235163740/"
          }
        ]
      },
    },
    {
      slug: 'karma',
      trackNumber: 11,
      trackTitle: 'Karma',
      youtubeId: 'rg18Kf4en2o', // oEmbed-verified official Taylor Swift channel
      release: 'Midnights',
      releaseDate: '2022-10-21',
      writers: ['Taylor Swift', 'Jack Antonoff', 'Sounwave', 'Jahaan Sweet', 'Keanu Torres'],
      producers: ['Taylor Swift', 'Jack Antonoff', 'Sounwave', 'Keanu Beats', 'Jahaan Sweet'],
      singleReleaseDate: '2023-05-01',
      note: 'The gloating victory-lap single — and the wink that reignited the fandom’s beloved lost-Karma-album conspiracy from 2016.',
      summary:
        'Cosmic justice: she pictures it as a pet, a partner and a pleasant wind at her back — and as her enemies’ pending invoice. The Ice Spice remix and Eras Tour placement kept it everywhere through 2023.',
      inspiration:
        'The title fed the documented fan theory that a Karma album was scrapped in 2016 when reputation happened — a theory Swift has toyed with but never confirmed.',
      themes: ['comeuppance', 'serenity as revenge', 'winning long-term'],
      fanLore:
        'Fan theory (unconfirmed, famously): the lost 2016 Karma album — the era’s favorite piece of speculative canon.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Karma_(Taylor_Swift_song)',
      sources: [
        wiki(
          'Karma (Taylor Swift song)',
          'Karma_(Taylor_Swift_song)',
          'song article: single run and theory coverage',
        ),
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "\"Karma\" sits near the emotional resolution point of Midnights, functioning as the album's victory lap after tracks like \"Anti-Hero\" and \"Vigilante Shit\" wrestle with self-doubt and grievance. Where much of the record turns inward on insomnia-fueled anxiety, \"Karma\" flips the mood to buoyant self-assurance, letting Swift openly enjoy the idea that her patience and integrity have been rewarded while her detractors face consequences of their own making.",
          "The song also became a commercial flashpoint in the Midnights era: released as a pop-radio single with an Ice Spice remix and later closing out Eras Tour setlists, it cemented Midnights' most playful, unapologetic track as a centerpiece of Swift's live victory narrative rather than a deep cut."
        ],
        meaning: {
          confirmed: [
            "Swift told Apple Music's 'New Music Daily' that she wrote 'Karma' from 'a perspective of feeling really happy, really proud of the way your life is, feeling like this must be a reward for doing stuff right.'",
            "Swift directed the song's music video herself, which uses cosmic/outer-space imagery and features her alongside Ice Spice, who appears on the official remix released May 26, 2023.",
            "Swift changed a lyric during Eras Tour stops (beginning in Buenos Aires, November 2023) from 'Karma is the guy on the screen' to 'Karma is the guy on the Chiefs,' a nod to her public relationship that fans and press widely noted as a public relationship signal."
          ],
          supported: [
            "Critics including Rolling Stone's CT Jones read the song as a thesis statement for the Midnights era, with the line 'I'm still here' interpreted as a pointed rebuke to those who wished for Swift's professional or public downfall.",
            "The lyrics are widely understood by critics as revisiting the intense media scrutiny Swift faced around 2016, reframing that period as something she ultimately outlasted rather than was wounded by.",
            "Music writers have noted a thematic echo between 'Karma' and Evermore's 'Long Story Short,' where Swift similarly counsels letting rivals bring about their own downfall rather than seeking active revenge."
          ]
        },
        connections: [
          { relatedId: "song:anti-hero", label: "Anti-Hero", why: "Both are centerpiece Midnights tracks processing self-image, but where 'Anti-Hero' wallows in insecurity, 'Karma' answers it with hard-won confidence." },
          { relatedId: "song:vigilante-shit", label: "Vigilante Shit", why: "Both songs on Midnights explore revenge fantasies against rivals, though 'Karma' frames retribution as cosmic justice rather than personal action." },
          { relatedId: "song:long-story-short", label: "Long Story Short", why: "Critics have drawn a direct lyrical parallel between the two songs' shared idea that enemies will bring about their own downfall without Swift needing to intervene." },
          { relatedId: "song:mastermind", label: "Mastermind", why: "Both close out Midnights' emotional arc with Swift owning her calculated resilience and reputation as a strategist rather than a victim." }
        ],
        sources: [
          { name: "Karma (Taylor Swift song) - Wikipedia", url: "https://en.wikipedia.org/wiki/Karma_(Taylor_Swift_song)" },
          { name: "Midnights - Wikipedia", url: "https://en.wikipedia.org/wiki/Midnights" },
          { name: "Why Taylor Swift's 'Karma' was the most buzzed about song on 'Midnights' - TODAY", url: "https://www.today.com/popculture/music/taylor-swift-karma-midnights-lyrics-theories-rcna53495" }
        ]
      },
    },
    {
      slug: 'sweet-nothing',
      trackNumber: 12,
      trackTitle: 'Sweet Nothing',
      youtubeId: 'rn0brgg2BpI', // oEmbed-verified official Taylor Swift channel
      release: 'Midnights',
      releaseDate: '2022-10-21',
      writers: ['Taylor Swift', 'William Bowery'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      note: 'The last William Bowery co-write to appear before the breakup news — a tiny domestic hymn about a love that asks for nothing.',
      summary:
        'Industry wolves demand more all day; at home someone wants only her company and a poem from a trip. Its tenderness reads differently since 2023, and fans handle it accordingly.',
      inspiration:
        'Co-written with Joe Alwyn under the Bowery pseudonym — the pair’s final released collaboration before their documented 2023 split.',
      themes: ['domestic refuge', 'wanting nothing', 'small love versus big world'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Sweet_Nothing_(Taylor_Swift_song)',
      sources: [
        {
          source_url: 'https://www.rollingstone.com/music/music-news/joe-alwyn-wrote-song-on-taylor-swift-midnights-album-1234613601/',
          source_title: 'See Which ‘Midnights’ Song Joe Alwyn Is Listed as a Co-Writer on With Taylor Swift',
          publisher: 'Rolling Stone',
          source_type: 'reputable_press',
          accessed_at: '2026-10-09',
          reliability_score: 4,
          notes: 'Midnights credits list William Bowery (Alwyn\'s pen name) as sole co-writer of "Sweet Nothing"',
        },
        wiki(
          'Sweet Nothing (Taylor Swift song)',
          'Sweet_Nothing_(Taylor_Swift_song)',
          'song article: Bowery credit',
        ),
        ALBUM,
      ],
    },
    {
      slug: 'mastermind',
      trackNumber: 13,
      trackTitle: 'Mastermind',
      youtubeId: 'Tmz1lz0zcLQ', // oEmbed-verified official Taylor Swift channel
      release: 'Midnights',
      releaseDate: '2022-10-21',
      writers: ['Taylor Swift', 'Jack Antonoff'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      note: 'The closer that confesses to the fandom’s oldest suspicion: yes, she plans everything — the meet-cute included.',
      summary:
        'A love that looked like fate was actually chess: she scattered the dominoes on purpose and he knew, and stayed anyway. Doubling as a wink at her Easter-egg empire — scheming in riddles was always the brand.',
      inspiration:
        'Swift has repeatedly and publicly embraced strategic planning and clue-dropping as her creative signature; the song makes that persona the love story.',
      themes: ['scheming as love language', 'being fully seen', 'the plan behind the magic'],
      easterEggs:
        'Functionally a mission statement for the entire clue-hunting fandom economy — the mastermind admits the game is real.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Mastermind_(song)',
      sources: [
        wiki('Mastermind (song)', 'Mastermind_(song)', 'song article: closer analysis'),
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "The closer of the standard edition of Midnights. It debuted at No. 13 on the Billboard Hot 100 dated Nov. 5, 2022, per Billboard's recap of all 20 Midnights songs charting.",
          "Rolling Stone's Rob Sheffield called it 'the perfect theme song for this album', because 'she can never resist overdoing it', and built his review around the idea of the mastermind."
        ],
        meaning: {
          supported: [
            "Sheffield summarized the song as one about plotting each chess move in advance to make a love happen, and pointed to the line 'I'm only cryptic and Machiavellian because I care' as Swift in a nutshell. That is the critic's reading of the lyric; Swift has not explained the song in the sources cited here.",
            "Jack Antonoff, who co-wrote and co-produced it, told Vulture it may be a song he and Swift could not have made before Midnights, calling it 'a strange little song' they laughed about while going 'this way and that way' in the studio."
          ]
        },
        voices: [
          {
            who: "Jack Antonoff",
            context: "Speaking to Vulture, February 2024",
            note: "He said the bulk of Midnights was made in the small studio in his apartment, where he and Swift had worked for many years."
          },
          {
            who: "Taylor Swift",
            context: "Rolling Stone cover interview, September 2019, three years before the song",
            note: "On her business choices, she said she was 'sick and tired of having to pretend like I don't mastermind my own business.' She was talking about marketing and strategy in general, not this song."
          }
        ],
        sources: [
          {
            name: "Welcome to the Lavender Labyrinth: Taylor Swift's 'Midnights' Is the Mastermind's Ultimate Power Move - Rolling Stone",
            url: "https://www.rollingstone.com/music/music-features/taylor-swift-midnights-sheffield-1234615239/"
          },
          {
            name: "Jack Antonoff on the Hardest and Most Surprising Music of His Career - Vulture",
            url: "https://www.vulture.com/2024/02/jack-antonoff-best-taylor-swift-lana-bleachers.html"
          },
          {
            name: "Taylor Swift Charts All 20 Songs From 'Midnights' on Billboard Hot 100 - Billboard",
            url: "https://www.billboard.com/music/chart-beat/taylor-swift-charts-20-midnights-tracks-billboard-hot-100-1235163740/"
          },
          {
            name: "Taylor Swift: The Rolling Stone Interview - Rolling Stone",
            url: "https://www.rollingstone.com/music/music-features/taylor-swift-rolling-stone-interview-880794/"
          }
        ]
      },
    },
    {
      slug: 'the-great-war',
      trackNumber: 14,
      trackTitle: 'The Great War',
      youtubeId: 'iFX6_9h7th0', // oEmbed-verified official Taylor Swift channel
      release: 'Midnights (3am Edition)',
      releaseDate: '2022-10-21',
      writers: ['Taylor Swift', 'Aaron Dessner'],
      producers: ['Taylor Swift', 'Aaron Dessner'],
      note: 'The 3am Edition’s WWI-imagery centerpiece — a relationship’s worst fight survived, with poppies planted over the trench afterward.',
      summary:
        'Old wounds make her swing at someone innocent; the battle nearly ends them, and the vow that closes it is to never fight like that again — trench warfare as couples therapy. Swift has never named a real-life subject, so that read is lyric interpretation, not a confirmed statement; the closing image is grounded in genuine remembrance symbolism, the red poppy that grew across the Western Front and is worn each Remembrance Day. It is one of three Aaron Dessner co-writes tucked onto the 3am Edition (with “High Infidelity” and “Would’ve, Could’ve, Should’ve”), and its folk-rock build — Dessner on keys, synth bass and electric guitar, James McAlister and Thomas Bartlett (Doveman) on percussion and piano, Kyle Resnick’s trumpet and Yuki Numata Resnick’s violin behind a martial drum climb — imports his folklore/evermore texture onto an otherwise Antonoff-built synth-pop record. It debuted at No. 26 on the Hot 100 (dated Nov. 5, 2022) as one of the ten Midnights tracks to fill the chart’s entire top 10 at once. Its live debut was an Eras Tour surprise song at Tampa’s Raymond James Stadium (April 14, 2023), where Swift brought Dessner out to play it with her — “the collaborator version of a soulmate.” Rolling Stone’s Rob Sheffield singled it out as “one of the stellar Aaron Dessner collaborations tucked away on the Midnights 3 A.M. Edition… a tribute to the type of lover who can help rescue you from your own destructive instincts.”',
      inspiration: null,
      themes: ['conflict and repair', 'fighting your own scars', 'armistice'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Midnights',
      sources: [
        {
          source_url: 'https://www.songfacts.com/facts/taylor-swift/the-great-war',
          source_title: "The Great War by Taylor Swift - Songfacts",
          publisher: 'Songfacts',
          source_type: 'reputable_press',
          accessed_at: ACCESSED_DEPTH,
          reliability_score: 3,
          notes: 'production/instrumentation credits; WWI poppy symbolism; Tampa live debut',
        },
        {
          source_url:
            'https://www.rollingstone.com/music/music-news/taylor-swift-aaron-dessner-live-debut-the-great-war-tampa-bay-1234715619/',
          source_title: 'Taylor Swift Brings Out Aaron Dessner for ‘The Great War’ and ‘Mad Woman’ at Tampa Bay Shows',
          publisher: 'Rolling Stone',
          source_type: 'reputable_press',
          accessed_at: ACCESSED_DEPTH,
          reliability_score: 4,
          notes: 'live history: April 14, 2023 Eras Tour surprise debut with Dessner onstage',
        },
        {
          source_url:
            'https://au.rollingstone.com/music/music-lists/-84697/the-great-war-2022-4-84964/',
          source_title: '“The Great War” (2022) - Rolling Stone Australia',
          publisher: 'Rolling Stone Australia',
          source_type: 'reputable_press',
          accessed_at: ACCESSED_DEPTH,
          reliability_score: 4,
          notes: 'reception: Sheffield on the Dessner collaboration',
        },
        {
          source_url:
            'https://www.billboard.com/music/chart-beat/taylor-swift-charts-20-midnights-tracks-billboard-hot-100-1235163740/',
          source_title: "Taylor Swift Charts All 20 Songs From ‘Midnights’ on Billboard Hot 100",
          publisher: 'Billboard',
          source_type: 'reputable_press',
          accessed_at: ACCESSED_DEPTH,
          reliability_score: 4,
          notes: 'chart: “The Great War” No. 26 within the all-top-10 sweep',
        },
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "The Great War is the 3am Edition's showcase for the Aaron Dessner side of Swift's work: one of three Dessner co-writes among the seven bonus tracks, bringing the contemplative, organic production of folklore and evermore to an Antonoff-built synth-pop album. Business Insider's section on the song is headed as evidence that Dessner should have had a presence on the standard edition, and Rolling Stone's Rob Sheffield called it one of the stellar Dessner collaborations tucked away on the 3am Edition.",
          "Its premise is a relationship's worst fight told as First World War. Sheffield read it as a song about how emotional battles happen and how to end them, “especially when you realize you're the one firing the cannons”; Business Insider noted it is packed with floral symbolism and metaphors. It debuted at No. 26 on the Hot 100 and its live debut was a moment of its own: Dessner joined Swift onstage in Tampa, and Swift joked that the title “took on a new meaning” after fans' ticket-buying battle for the tour.",
        ],
        meaning: {
          confirmed: [
            "Written and produced by Swift and Aaron Dessner (Midnights' track listing credits Swift and Dessner as writers); it is track 14 on the 3am Edition, runs 4:00 and debuted at No. 26 on the Hot 100 (Billboard's list of the 20 Midnights debuts). Songfacts' credits list Dessner on keyboards, synth bass and electric guitar, James McAlister and Thomas Bartlett (Doveman) on percussion/drum programming and piano, Kyle Resnick on trumpet and Yuki Numata Resnick on violin.",
            "Live debut: Friday, April 14, 2023, the second Tampa show of the Eras Tour, as part of the acoustic surprise-song section with Dessner (who had attended the previous night's show) on stage; Rolling Stone reports Swift introduced him and joked about the title. The set listing for that night pairs it with “You're on Your Own, Kid” (Variety).",
          ],
          supported: [
            "The lyric uses First World War imagery as an analogy for a relationship's near-collapse; The Atlantic's Shirley Li described the 3am tracks as more cathartic and metaphorical than the standard edition (per Wikipedia's album article). In Songfacts' reading the narrator instigates the fight, the couple reconcile, and the closing garden-and-poppy image is a memorial, the red poppy being a symbol of the war worn around Remembrance Day.",
            "Critics ranked it among the best of the bonus tracks: Sheffield's Rolling Stone list places it at No. 23, and Business Insider's Courteney Larocca said that pressing play on it at 3 a.m. brought “an intense sense of relief” after the first 13 tracks.",
          ],
          fanTheories: [
            "Swift has not named a real-life subject for the song. Songfacts speculates that it may allude to her early days with a past partner; that is an editorial guess, and nothing from Swift confirms it.",
          ],
        },
        live: [
          {
            date: "April 14, 2023",
            event: "The Eras Tour, Tampa (Raymond James Stadium)",
            note: "Live debut as a surprise song, with Aaron Dessner joining on stage; he returned the next night for “Mad Woman.”",
          },
        ],
        connections: [
          {
            relatedId: "song:high-infidelity",
            label: "High Infidelity",
            why: "Midnights' two anatomies of a relationship at war: The Great War fights through the wreckage to a closing vow, High Infidelity stops fighting and slips one foot out the door — the folk-rock wounds Dessner brought to a synth-pop record."
          },
          {
            relatedId: "song:wouldve-couldve-shouldve",
            label: "Would've, Could've, Should've",
            why: "Two 3am songs where an old wound reopens: The Great War re-fights a battle the couple barely survived, Would've, Could've, Should've re-litigates a relationship from nineteen that has not healed years later."
          }
        ],
        sources: [
          {
            name: "The Great War by Taylor Swift — Songfacts",
            url: "https://www.songfacts.com/facts/taylor-swift/the-great-war"
          },
          {
            name: "Midnights (Taylor Swift album) — Wikipedia",
            url: "https://en.wikipedia.org/wiki/Midnights"
          },
          {
            name: "Taylor Swift Brings Out Aaron Dessner for ‘The Great War’ and ‘Mad Woman’ at Tampa Bay Shows",
            url: "https://www.rollingstone.com/music/music-news/taylor-swift-aaron-dessner-live-debut-the-great-war-tampa-bay-1234715619/"
          },
          {
            name: "“The Great War” (2022) - Rolling Stone Australia",
            url: "https://au.rollingstone.com/music/music-lists/-84697/the-great-war-2022-4-84964/"
          },
          {
            name: "We are pleased to inform you that Taylor Swift's 8 bonus tracks for 'Midnights' contain some of her best songwriting ever",
            url: "https://www.businessinsider.com/taylor-swift-midnights-bonus-tracks-3am-version-album-review-breakdown-2022-10"
          },
          {
            name: "Taylor Swift Charts All 20 Songs From ‘Midnights’ on Billboard Hot 100",
            url: "https://www.billboard.com/music/chart-beat/taylor-swift-charts-20-midnights-tracks-billboard-hot-100-1235163740/"
          },
          {
            name: "Taylor Swift’s Eras Tour: Every Surprise Song She’s Played",
            url: "https://variety.com/2024/music/news/taylor-swift-eras-tour-surprise-songs-list-1235578714/"
          }
        ]
      },
    },
    {
      slug: 'bigger-than-the-whole-sky',
      trackNumber: 15,
      trackTitle: 'Bigger Than the Whole Sky',
      youtubeId: 'l8Tps3PITx4', // oEmbed-verified official Taylor Swift channel
      release: 'Midnights (3am Edition)',
      releaseDate: '2022-10-21',
      writers: ['Taylor Swift', 'Jack Antonoff'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      note: 'The 3am track that became a grief anthem — embraced by listeners mourning a loss that had no name, with Taylor leaving the subject open.',
      summary:
        'A goodbye to something that never got to exist: unnamed, unbounded loss for what was only ever almost. She has never specified the subject, and the ambiguity is why it holds so many people’s grief.',
      inspiration:
        'Deliberately unspecified; Taylor has never named the subject, and listeners have brought their own losses to it.',
      themes: ['grief for the almost', 'loss without a name', 'goodbye unearned'],
      fanLore:
        'Fan reading (unconfirmed, widely embraced): the song as a space for personal grief of many kinds, since Taylor has not specified a subject.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Bigger_Than_the_Whole_Sky',
      sources: [
        wiki(
          'Bigger Than the Whole Sky',
          'Bigger_Than_the_Whole_Sky',
          'song article: reception and resonance',
        ),
        ALBUM,
      ],
    },
    {
      slug: 'paris',
      trackNumber: 16,
      trackTitle: 'Paris',
      youtubeId: 'ySZGZrcqvr4', // oEmbed-verified official Taylor Swift channel
      release: 'Midnights (3am Edition)',
      releaseDate: '2022-10-21',
      writers: ['Taylor Swift', 'Jack Antonoff'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      note: 'The 3am bonus about a romance so absorbing the room becomes another city — privacy as the actual romance.',
      summary:
        'No trip involved: two people draw the blinds, ignore the gossip cycle, and pretend the bedroom is Paris — escapism as a couple’s inside joke. Swift never explained the song on the record, so that bedroom-as-Paris reading is critic-and-fan interpretation, not a confirmed statement. Musically it is one of the brighter, more retro cuts among the moodier 3am material, written and produced with Jack Antonoff in the album’s minimalist synth-pop palette. It debuted at No. 32 on the Hot 100 (dated Nov. 5, 2022), one of the lower-charting 3am bonus tracks in the week the standard album swept the top 10. PopMatters called it “a solid pop output more in line with earlier Swift albums” that “would seem like a step back had it been included in the more mature, darker Midnights.” Fittingly, its live debut came in Paris: an acoustic guitar surprise song at Paris La Défense Arena on May 9, 2024 — the tour’s first show after The Tortured Poets Department — and three nights later, on May 12, she laced elements of “Paris” into a piano rendition of “Begin Again” at the same venue. Its only official visual is a lyric video; no music video was made.',
      inspiration: null,
      themes: ['love as elsewhere', 'shutting out the noise', 'giddy secrecy'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Midnights',
      sources: [
        {
          source_url:
            'https://www.billboard.com/music/chart-beat/taylor-swift-charts-20-midnights-tracks-billboard-hot-100-1235163740/',
          source_title: "Taylor Swift Charts All 20 Songs From ‘Midnights’ on Billboard Hot 100",
          publisher: 'Billboard',
          source_type: 'reputable_press',
          accessed_at: ACCESSED_DEPTH,
          reliability_score: 4,
          notes: 'chart: “Paris” debut/peak No. 32 among the 3am Edition tracks',
        },
        {
          source_url: 'https://www.popmatters.com/taylor-swift-midnights-review',
          source_title: "Taylor Swift Mines Intrusive Thoughts For Pop Artistry on ‘Midnights’",
          publisher: 'PopMatters',
          source_type: 'reputable_press',
          accessed_at: ACCESSED_DEPTH,
          reliability_score: 4,
          notes: 'reception: the “step back”/earlier-Swift framing',
        },
        {
          source_url:
            'https://www.setlist.fm/setlist/taylor-swift/2024/paris-la-defense-arena-nanterre-france-6baa46ba.html',
          source_title: "Taylor Swift Setlist at Paris La Défense Arena, Nanterre, France",
          publisher: 'setlist.fm',
          source_type: 'reputable_press',
          accessed_at: ACCESSED_DEPTH,
          reliability_score: 3,
          notes: 'live history: “Paris” surprise-song debut on guitar, in Paris',
        },
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "Paris is the 3am Edition's lightest moment: a song about being so absorbed in a relationship that an ordinary bedroom becomes another city. Business Insider's Courteney Larocca argued that the brilliance of it is that it is all a fantasy - Swift, who usually turns real homes like New York and London into characters, here imagines a foreign, beautiful place while lying in bed - and compared the escape to how many people turned apartments into staycation destinations during the pandemic. Her colleague Callie Ahlgrim praised the song's humor and its undercurrent of fear and anxiety, and predicted it would become a sneaky fan favorite.",
          "Critics were split on whether it belongs to this album. PopMatters called it “a solid pop output more in line with earlier Swift albums” that “would seem like a step back had it been included in the more mature, darker Midnights,” which is as much a comment on the bonus tracks' role as on the song. It entered the Hot 100 at No. 32, and its most notable afterlife is its Eras Tour debut in the city it is named for.",
        ],
        meaning: {
          confirmed: [
            "Written by Swift and Jack Antonoff, per the Midnights track listing; it is track 16 of the 3am Edition (the bonus tracks were surprise-released three hours after the standard edition) and runs 3:16. It debuted at No. 32 on the Hot 100 (Billboard's list of the 20 Midnights debuts).",
            "Live: Swift played “Paris” for the first time on May 9, 2024 at Paris La Défense Arena as a surprise song (paired with “loml”), and on May 12, 2024 in the same city it appears in a piano mashup with “Begin Again” (Variety's list of Eras Tour surprise songs).",
          ],
          supported: [
            "Wikipedia's album article summarizes the lyric as Swift fantasizing about a romance in Paris while in her bedroom - a reading of the lyric's setup rather than an account from Swift. Business Insider's Ahlgrim read the bridge's wish to whisk the lover away as a sign of distrust of the world the relationship currently exists in (her interpretation of the lyrics).",
            "The reception divides along taste: Business Insider found it “catchy and bright without sacrificing storytelling or structure” and “classic Swift and entirely original,” while PopMatters judged it a step back from the album's darker tone.",
          ],
          fanTheories: [
            "Swift has not said what real-life relationship, if any, the song reflects, and no fetched source documents one, so none is recorded here; readings that attach it to a specific person are fan speculation.",
          ],
        },
        live: [
          {
            date: "May 9, 2024",
            event: "The Eras Tour, Paris (La Défense Arena)",
            note: "Live debut as a surprise song, in the city it is named for; the second song that night was “loml.”",
          },
          {
            date: "May 12, 2024",
            event: "The Eras Tour, Paris (La Défense Arena)",
            note: "Piano mashup with “Begin Again,” returning to the same venue.",
          },
        ],
        connections: [
          {
            relatedId: "song:sweet-nothing",
            label: "Sweet Nothing",
            why: "The album's other portrait of love as a private refuge that shuts out the industry noise."
          }
        ],
        sources: [
          {
            name: "Midnights (Taylor Swift album) — Wikipedia",
            url: "https://en.wikipedia.org/wiki/Midnights"
          },
          {
            name: "We are pleased to inform you that Taylor Swift's 8 bonus tracks for 'Midnights' contain some of her best songwriting ever",
            url: "https://www.businessinsider.com/taylor-swift-midnights-bonus-tracks-3am-version-album-review-breakdown-2022-10"
          },
          {
            name: "Taylor Swift Setlist, Paris La Défense Arena, May 9, 2024",
            url: "https://www.setlist.fm/setlist/taylor-swift/2024/paris-la-defense-arena-nanterre-france-6baa46ba.html"
          },
          {
            name: "Taylor Swift Mines Intrusive Thoughts For Pop Artistry on ‘Midnights’",
            url: "https://www.popmatters.com/taylor-swift-midnights-review"
          },
          {
            name: "Taylor Swift Charts All 20 Songs From ‘Midnights’ on Billboard Hot 100",
            url: "https://www.billboard.com/music/chart-beat/taylor-swift-charts-20-midnights-tracks-billboard-hot-100-1235163740/"
          },
          {
            name: "Taylor Swift’s Eras Tour: Every Surprise Song She’s Played",
            url: "https://variety.com/2024/music/news/taylor-swift-eras-tour-surprise-songs-list-1235578714/"
          }
        ]
      },
    },
    {
      slug: 'high-infidelity',
      trackNumber: 17,
      trackTitle: 'High Infidelity',
      youtubeId: '-qee6dFKlw4', // oEmbed-verified official Taylor Swift channel
      release: 'Midnights (3am Edition)',
      releaseDate: '2022-10-21',
      writers: ['Taylor Swift', 'Aaron Dessner'],
      producers: ['Taylor Swift', 'Aaron Dessner'],
      note: 'The 3am track with the date stamp that sent the fandom to the archives — April 29 is in the lyric, and the timeline detectives never recovered.',
      summary:
        'A narrator inside a cold relationship keeps one foot out the door and eventually uses it — infidelity framed as symptom rather than sin, with the most clue-shaped lyric she has ever written planted in the chorus. It is one of only two core Aaron Dessner co-writes on Midnights (with “Would’ve, Could’ve, Should’ve”), but where his folklore/evermore work leaned acoustic, here he goes electronic and programmed — USA Today caught the “blipping keyboards” over the synths. As a 3am bonus cut it debuted and peaked at No. 33 on the Hot 100 (dated Nov. 5, 2022) in the all-top-10 week, reaching No. 31 on the Global 200 and No. 28 in Canada. It has been played live only twice: a solo acoustic surprise-song debut in Atlanta on April 29, 2023 — where she ad-libbed “Do you really wanna know where I was April 29th? Atlanta, Georgia” — and a piano mashup with “Fresh Out the Slammer” in Lisbon (May 24, 2024). Business Insider’s Callie Ahlgrim praised its “wit and sensitivity”; the title’s play on “high fidelity” (audio faithfulness versus romantic faithlessness) is a critics’/fan reading — Rolling Stone’s Rob Sheffield tied it to Elvis Costello’s 1980 “High Fidelity” — not a confirmed pun.',
      inspiration:
        'The April 29 reference launched extensively documented fan timeline analysis against her public chronology; Swift has confirmed nothing.',
      themes: ['emotional cold war', 'exit strategies', 'guilt and self-defense'],
      fanLore:
        'Fan reading (unconfirmed): the April 29 cross-referencing project — a signature piece of Swiftie forensics, kept here as labeled speculation, never a stated fact.',
      sourceUrl: 'https://en.wikipedia.org/wiki/High_Infidelity_(song)',
      sources: [
        wiki(
          'High Infidelity (song)',
          'High_Infidelity_(song)',
          'song article: Dessner production credits, charts, live history, reception',
        ),
        {
          source_url:
            'https://www.billboard.com/music/chart-beat/taylor-swift-charts-20-midnights-tracks-billboard-hot-100-1235163740/',
          source_title: "Taylor Swift Charts All 20 Songs From ‘Midnights’ on Billboard Hot 100",
          publisher: 'Billboard',
          source_type: 'reputable_press',
          accessed_at: ACCESSED_DEPTH,
          reliability_score: 4,
          notes: 'chart: “High Infidelity” debut/peak No. 33 among the 3am Edition tracks',
        },
        {
          source_url:
            'https://www.businessinsider.com/taylor-swift-midnights-bonus-tracks-3am-version-album-review-breakdown-2022-10',
          source_title: "We are pleased to inform you that Taylor Swift's 8 bonus tracks for 'Midnights' contain some of her best songwriting ever",
          publisher: 'Business Insider',
          source_type: 'reputable_press',
          accessed_at: ACCESSED_DEPTH,
          reliability_score: 4,
          notes: 'reception: Callie Ahlgrim on the song’s “wit and sensitivity”',
        },
        {
          source_url:
            'https://variety.com/2024/music/news/taylor-swift-eras-tour-surprise-songs-list-1235578714/',
          source_title: "Taylor Swift’s Eras Tour: Every Surprise Song She’s Played",
          publisher: 'Variety',
          source_type: 'reputable_press',
          accessed_at: ACCESSED_DEPTH,
          reliability_score: 4,
          notes: 'live history: the Atlanta (Apr 29 2023) debut and Lisbon (May 24 2024) mashup',
        },
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "High Infidelity is the 3am Edition track that turned a calendar date into a fandom event. The lyric mentions April 29, and fans named the day “High Infidelity Day.” Swift played the song for the first time on April 29, 2023 in Atlanta, strumming the guitar and ad-libbing a line about where she was on that date before singing the full track - a wink at the fandom's attention to the date, though no fetched source records her explaining what the date means.",
          "Beneath the sleuthing it is a Dessner-co-written song about the end of a relationship: Business Insider's Callie Ahlgrim heard it as walking a fine line between accusation and confession and set it beside “Renegade,” while her colleague Courteney Larocca set it beside “illicit affairs,” both as studies of ill-fated, half-hearted love. Rolling Stone's Rob Sheffield compared the song's audio-distortion metaphor for a bad relationship to Elvis Costello's “High Fidelity.” Critics were not uniformly won over - Vulture's Nate Jones ranked it low and judged the songwriting weaker than folklore and evermore.",
        ],
        meaning: {
          confirmed: [
            "Written and produced by Swift and Aaron Dessner, who played piano, synths, guitars and percussion, with James McAlister, Thomas Bartlett, Ben Lanz and James Krivchenia also credited (credits per Apple Music as summarized in the song's Wikipedia article). It is track 17 of the 3am Edition and runs 3:51; it debuted and peaked at No. 33 on the Hot 100 (Billboard's list of the 20 Midnights debuts), No. 31 on the Global 200 and No. 28 in Canada.",
            "Swift performed it live twice: on April 29, 2023 in Atlanta as an acoustic-guitar surprise song, and on May 24, 2024 in Lisbon as a piano mashup with “Fresh Out the Slammer” (Wikipedia; Variety's list of Eras Tour surprise songs shows the April 29 Atlanta and May 24 Lisbon slots).",
          ],
          supported: [
            "As summarized by Wikipedia, the lyric has a narrator who leaves a partner after feeling unloved and constantly judged, and asks whether he wants to know how she had already moved on with another man. Variety's Chris Willman called it an intriguing self-referential look at Swift's past relationships; Business Insider's Courteney Larocca likened it to “illicit affairs” as both detail the inevitable end of an ill-fated romance.",
            "The title is widely read as a play on “high fidelity” (audio faithfulness against romantic faithlessness); Sheffield tied the metaphor to Costello's 1980 song of the same name, but that is a critic's reading, not a statement from Swift.",
          ],
          fanTheories: [
            "Fans have treated April 29 as a clue and tried to match it against events in Swift's public timeline; Business Insider's Larocca teased that the date is significant without stating a conclusion, and Swift has confirmed nothing, so any identification of the song's subject remains speculation and is not recorded here.",
          ],
        },
        live: [
          {
            date: "April 29, 2023",
            event: "The Eras Tour, Atlanta",
            note: "Live debut, an acoustic-guitar surprise song on the date named in the lyric; Swift improvised a line about where she was on April 29 in Atlanta before the full song.",
          },
          {
            date: "May 24, 2024",
            event: "The Eras Tour, Lisbon",
            note: "Piano mashup with “Fresh Out the Slammer.”",
          },
        ],
        connections: [
          {
            relatedId: "song:wouldve-couldve-shouldve",
            label: "Would've, Could've, Should've",
            why: "Midnights' two Dessner-built reckonings with a relationship's damage — High Infidelity from inside the betrayal as it happens, Would've, Could've, Should've from decades after a wound that never healed."
          },
          {
            relatedId: "song:the-great-war",
            label: "The Great War",
            why: "The album's other Dessner portrait of a relationship at war — High Infidelity the cold, quiet exit, The Great War the bloody reconciliation that vows never to fight that way again."
          },
          {
            relatedId: "song:illicit-affairs",
            label: "illicit affairs",
            why: "Two affair songs tracing the same doomed arc — both sit inside an ill-fated affair and clock the exact, inevitable moment its loyalty gives way."
          }
        ],
        sources: [
          {
            name: "High Infidelity (song) — Wikipedia",
            url: "https://en.wikipedia.org/wiki/High_Infidelity_(song)"
          },
          {
            name: "Midnights (Taylor Swift album) — Wikipedia",
            url: "https://en.wikipedia.org/wiki/Midnights"
          },
          {
            name: "We are pleased to inform you that Taylor Swift's 8 bonus tracks for 'Midnights' contain some of her best songwriting ever",
            url: "https://www.businessinsider.com/taylor-swift-midnights-bonus-tracks-3am-version-album-review-breakdown-2022-10"
          },
          {
            name: "Taylor Swift Charts All 20 Songs From ‘Midnights’ on Billboard Hot 100",
            url: "https://www.billboard.com/music/chart-beat/taylor-swift-charts-20-midnights-tracks-billboard-hot-100-1235163740/"
          },
          {
            name: "Taylor Swift’s Eras Tour: Every Surprise Song She’s Played",
            url: "https://variety.com/2024/music/news/taylor-swift-eras-tour-surprise-songs-list-1235578714/"
          }
        ]
      },
    },
    {
      slug: 'glitch',
      trackNumber: 18,
      trackTitle: 'Glitch',
      youtubeId: 'Y2a73EvnZ4s', // oEmbed-verified official Taylor Swift channel
      release: 'Midnights (3am Edition)',
      releaseDate: '2022-10-21',
      writers: ['Taylor Swift', 'Jack Antonoff', 'Sounwave', 'Sam Dew'],
      producers: ['Taylor Swift', 'Jack Antonoff', 'Sounwave'],
      note: 'The friends-with-benefits system error — a casual arrangement that keeps outputting feelings.',
      summary:
        'The setup was supposed to be temporary and platonic-ish; five years of uptime later, the anomaly looks a lot like the whole program. Nerdy metaphors, R&B undertow.',
      inspiration: null,
      themes: ['accidental love', 'system malfunctions as fate', 'casual gone permanent'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Midnights',
      sources: [ALBUM],
    },
    {
      slug: 'wouldve-couldve-shouldve',
      trackNumber: 19,
      trackTitle: "Would've, Could've, Should've",
      youtubeId: 'B-MfwP_RmHY', // oEmbed-verified official Taylor Swift channel
      release: 'Midnights (3am Edition)',
      releaseDate: '2022-10-21',
      writers: ['Taylor Swift', 'Aaron Dessner'],
      producers: ['Taylor Swift', 'Aaron Dessner'],
      note: 'The 3am edition’s reckoning — an adult re-litigating what happened to her when she was young, in the fandom’s consensus pick for the deepest cut of the era.',
      summary:
        'Regret with religious imagery: a woman looking back at a relationship from her youth, and the ruins the memory still makes of her sleep at 32.',
      inspiration:
        'Taylor has never named a subject for the song.',
      themes: ['delayed reckoning', 'stolen innocence', 'ghosts that keep office hours'],
      fanLore:
        'Fan reading (unconfirmed): the song as a companion piece to Dear John, linked by theme and the lyric’s age references; Taylor has named no subject.',
      sourceUrl: "https://en.wikipedia.org/wiki/Would've%2C_Could've%2C_Should've",
      sources: [
        wiki(
          "Would've, Could've, Should've",
          "Would've%2C_Could've%2C_Should've",
          'song article: reception and readings',
        ),
        ALBUM,
      ],
    },
    {
      slug: 'dear-reader',
      trackNumber: 20,
      trackTitle: 'Dear Reader',
      youtubeId: 'X0Jti9F-oQA', // oEmbed-verified official Taylor Swift channel
      release: 'Midnights (3am Edition)',
      releaseDate: '2022-10-21',
      writers: ['Taylor Swift', 'Jack Antonoff'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      note: 'The 3am closer as an advice column from someone disqualified to write one — take her guidance, she says, and then absolutely do not.',
      summary:
        'Life-tips dispensed by a self-described bad example: burn the maps, dye the hair, move cities — followed by the confession that anyone taking direction from her is lost too.',
      inspiration: null,
      themes: ['unreliable narrator', 'advice as warning', 'isolation of the oracle'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Midnights',
      sources: [ALBUM],
    },
    {
      slug: 'hits-different',
      trackNumber: 21,
      trackTitle: 'Hits Different',
      youtubeId: '_f4yoKJL7IQ', // oEmbed-verified official Taylor Swift channel
      release: 'Midnights (Target exclusive / Til Dawn Edition)',
      releaseDate: '2022-10-21',
      writers: ['Taylor Swift', 'Jack Antonoff', 'Aaron Dessner'],
      producers: ['Taylor Swift', 'Jack Antonoff', 'Aaron Dessner'],
      note: 'The Target-exclusive bonus that escaped to streaming with the Til Dawn Edition — a spiraling, funny, devastated breakup carousel.',
      summary:
        'Every coping mechanism fails at once: crying at parties, arguing with strangers, seeing his face in traffic. The rare song with both Antonoff and Dessner fingerprints on one track.',
      inspiration: null,
      themes: ['spiraling', 'grief with jokes', 'coping badly in public'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Hits_Different',
      sources: [wiki('Hits Different', 'Hits_Different', 'song article: release history'), ALBUM],
    },
    {
      slug: 'youre-losing-me',
      trackNumber: 22,
      trackTitle: "You're Losing Me",
      youtubeId: 'pQq9eP5OFhw', // oEmbed-verified official Taylor Swift channel
      release: 'Midnights (The Til Dawn Edition) — From The Vault',
      releaseDate: '2023-05-26',
      writers: ['Taylor Swift', 'Jack Antonoff'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      isFromTheVault: true,
      note: 'A vault track first sold on a CD at the May 26, 2023 Eras Tour show in East Rutherford, then released to streaming on Nov. 29, 2023, when Taylor gave it to fans as a thank-you.',
      summary:
        'A slow-burning vault track about pleading to be heard as a connection frays, built on a sample of Taylor’s own heartbeat, per Rolling Stone.',
      inspiration: null,
      themes: ['dying relationships', 'being unchosen', 'the quiet end'],
      sourceUrl: "https://en.wikipedia.org/wiki/You're_Losing_Me",
      sources: [
        wiki("You're Losing Me", "You're_Losing_Me", 'song article: release timing and credits'),
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "'You're Losing Me' reached listeners through an unusual route: Billboard reported it first appeared on Midnights (The Late Night Edition), a CD available only to fans at her Eras Tour shows, starting with the May 26, 2023 concert at MetLife Stadium in East Rutherford, N.J., and was briefly sold as an album in her web store that night. It had never been sold as a standalone track until Nov. 29, 2023.",
          "Rolling Stone's writers put it on their list of the 100 best songs of 2023, calling it 'one of Swift's most devastating songs about a relationship on its last pulse.' That is the magazine's critical judgment.",
        ],
        meaning: {
          confirmed: [
            "On Nov. 29, 2023, after Spotify named her its Global Top Artist of the year, Swift wrote on X: 'a lot of you have been asking me to put \"You're Losing Me (From The Vault)\" on streaming... so here you go! You can finally listen EVERYWHERE now.' It was her thank-you to listeners.",
          ],
          supported: [
            "Rolling Stone's writers described the track as built 'over a sample of her heartbeat', and quoted a bridge line in which, they wrote, Swift confesses 'I wouldn't marry me either'. Swift has not explained the song in the sources cited here, and this page does not say who or what it is about.",
            "Billboard reported that it debuted at No. 46 on the Dec. 9, 2023 Hot 100 after only two days of tracking, with 8.7 million official U.S. streams and 19,000 downloads on Nov. 29-30 according to Luminate, and launched at No. 1 on Digital Song Sales, Swift's record-extending 28th leader there.",
          ],
        },
        voices: [
          {
            who: 'Taylor Swift',
            context: 'Post on X, November 29, 2023',
            note: "Thanked listeners after being named Spotify's Global Top Artist for 2023 and said fans' requests to stream the song were why she released it.",
          },
        ],
        sources: [
          {
            name: "Taylor Swift's 'You're Losing Me (From the Vault)' Debuts on Hot 100 - Billboard",
            url: 'https://www.billboard.com/music/chart-beat/taylor-swift-youre-losing-me-from-the-vault-debuts-hot-100-1235533932/',
          },
          {
            name: "Taylor Swift Finally Releases 'You're Losing Me' on Streaming Services - Variety",
            url: 'https://variety.com/2023/music/news/taylor-swift-youre-losing-me-release-from-the-vault-1235812502/',
          },
          {
            name: 'The 100 Best Songs of 2023 - Rolling Stone',
            url: 'https://www.rollingstone.com/music/music-lists/best-songs-of-2023-1234879541/taylor-swift-youre-losing-me-1234897454/',
          },
        ],
      },
    },
  ],
};

export default ERA;
