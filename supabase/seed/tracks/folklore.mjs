// Vault track guide — folklore era (folklore, 2020). Original prose only —
// never lyrics; unconfirmed readings are labeled. Provenance per
// docs/content/content-audit-2026-07-08.md §5 (URLs verified 2026-07-08).
// Era context: the surprise-released fiction album — first-person stories that
// are explicitly not all hers. William Bowery was confirmed as Joe Alwyn in
// the Long Pond Studio Sessions film. Grammy Album of the Year, 2021.
const ACCESSED = '2026-07-08';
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
  'Folklore (Taylor Swift album)',
  'Folklore_(Taylor_Swift_album)',
  'album article: release facts, credits, and cited interviews',
);

const BB_LONG_POND = {
  source_url: 'https://www.billboard.com/music/pop/folklore-the-long-pond-studio-sessions-taylor-swift-things-learned-taylor-swift-9490082/',
  source_title: "Taylor Swift's Folklore: The Long Pond Studio Sessions: What We Learned",
  publisher: 'Billboard',
  source_type: 'reputable_press',
  accessed_at: '2026-10-09',
  reliability_score: 4,
  notes: "Taylor's own words from the Long Pond Studio Sessions film, as quoted by Billboard",
};

const TRACKS = [
    {
      slug: 'the-1',
      trackNumber: 1,
      trackTitle: 'the 1',
      youtubeId: 'KsZ6tROaVOQ', // oEmbed-verified official Taylor Swift channel
      release: 'folklore',
      releaseDate: '2020-07-24',
      writers: ['Taylor Swift', 'Aaron Dessner'],
      producers: ['Aaron Dessner'],
      note: 'The breezy what-if opener — casual on the surface, gutted underneath, and the first sign the album would trade confession for character work.',
      summary:
        'Someone doing fine, honestly, catches herself doing the math on the one who got away: a shrug with a bruise under it.',
      inspiration: null,
      themes: ['the one that got away', 'wistful acceptance', 'parallel lives'],
      sourceUrl: 'https://en.wikipedia.org/wiki/The_1',
      sources: [wiki('The 1', 'The_1', 'song article: composition'), ALBUM],
      // Dossier researched 2026-07-25 (ledger #1482): every chart/cert/live
      // claim verified against the linked Wikipedia article this pass.
      dossier: {
        whyItMatters: [
          'The album’s opener sets folklore’s whole thesis in its first breath — a casual, mildly profane throwaway line where a confessional "track one" is expected. The gesture signals the pivot the record makes: away from first-person diary and toward composed, fictional character work.',
          'It was also a genuine hit for a song that was never a single. In folklore’s debut week "the 1" reached No. 4 on the Hot 100 while "cardigan" sat at No. 1 and "exile" at No. 6 — making Swift the first artist ever to hold three of the Hot 100’s top six spots simultaneously.',
        ],
        meaning: {
          confirmed: [
            'Written by Swift with Aaron Dessner and produced by Dessner, "the 1" was among the very last two songs composed for folklore, alongside "hoax." Dessner thought the album was finished when Swift sent him a voice memo of the lyrics days before release; he called it "one of the very last things we did." It was built at Long Pond (Hudson Valley) with vocals cut in Los Angeles, on a reverb-soaked piano, acoustic and electric guitars, Mellotron, OP-1, synth bass and programmed drums, with orchestration from Bryce Dessner.',
          ],
          supported: [
            'Never released as a single, it still peaked at No. 4 on the Hot 100 and charted internationally (Australia No. 4, Canada No. 7, UK No. 10, New Zealand and Ireland No. 7), and was later certified Platinum by the RIAA — chart reach that reads as the album’s across-the-board debut-week strength rather than a promoted push.',
            'Critics read it as understated devastation: the New Statesman’s Anna Leszkiewicz found it "wistful but refreshingly lacking in regret," and Business Insider’s Callie Ahlgrim called it among Swift’s "most relatable and stirring." The Atlantic’s Spencer Kornhaber dissented, hearing its "solemnity" as "forced."',
          ],
          fanTheories: [
            'folklore is framed around invented stories, but Swift confirmed the fictional love triangle only for "cardigan"/"betty"/"august." She has never tied "the 1" to her own life or explicitly called it a character piece, so the autobiographical-vs-fiction question is unresolved on the record — read it as deliberately ambiguous rather than confirmed either way.',
          ],
        },
        connections: [
          {
            relatedId: 'song:hoax',
            label: 'hoax',
            why: 'Its twin: Dessner has said "the 1" and "hoax" were the last two songs made for folklore, added days before release when he thought the record was done.',
          },
          {
            relatedId: 'song:cardigan',
            label: 'cardigan',
            why: 'The lead single that hit No. 1 the same week "the 1" hit No. 4 — two-thirds of the top-six trio that made Swift the first artist to hold three of the Hot 100’s top six at once.',
          },
          {
            relatedId: 'song:exile',
            label: 'exile',
            why: 'The No. 6 debut that completed that same top-six trio in folklore’s first week.',
          },
        ],
        live: [
          {
            date: '2020-11-25',
            event: 'folklore: the long pond studio sessions',
            note: 'Performed live-in-studio for the Disney+ film that walked through the whole album.',
          },
          {
            date: '2023-03-31',
            event: 'The Eras Tour',
            note: 'Entered the folklore set on March 31, 2023 (Arlington), replacing "invisible string," and stayed through the May 9, 2024 Paris show.',
          },
        ],
        voices: [
          {
            who: 'Anna Leszkiewicz',
            context: 'New Statesman',
            note: 'Heard it as "wistful but refreshingly lacking in regret."',
          },
          {
            who: 'Spencer Kornhaber',
            context: 'The Atlantic',
            note: 'The lone dissent — found its "solemnity" "forced."',
          },
        ],
        sources: [
          { name: 'The 1 — Wikipedia', url: 'https://en.wikipedia.org/wiki/The_1' },
          { name: 'Folklore (Taylor Swift album) — Wikipedia', url: 'https://en.wikipedia.org/wiki/Folklore_(Taylor_Swift_album)' },
        ],
      },
    },
    {
      slug: 'cardigan',
      trackNumber: 2,
      trackTitle: 'cardigan',
      youtubeId: 'K-a8s8OLBSE', // oEmbed-verified official Taylor Swift channel
      release: 'folklore',
      releaseDate: '2020-07-24',
      writers: ['Taylor Swift', 'Aaron Dessner'],
      producers: ['Aaron Dessner'],
      singleReleaseDate: '2020-07-24',
      note: 'The lead single and Betty’s side of the confirmed-fictional teenage love triangle — it debuted at Hot 100 No. 1 the same week the album topped the chart.',
      summary:
        'Betty, years later, remembers being young and discarded and chosen again — the title image is a worn garment someone discarded and another person picked up.',
      inspiration:
        'Confirmed by Swift: one of three songs (with betty and august) telling an invented love triangle from three perspectives.',
      themes: ['teenage love triangle', 'being chosen late', 'memory'],
      easterEggs:
        'Real cardigans were the merch drop; the triangle’s character names came from friends’ daughters.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Cardigan_(song)',
      sources: [
        wiki(
          'Cardigan (song)',
          'Cardigan_(song)',
          'song article: triangle concept and chart history',
        ),
        ALBUM,
        BB_LONG_POND,
      ],
      dossier: {
        whyItMatters: [
          'cardigan is the lead single that recontextualized Swift’s whole career. Released with a self-directed video at folklore’s surprise midnight drop on July 24, 2020, it debuted at No. 1 on the Billboard Hot 100 (chart dated August 8, 2020) the same week folklore entered the Billboard 200 at No. 1 — making Swift the first artist ever to debut atop both charts simultaneously, a feat "willow" would repeat four months later. All sixteen standard-edition folklore tracks charted on the Hot 100 that week.',
          'It is also the anchor of the album’s central fiction. cardigan is the adult Betty looking back on a teenage love triangle Swift invented and told across three songs — cardigan (Betty’s memory), "august" (the other girl’s summer), and "betty" (James’s apology). Its self-directed video (cinematography by Rodrigo Prieto) sends Swift through a portal in a mossy piano into a forest and a storm-tossed sea, following a golden thread of light that the "willow" video then picks up exactly where this one ends — literalizing the folklore–evermore sister-album bond.',
        ],
        meaning: {
          confirmed: [
            'Written by Taylor Swift and Aaron Dessner and produced by Dessner, cut remotely during the 2020 lockdown for folklore, the surprise album that traded confession for character-driven fiction.',
            'Swift confirmed that cardigan, "betty" and "august" form one invented love triangle told from three perspectives, with cardigan as Betty’s adult vantage; she has said the character names (James, Betty, Inez) were borrowed from the children of friends.',
            'Swift self-directed the video (premiered July 24, 2020; cinematography by Rodrigo Prieto), which the "willow" video later continues on the same piano and golden thread.',
          ],
          supported: [
            'Critics read cardigan as Swift’s most indie turn to date — a muted piano-and-atmosphere lead single built with the National’s Aaron Dessner rather than a radio-first pop play — and treated the choice of it as the album’s opening statement of intent.',
            'The title metaphor (a worn garment someone discarded and another person picked up) was a frequent point of praise as a compressed image for being discarded and chosen again.',
          ],
        },
        connections: [
          {
            relatedId: 'song:willow',
            label: 'willow',
            why: 'evermore’s lead single and cardigan’s twin: the willow video opens on the same piano cardigan’s ended on and follows the same golden thread, and both debuted at No. 1 on the Hot 100 and Billboard 200 at once — the clearest link between the sister albums.',
          },
          {
            relatedId: 'song:august',
            label: 'august',
            why: 'the same teenage love triangle from the other side — cardigan is Betty remembering, "august" is the girl who lived for a single summer she never quite owned.',
          },
          {
            relatedId: 'song:betty',
            label: 'betty',
            why: 'the triangle’s third voice: James’s public apology to Betty, the plea cardigan answers from years down the line.',
          },
        ],
        live: [
          {
            date: '2021-03-14',
            event: '63rd Annual Grammy Awards',
            note: 'Performed in the cottagecore forest medley with "august" and "willow" — the first televised airing of the folklore/evermore material, the night folklore won Album of the Year.',
          },
          {
            event: 'The Eras Tour — folklore act',
            note: 'Anchors the folklore section, staged around the moss-covered cabin that stands in for the album’s woodland world.',
          },
        ],
        voices: [
          {
            who: 'Taylor Swift',
            context: 'on the folklore love triangle',
            note: 'Publicly framed cardigan, "betty" and "august" as one story told from three viewpoints — the clearest key she has given to the album’s fiction, with cardigan as the grown Betty’s recollection.',
          },
        ],
        sources: [
          { name: 'cardigan (song) — Wikipedia', url: 'https://en.wikipedia.org/wiki/Cardigan_(song)' },
          { name: 'Billboard: Taylor Swift’s “Cardigan” Debuts Atop Hot 100', url: 'https://www.billboard.com/pro/taylor-swift-cardigan-folklore-debut-number-one/' },
          { name: 'Billboard: 16 songs from folklore hit the Hot 100', url: 'https://www.billboard.com/pro/taylor-swift-charts-16-songs-from-folklore-on-hot-100/' },
          { name: 'Billboard: Taylor Swift’s 2021 Grammys medley', url: 'https://www.billboard.com/music/awards/taylor-swift-performs-2021-grammy-awards-medley-9540356/' },
        ],
      },
    },
    {
      slug: 'the-last-great-american-dynasty',
      trackNumber: 3,
      trackTitle: 'the last great american dynasty',
      youtubeId: '2s5xdY6MCeI', // oEmbed-verified official Taylor Swift channel
      release: 'folklore',
      releaseDate: '2020-07-24',
      writers: ['Taylor Swift', 'Aaron Dessner'],
      producers: ['Aaron Dessner'],
      note: 'The Rebekah Harkness biography — the real socialite who owned Taylor’s Rhode Island mansion decades before her, until the last verse hands the story to Taylor herself.',
      summary:
        'A gossiped-about widow scandalizes a New England town for fifty years; then the narrator buys the house and inherits the reputation. History as a hand-me-down.',
      inspiration:
        'About Rebekah Harkness, whose Rhode Island house Swift bought — Swift learned the story when she bought the property.',
      themes: ['women labeled mad', 'inherited notoriety', 'history rhyming'],
      sourceUrl: 'https://en.wikipedia.org/wiki/The_Last_Great_American_Dynasty',
      sources: [
        wiki(
          'The Last Great American Dynasty',
          'The_Last_Great_American_Dynasty',
          'song article: Harkness history',
        ),
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "The story-song that proved folklore could be funny, ornate and personal at once. Per its Wikipedia entry every track on the album debuted on the Hot 100 in the same week, and this one entered at No. 13, the fourth-highest of the album's debuts. It also made year-end best-of lists at American Songwriter, Billboard, Pitchfork and Uproxx.",
          "Its power is the structure. Swift told Entertainment Weekly she wanted to use a standard country narrative device: the first verse you sing about someone else, the second about someone even closer, and in the third, 'Surprise! It was me.' That is what happens when the narrator turns out to be the new owner of the house the heiress once lived in."
        ],
        meaning: {
          confirmed: [
            "Track 3 of folklore (July 24, 2020), written by Swift and Aaron Dessner, who produced it.",
            "It is about Rebekah Harkness, a divorcee who married the Standard Oil heir William Harkness and whose Rhode Island home, Holiday House, Swift bought.",
            "Swift told Entertainment Weekly she learned of Harkness from the real estate agent walking her through the property: 'as soon as I found out about her, I wanted to know everything I could. So I started reading,' and then saw parallels in 'being the lady that lives in that house on the hill that everybody gets to gossip about.'",
            "Entertainment Weekly's feature on the song's true story reports that Harkness married William Harkness in 1947, that he died of a heart attack in 1954, and that Taylor fudged one detail: the neighbor's pet she dyed green was, per The New York Times, actually a cat.",
            "In People, Swift said she is 'really proud' of the line about a marvelous time ruining everything 'because it's about what happens when women step out of their cages and run.'"
          ],
          supported: [
            "Swift told People that 'it can be a real pearl-clutching moment for society when a woman owns her desires and wildness,' and that she loved the idea of a woman too joyful in her freedom to care about the talk. Entertainment Weekly's Alex Suskind quotes her saying of Harkness, 'I don't think we often hear about women who did whatever the hell they wanted.'",
            "The Wikipedia article notes that critics tied the closing refrain to Swift's own press: Watch Hill residents' wariness of attention, her Fourth of July parties, and the 'Taylor Swift tax' nickname for Rhode Island's proposed second-home levy.",
            "Pitchfork's Julian Mapes hailed it as 'the all-timer, the instant classic' that celebrates society-defying women, and the Wikipedia article calls it thematically feminist and a prequel to 'mad woman'."
          ]
        },
        live: [
          {
            date: "2020",
            event: "folklore: the long pond studio sessions",
            note: "She performed the song in the concert documentary, in which she plays every track from folklore and discusses the creative process."
          },
          {
            date: "2023-2024",
            event: "The Eras Tour",
            note: "She performed the song on the tour between March 2023 and March 2024, per Wikipedia."
          }
        ],
        connections: [
          {
            relatedId: "song:mad-woman",
            label: "mad woman",
            why: "The Wikipedia article calls this thematically feminist and a prequel to 'mad woman': the town's judgment of Harkness here becomes the narrator's own anger there."
          },
          {
            relatedId: "song:starlight",
            label: "Starlight",
            why: "Rolling Stone's Rob Sheffield matched the two: both lean on the same old-fashioned adjective and both are inspired by people who lived decades before Swift was born."
          },
          {
            relatedId: "song:love-story",
            label: "Love Story",
            why: "Insider's Callie Ahlgrim compared the final chorus's return to the present to the bridge of 'Love Story', where Romeo proposes."
          }
        ],
        voices: [
          {
            who: "Taylor Swift",
            context: "Entertainment Weekly, 2020",
            note: "On discovering Rebekah Harkness: 'As soon as I found out about her, I wanted to know everything I could.'"
          },
          {
            who: "Taylor Swift",
            context: "People, 2021",
            note: "She described the pleasure of a woman who 'decided there were marvelous times to be had, and that was more important' than the criticism."
          }
        ],
        sources: [
          {
            name: "Taylor Swift broke all her rules with 'Folklore' - and gave herself a much-needed escape - Entertainment Weekly (archived)",
            url: "https://web.archive.org/web/20211222041930/https://ew.com/music/taylor-swift-entertainers-of-the-year-2020/"
          },
          {
            name: "The wild true story behind Taylor Swift's 'The Last Great American Dynasty' - Entertainment Weekly",
            url: "https://ew.com/music/taylor-swift-rebekah-harkness-last-great-american-dynasty-explained/"
          },
          {
            name: "Taylor Swift Shares 'Folklore' Lyric She's 'Really Proud' Of - PEOPLE",
            url: "https://people.com/music/taylor-swift-folklore-lyric-really-proud-grammys/"
          },
          {
            name: "The Last Great American Dynasty - Wikipedia",
            url: "https://en.wikipedia.org/wiki/The_Last_Great_American_Dynasty"
          },
          {
            name: "The Last Great American Dynasty by Taylor Swift - Songfacts",
            url: "https://www.songfacts.com/facts/taylor-swift/the-last-great-american-dynasty"
          }
        ]
      },
    },
    {
      slug: 'exile',
      trackNumber: 4,
      trackTitle: 'exile',
      youtubeId: 'osdoLjUNFnA', // oEmbed-verified official Taylor Swift channel
      release: 'folklore',
      releaseDate: '2020-07-24',
      writers: ['Taylor Swift', 'William Bowery', 'Justin Vernon'],
      producers: ['Aaron Dessner'],
      isSingle: true,
      note: 'The Bon Iver duet born from Joe Alwyn playing piano around the house — two exes arguing in parallel, never actually hearing each other.',
      summary:
        'A breakup staged as two monologues: he says nothing told him it was ending, she says everything did — the album’s masterclass in talking past someone you loved.',
      inspiration:
        'Alwyn co-wrote it as William Bowery, an identity Taylor confirmed in the Long Pond film (per Billboard); Vernon recorded his half remotely mid-pandemic.',
      themes: ['miscommunication', 'exile from a shared world', 'two truths'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Exile_(song)',
      sources: [
        wiki('Exile (song)', 'Exile_(song)', 'song article: Bowery confirmation and duet history'),
        ALBUM,
        BB_LONG_POND,
      ],
      dossier: {
        whyItMatters: [
          "\"Exile\" is the fourth track on folklore (2020) and marks Taylor Swift's first studio collaboration with Justin Vernon of Bon Iver, a pairing that became one of the most talked-about elements of the album's surprise release. Co-written by Swift, Joe Alwyn (again credited as William Bowery), and Vernon, and produced by Aaron Dessner and Alwyn, the song reimagines a breakup as an unspoken, overlapping argument between two people who are both remembering the same relationship completely differently.",
          "The song matters to Swift's artistic trajectory because it paired her pop songwriting instincts with Bon Iver's indie-folk and gospel-inflected sound, expanding the sonic and emotional palette of folklore beyond anything in her back catalog. It became commercially significant in its own right — reaching the top ten of the Billboard Hot 100 and giving Bon Iver the highest-charting single of the band's career — while also being singled out by critics as one of the most structurally inventive duets of Swift's discography, built around call-and-response verses that let two characters talk past each other rather than to each other."
        ],
        meaning: {
          confirmed: [
            "Taylor Swift has said the song originated from an imagined scenario of an exiled man wandering the bluffs of a foreign land, wondering how everything went wrong — an image she described as arising from her imagination during pandemic isolation while working on folklore.",
            "William Bowery, credited as a co-writer, was later confirmed to be a pseudonym for Joe Alwyn, who wrote the song's piano melody and Bon Iver's first verse.",
            "Swift first wrote a demo version singing both the male and female parts herself, then sent it to producer Aaron Dessner, who built out the arrangement; Swift and Dessner considered several vocalists before Swift chose Justin Vernon, whose vocal was then recorded after Dessner forwarded the track to him and Vernon added and recorded his own lyrics."
          ],
          supported: [
            "Critics have widely interpreted the song as a portrait of two former partners who never fully articulate their grievances to each other, structured as a musical and lyrical call-and-response in which Swift's and Vernon's parts run in counterpoint rather than in dialogue, reflecting the couple's failure to actually communicate during the relationship.",
            "Reviewers including Jon Caramanica of The New York Times and PopMatters' Michael Sumsion described the narrative as one partner (voiced by Vernon) still hung up on the breakup while watching his ex-partner (voiced by Swift) appear to have moved on with someone else at a social gathering, with the song building to a climactic, overlapping vocal confrontation before ending unresolved.",
            "Multiple critics, including Bobby Olivier of Spin, compared 'Exile' to Swift's earlier duet 'Safe & Sound' (2011) and to other slow-building ballads in her catalog, framing it as a more mature, cinematic evolution of that collaborative balladry."
          ]
        },
        connections: [
          {
            relatedId: "song:the-last-time",
            label: "The Last Time",
            why: "This 2013 duet with Gary Lightbody of Snow Patrol was also noted by reviewers as a stylistic forerunner to Exile, sharing its structure of two voices airing a relationship's unresolved end."
          },
          {
            relatedId: "song:cardigan",
            label: "Cardigan",
            why: "As folklore's lead single and opening track, Cardigan sits in the same fictionalized love-triangle narrative widely associated with the album's 'Teenage Love Triangle,' which fan and critical readings connect to Exile's story of a fractured relationship."
          },
          {
            relatedId: "song:betty",
            label: "Betty",
            why: "Released as the same era's storytelling counterpart, Betty is often discussed alongside Exile as part of folklore's interconnected narrative songs about young love, jealousy, and reconciliation."
          },
          {
            relatedId: "song:my-tears-ricochet",
            label: "my tears ricochet",
            why: "Both folklore tracks dramatize the aftermath of a relationship ending badly, pairing Exile's stalemate of two unheard perspectives with my tears ricochet's more vengeful, funeral-like reckoning."
          }
        ],
        sources: [
          { name: "Exile (song) — Wikipedia", url: "https://en.wikipedia.org/wiki/Exile_(song)" },
          { name: "Folklore (Taylor Swift album) — Wikipedia", url: "https://en.wikipedia.org/wiki/Folklore_(Taylor_Swift_album)" },
          { name: "Taylor Swift and Bon Iver Find Perfect Harmony on 'exile' — Vulture", url: "https://www.vulture.com/2020/07/taylor-swift-exile-bon-iver-song-review.html" },
          { name: "Taylor Swift Scores Top 10 at a Seventh Different Radio Format With 'Exile' — Billboard", url: "https://www.billboard.com/articles/business/chart-beat/9475190/taylor-swift-exile-top-10-adult-alternative-songs-bon-iver/" }
        ]
      },
    },
    {
      slug: 'my-tears-ricochet',
      trackNumber: 5,
      trackTitle: 'my tears ricochet',
      youtubeId: 'OWbDJFtHl3w', // oEmbed-verified official Taylor Swift channel
      release: 'folklore',
      releaseDate: '2020-07-24',
      writers: ['Taylor Swift'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      note: 'Track 5, solo-written, and the first song composed for the album — a funeral where the man who wrecked her shows up to grieve what he sold.',
      summary:
        'Narrated from inside a casket: a tormentor mourns the very person he cast out. Swift described it as being about an embittered betrayer attending the funeral he caused — fans read the masters sale directly onto it.',
      inspiration:
        'Confirmed as the album’s first-written song, described by Swift in the Long Pond film in stolen-legacy terms. In a December 2020 Entertainment Weekly interview she confirmed the 2019 sale of her masters shaped it (alongside “mad woman”) — so the masters mapping is Swift-stated, not merely fan reading.',
      themes: ['betrayal by a former ally', 'stolen legacy', 'grief as haunting'],
      fanLore:
        'The line-by-line mapping onto the people involved in the masters dispute stays fan close-reading, but Taylor has confirmed the masters dispute as the song’s emotional source, and this guide doesn’t name anyone.',
      sourceUrl: 'https://en.wikipedia.org/wiki/My_Tears_Ricochet',
      sources: [
        wiki(
          'My Tears Ricochet',
          'My_Tears_Ricochet',
          'song article: production, charts, reception, certifications',
        ),
        ALBUM,
        {
          source_url: 'https://www.nme.com/news/music/taylor-swift-says-her-dispute-with-scooter-braun-felt-like-a-divorce-2834880',
          source_title: 'Taylor Swift says her dispute with Scooter Braun felt like a divorce',
          publisher: 'NME',
          source_type: 'reputable_press',
          accessed_at: '2026-07-24',
          reliability_score: 4,
        },
      ],
      dossier: {
        whyItMatters: [
          'folklore’s track five and the first song written for the entire album — a funeral ballad narrated from inside the casket, where the man who wrecked the narrator turns up to grieve what he sold. It is routinely cited among Swift’s finest deep cuts.',
        ],
        meaning: {
          confirmed: [
            'Swift produced it with Jack Antonoff; it was recorded at Kitty Committee (Los Angeles) and Long Pond (Hudson Valley) and was the first song composed for folklore. Its swelling, gospel-like finale is built on choir-inflected layered backing vocals, Antonoff among the voices.',
            'In a December 2020 Entertainment Weekly interview Swift confirmed the 2019 sale of her masters was the emotional source for this song and “mad woman.”',
          ],
          supported: [
            'It debuted at No. 16 on the Billboard Hot 100 (its peak) and reached No. 3 on Hot Rock & Alternative Songs; despite never being a single it was certified Platinum in the UK and 3× Platinum in Australia, and later featured in the trailer and soundtrack of the film It Ends with Us (2024).',
          ],
          fanTheories: [
            'The line-by-line mapping onto the people involved in the masters dispute is fan close-reading; Taylor confirmed the masters dispute as the source but has not footnoted individual lyrics, and this guide doesn’t name anyone.',
          ],
        },
        connections: [
          {
            relatedId: 'moment:vault-folklore-my-tears-ricochet-the-first-song-written-for-the-album-alone',
            label: 'my tears ricochet, the first song written for the album',
            why: 'The moment page documents this track’s origin as folklore’s first-written song and its confirmed masters-dispute inspiration.',
          },
          {
            relatedId: 'moment:vault-folklore-her-masters-get-sold-again-this-time-to-shamrock-capital-for',
            label: 'Her masters sold to Shamrock',
            why: 'The business event Swift named as the song’s source — the second sale of her first six albums, the “stolen legacy” the funeral conceit grieves.',
          },
          {
            relatedId: 'moment:vault-ttpd-all-of-the-music-ive-ever-made-now-belongs-to-me',
            label: 'She buys her masters back',
            why: 'The 2025 resolution of the standoff the song was born from — the catalog it mourns finally returned to her.',
          },
          {
            relatedId: 'song:mad-woman',
            label: 'mad woman',
            why: 'folklore’s other masters-dispute song — Swift named the two together in the same EW interview; mad woman answers this song’s grief with rage.',
          },
        ],
        live: [
          {
            date: '2023-03-17',
            event: 'The Eras Tour',
            note: 'A fixed part of the folklore segment across the 2023–24 tour (originally its fifth song; from May 9, 2024 the sixth song of the combined folklore + evermore section), and included in the Eras Tour concert film.',
          },
        ],
        voices: [
          {
            who: 'Ann Powers',
            context: 'NPR',
            note: 'Called it “more sophisticated” while staying “classic Taylor Swift.”',
          },
          {
            who: 'NME',
            note: '“A megawatt pop song is encased in layered vocals and twinkling music-box instrumentals.”',
          },
        ],
        sources: [
          { name: 'My Tears Ricochet — Wikipedia', url: 'https://en.wikipedia.org/wiki/My_Tears_Ricochet' },
          {
            name: 'Taylor Swift says her dispute with Scooter Braun felt like a divorce — NME',
            url: 'https://www.nme.com/news/music/taylor-swift-says-her-dispute-with-scooter-braun-felt-like-a-divorce-2834880',
          },
        ],
      },
    },
    {
      slug: 'mirrorball',
      trackNumber: 6,
      trackTitle: 'mirrorball',
      youtubeId: 'KaM1bCuG4xo', // oEmbed-verified official Taylor Swift channel
      release: 'folklore',
      releaseDate: '2020-07-24',
      writers: ['Taylor Swift', 'Jack Antonoff'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      note: 'The disco-ball confession written days after the tour cancellations — a performer wondering who she is when no one needs the show.',
      summary:
        'She is a mirrorball: assembled from reflective fragments, spinning hardest when the crowd might leave. Written, per the Long Pond film, right after the pandemic pulled her stages away.',
      inspiration:
        'Taylor said in the Long Pond sessions she wrote it right after her shows were canceled, directly about performing identity with nowhere to perform.',
      themes: ['performing the self', 'people-pleasing', 'fragility'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Mirrorball_(song)',
      sources: [
        wiki('Mirrorball (song)', 'Mirrorball_(song)', 'song article: lockdown writing context'),
        ALBUM,
        BB_LONG_POND,
      ],
      dossier: {
        whyItMatters: [
          "\"Mirrorball\" is one of the clearest windows folklore offers into Taylor Swift's own headspace on an album otherwise built from invented characters and third-person narratives. She wrote it after her planned Lover Fest tour was scrapped by the COVID-19 pandemic, and the song became her way of processing what it means to perform for an audience that can no longer physically gather around her — imagining herself as the disco ball hanging alone over an empty dance floor, still trying to shine.",
          "The track has grown into one of the most critically vaunted songs of Swift's catalog, repeatedly ranked among her five best by critics and by Swift herself, and it captures a recurring anxiety in her later work: the exhausting, self-erasing effort required to keep being loved by strangers."
        ],
        meaning: {
          confirmed: [
            "Swift has said the song is 'a metaphor for celebrity, but it's also a metaphor for so many people who feel like they have to be different versions of themselves for different people.'",
            "Swift described visualizing 'a lonely disco ball, twinkly lights, neon signs, people drinking beer by the bar, a couple of stragglers on the dance floor' as the scene that inspired the lyrics, and explained mirrorballs are 'broken a million times' and that's 'what makes them so shiny.'",
            "Swift has said being a public figure means 'you are a mirror' onto which people project their own feelings about themselves."
          ],
          supported: [
            "Critics widely read the track as being about the toll of fame on female musicians and the pressure to keep reinventing oneself to stay relevant.",
            "The disco-ball-that-shines-because-it's-shattered imagery has been read as a metaphor for how scrutiny paradoxically fuels a celebrity's appeal.",
            "Critics note the song is unusually autobiographical for folklore, reflecting Swift's pandemic-era isolation from touring and fans."
          ]
        },
        connections: [
          {
            relatedId: "song:snow-on-the-beach",
            label: "Snow on the Beach",
            why: "Rolling Stone's Brittany Spanos compared the two songs' dreamy, reverb-heavy dream pop production, both built with Jack Antonoff."
          },
          {
            relatedId: "song:the-1",
            label: "the 1",
            why: "Both open folklore's meditation on identity and performance amid pandemic-era isolation."
          },
          {
            relatedId: "song:this-is-me-trying",
            label: "this is me trying",
            why: "Both grapple with the exhausting effort of trying to be enough for other people."
          },
          {
            relatedId: "song:the-archer",
            label: "The Archer",
            why: "Both center Swift's anxious self-scrutiny about public image and perception vs. reality."
          }
        ],
        sources: [
          { name: "Mirrorball (song) — Wikipedia", url: "https://en.wikipedia.org/wiki/Mirrorball_(song)" },
          { name: "Mirrorball by Taylor Swift — Songfacts", url: "https://www.songfacts.com/facts/taylor-swift/mirrorball" },
          { name: "Behind the Introspective Meaning of 'Mirrorball' by Taylor Swift — American Songwriter", url: "https://americansongwriter.com/behind-the-introspective-meaning-of-mirrorball-by-taylor-swift/" }
        ]
      },
    },
    {
      slug: 'seven',
      trackNumber: 7,
      trackTitle: 'seven',
      youtubeId: 'pEY-GPsru_E', // oEmbed-verified official Taylor Swift channel
      release: 'folklore',
      releaseDate: '2020-07-24',
      writers: ['Taylor Swift', 'Aaron Dessner'],
      producers: ['Aaron Dessner'],
      note: 'Track seven, about being seven — a childhood friendship in Pennsylvania remembered the way an old tune is handed on.',
      summary:
        'Two little girls, one of them living in a frightening house, plotting pirate escapes to India: childhood loyalty recalled before the narrator understood what she was seeing. Love as an heirloom you keep passing on.',
      inspiration:
        'Swift placed it in her own Pennsylvania childhood geography; the friend and her troubled home are drawn with deliberate, unresolved ambiguity.',
      themes: ['childhood memory', 'innocent witness to trouble', 'love that outlasts childhood'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Seven_(Taylor_Swift_song)',
      sources: [
        wiki(
          'Seven (Taylor Swift song)',
          'Seven_(Taylor_Swift_song)',
          'song article: composition and reception',
        ),
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "By Aaron Dessner's account, the second song of the folklore sessions, after 'cardigan' and before 'peace'. He told Rolling Stone those three set a road map for the album, and that 'seven' is a nostalgic, wistful folk song whose wistfulness he felt in the music before Swift ever sang to it, which is what she gravitated toward.",
          "Dessner told Vulture the song looks back at childhood, recounting and memorializing memories, and singled out one line as among the most important on the record: 'And just like a folk song, our love will be passed on.' In his words, 'That's what this album is doing.'"
        ],
        meaning: {
          supported: [
            "Dessner, who wrote the music and produced the track, called it 'a beautiful folk song' about childhood feelings and memories (Vulture, July 2020). That is a collaborator's account of the song, not a statement of its subject by Swift.",
            "Dessner told Rolling Stone the early songs showed Swift's range: 'cardigan' an experimental ballad, this a nostalgic folk song, and 'peace' just three harmonized basslines and a pulse."
          ]
        },
        live: [
          {
            date: "June 17, 2023",
            event: "The Eras Tour, Pittsburgh",
            note: "Deadline's list of Eras Tour surprise songs records Swift performing 'Seven' with Aaron Dessner on this night, paired with 'The Story of Us'."
          }
        ],
        connections: [
          {
            relatedId: "song:cardigan",
            label: "cardigan",
            why: "Dessner told Rolling Stone that 'cardigan' came first, and that it, 'seven' and 'peace' set a road map for the album."
          },
          {
            relatedId: "song:peace",
            label: "peace",
            why: "Dessner told Rolling Stone she wrote 'cardigan', then 'seven', then 'peace'."
          },
          {
            relatedId: "song:august",
            label: "august",
            why: "Dessner told Vulture that 'august' feels like a fast-forward to the present after the childhood memories of this song."
          }
        ],
        voices: [
          {
            who: "Aaron Dessner",
            context: "Speaking to Vulture, July 2020",
            note: "He said the album, like this song, is memorializing love, childhood and memories, and called that a folkloric way of processing."
          }
        ],
        sources: [
          {
            name: "How Aaron Dessner and Taylor Swift Stripped Down Her Sound on 'Folklore' - Rolling Stone",
            url: "https://www.rollingstone.com/music/music-features/aaron-dessner-taylor-swift-interview-folklore-1033870/"
          },
          {
            name: "The Story Behind Every Song on Taylor Swift's folklore - Vulture",
            url: "https://www.vulture.com/2020/07/taylor-swift-folklore-aaron-dessner-breaks-down-every-song.html"
          },
          {
            name: "All The Surprise Songs Taylor Swift Played On Her Eras Tour - Deadline",
            url: "https://deadline.com/feature/taylor-swift-surprise-songs-eras-tour-1235928594/"
          }
        ]
      },
    },
    {
      slug: 'august',
      trackNumber: 8,
      trackTitle: 'august',
      youtubeId: 'nn_0zPAfyo8', // oEmbed-verified official Taylor Swift channel
      release: 'folklore',
      releaseDate: '2020-07-24',
      writers: ['Taylor Swift', 'Jack Antonoff'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      note: 'The third corner of the love triangle — the girl with no name in the other two songs gets the most sympathetic song of the three.',
      summary:
        'The summer fling from the other woman’s side: she knew she had no claim on him, and wanted him anyway. Swift has defended Augustine on the record — not a villain, just a girl who hoped.',
      inspiration:
        'Confirmed as the triangle’s third perspective; in the Long Pond film Swift named the character Augustine and argued for her sympathetically.',
      themes: ['the other girl', 'summer as a whole lifetime', 'hope against fact'],
      easterEggs:
        'The song’s image of the month draining away became an annual fan ritual every August 1st — a documented yearly meme-moment.',
      sourceUrl: 'https://en.wikipedia.org/wiki/August_(song)',
      sources: [wiki('August (song)', 'August_(song)', 'song article: triangle role'), ALBUM, BB_LONG_POND],
      dossier: {
        whyItMatters: [
          "The third side of folklore's teenage love triangle, alongside 'cardigan' and 'betty'. In the Long Pond Studio Sessions film, as Billboard reported, Swift said she had been thinking of the girl in 'august' as either Augusta or Augustine, and that she did not see her as the Inez named in 'betty', which many fans had assumed.",
          "Jack Antonoff, who worked on the song with Swift, described their process in the film: the song, then a bridge, then a better bridge, then a perfect bridge, then something after the bridge. He said he loved hearing that patchwork come together."
        ],
        meaning: {
          confirmed: [
            "Swift said, in the film, that she had been calling the girl from 'august' either Augusta or Augustine in her head (Billboard, November 2020).",
            "She also said folklore was the first album where she let go of the need to be 100% autobiographical, which she had felt she needed to do before (Billboard, same report).",
            "Her July 2021 anniversary post, quoted by Billboard, named Augustine among the characters she thanked fans for helping to create stories around."
          ],
          supported: [
            "Aaron Dessner told Vulture in July 2020 that 'august' is maybe the closest thing to a pop song on the album, loud, with a shimmering summer haze, and that after the seven-year-old on the swing in 'seven' it feels like fast-forwarding to now."
          ]
        },
        connections: [
          {
            relatedId: "song:cardigan",
            label: "cardigan",
            why: "Swift said in the film that 'cardigan' is Betty's perspective from 20 to 30 years later, and that in her head Betty and James end up together (Billboard)."
          },
          {
            relatedId: "song:betty",
            label: "betty",
            why: "Billboard noted that 'betty' names Inez, whom fans assumed was the girl in 'august'; Swift's own view, quoted above, is different."
          },
          {
            relatedId: "song:seven",
            label: "seven",
            why: "Dessner told Vulture 'august' feels like a fast-forward to the present after the childhood images of 'seven'."
          }
        ],
        voices: [
          {
            who: "Taylor Swift",
            context: "In the Long Pond Studio Sessions film, as reported by Billboard in November 2020",
            note: "She described the girl in 'august' as Augusta or Augustine in her own head, not Inez."
          },
          {
            who: "Jack Antonoff",
            context: "In the same film, as reported by Billboard",
            note: "He described writing with Swift as a stream of ever-better bridges, and said he loved hearing the patchwork come together on this song."
          }
        ],
        sources: [
          {
            name: "11 Things We Learned From Taylor Swift's 'Folklore: The Long Pond Studio Sessions' - Billboard",
            url: "https://www.billboard.com/music/pop/folklore-the-long-pond-studio-sessions-taylor-swift-things-learned-taylor-swift-9490082/"
          },
          {
            name: "Taylor Swift Releases 'The Lakes (Original Version)' on 'Folklore' One-Year Anniversary: Listen Now - Billboard",
            url: "https://www.billboard.com/music/pop/taylor-swift-the-lakes-original-version-folklore-one-year-anniversary-9605979/"
          },
          {
            name: "The Story Behind Every Song on Taylor Swift's folklore - Vulture",
            url: "https://www.vulture.com/2020/07/taylor-swift-folklore-aaron-dessner-breaks-down-every-song.html"
          }
        ]
      },
    },
    {
      slug: 'this-is-me-trying',
      trackNumber: 9,
      trackTitle: 'this is me trying',
      youtubeId: '9bdLTPNrlEg', // oEmbed-verified official Taylor Swift channel
      release: 'folklore',
      releaseDate: '2020-07-24',
      writers: ['Taylor Swift', 'Jack Antonoff'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      note: 'Three verses, three fictional narrators barely holding on, all of them showing up anyway.',
      summary:
        'Effort as the whole achievement: pulling up to a driveway you almost drove past, a small win with no one clapping. The bar is on the floor and clearing it is heroic.',
      inspiration:
        'Swift described the multiple-narrator design in the Long Pond film — deliberately voicing people whose trying is invisible from outside.',
      themes: ['invisible effort', 'second chances', 'compassion'],
      sourceUrl: 'https://en.wikipedia.org/wiki/This_Is_Me_Trying',
      sources: [
        wiki('This Is Me Trying', 'This_Is_Me_Trying', 'song article: narrator design'),
        ALBUM,
      ],
    },
    {
      slug: 'illicit-affairs',
      trackNumber: 10,
      trackTitle: 'illicit affairs',
      youtubeId: 'MLV2SJKWk4M', // oEmbed-verified official Taylor Swift channel
      release: 'folklore',
      releaseDate: '2020-07-24',
      writers: ['Taylor Swift', 'Jack Antonoff'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      note: 'An affair anatomized in second person — the thrill that keeps shrinking, the private language, the ruin. The bridge is a fan-canonized scream.',
      summary:
        'Instructions for sneaking around, curdling into an indictment: an affair builds a secret world exactly one person wide, then bills you for it again and again.',
      inspiration: null,
      themes: ['infidelity', 'secret worlds', 'self-erasure'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Illicit_Affairs',
      sources: [wiki('Illicit Affairs', 'Illicit_Affairs', 'song article: composition'), ALBUM],
      dossier: {
        whyItMatters: [
          'folklore’s track ten and one of its most beloved deep cuts: an affair narrated in the second person, curdling from a private high into an indictment. Its bridge — “for you I would ruin myself / a million little times” — is a fan-canonized scream, and on the Eras Tour it became a fixed part of the folklore set rather than a rotating surprise song.',
        ],
        meaning: {
          confirmed: [
            'Swift wrote and produced it with Jack Antonoff (Joe Alwyn, as William Bowery, was later credited as a co-producer by the Recording Academy after folklore won Album of the Year); at roughly 3:10 it is the shortest track on the album — an acoustic-guitar-driven folk/indie-rock song recorded at Kitty Committee Studio in Los Angeles, vocals engineered by Laura Sisk.',
            'It reached No. 44 on the Billboard Hot 100 in folklore’s debut week and later charted in Australia (No. 23), Canada (No. 33) and Singapore (No. 16); it is certified 2× Platinum in Australia, Platinum in Brazil and New Zealand, and Gold in the UK.',
          ],
          supported: [
            'Critics singled it out as a writing showcase: Chris Willman (Variety) placed it among his top Swift songs and called it “a whole movie’s worth of insight about cheating,” Jody Rosen (Los Angeles Times) judged its infidelity lyric more sophisticated than her earlier takes on the theme, and Angie Martoccio (Rolling Stone) likened it to Phoebe Bridgers’ “Savior Complex.”',
            'It is widely read as the adult counterpart to folklore’s teenage love-triangle songs — the affair told from inside the secret, where “august” aches from outside it — though Swift has framed folklore as interlinked characters without footnoting which songs share a story, so the pairing stays an invited reading rather than a confirmed one.',
          ],
        },
        connections: [
          {
            relatedId: 'song:august',
            label: 'august',
            why: 'folklore’s other affair song — “august” longs from outside the secret while “illicit affairs” anatomizes it from within; the two are routinely paired as the album’s adult-infidelity companions.',
          },
        ],
        live: [
          {
            date: '2020-11-25',
            event: 'folklore: the long pond studio sessions (Disney+)',
            note: 'Performed in the album’s full track run for the Disney+ film; Rob Sheffield (Rolling Stone) called the Long Pond rendition the “definitive version.”',
          },
          {
            event: 'The Eras Tour (2023–24)',
            note: 'A fixed part of the folklore set, not a rotating surprise song; Taylor delivered a rock-tinged version of the bridge that reviewers called “vocally astounding.”',
          },
        ],
        voices: [
          {
            who: 'Chris Willman',
            context: 'Variety',
            note: '“A whole movie’s worth of insight about cheating” — ranking it among her best-written songs.',
          },
          {
            who: 'Jill Mapes',
            context: 'Pitchfork',
            note: 'Grouped it among the album’s most tender love stories.',
          },
        ],
        sources: [
          { name: 'Illicit Affairs — Wikipedia', url: 'https://en.wikipedia.org/wiki/Illicit_Affairs' },
          { name: 'Folklore (Taylor Swift album) — Wikipedia', url: 'https://en.wikipedia.org/wiki/Folklore_(Taylor_Swift_album)' },
        ],
      },
    },
    {
      slug: 'invisible-string',
      trackNumber: 11,
      trackTitle: 'invisible string',
      youtubeId: 'OuFnpmGwg5k', // oEmbed-verified official Taylor Swift channel
      release: 'folklore',
      releaseDate: '2020-07-24',
      writers: ['Taylor Swift', 'Aaron Dessner'],
      producers: ['Aaron Dessner'],
      note: 'The fate song — every wrong turn retroactively revealed as a route, borrowing the East Asian red-thread myth in gold.',
      summary:
        'A relationship audit that finds providence everywhere: teenage jobs, cruel exes, chance timing — all of it now reads as one string pulling two people together. Even old wounds get thanked.',
      inspiration:
        'Built openly on the invisible-thread-of-fate folk motif, recolored gold and threaded with literary references (Jane Eyre, Hemingway’s The Sun Also Rises). Fans and outlets map the biographical details — the “teal was the color of your shirt” line, “sixteen at the yogurt shop,” the park — onto Swift’s own history; neither Swift nor Dessner has confirmed those readings, so they stay inference the song openly invites.',
      themes: ['fate', 'retrospective meaning', 'gratitude for the detours'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Invisible_String',
      sources: [
        wiki('Invisible String', 'Invisible_String', 'song article: motif, production, charts, reception'),
        ALBUM,
        {
          source_url: 'https://www.thefader.com/2020/07/24/taylor-swift-folklore-album-review-2020-national-essay',
          source_title: 'Taylor Swift frees herself from tabloid drama on folklore',
          publisher: 'The FADER',
          source_type: 'reputable_press',
          accessed_at: '2026-07-24',
          reliability_score: 4,
        },
      ],
      dossier: {
        whyItMatters: [
          'One of folklore’s most beloved deep cuts and the album’s clearest statement of its thesis — that a life’s worth of wrong turns can read, in hindsight, as a single route. Jon Caramanica of The New York Times singled it out as “the only truly hopeful-sounding song” on an album otherwise steeped in loss.',
        ],
        meaning: {
          confirmed: [
            'Aaron Dessner co-wrote and produced it; the aged, fingerpicked guitar figure comes from a “rubber bridge” guitar — a rubber strip laid over the bridge that, in Dessner’s words, “deadens the strings so that it sounds old.” His brother Bryce Dessner arranged the strings.',
            'As an album cut, never released as a single, it debuted at No. 37 on the Billboard Hot 100 (chart dated Aug. 8, 2020) and was later certified Platinum in Australia and Gold in the UK.',
          ],
          supported: [
            'The title recolors the East-Asian red-thread-of-fate folk motif in gold — the same gold Swift uses elsewhere for arrived, settled love.',
          ],
          fanTheories: [
            'The biographical mapping (the shirt-color line, the teenage job, the park) onto Swift’s own documented history is fan and press reading the lyric invites; it has never been confirmed by Swift or Dessner.',
          ],
        },
        connections: [
          {
            relatedId: 'song:daylight',
            label: 'Daylight',
            why: 'invisible string paints arrived love as “one single thread of gold”; Lover’s closer “Daylight” reaches the same resolution in the same color (“it’s golden, like daylight”) — the shared gold-as-safe-love motif.',
          },
          {
            relatedId: 'song:dorothea',
            label: 'dorothea',
            why: 'Both are folklore-family songs rooted in hometown memory — invisible string threads teenage Nashville into a love story, while dorothea looks back at the small town someone left behind.',
          },
        ],
        live: [
          {
            date: '2023-03-17',
            event: 'The Eras Tour — Glendale (opening night)',
            note: 'Opened the folklore set for the tour’s first four shows before “The 1” took the slot from the Arlington stop (Mar. 31, 2023) onward; briefly revived for Nashville’s second night as a hometown nod.',
          },
          {
            date: '2024-07-17',
            event: 'The Eras Tour — Gelsenkirchen',
            note: 'Returned as a surprise-song mashup with “Superstar” (Fearless).',
          },
        ],
        voices: [
          {
            who: 'Jason Lipshutz',
            context: 'Billboard',
            note: 'Ranked it the best song on folklore, praising its “sumptuous intricacies.”',
          },
          {
            who: 'NPR',
            context: '100 Best Songs of 2020',
            note: 'Placed “invisible string” at No. 22 on its year-end list.',
          },
        ],
        sources: [
          { name: 'Invisible String — Wikipedia', url: 'https://en.wikipedia.org/wiki/Invisible_String' },
          {
            name: 'Taylor Swift frees herself from tabloid drama on folklore — The FADER',
            url: 'https://www.thefader.com/2020/07/24/taylor-swift-folklore-album-review-2020-national-essay',
          },
        ],
      },
    },
    {
      slug: 'mad-woman',
      trackNumber: 12,
      trackTitle: 'mad woman',
      youtubeId: '6DP4q_1EgQQ', // oEmbed-verified official Taylor Swift channel
      release: 'folklore',
      releaseDate: '2020-07-24',
      writers: ['Taylor Swift', 'Aaron Dessner'],
      producers: ['Aaron Dessner'],
      note: 'The angriest song on the quietest album — how calling a woman crazy is the surest way to drive her exactly there.',
      summary:
        'A woman gaslit into the role of witch decides to play it with teeth: anger begets anger, and her scorn was community property before she ever swung. Fans read the masters dispute here too.',
      inspiration:
        'Swift discussed the song’s thesis — the no-win trap of female anger — in the Long Pond film; the industry-feud mapping is fan reading (unconfirmed in specifics).',
      themes: ['female rage', 'gaslighting', 'witch narratives'],
      fanLore:
        'Fan reading (unconfirmed): the neighborhood-bully verses aimed at the masters-sale principals.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Mad_Woman',
      sources: [wiki('Mad Woman (song)', 'Mad_Woman', 'song article: themes'), ALBUM],
      dossier: {
        whyItMatters: [
          "Swift has tied this song directly to anger. Vogue quotes her from the Long Pond Studio Sessions film telling Aaron Dessner that when she first heard his piano part, with its ominous strings underneath, she knew it was a song about female rage.",
          "Dessner wrote the music. He told Rolling Stone it came shortly after the 'peace' sketch and felt close in sound to 'cardigan' and 'seven', and told Vulture it might be the most scathing song on folklore, adding that this was his own interpretation."
        ],
        meaning: {
          confirmed: [
            "In the Long Pond Studio Sessions film, as quoted by Billboard, Swift told Dessner the most rage-provoking element of being a woman is the gaslighting, and that when a woman responds to bad behavior, 'that response is treated like the offense itself.'",
            "In the same conversation she said she had recently dealt with 'somebody who is very guilty of this in my life.' The words Billboard and Vogue reproduce do not name that person.",
            "Introducing the song at the Eras Tour's Tampa show on April 15, 2023, she said, as Billboard quotes her, that she and Dessner wrote it and 'it allowed me to get a lot off my chest.'"
          ],
          supported: [
            "Dessner told Vulture the song has a cathartic darkness, with themes of witch-hunting, gaslighting and bullying, and called it the record's 'goth song.' He framed this as his own interpretation."
          ],
          fanTheories: [
            "Vogue reported that many fans read the story of a woman treated as delusional for wanting what is rightfully hers as being about Swift's fight over her master recordings, and wrote that she 'appears to implicitly confirm' this in the documentary. The words quoted from her describe an unnamed person, so this guide treats the masters reading as a fan reading and names no one."
          ]
        },
        live: [
          {
            date: "April 15, 2023",
            event: "The Eras Tour, Tampa",
            note: "Played as a surprise song on piano with Aaron Dessner, who also joined her the night before for 'The Great War'. Billboard quotes Swift asking the crowd, 'who doesn't love a mad woman?'"
          }
        ],
        connections: [
          {
            relatedId: "song:the-great-war",
            label: "The Great War",
            why: "Rolling Stone reported that Swift brought Dessner out for this song's live debut the night before the Tampa performance of 'mad woman'."
          },
          {
            relatedId: "song:peace",
            label: "peace",
            why: "Dessner told Rolling Stone he wrote 'mad woman' shortly after the 'peace' sketch."
          }
        ],
        voices: [
          {
            who: "Taylor Swift",
            context: "In the Long Pond Studio Sessions film, as quoted by Vogue and Billboard, November 2020",
            note: "She tied the song to female rage and to gaslighting, describing a recent experience with an unnamed person."
          },
          {
            who: "Aaron Dessner",
            context: "Speaking to Vulture, July 2020",
            note: "He called it possibly the most scathing song on folklore, and added that this was just his own interpretation."
          }
        ],
        sources: [
          {
            name: "11 Things We Learned From Taylor Swift's 'Folklore: The Long Pond Studio Sessions' - Billboard",
            url: "https://www.billboard.com/music/pop/folklore-the-long-pond-studio-sessions-taylor-swift-things-learned-taylor-swift-9490082/"
          },
          {
            name: "5 Things We Learned Watching Taylor Swift’s Surprise New “Folklore” Documentary - Vogue",
            url: "https://www.vogue.com/article/taylor-swift-folklore-documentary-5-things-we-learned"
          },
          {
            name: "The Story Behind Every Song on Taylor Swift's folklore - Vulture",
            url: "https://www.vulture.com/2020/07/taylor-swift-folklore-aaron-dessner-breaks-down-every-song.html"
          },
          {
            name: "How Aaron Dessner and Taylor Swift Stripped Down Her Sound on 'Folklore' - Rolling Stone",
            url: "https://www.rollingstone.com/music/music-features/aaron-dessner-taylor-swift-interview-folklore-1033870/"
          },
          {
            name: "All the Surprise Songs Taylor Swift Performed on The Eras Tour - Billboard",
            url: "https://www.billboard.com/lists/taylor-swift-eras-tour-surprise-songs/"
          },
          {
            name: "Taylor Swift Brings Out Aaron Dessner for 'The Great War' and 'Mad Woman' at Tampa Bay Shows - Rolling Stone",
            url: "https://www.rollingstone.com/music/music-news/taylor-swift-aaron-dessner-live-debut-the-great-war-tampa-bay-1234715619/"
          }
        ]
      },
    },
    {
      slug: 'epiphany',
      trackNumber: 13,
      trackTitle: 'epiphany',
      youtubeId: 'DUnDkI7l9LQ', // oEmbed-verified official Taylor Swift channel
      release: 'folklore',
      releaseDate: '2020-07-24',
      writers: ['Taylor Swift', 'Aaron Dessner'],
      producers: ['Aaron Dessner'],
      note: 'Her grandfather’s war and 2020’s frontline medical workers in one hymn — a few minutes of trauma, a lifetime of not talking about it.',
      summary:
        'Verse one lands at Guadalcanal with Dean Swift; verse two follows frontline medical workers through the pandemic. Both generations find there are experiences no one can put into words, only carry into sleep.',
      inspiration:
        'Taylor describes it as drawing parallels between her grandfather’s WWII service and what pandemic frontline workers were going through.',
      themes: ['generational trauma', 'war and pandemic', 'the unspeakable'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Epiphany_(Taylor_Swift_song)',
      sources: [
        wiki(
          'Epiphany (Taylor Swift song)',
          'Epiphany_(Taylor_Swift_song)',
          'song article: grandfather tribute',
        ),
        ALBUM,
        BB_LONG_POND,
      ],
      dossier: {
        whyItMatters: [
          "The most explicitly historical song on folklore, and the clearest case of Swift writing from outside her own diary. Vogue reported that, in the Disney+ documentary folklore: the long pond studio sessions, she confirmed the song is written from the perspective of her grandfather, Dean Swift, who fought in World War II at the Battle of Guadalcanal, and that she was also thinking of people working in hospitals today.",
          "Aaron Dessner told Vulture the song began with Swift's idea of a widescreen, drone-based piece: he built the drone from many instruments played, slowed down and reversed, then played piano over it. In his words it is partly a soldier's story and partly a modern medical worker's, about things you can only bear witness to."
        ],
        meaning: {
          confirmed: [
            "In conversation with Dessner in the documentary (as quoted by Vogue), Swift said she had done a lot of research into her grandfather's war, that he never talked about it with his sons or his wife, and that she tried to imagine what would make a person unable to speak about something.",
            "She tied that to the present: she said people on a break between hospital shifts are living through trauma they will probably never want to talk about, and called the song 'an opportunity to maybe tell those stories.'",
            "Dessner told Rolling Stone that he and Swift wrote and conceived the song together, and that he was 'clicking for her' as she composed to the sounds he was building."
          ],
          supported: [
            "Dessner told Vulture the song is partly the story of Swift's grandfather and partly that of a nurse in modern times, and that to him its underlying mission is that some things you see are hard to talk about and you can only bear witness to them. That is his reading, offered as 'to me', not Swift's own statement.",
            "On sound, Dessner told Rolling Stone the early reference point felt like 'some weird Kate Bush-meets-Peter Gabriel thing', and told Vulture his brother did the orchestration."
          ]
        },
        connections: [
          {
            relatedId: "song:betty",
            label: "betty",
            why: "In one Rolling Stone answer Dessner named the reference points for both songs: early Bob Dylan for 'betty', and a Kate Bush-meets-Peter Gabriel feel for this one."
          },
          {
            relatedId: "song:the-last-great-american-dynasty",
            label: "the last great american dynasty",
            why: "Vogue's write-up of the documentary treats the two as folklore's research-driven history songs: Swift said she had wanted to write about the history of her own house for years and only found the opening line while making folklore."
          }
        ],
        voices: [
          {
            who: "Taylor Swift",
            context: "In conversation with Aaron Dessner in the Disney+ documentary, as quoted by Vogue",
            note: "She described imagining what would make someone never able to speak about what happened to them, and linked her grandfather's silence to what hospital workers carry today."
          },
          {
            who: "Aaron Dessner",
            context: "Speaking to Vulture in July 2020",
            note: "He said there is also something soothing and comforting about the song, with an Icelandic, almost classical feel."
          }
        ],
        sources: [
          {
            name: "5 Things We Learned Watching Taylor Swift's Surprise New Folklore Documentary - Vogue",
            url: "https://www.vogue.com/article/taylor-swift-folklore-documentary-5-things-we-learned"
          },
          {
            name: "The Story Behind Every Song on Taylor Swift's folklore - Vulture",
            url: "https://www.vulture.com/2020/07/taylor-swift-folklore-aaron-dessner-breaks-down-every-song.html"
          },
          {
            name: "How Aaron Dessner and Taylor Swift Stripped Down Her Sound on 'Folklore' - Rolling Stone",
            url: "https://www.rollingstone.com/music/music-features/aaron-dessner-taylor-swift-interview-folklore-1033870/"
          }
        ]
      },
    },
    {
      slug: 'betty',
      trackNumber: 14,
      trackTitle: 'betty',
      youtubeId: '6TAPqXkZW_I', // oEmbed-verified official Taylor Swift channel
      release: 'folklore',
      releaseDate: '2020-07-24',
      writers: ['Taylor Swift', 'William Bowery'],
      producers: ['Taylor Swift', 'Aaron Dessner', 'Jack Antonoff'],
      isSingle: true,
      note: 'James’s apology — the harmonica-flavored boy-POV corner of the triangle, co-written by Joe Alwyn under the Bowery pseudonym.',
      summary:
        'A seventeen-year-old shows up at her party to grovel: he did the damage in august, heard about it through the grapevine, and bets everything on a doorstep apology. Whether Betty takes him back stays unwritten.',
      inspiration:
        'The triangle from James’s perspective, with character names borrowed from friends’ daughters.',
      themes: ['apology', 'teenage recklessness', 'asking forgiveness'],
      easterEggs:
        'Its country-radio single push and its 2020 ACM Awards performance were the era’s single wink back at her first genre.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Betty_(Taylor_Swift_song)',
      sources: [
        wiki(
          'Betty (Taylor Swift song)',
          'Betty_(Taylor_Swift_song)',
          'song article: Bowery credit and names',
        ),
        ALBUM,
      ],
      // Dossier researched 2026-07-25 (ledger #1473): chart, single, awards-show
      // and live claims verified against the linked Wikipedia article this pass.
      dossier: {
        whyItMatters: [
          'It is the boy’s corner of folklore’s only confirmed love triangle — James apologizing to Betty for the summer fling that "august" narrates — and the one time Swift builds an entire song around a first-person narrator who is neither her nor sympathetic by default.',
          'It doubled as the era’s single nod back to her origins: serviced to US country radio and given a country-awards-show debut, it was Swift’s first country-format single push since the 1989 pivot away from the genre.',
        ],
        meaning: {
          confirmed: [
            'Written by Swift with Joe Alwyn under the William Bowery pseudonym, "betty" is the only folklore track produced by both Aaron Dessner and Jack Antonoff (with Swift). Swift has said she heard Alwyn singing the "fully formed chorus" from another room during quarantine and asked to finish it with him. Built on guitars, pedal steel and harmonica, it turns on a key change after the bridge.',
            'Taylor confirmed the narrator names — James, Inez and Betty — were borrowed from the children of friends, and stated in the song’s framing that James is seventeen. Because the lyric never assigns James a gender, some listeners first read it through a queer lens; the seventeen-year-old-boy narrator is the on-record reading.',
          ],
          supported: [
            'It reached No. 42 on the Hot 100 and No. 6 on Hot Country Songs (Swift’s 22nd top-ten there), was released to US country radio on August 17, 2020, and was certified Gold in both Canada and the UK.',
            'Critics singled it out: Rolling Stone’s Rob Sheffield ranked it among folklore’s three best and likened its harmonica solo to Springsteen’s "Thunder Road"; The Atlantic’s Spencer Kornhaber praised its "suspenseful" storytelling; Paste named it one of 2020’s best country songs for the empathy of writing from a "regretful" teenage boy’s view.',
          ],
          fanTheories: [
            'The lyric references a cardigan, tying James’s account directly to Betty’s own in "cardigan"; the exact reconciliation ending — whether Betty takes him back on the porch — is left deliberately open in the text.',
          ],
        },
        connections: [
          {
            relatedId: 'song:cardigan',
            label: 'cardigan',
            why: 'Betty’s side of the same triangle — the cardigan James invokes here is the title image of her song; the two are the boy’s and the girl’s accounts of one summer.',
          },
          {
            relatedId: 'song:august',
            label: 'august',
            why: 'The third corner: the unnamed other girl’s POV of the affair James is apologizing for, the summer "betty" keeps referring back to.',
          },
        ],
        live: [
          {
            date: '2020-09-16',
            event: '55th Academy of Country Music Awards',
            note: 'Live debut at the Grand Ole Opry House — Taylor’s first country-show performance in seven years, on acoustic guitar with harmonica; the live version released two days later.',
          },
          {
            date: '2023',
            event: 'The Eras Tour',
            note: 'Part of the folklore set across 2023–24 (the second verse dropped in the 2024 leg).',
          },
        ],
        voices: [
          {
            who: 'Rob Sheffield',
            context: 'Rolling Stone',
            note: 'Ranked it among folklore’s three best; heard Springsteen’s "Thunder Road" in the harmonica.',
          },
          {
            who: 'Paste',
            note: 'Named it one of 2020’s best country songs for its empathy toward a "regretful" teenage narrator.',
          },
        ],
        sources: [
          { name: 'Betty (Taylor Swift song) — Wikipedia', url: 'https://en.wikipedia.org/wiki/Betty_(Taylor_Swift_song)' },
          { name: 'Folklore (Taylor Swift album) — Wikipedia', url: 'https://en.wikipedia.org/wiki/Folklore_(Taylor_Swift_album)' },
        ],
      },
    },
    {
      slug: 'peace',
      trackNumber: 15,
      trackTitle: 'peace',
      youtubeId: 'HpxX4ZE4KWE', // oEmbed-verified official Taylor Swift channel
      release: 'folklore',
      releaseDate: '2020-07-24',
      writers: ['Taylor Swift', 'Aaron Dessner'],
      producers: ['Aaron Dessner'],
      note: 'The most nakedly personal song on the fiction album — she can offer devotion, loyalty, and fire, but never a normal life.',
      summary:
        'A pre-nup of the soul: the fame, the scrutiny, the siege conditions are permanent, so the one thing she cannot promise a partner is peace.',
      inspiration:
        'Widely read as among folklore\'s most autobiographical songs — the trade-offs of loving someone whose life is public property.',
      themes: ['what fame costs a partner', 'devotion with caveats', 'honesty'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Peace_(Taylor_Swift_song)',
      sources: [
        wiki(
          'Peace (Taylor Swift song)',
          'Peace_(Taylor_Swift_song)',
          'song article: autobiographical confirmation',
        ),
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "Aaron Dessner wrote the music over a pulse that Justin Vernon had sent him. Dessner told Rolling Stone the track is 'just three harmonized bass lines and a pulse', and that when Swift wrote the song to it he thought 'anything can happen here.'",
          "Dessner told Vulture the same origin: Vernon made a folder with a pulse in it, Dessner wrote basslines to that pulse, and Swift heard the sketch and wrote the song."
        ],
        meaning: {
          supported: [
            "Dessner told Vulture he hears 'peace' and 'hoax' together as a recognition that 'you take on the burden of your partners, your loved ones, and their ups and downs.' That is his own reading, given as a collaborator.",
            "He compared the song to Joni Mitchell, calling it a powerful and emotional love song with an impressionistic, almost jazz-like bridge."
          ]
        },
        live: [
          {
            date: "February 24, 2024",
            event: "The Eras Tour, Sydney",
            note: "Deadline's and Variety's lists of Eras Tour surprise songs give a mash-up of 'New Year's Day' and 'peace' as one of the two surprise slots for this night."
          }
        ],
        connections: [
          {
            relatedId: "song:hoax",
            label: "hoax",
            why: "Dessner told Vulture he hears this song and 'peace' as expressing the same recognition about carrying a partner's ups and downs."
          },
          {
            relatedId: "song:exile",
            label: "exile",
            why: "Dessner told Rolling Stone that Vernon had heard nothing else from the album before it was announced except 'exile', even though the pulse under 'peace' was his."
          },
          {
            relatedId: "song:mad-woman",
            label: "mad woman",
            why: "Dessner told Rolling Stone he wrote 'mad woman' shortly after the 'peace' sketch."
          }
        ],
        voices: [
          {
            who: "Aaron Dessner",
            context: "Speaking to Rolling Stone, 2020",
            note: "He said the song showed him the incredible versatility Swift had, and that the pulse was Vernon's, sent with the request to 'do something with this.'"
          },
          {
            who: "Aaron Dessner",
            context: "Speaking to Vulture, July 2020",
            note: "He said the song reminded him of Joni Mitchell and that his harmonized basslines come partly from being inspired by how Vernon plays."
          }
        ],
        sources: [
          {
            name: "The Story Behind Every Song on Taylor Swift's folklore - Vulture",
            url: "https://www.vulture.com/2020/07/taylor-swift-folklore-aaron-dessner-breaks-down-every-song.html"
          },
          {
            name: "How Aaron Dessner and Taylor Swift Stripped Down Her Sound on 'Folklore' - Rolling Stone",
            url: "https://www.rollingstone.com/music/music-features/aaron-dessner-taylor-swift-interview-folklore-1033870/"
          },
          {
            name: "All The Surprise Songs Taylor Swift Played On Her Eras Tour - Deadline",
            url: "https://deadline.com/feature/taylor-swift-surprise-songs-eras-tour-1235928594/"
          },
          {
            name: "Taylor Swift's Eras Tour: Every Surprise Song She's Played - Variety",
            url: "https://variety.com/2024/music/news/taylor-swift-eras-tour-surprise-songs-list-1235578714/"
          }
        ]
      },
    },
    {
      slug: 'hoax',
      trackNumber: 16,
      trackTitle: 'hoax',
      youtubeId: 'ryLGxpjwAhM', // oEmbed-verified official Taylor Swift channel
      release: 'folklore',
      releaseDate: '2020-07-24',
      writers: ['Taylor Swift', 'Aaron Dessner'],
      producers: ['Aaron Dessner'],
      note: 'The standard edition’s bleak piano ending — choosing a love that hurts over every painless alternative.',
      summary:
        'Faithful to a faithless thing: betrayal, public wounds, and a barefoot walk back anyway. Swift has said it blends multiple griefs — romantic and otherwise — into one address.',
      inspiration:
        'Swift noted in the Long Pond film that its betrayals braid together more than one real subject rather than a single person.',
      themes: ['devotion to what wounds', 'composite grief', 'bleak fidelity'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Hoax_(song)',
      sources: [wiki('Hoax (song)', 'Hoax_(song)', 'song article: composite-subject note'), ALBUM],
    },
    {
      slug: 'the-lakes',
      trackNumber: 17,
      trackTitle: 'the lakes',
      youtubeId: 'tOHcAc3r2kw', // oEmbed-verified official Taylor Swift channel
      release: 'folklore (deluxe editions)',
      releaseDate: '2020-08-18',
      writers: ['Taylor Swift', 'Jack Antonoff'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      note: 'The bonus-track coda in the English Lake District — retiring from the discourse to the landscape the Lake Poets made famous, plus one essential companion.',
      summary:
        'An escape fantasy with a Wordsworth pun in it: leave the hunters and clowns to their internet, take the muse, grow roses somewhere with no wifi. The album’s whole ethos in miniature.',
      inspiration:
        'Written about the Lake District and its Romantic-poet history — Taylor says a trip there crystallized the idea of escaping to a cottage and leaving her life behind.',
      themes: ['escape from public life', 'romantic poets', 'chosen solitude'],
      sourceUrl: 'https://en.wikipedia.org/wiki/The_Lakes_(song)',
      sources: [
        wiki('The Lakes (song)', 'The_Lakes_(song)', 'song article: Lake District inspiration'),
        ALBUM,
        BB_LONG_POND,
      ],
      dossier: {
        whyItMatters: [
          "The bonus track on folklore's deluxe edition, and a song about wanting to step out of public life. In the Long Pond Studio Sessions film, as Billboard reported it, Swift said a trip to England's Lake District crystallized the idea: 19th-century poets such as William Wordsworth and John Keats spent a lot of time there and were made fun of as eccentrics, and when she visited she thought she could see herself doing the same, in a cottage with wisteria growing up the side.",
          "Jack Antonoff co-wrote and co-produced it with Swift. He told Billboard it first existed as a 'big orchestral version' until Swift said to 'make it small'; he took everything out and, alone in the studio, thought it was perfect. On the album's first anniversary, July 24, 2021, Swift released the original orchestral version as a thank-you to fans."
        ],
        meaning: {
          confirmed: [
            "In the Long Pond Studio Sessions film, per Billboard's November 2020 write-up, Swift tied the song to a Lake District visit and the Romantic poets who retreated there, and said she could picture living that way herself.",
            "Announcing the original version on July 24, 2021, Swift wrote that it was a thank-you for all fans had done to make the album what it was, and wished a happy anniversary to 'Rebekah, Betty, Inez, James, Augustine' and the stories fans created around them (as quoted by Billboard)."
          ],
          supported: [
            "Antonoff told Billboard the song began as a large orchestral arrangement that Swift asked him to shrink; the finished version is the stripped one.",
            "Aaron Dessner told Vulture in July 2020 that it is 'a Jack song' and described it as being lost in a beautiful garden, with a kind of Greek, tragic poetry to it. That is a collaborator's impression, not a statement of meaning by Swift."
          ]
        },
        live: [
          {
            date: "June 2, 2023",
            event: "The Eras Tour, Chicago",
            note: "Deadline's list of Eras Tour surprise songs gives 'I Wish You Would' and 'The Lakes' as the pair for this night."
          }
        ],
        connections: [
          {
            relatedId: "song:august",
            label: "august",
            why: "Swift's July 2021 anniversary post, as quoted by Billboard, named Augustine alongside Rebekah, Betty, Inez and James as characters of the album."
          }
        ],
        voices: [
          {
            who: "Taylor Swift",
            context: "In the Long Pond Studio Sessions film, as reported by Billboard in November 2020",
            note: "She said that poets like Wordsworth and Keats lived in the Lake District and were heckled for it, and that on visiting she could imagine doing the same."
          },
          {
            who: "Jack Antonoff",
            context: "In Billboard's digital cover story, as quoted in July 2021",
            note: "He said the orchestral version of the song was stripped back at Swift's request and that the small version struck him as perfect."
          }
        ],
        sources: [
          {
            name: "11 Things We Learned From Taylor Swift's 'Folklore: The Long Pond Studio Sessions' - Billboard",
            url: "https://www.billboard.com/music/pop/folklore-the-long-pond-studio-sessions-taylor-swift-things-learned-taylor-swift-9490082/"
          },
          {
            name: "Taylor Swift Releases 'The Lakes (Original Version)' on 'Folklore' One-Year Anniversary: Listen Now - Billboard",
            url: "https://www.billboard.com/music/pop/taylor-swift-the-lakes-original-version-folklore-one-year-anniversary-9605979/"
          },
          {
            name: "The Story Behind Every Song on Taylor Swift's folklore - Vulture",
            url: "https://www.vulture.com/2020/07/taylor-swift-folklore-aaron-dessner-breaks-down-every-song.html"
          },
          {
            name: "All The Surprise Songs Taylor Swift Played On Her Eras Tour - Deadline",
            url: "https://deadline.com/feature/taylor-swift-surprise-songs-eras-tour-1235928594/"
          }
        ]
      },
    },
];

export default {
  eraSlug: 'folklore',
  tracks: TRACKS,
};
