// Vault track guide — Fearless era (Fearless 2008 / Platinum 2009 / Taylor's
// Version 2021, including From The Vault). Original prose only — never lyrics;
// unconfirmed readings are labeled. Provenance per
// docs/content/content-audit-2026-07-08.md §5 (URLs verified 2026-07-08).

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
  'Fearless (Taylor Swift album)',
  'Fearless_(Taylor_Swift_album)',
  'album article: release facts, credits, and cited interviews',
);
const TV = wiki(
  "Fearless (Taylor's Version)",
  "Fearless_(Taylor's_Version)",
  're-recording article: vault-track credits and release facts',
);

const TRACKS = [
    {
      slug: 'fearless',
      trackNumber: 1,
      trackTitle: 'Fearless',
      youtubeId: '7lLigiVgJsE', // oEmbed-verified official Taylor Swift channel
      release: 'Fearless',
      releaseDate: '2008-11-11',
      writers: ['Taylor Swift', 'Liz Rose', 'Hillary Lindsey'],
      producers: ['Nathan Chapman', 'Taylor Swift'],
      isSingle: true,
      note: 'The title track and thesis statement: fearless is not being unafraid, it is driving into the storm anyway.',
      summary:
        'A first date written as a leap of faith — dancing in a parking lot in the rain because the feeling is worth the risk.',
      inspiration:
        'Written on tour about the best first date she had not had yet — an idea of fearlessness in love rather than a specific person.',
      themes: ['fearlessness', 'first dates', 'optimism in love'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Fearless_(Taylor_Swift_song)',
      sources: [
        wiki(
          'Fearless (Taylor Swift song)',
          'Fearless_(Taylor_Swift_song)',
          'song article: writing background',
        ),
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "The album's namesake and thesis statement. Swift has framed fearlessness not as the absence of fear but as jumping anyway, and the title track dramatizes that as a first date so good it's worth dancing through a storm for. It is the only three-writer cut on Fearless — built with her regular Nashville collaborators Liz Rose and Hillary Lindsey — and she has said she wrote it on tour, single, about \"the best first date I hadn't had yet,\" an imagined ideal rather than a real night.",
          "Released to iTunes on Oct. 14, 2008 as a pre-order promotional single, it reached No. 9 on the Hot 100 on download strength alone before a January 2010 country-radio run, peaked at No. 10 on Hot Country Songs, and was certified platinum. It lent its name to the 2009-10 Fearless Tour and, in 2021, to the first full Taylor's Version re-recording — making the title track a throughline from her breakthrough to the project that reclaimed it."
        ],
        meaning: {
          confirmed: [
            "Written by Swift with Liz Rose and Hillary Lindsey — the album's only three-writer song — and produced by Nathan Chapman and Swift; she has said she conceived it on tour, about \"the best first date I hadn't had yet.\"",
            "Big Machine released it to iTunes on Oct. 14, 2008 as a promotional single ahead of the album, then to country radio in January 2010; it peaked at No. 9 on the Billboard Hot 100 and No. 10 on Hot Country Songs and was certified platinum by the RIAA in 2012.",
            "\"Fearless (Taylor's Version),\" co-produced by Swift and Christopher Rowe, was released April 9, 2021 on the first full re-recording; the re-cut keeps the 4:01 runtime with only subtle changes — an omitted organ note early on, a louder electric guitar in the fade — and reached No. 71 on the Hot 100 and No. 14 on Hot Country Songs.",
            "The title track earned no Grammy of its own — the album itself won Album of the Year at the 2010 ceremony — and Swift has framed its \"dancing in a storm\" first date as an imagined ideal rather than a specific memory."
          ],
          supported: [
            "Contemporary critics praised the production's momentum: Elysa Gardner singled out its \"storytelling lyrics and the earnest innocence and wonder,\" and Rob Sheffield later ranked it No. 42 among Swift's songs, admiring how the track \"builds up to a swoon.\"",
            "It has been a live cornerstone across eras — a staple of the 2009-10 Fearless Tour and the song that opened the Fearless act of the 2023-24 Eras Tour, performed with a rhinestoned acoustic guitar in both."
          ],
          fanTheories: [
            "Because the lyric names no one and Swift has called it an imagined ideal, fans read the \"rain in a parking lot\" first date as an aspiration rather than a coded real memory — the rare early Swift love song with no muse to decode."
          ]
        },
        connections: [
          {
            relatedId: "song:love-story",
            label: "Love Story",
            why: "The two definitive Fearless singles: \"Love Story\" rewrites a tragedy into a proposal, the title track turns a first date into a leap of faith — the album's fairy-tale optimism in its two most famous forms."
          },
          {
            relatedId: "song:you-belong-with-me",
            label: "You Belong With Me",
            why: "Fearless's other blockbuster single; together with the title track they carried Swift's country-to-crossover breakthrough."
          }
        ],
        sources: [
          {
            name: "Fearless (Taylor Swift song) — Wikipedia",
            url: "https://en.wikipedia.org/wiki/Fearless_(Taylor_Swift_song)"
          },
          {
            name: "Fearless (Taylor's Version) — Wikipedia",
            url: "https://en.wikipedia.org/wiki/Fearless_(Taylor's_Version)"
          }
        ]
      },
    },
    {
      slug: 'fifteen',
      trackNumber: 2,
      trackTitle: 'Fifteen',
      youtubeId: 'rLCol1C3ouc', // oEmbed-verified official Taylor Swift channel
      release: 'Fearless',
      releaseDate: '2008-11-11',
      writers: ['Taylor Swift'],
      producers: ['Nathan Chapman', 'Taylor Swift'],
      isSingle: true,
      note: 'Freshman year in four minutes — starring her best friend, whose heartbreak gets the most devastating line on the album.',
      summary:
        'Advice from a slightly older self to a girl starting high school: the boy who says he loves you probably is not the whole story, and who you become matters more.',
      inspiration:
        'Autobiographical: Swift wrote it about meeting her best friend in ninth grade and the heartbreaks that followed both of them.',
      themes: ['growing up', 'friendship', 'hindsight'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Fifteen_(song)',
      sources: [
        wiki('Fifteen (song)', 'Fifteen_(song)', 'song article: autobiographical background'),
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "The most nakedly autobiographical song on Fearless and, for many fans, its emotional center. Written solo, it narrates Taylor's own freshman year alongside a close friend, using the vantage of a slightly older self to warn a girl starting high school that the boy who says he loves her is not yet the whole story. Taylor has said her friend consented to the personal references before the song went on the album.",
          "Where the era's singles chase romance and crossover, \"Fifteen\" is the ballad that treats growing up itself as the subject — friendship, first heartbreak, and hindsight. Released as the album's fourth single in 2009, it became a template for the confessional, real-names-and-real-friends writing that fans would come to expect from her, and its Roman White-directed video restages those high-school memories with her friend."
        ],
        meaning: {
          confirmed: [
            "Written solo by Taylor and produced by Nathan Chapman and Taylor; she has described it as a true account of meeting a close friend in ninth grade and the heartbreaks that followed both of them, and has said her friend gave permission for the personal references.",
            "It was released to US country radio on Aug. 31, 2009 as the fourth single from Fearless and peaked at No. 23 on the Billboard Hot 100.",
            "The music video was directed by Roman White and uses green-screen staging to revisit high-school scenes, featuring her friend alongside Taylor.",
            "The lyric turns on her friend's real heartbreak — a friend whose boyfriend took her trust and then walked away — which Taylor has repeatedly pointed to as the song's most personal and painful line."
          ],
          supported: [
            "Critics have singled out \"Fifteen\" as evidence of Taylor's early gift for specific, diaristic detail — drawing on a real friend and a real feeling rather than a generic teen archetype.",
            "It became a recurring live centerpiece in her early tours, often framed as the song where she speaks directly to younger fans about the same lessons the lyric describes."
          ],
          fanTheories: [
            "Fans often read \"Fifteen\" as the quiet thesis of Fearless — that the album's louder fairy tales (\"Love Story,\" the title track) are what a fifteen-year-old wants, while this song is the older narrator gently telling her there is more to want than a boy's attention."
          ]
        },
        connections: [
          {
            relatedId: "song:the-best-day",
            label: "The Best Day",
            why: "The album's other unguarded autobiography — \"The Best Day\" for her mother, \"Fifteen\" for her best friend; the two songs where Fearless drops the fairy tale and names the real people in Swift's life."
          },
          {
            relatedId: "song:you-belong-with-me",
            label: "You Belong With Me",
            why: "Two views of the same high-school world — the wry outsider fantasy of \"You Belong With Me\" and the tender, clear-eyed hindsight of \"Fifteen.\""
          },
          {
            relatedId: "song:white-horse",
            label: "White Horse",
            why: "Both trade the era's romance for its comedown — \"Fifteen\" warning a younger girl what's coming, \"White Horse\" living through it."
          }
        ],
        sources: [
          {
            name: "Fifteen (song) — Wikipedia",
            url: "https://en.wikipedia.org/wiki/Fifteen_(song)",
            reliability_score: 2
          },
          {
            name: "Fifteen by Taylor Swift — Songfacts",
            url: "https://www.songfacts.com/facts/taylor-swift/fifteen",
            reliability_score: 3
          }
        ]
      },
    },
    {
      slug: 'love-story',
      trackNumber: 3,
      trackTitle: 'Love Story',
      youtubeId: 'aXzVF3XeS8M', // oEmbed-verified official Taylor Swift channel
      release: 'Fearless',
      releaseDate: '2008-11-11',
      writers: ['Taylor Swift'],
      producers: ['Nathan Chapman', 'Taylor Swift'],
      singleReleaseDate: '2008-09-12',
      note: 'Written on her bedroom floor in roughly 20 minutes — Romeo and Juliet, except she overrules Shakespeare and writes the happy ending herself.',
      summary:
        'A forbidden-romance fantasy sparked by a boy her family disapproved of, recast through Romeo and Juliet — with the tragedy swapped for a proposal.',
      inspiration:
        'Often read as beginning with a boy her parents did not approve of; she reached for the most famous forbidden-love story and rewrote its ending.',
      themes: ['forbidden love', 'fairy-tale rewrites', 'defiance'],
      easterEggs:
        "Love Story (Taylor's Version) was the first re-recorded song she ever released (February 2021) — the opening move of the whole Taylor's Version project.",
      sourceUrl: 'https://en.wikipedia.org/wiki/Love_Story_(Taylor_Swift_song)',
      sources: [
        wiki(
          'Love Story (Taylor Swift song)',
          'Love_Story_(Taylor_Swift_song)',
          'song article: writing story and TV rollout',
        ),
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "The song that turned a country teenager into a global pop star. Swift has said she wrote it alone on her bedroom floor in about 20 minutes, reaching for the most famous forbidden-love story she knew — Romeo and Juliet — and overruling Shakespeare to hand the couple the happy ending the play denies them. Released as Fearless's lead single on Sept. 15, 2008, it became the album's calling card and the template for the fairy-tale-with-a-rewrite that would define her early writing.",
          "It was a genuine crossover event, not just a country hit: it peaked at No. 4 on the Billboard Hot 100, became the first country song ever to reach No. 1 on Billboard's Pop Songs (Mainstream Top 40) airplay chart, and is certified 8× platinum by the RIAA. Thirteen years later its re-recording became a landmark of a different kind — the first song of the entire Taylor's Version project and proof the strategy could top the charts on its own."
        ],
        meaning: {
          confirmed: [
            "Written solo by Swift and produced by Nathan Chapman and Swift; she has said it started with a boy her family disapproved of and that she wrote it in roughly 20 minutes on her bedroom floor, recasting the romance through Romeo and Juliet but replacing the tragic ending with a proposal.",
            "Released Sept. 15, 2008 as the lead single from Fearless on Big Machine Records; it debuted at No. 25 on Hot Country Songs — her highest debut on that chart at the time — and reached No. 1 there in November 2008, her third country No. 1.",
            "It peaked at No. 4 on the Billboard Hot 100 and became the first country song to top Billboard's Pop Songs airplay chart, and the RIAA has since certified it 8× platinum.",
            "\"Love Story (Taylor's Version)\" was released Feb. 12, 2021 as the first single from her re-recording campaign; it debuted at No. 1 on Hot Country Songs (her first song to debut at the summit there) and at No. 11 on the Hot 100, making Swift the second artist after Dolly Parton to top Hot Country Songs with both an original and its re-recording."
          ],
          supported: [
            "The single's success is widely credited as the moment Swift's audience expanded decisively beyond country radio into mainstream pop, setting up the album-of-the-year run that followed.",
            "Its Renaissance-costume period video became one of her most-recognized early visuals and a recurring reference point in her later fairy-tale imagery."
          ],
          fanTheories: [
            "Because Swift has framed the song as a fantasy built on a disapproved-of crush rather than a documented romance, fans generally read \"Love Story\" as an idealized rewrite — she takes a real feeling of being told no and imagines the version where the story is allowed to end happily."
          ]
        },
        connections: [
          {
            relatedId: "song:you-belong-with-me",
            label: "You Belong With Me",
            why: "The two blockbuster singles that carried Fearless's country-to-pop crossover — \"Love Story\" the fairy-tale fantasy, \"You Belong With Me\" the girl-next-door underdog, together the era's commercial engine."
          },
          {
            relatedId: "song:white-horse",
            label: "White Horse",
            why: "The morning-after rebuttal to this song's fantasy: where \"Love Story\" rewrites the ending happy, \"White Horse\" admits the fairy tale was a lie — the album arguing with itself about romance."
          },
          {
            relatedId: "song:fearless",
            label: "Fearless",
            why: "The album's two definitive fairy-tale statements — the title track turns a first date into a leap of faith, \"Love Story\" turns a tragedy into a proposal."
          }
        ],
        sources: [
          {
            name: "Love Story (Taylor Swift song) — Wikipedia",
            url: "https://en.wikipedia.org/wiki/Love_Story_(Taylor_Swift_song)",
            reliability_score: 2
          },
          {
            name: "Taylor Swift's 'Love Story (Taylor's Version)' Debuts at No. 1 on Hot Country Songs — Billboard",
            url: "https://www.billboard.com/pro/taylor-swift-love-story-number-one-hot-country-songs/",
            reliability_score: 4
          }
        ]
      },
    },
    {
      slug: 'hey-stephen',
      trackNumber: 4,
      trackTitle: 'Hey Stephen',
      youtubeId: 'tMhiHrL7rPE', // oEmbed-verified official Taylor Swift channel
      release: 'Fearless',
      releaseDate: '2008-11-11',
      writers: ['Taylor Swift'],
      producers: ['Nathan Chapman', 'Taylor Swift'],
      note: 'The flirtiest track on Fearless, addressed to a "Stephen" — fans decoded the liner-note code, and The Boot reports she later revealed the inspiration was a musician she toured with; his own account is that she told him about the song.',
      summary:
        'A confession disguised as a serenade: she lists all the girls who might like the boy, then makes her own case with a wink.',
      inspiration:
        'The booklet\'s hidden message and The Boot reports she later revealed Stephen Barker Liles of Love and Theft, who opened for Swift, was the inspiration; Liles\'s own account is that she told him about the song.',
      themes: ['crushes', 'flirtation', 'shooting your shot'],
      sourceUrl: 'https://theboot.com/stephen-barker-liles-taylor-swift-song/',
      sources: [
        {
          source_url: 'https://theboot.com/stephen-barker-liles-taylor-swift-song/',
          source_title: "Taylor Swift's 'Hey Stephen' Inspiration Returns the Favor",
          publisher: 'The Boot',
          source_type: 'reputable_press',
          accessed_at: '2026-10-09',
          reliability_score: 3,
          notes: 'Liles\'s own account of being told about the song; reports Swift later revealed him as the inspiration',
        },
        wiki('Hey Stephen', 'Hey_Stephen', 'song article: background'),
        ALBUM,
      ],
      // Content Shift (Vault Run 2026-12-01), #6338: dossier from the Wikipedia
      // song and album articles, both read this run; visual is the oEmbed-
      // verified official lyric video above.
      dossier: {
        whyItMatters: [
          'It is the clearest early case of Taylor writing a song so specific the subject could not miss it. The hidden message in its booklet lyrics spelled out "Love and Theft," the duo that opened shows for her in 2008, and the Stephen is the duo’s Stephen Barker Liles. Asked by Rolling Stone whether he was real, she said her goal was for a song to be so detailed that the guy it is about knows it is about him.',
          'Liles took it well. He told The Boot he was relieved it was "a nice song" and called it one of the nicest things anybody had ever done for him, and in 2011 he answered it with a song of his own, "Try to Make It Anyway."',
        ],
        meaning: {
          confirmed: [
            'Written by Taylor alone and produced by Taylor and Nathan Chapman, it runs 4:14 as track 4 of Fearless. It was one of 13 songs that made the album out of more than 50 she and Chapman recorded.',
            'The finger snaps on the 2008 recording are credited to Martina McBride’s children and their friends.',
            'Never a single, it still reached No. 94 on the Billboard Hot 100 (chart dated November 29, 2008) and was later certified gold by the RIAA. The re-recording, produced with Christopher Rowe and released April 9, 2021 on Fearless (Taylor’s Version), topped the Bubbling Under Hot 100.',
          ],
          supported: [
            'Its sound looks back further than country: Rob Sheffield of Rolling Stone heard the Ronettes’ "Be My Baby" in the opening drum beat, and NPR’s Maria Sherman pointed to Motown girl-group records.',
          ],
        },
        live: [
          {
            date: '2009–2010',
            event: 'Fearless Tour',
            note: 'Part of the acoustic set, sung while she walked the aisle greeting and hugging fans.',
          },
          {
            date: 'September 18, 2018',
            event: 'Reputation Stadium Tour, St. Louis',
            note: 'A surprise song.',
          },
          {
            date: 'May 14, 2023',
            event: 'The Eras Tour, Philadelphia',
            note: 'A surprise song.',
          },
          {
            date: 'May 11, 2024',
            event: 'The Eras Tour, Paris',
            note: 'A surprise song.',
          },
        ],
        connections: [
          {
            relatedId: 'song:you-belong-with-me',
            label: 'You Belong with Me',
            why: 'The same album’s other case for herself against the girls around a boy, played as a big single where this one stays a playful deep cut.',
          },
        ],
        sources: [
          { name: 'Hey Stephen — Wikipedia', url: 'https://en.wikipedia.org/wiki/Hey_Stephen' },
          { name: 'Fearless (Taylor Swift album) — Wikipedia', url: 'https://en.wikipedia.org/wiki/Fearless_(Taylor_Swift_album)' },
          { name: 'The Boot — Taylor Swift’s "Hey Stephen" inspiration returns the favor', url: 'https://theboot.com/stephen-barker-liles-taylor-swift-song/' },
        ],
      },
    },
    {
      slug: 'white-horse',
      trackNumber: 5,
      trackTitle: 'White Horse',
      youtubeId: '9-rKvhsjwKU', // oEmbed-verified official Taylor Swift channel
      release: 'Fearless',
      releaseDate: '2008-11-11',
      writers: ['Taylor Swift', 'Liz Rose'],
      producers: ['Nathan Chapman', 'Taylor Swift'],
      isSingle: true,
      note: 'The anti-fairy tale — no prince, no rescue — which won her Grammys for Best Country Song and Best Female Country Vocal.',
      summary:
        'The moment after the apology when you realize real life has no storybook ending: she leaves the small town and the boy who was never going to change.',
      inspiration:
        'Swift and Liz Rose wrote it as the disillusioned counterpart to Love Story; its early placement in a Grey’s Anatomy premiere was a milestone Swift celebrated publicly.',
      themes: ['disillusionment', 'self-rescue', 'leaving'],
      sourceUrl: 'https://en.wikipedia.org/wiki/White_Horse_(Taylor_Swift_song)',
      sources: [
        wiki(
          'White Horse (Taylor Swift song)',
          'White_Horse_(Taylor_Swift_song)',
          'song article: Grammy wins and background',
        ),
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "The song where Fearless turns on itself. Two tracks after \"Love Story\" rewrites Romeo and Juliet with a proposal, \"White Horse\" is the morning-after rebuttal — no prince, no rescue, just a narrator realizing the fairy tale was never coming and choosing to leave the small town and the boy who was never going to change. Written with Liz Rose, it is the album's clearest admission that Swift knew the difference between the fantasy she was selling and the disappointment underneath it.",
          "It became one of the era's most decorated songs: at the 2010 Grammys it won Best Country Song and Best Female Country Vocal Performance, part of the night Fearless made Swift the youngest Album of the Year winner to that point. An early sync placement on the season-five premiere of Grey's Anatomy — a show she adored — was an accelerant she publicly called a life goal, and the song's understated, finger-picked restraint became a template for the more adult heartbreak she would keep writing."
        ],
        meaning: {
          confirmed: [
            "Co-written by Swift and Liz Rose and produced by Nathan Chapman and Swift, it was released as the second single from Fearless — sent to US country radio on Dec. 8, 2008 — and peaked at No. 13 on the Billboard Hot 100 and No. 2 on Hot Country Songs.",
            "It won two awards at the 52nd Annual Grammy Awards (2010): Best Country Song (the songwriter's award, to Swift and Rose) and Best Female Country Vocal Performance.",
            "The song was featured in the Grey's Anatomy season-five premiere, which aired Sept. 25, 2008. Swift has said getting a song onto the show was a \"life goal\" and played \"White Horse\" alone on guitar for showrunner Shonda Rhimes and producer Betsy Beers before the placement.",
            "Swift and Rose have described it as the disillusioned counterpart to the album's fairy-tale singles — the point where the narrator stops waiting to be rescued and walks away instead."
          ],
          supported: [
            "Critics have often held \"White Horse\" up as the moment Fearless earns its emotional credibility — the restraint of the arrangement, a finger-picked guitar with piano and cello accents, letting the letdown land without melodrama.",
            "It reads as an early hinge between the country-radio Swift of the debut and the sharper breakup writing of Speak Now and Red — the same clear-eyed \"I see it now\" voice, still in a country register."
          ],
          fanTheories: [
            "Fans frequently pair it with \"Love Story\" as an argument the album makes with itself: one song wants the fairy tale, a couple of tracks later another admits it was fiction — the sequencing read as deliberate."
          ]
        },
        connections: [
          {
            relatedId: "song:love-story",
            label: "Love Story",
            why: "The fairy tale and its rebuttal on the same album — \"Love Story\" rewrites the myth with a happy ending, \"White Horse\" is the song that admits the myth was never real."
          },
          {
            relatedId: "song:fifteen",
            label: "Fifteen",
            why: "Both trade the era's romance for its comedown — \"Fifteen\" warning a younger girl what heartbreak is coming, \"White Horse\" living through it."
          },
          {
            relatedId: "song:youre-not-sorry",
            label: "You're Not Sorry",
            why: "Fearless's other clear-eyed breakup — the apology that doesn't fix anything and the decision to stop waiting on it."
          }
        ],
        sources: [
          {
            name: "White Horse (Taylor Swift song) — Wikipedia",
            url: "https://en.wikipedia.org/wiki/White_Horse_(Taylor_Swift_song)",
            reliability_score: 2
          },
          {
            name: "White Horse by Taylor Swift — Songfacts",
            url: "https://www.songfacts.com/facts/taylor-swift/white-horse",
            reliability_score: 3
          }
        ]
      },
    },
    {
      slug: 'you-belong-with-me',
      trackNumber: 6,
      trackTitle: 'You Belong with Me',
      youtubeId: 'vwp8Ur6tO-8', // oEmbed-verified official Taylor Swift channel
      release: 'Fearless',
      releaseDate: '2008-11-11',
      writers: ['Taylor Swift', 'Liz Rose'],
      producers: ['Nathan Chapman', 'Taylor Swift'],
      isSingle: true,
      note: 'Girl-next-door versus popular girlfriend, the biggest pop crossover of the era — and the video whose VMA win triggered the most consequential interruption in award-show history.',
      summary:
        'The girl next door watches her crush waste his time on someone who does not get him; the whole song is her closing argument.',
      inspiration:
        'Sparked when Swift overheard a male friend on a defensive phone call with his girlfriend — she started riffing on being the easier person to love.',
      themes: ['unrequited love', 'girl-next-door underdog', 'longing'],
      easterEggs:
        'Its 2009 VMA Best Female Video win was the night of the Kanye West stage-crash — the fault line that later feeds Innocent, and eventually the reputation era.',
      sourceUrl: 'https://en.wikipedia.org/wiki/You_Belong_with_Me',
      sources: [
        wiki('You Belong with Me', 'You_Belong_with_Me', 'song article: origin and VMA history'),
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "Fearless's biggest pure-pop moment and, at the time, the highest-charting song of Swift's career: it peaked at No. 2 on the Billboard Hot 100. Co-written with Liz Rose, it takes the oldest teen-movie setup — the girl next door versus the popular girlfriend — and makes the whole song her closing argument for why she's the easier person to love. Swift has said it was sparked by overhearing a male friend on a tense, defensive phone call with his girlfriend.",
          "Its Roman White-directed video — in which Swift plays both the bespectacled band geek and the popular brunette — won Best Female Video at the 2009 MTV VMAs, and that acceptance speech became one of the most-replayed moments in award-show history when Kanye West took the microphone to say Beyoncé \"had one of the best videos of all time.\" The interruption seeded a public storyline that Swift would still be working through eras later."
        ],
        meaning: {
          confirmed: [
            "Written by Swift and Liz Rose and produced by Nathan Chapman and Swift; Swift has said the idea came from overhearing a male friend placating his girlfriend on the phone, which she spun into the perspective of the girl who would be easier to love.",
            "Released as the third single from Fearless, it peaked at No. 2 on the Billboard Hot 100 — her highest position at that point — reached No. 1 on Hot Country Songs, and is certified 7× platinum by the RIAA.",
            "The music video, directed by Roman White, casts Swift as both leads — the sympathetic blonde girl-next-door and the unsympathetic brunette cheerleader — and won Best Female Video at the 2009 MTV Video Music Awards on Sept. 13, 2009.",
            "During Swift's VMA acceptance speech, Kanye West walked on stage, took the microphone, and said Beyoncé \"had one of the best videos of all time\"; the song was also nominated for Record of the Year, Song of the Year, and Best Female Pop Vocal Performance at the 2010 Grammys."
          ],
          supported: [
            "The single is generally cited as the clearest early proof of Swift's crossover pop instincts — a country-radio song built with the melodic and narrative shape of a mainstream hit.",
            "The VMA interruption is widely treated as an origin point for the years-long public narrative between them that carried into the reputation era."
          ],
          fanTheories: [
            "Fans have long read the girl-next-door narrator as a lightly fictionalized Swift-as-underdog persona rather than a literal account, part of the early-career self-image the Fearless songs build — the outsider watching the popular crowd from the sidelines."
          ]
        },
        connections: [
          {
            relatedId: "song:love-story",
            label: "Love Story",
            why: "The album's other blockbuster single; together they carried Fearless's country-to-pop crossover and made Swift a mainstream star."
          },
          {
            relatedId: "song:fifteen",
            label: "Fifteen",
            why: "Two sides of the same high-school world — \"Fifteen\" the tender coming-of-age memory, \"You Belong With Me\" the high-school fantasy of being finally seen."
          },
          {
            relatedId: "song:white-horse",
            label: "White Horse",
            why: "The disillusioned counterweight to this song's hopeful pining — both watch a romance from the outside, one still hoping, one already let down."
          }
        ],
        sources: [
          {
            name: "You Belong with Me — Wikipedia",
            url: "https://en.wikipedia.org/wiki/You_Belong_with_Me",
            reliability_score: 2
          },
          {
            name: "2009 MTV VMAs Oral History: Kanye West Interrupts Taylor Swift's Moment — Billboard",
            url: "https://www.billboard.com/culture/tv-film/2009-mtv-vmas-oral-history-8523549/",
            reliability_score: 4
          }
        ]
      },
    },
    {
      slug: 'breathe',
      trackNumber: 7,
      trackTitle: 'Breathe',
      youtubeId: 'qsUK-BG5OQQ', // oEmbed-verified official Taylor Swift channel
      release: 'Fearless',
      releaseDate: '2008-11-11',
      writers: ['Taylor Swift', 'Colbie Caillat'],
      producers: ['Nathan Chapman', 'Taylor Swift'],
      note: 'A duet with Colbie Caillat about the breakup nobody writes about — losing a friend, with no villain to blame.',
      summary:
        'A goodbye where no one did anything wrong: two people who simply cannot stay in each other’s lives, and the guilt of being the one who leaves.',
      inspiration:
        'Swift has described it as being about losing a close friendship rather than a romance — one of the album’s few non-boy heartbreaks.',
      themes: ['lost friendship', 'guilt', 'gentle goodbyes'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Breathe_(Taylor_Swift_song)',
      sources: [
        wiki(
          'Breathe (Taylor Swift song)',
          'Breathe_(Taylor_Swift_song)',
          'song article: collaboration background',
        ),
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "A Fearless duet with a guest writer. Rolling Stone's making-of feature reported that Colbie Caillat, whose 2007 hit 'Bubbly' was a sonic reference point for Swift and producer Nathan Chapman, ended up co-writing and guesting on 'Breathe.' Rolling Stone's October 2, 2008 album preview likewise noted Caillat sings on it.",
          "Rolling Stone's review of the re-recording said Swift brought Caillat back to redo her backing vocals on 'Breathe' for Fearless (Taylor's Version)."
        ],
        meaning: {
          confirmed: [
            "In a Billboard Q&A published March 26, 2008, while Fearless was still being made, Swift said she had recorded six songs, 'including one that I wrote with Colbie Caillat, that she's going to throw some harmonies on, which I can't even wait to hear.' She did not name the song in that answer; Rolling Stone's later reporting identifies Caillat as co-writer and guest on 'Breathe.'"
          ],
          supported: [
            "Rolling Stone's making-of feature quotes mixer Justin Niebank on why 'Bubbly' mattered to the sessions: a certain honesty and commitment to keeping the arrangements simple, an 'honest person sitting in a room surrounded by musicians.' That is a collaborator's account of the album's sound, not a statement about this song's subject."
          ]
        },
        live: [
          {
            date: "June 10, 2023",
            event: "The Eras Tour, Detroit (Ford Field)",
            note: "Billboard's surprise-song list says Swift played it at the piano that night, jumping back to the Fearless era."
          }
        ],
        sources: [
          {
            name: "The Billboard Q&A: Taylor Swift - Billboard",
            url: "https://www.billboard.com/music/music-news/the-billboard-qa-taylor-swift-1046063/"
          },
          {
            name: "Taylor Swift's 'Fearless': How She Made Her Pop Breakthrough - Rolling Stone",
            url: "https://www.rollingstone.com/music/music-features/taylor-swift-fearless-album-making-1126978/"
          },
          {
            name: "Fall Music Preview: Taylor Swift's 'Fearless' - Rolling Stone",
            url: "https://www.rollingstone.com/music/music-news/fall-music-preview-taylor-swifts-fearless-242318/"
          },
          {
            name: "Taylor Swift Carefully Reimagines Her Past on 'Fearless: Taylor's Version' - Rolling Stone",
            url: "https://www.rollingstone.com/music/music-album-reviews/taylor-swift-fearless-taylors-version-1153454/"
          },
          {
            name: "All the Surprise Songs Taylor Swift Performed on The Eras Tour - Billboard",
            url: "https://www.billboard.com/lists/taylor-swift-eras-tour-surprise-songs/"
          }
        ]
      },
    },
    {
      slug: 'tell-me-why',
      trackNumber: 8,
      trackTitle: 'Tell Me Why',
      youtubeId: 'cwFbq-70EwE', // oEmbed-verified official Taylor Swift channel
      release: 'Fearless',
      releaseDate: '2008-11-11',
      writers: ['Taylor Swift', 'Liz Rose'],
      producers: ['Nathan Chapman', 'Taylor Swift'],
      note: 'Born from a venting session in Liz Rose’s writing room — Taylor described the guy, Rose told her to say it in a song.',
      summary:
        'Frustration set to a stomp: a boy who runs hot and cold, and a narrator done guessing which version of him shows up today.',
      inspiration:
        'Swift recounted arriving at a session furious about a mixed-signals almost-relationship; the song is essentially that rant, structured.',
      themes: ['mixed signals', 'frustration', 'self-respect'],
      sourceUrl: 'https://taylorswiftswitzerland.jimdoweb.com/album-eras/fearless/the-songs/',
      sources: [
        {
          source_url: 'https://taylorswiftswitzerland.jimdoweb.com/album-eras/fearless/the-songs/',
          source_title: 'Fearless — The Songs',
          publisher: 'Taylor Swift Switzerland',
          source_type: 'fan_site',
          accessed_at: ACCESSED,
          reliability_score: 2,
          notes: "Swift's cut-by-cut commentary on the Liz Rose writing session",
        },
        ALBUM,
      ],
    },
    {
      slug: 'youre-not-sorry',
      trackNumber: 9,
      trackTitle: "You're Not Sorry",
      youtubeId: 'DNaSlUYIXBg', // oEmbed-verified official Taylor Swift channel
      release: 'Fearless',
      releaseDate: '2008-11-11',
      writers: ['Taylor Swift'],
      producers: ['Nathan Chapman', 'Taylor Swift'],
      note: 'The album’s darkest ballad — an apology refused, because the apologies were never real. A CSI episode later used a remixed version.',
      summary:
        'She stops accepting the same apology on repeat; the piano ballad is the sound of someone finally hanging up.',
      inspiration:
        'Often read as written about a boy who turned out to have secrets stacked on secrets; a remix soundtracked her 2009 CSI guest appearance.',
      themes: ['broken trust', 'boundaries', 'finality'],
      sourceUrl: "https://en.wikipedia.org/wiki/You're_Not_Sorry",
      sources: [
        wiki("You're Not Sorry", "You're_Not_Sorry", 'song article: background and CSI remix'),
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          'Fearless’s darkest ballad and its clearest kiss-off: an apology refused, delivered as a piano ballad that sounds like someone finally hanging up. It gave a 19-year-old Swift one of her first genuinely dramatic vocal performances and — unusually for a non-single — a second life on network television.',
        ],
        meaning: {
          confirmed: [
            'Written solo by Swift and produced with Nathan Chapman, it debuted and peaked at No. 11 on the Billboard Hot 100 in November 2008 on download strength during Fearless’s release week (also No. 11 in Canada, No. 21 on the Pop 100); it is certified Platinum by the RIAA.',
            'An electronic remix soundtracked Swift’s acting debut: she guest-starred as murdered teenager Haley Jones in the CSI: Crime Scene Investigation season-nine episode “Turn, Turn, Turn,” which aired March 5, 2009. The remix hit iTunes the same day and pushed the song back onto the Hot 100 at No. 67.',
            'The re-recording on Fearless (Taylor’s Version) (April 9, 2021) charted at No. 165 on the Billboard Global 200, No. 90 in Canada and No. 11 on the US Bubbling Under Hot 100; reviewers noted a fuller, less-nasal vocal.',
          ],
          supported: [
            'Swift has said the song grew out of a relationship with someone who “came across as Prince Charming” but “had a lot of secrets that he didn’t tell me about.”',
            'Reception has always split on it: Brittany Spanos (Rolling Stone) credited it as “one of her first truly dramatic vocal deliveries,” while Rob Sheffield (in Blender) called it “drippy” and later critics found it overwrought — the divide that follows a big, unguarded ballad swing.',
          ],
        },
        connections: [
          {
            relatedId: 'song:white-horse',
            label: 'White Horse',
            why: 'Fearless’s other disillusionment ballad — “White Horse” watches the fairy tale collapse, “You’re Not Sorry” refuses the apology that comes after.',
          },
          {
            relatedId: 'song:dear-john',
            label: 'Dear John',
            why: 'The same refused-apology lineage two albums on: “You’re Not Sorry” is the early piano kiss-off that “Dear John” expands into a six-minute indictment.',
          },
        ],
        live: [
          {
            date: '2009-04-05',
            event: '44th Academy of Country Music Awards',
            note: 'Live debut, introduced with a David Copperfield illusion.',
          },
          {
            event: 'Fearless Tour (2009–10)',
            note: 'A regular set piece performed at a baby grand piano, medleyed with Justin Timberlake’s “What Goes Around... Comes Around.”',
          },
          {
            event: 'Speak Now World Tour (2011–12)',
            note: 'Reworked as a mashup with “Back to December” and OneRepublic’s “Apologize.”',
          },
          {
            date: '2023-04-21',
            event: 'The Eras Tour',
            note: 'Returned as a surprise song in Houston, and again in Sydney on February 23, 2024.',
          },
        ],
        voices: [
          {
            who: 'Brittany Spanos',
            context: 'Rolling Stone',
            note: 'Her voice “pierces through the sound of her band for one of her first truly dramatic vocal deliveries.”',
          },
        ],
        sources: [
          { name: 'You’re Not Sorry — Wikipedia', url: 'https://en.wikipedia.org/wiki/You%27re_Not_Sorry' },
          { name: '“Turn, Turn, Turn” (CSI episode) — Wikipedia', url: 'https://en.wikipedia.org/wiki/Turn,_Turn,_Turn_(CSI_episode)' },
        ],
      },
    },
    {
      slug: 'the-way-i-loved-you',
      trackNumber: 10,
      trackTitle: 'The Way I Loved You',
      youtubeId: 'DlexmDDSDZ0', // oEmbed-verified official Taylor Swift channel
      release: 'Fearless',
      releaseDate: '2008-11-11',
      writers: ['Taylor Swift', 'John Rich'],
      producers: ['Nathan Chapman', 'Taylor Swift'],
      note: 'Co-written with John Rich — the safe, polite boyfriend loses to the memory of a stormier, louder love.',
      summary:
        'A perfect-on-paper relationship that feels like nothing, held against a chaotic past love that felt like everything: the album’s case that intensity beats comfort.',
      inspiration:
        'Written to capture wanting the frustrating, passionate love while dating its calm opposite; Rich helped frame the two-boys contrast.',
      themes: ['passion versus comfort', 'nostalgia', 'self-sabotage'],
      sourceUrl: 'https://en.wikipedia.org/wiki/The_Way_I_Loved_You',
      sources: [
        wiki('The Way I Loved You', 'The_Way_I_Loved_You', 'song article: co-writing background'),
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "A Fearless deep cut that fans never let go of. It debuted and peaked at No. 72 on the Hot 100 and went gold, and when Fearless (Taylor's Version) arrived in April 2021 the re-recording charted too, reaching No. 94 on the Hot 100 and No. 24 on Hot Country Songs (chart facts as summarized in its Wikipedia entry). It was part of the regular set on her first headlining tour.",
          "What gives it staying power is its premise, which Swift supplied herself: a relationship with a perfectly nice, punctual, door-opening guy where you feel nothing, because the whole time you are thinking about the one who was complicated, messy and frustrating. She brought that idea to the writing session with John Rich."
        ],
        meaning: {
          confirmed: [
            "Track 10 of Fearless (released November 11, 2008 on Big Machine Records), co-written by Swift and country songwriter John Rich, per Gigwise's retrospective.",
            "Swift described the concept in her own words, as quoted by Gigwise: 'I got this idea for a song about being in a relationship with a nice guy who is punctual and opens up the door for you and brings you flowers... but you feel nothing. The whole time you're with him, you're thinking about the guy who was complicated and messy and frustrating.'",
            "Gigwise reports that Swift sought Rich out for a co-writing session and that the song began as a concept she had before the session."
          ],
          supported: [
            "Gigwise hears the song's structure as mirroring its idea: the verses, about the drama-free partner, are softer, while the chorus is full of tension and is 'dominating and addictive.'",
            "Per its Wikipedia entry, the verses are led by a string quartet and a marching snare that, as Swift described, makes the new boyfriend seem stiff, while distorted electric guitars carry the rest of the song, including the chorus where she remembers the old relationship. Slant's Jonathan Keefe pointed to a nearly a cappella bridge.",
            "Several critics hear a turning point in her storytelling: iHeartRadio's Emily Lee felt it was the first Swift song with a fictional narrative. Its details also anticipate later habits: cars, faked smiles and rain-soaked kisses all recur across her catalog, as the Wikipedia article notes."
          ]
        },
        live: [
          {
            date: "2009-2010",
            event: "The Fearless Tour",
            note: "It was on the regular set list of her first headlining tour, per Wikipedia."
          },
          {
            date: "May 24, 2024",
            event: "The Eras Tour, Lisbon",
            note: "She played it as part of a mashup with 'Come Back... Be Here' and 'The Other Side of the Door', per the song's Wikipedia article."
          }
        ],
        connections: [
          {
            relatedId: "song:come-back-be-here",
            label: "Come Back... Be Here",
            why: "Swift folded the two together with this song in a single Eras Tour mashup in Lisbon, pairing a Fearless song with one from Red."
          },
          {
            relatedId: "song:the-other-side-of-the-door",
            label: "The Other Side of the Door",
            why: "The third piece of that same Lisbon mashup, and a Fearless sibling of this song."
          }
        ],
        voices: [
          {
            who: "Taylor Swift",
            context: "Describing the song's idea, as quoted by Gigwise",
            note: "She described a relationship with a punctual, flower-bringing nice guy where 'you feel nothing' because you are thinking about 'the guy who was complicated and messy and frustrating.'"
          }
        ],
        sources: [
          {
            name: "The Story Of Us: 'The Way I Loved You' - Gigwise",
            url: "https://www.gigwise.com/features/3399592/the-story-of-us-the-way-i-loved-you/"
          },
          {
            name: "The Way I Loved You - Wikipedia",
            url: "https://en.wikipedia.org/wiki/The_Way_I_Loved_You"
          },
          {
            name: "The Way I Loved You by Taylor Swift - Songfacts",
            url: "https://www.songfacts.com/facts/taylor-swift/the-way-i-loved-you"
          }
        ]
      },
    },
    {
      slug: 'forever-and-always',
      trackNumber: 11,
      trackTitle: 'Forever & Always',
      youtubeId: 'T-41vMWQTUA', // oEmbed-verified official Taylor Swift channel
      release: 'Fearless',
      releaseDate: '2008-11-11',
      writers: ['Taylor Swift'],
      producers: ['Nathan Chapman', 'Taylor Swift'],
      note: 'Added to the album at the last possible minute after a very public, very short phone-call breakup — the piano version on Platinum twists the knife slower.',
      summary:
        'A promise of forever revoked in real time: she replays the moment someone’s feelings changed and demands to know where the person she knew went.',
      inspiration:
        'Reportedly added late in production after a breakup, with a very short phone call that ended it described as the trigger.',
      themes: ['broken promises', 'whiplash heartbreak', 'anger'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Forever_%26_Always',
      sources: [
        wiki('Forever & Always', 'Forever_%26_Always', 'song article: late addition and subject'),
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "One of the last songs added to Fearless. The Los Angeles Times reported in October 2008 that Swift had recorded it the day before she told a visiting reporter about it (\"You have to hear the song we just recorded yesterday!\"), and that she pleaded with her label head, Scott Borchetta, to let her add it a day before the final version of the album was due.",
          "It is also an early example of a Swift song that changes temperature as it goes. She told the Times it begins with a pretty, easy-to-sing-along melody and ends with her 'basically screaming it because I'm so mad,' and added, 'I'm really proud of that.'"
        ],
        meaning: {
          confirmed: [
            "Swift told the Los Angeles Times the song is about watching somebody fade away in a relationship: they said they would be with you forever and that they loved you, then something changed and you can't tell what it is, and you watch them slowly drift.",
            "She said that emotion of rejection usually starts out sad and then gets mad, and that the song is built to follow that arc from sad to angry.",
            "The lyric sheet in the original Fearless booklet hides an acrostic message, which Rolling Stone's November 2008 review quoted as 'If you play these games, we're both going to lose.'"
          ],
          supported: [
            "Rolling Stone's review offered the hidden message as an example of Fearless feeling ripped from a suburban girl's diary, and read it as aimed at a particular person. That is the reviewer's inference; Swift's own account to the Times names no one.",
            "Billboard's chart report in November 2009 noted the song appears in a redone version on the Platinum Edition of Fearless, and that it re-entered the Hot 100 at No. 34 in the chart week it covered."
          ],
          fanTheories: [
            "Fans and some outlets have long attached the song to a specific public relationship. Swift's own account in the Los Angeles Times names no one, and this guide does not either."
          ]
        },
        voices: [
          {
            who: "Taylor Swift",
            context: "Speaking to the Los Angeles Times, October 2008",
            note: "She said she cares more about getting the feeling across than about perfect phrasing: 'the writer in me' is 'a little more obsessed with the meaning of the song than the vocal technique.'"
          }
        ],
        sources: [
          {
            name: "She's writing her future - Los Angeles Times",
            url: "https://www.latimes.com/archives/la-xpm-2008-oct-26-ca-swift26-story.html"
          },
          {
            name: "Taylor Swift \"Fearless\" Album Review - Rolling Stone",
            url: "https://www.rollingstone.com/music/music-album-reviews/fearless-252671/"
          },
          {
            name: "DeRulo Tops Hot 100, But Swift Swoops In With Record-Breaking Debut Sum - Billboard",
            url: "https://www.billboard.com/music/music-news/derulo-tops-hot-100-but-swift-swoops-in-with-record-breaking-debut-sum-266815/"
          }
        ]
      },
    },
    {
      slug: 'the-best-day',
      trackNumber: 12,
      trackTitle: 'The Best Day',
      youtubeId: 'KZeI9I875Ig', // oEmbed-verified official Taylor Swift channel
      release: 'Fearless',
      releaseDate: '2008-11-11',
      writers: ['Taylor Swift'],
      producers: ['Nathan Chapman', 'Taylor Swift'],
      note: 'Written and recorded in secret as a gift for her mom, who first heard it set to home movies — still the go-to Taylor Mother’s Day song.',
      summary:
        'A thank-you letter to her mother (with a verse for her dad and brother): the parent who drove her away from the mean girls and never said anything but kind words.',
      inspiration:
        'Written for Andrea Swift and kept secret until it was finished, premiering with a home-video montage.',
      themes: ['family', 'gratitude', 'childhood memory'],
      sourceUrl: 'https://en.wikipedia.org/wiki/The_Best_Day_(Taylor_Swift_song)',
      sources: [
        wiki(
          'The Best Day (Taylor Swift song)',
          'The_Best_Day_(Taylor_Swift_song)',
          'song article: family background',
        ),
        ALBUM,
      ],
      // Depth ledger #1364 (2026-07-28): the video/reveal story, live history,
      // chart/cert record, and the Taylor's Version re-recording — the stub's
      // "kept secret" line already covered the writing, so this fills in the
      // documented specifics around it.
      discussion: [
        'Swift has said the song was a "complete secret session" written from a five-year-old\'s perspective — "the way that I used to talk when I was 5" — down to lines like "getting cold and I\'ve got my big coat on." She revealed it to Andrea Swift on Christmas, synced to a home-video montage she\'d edited herself; Andrea "had no idea that it was me singing for the first half of the song" and "just broke down crying" once she realized. Beyond the mother-daughter verses, the song also thanks her father directly ("I have an excellent father") and recalls a specific childhood memory of Andrea driving her to a different town to help her forget a run of mean girls at school.',
        'A self-edited music video using the same childhood home-movie footage went out May 1, 2009 as a Big Machine Mother\'s Day promotion; the original track reached No. 3 on Bubbling Under Hot 100 Singles and No. 56 on Hot Country Songs despite never going to country radio, and was RIAA-certified Gold in July 2018. Swift performed it on the Fearless Tour (Evansville, April 2009; Moline, May 2010), an acoustic Red Tour set (Cleveland, April 2013) and the Reputation Stadium Tour (Santa Clara, May 2018, dedicated to mothers) — but has said she eventually dropped it from rotation because Andrea "kept breaking down" backstage whenever she heard it; it resurfaced once more as a surprise song on the Eras Tour, in Philadelphia on May 14, 2023, Mother\'s Day weekend.',
        'The 2021 Taylor\'s Version, produced with Christopher Rowe, charted lower (No. 19 Bubbling Under Hot 100, No. 45 Hot Country Songs) and arrived April 9, 2021 with its own new video on April 30 — a longer, four-minute cut spanning Swift\'s childhood into young adulthood, still built from family footage and still starring her parents and brother Austin. Critics have long singled it out among Fearless\'s deep cuts: The Boston Globe called it "the best song on Fearless," and Paste cited it as proof Swift\'s writing extended past romance into a plainly stated love song for her mother — the reputation that has made it her de facto Mother\'s Day standard ever since.',
      ],
      discussionSources: [
        {
          source_url: 'https://www.eonline.com/news/1257438/taylor-swift-pays-tribute-to-mom-andrea-with-unseen-home-movies-in-the-best-day-lyric-video',
          source_title: "Taylor Swift Pays Tribute to Mom Andrea With Unseen Home Movies in 'The Best Day' Lyric Video",
          publisher: 'E! News',
          source_type: 'reputable_press',
          accessed_at: '2026-07-28',
          reliability_score: 3,
          notes: 'the 2021 Taylor\'s Version video',
        },
        {
          source_url: 'https://www.songfacts.com/facts/taylor-swift/the-best-day',
          source_title: 'The Best Day by Taylor Swift',
          publisher: 'Songfacts',
          source_type: 'reputable_press',
          accessed_at: '2026-07-28',
          reliability_score: 3,
          notes: 'the Christmas reveal, five-year-old narrative voice, mean-girls memory, and the dropped-from-rotation account',
        },
        {
          source_url: 'https://en.wikipedia.org/wiki/The_Best_Day_(Taylor_Swift_song)',
          source_title: 'The Best Day (Taylor Swift song)',
          publisher: 'Wikipedia',
          source_type: 'wiki',
          accessed_at: '2026-07-28',
          reliability_score: 2,
          notes: 'chart peaks, RIAA certification, live-performance dates, and critical reception',
        },
      ],
      dossier: {
        whyItMatters: [
          "Fearless's quietest and most disarming song: a thank-you letter to Andrea Swift that Swift wrote and recorded in secret, then revealed on Christmas synced to a home-video montage she had edited herself. Where the album's singles chase romance, \"The Best Day\" drops the fairy tale entirely to name the actual people who raised her — a mother who once drove her to another town to outrun a run of mean girls, a father she singles out for praise, a little brother — and it has become her de facto Mother's Day standard ever since.",
          "It is the clearest early proof that Swift's gift was never only for heartbreak. Written from a child's vantage — \"the way that I used to talk when I was 5\" — it treats plain gratitude as a subject worth a whole song, and the fact that she kept it hidden until it was finished, so her mother wouldn't see it coming, is exactly the kind of gesture fans point to when they describe the family at the center of her story."
        ],
        meaning: {
          confirmed: [
            "Written solo by Swift and produced by Nathan Chapman and Swift, it is an autobiographical tribute to her mother, Andrea Swift, with a verse thanking her father and a memory of her younger brother, Austin.",
            "Swift kept the song a secret until it was finished and revealed it to Andrea on Christmas, playing it over a home-video montage she had edited; by her account Andrea did not realize at first that it was Taylor singing, then broke down crying.",
            "A self-edited music video using the same childhood home footage went out May 1, 2009 as a Mother's Day promotion; the original recording reached No. 3 on Bubbling Under Hot 100 Singles and No. 56 on Hot Country Songs without ever going to country radio, and was later certified Gold by the RIAA.",
            "Swift re-recorded it for Fearless (Taylor's Version) in 2021 with a new, longer family-footage video, and has returned to it live — including a surprise-song appearance on the Eras Tour in Philadelphia over Mother's Day weekend 2023."
          ],
          supported: [
            "Critics have repeatedly singled it out among Fearless's deep cuts — The Boston Globe once called it the best song on the album — citing it as evidence Swift could write a plainly stated love song for a parent as convincingly as she wrote about teenage romance.",
            "Swift has said she eventually rested the song live because Andrea kept breaking down backstage on hearing it, which is part of why its occasional returns register as events."
          ],
          fanTheories: [
            "Fans tend to read \"The Best Day\" as the emotional anchor of Fearless — the song that explains where the album's fearlessness comes from, and the reason its confidence never reads as arrogance."
          ]
        },
        connections: [
          {
            relatedId: "song:fifteen",
            label: "Fifteen",
            why: "The album's two unguarded autobiographies — \"The Best Day\" for her mother, \"Fifteen\" for her best friend; the two songs where Fearless drops the fairy tale and names real people."
          },
          {
            relatedId: "song:never-grow-up",
            label: "Never Grow Up",
            why: "The Speak Now companion from the other side — \"The Best Day\" thanks the parent who guarded a childhood, \"Never Grow Up\" is the one pleading with a child not to leave it."
          },
          {
            relatedId: "song:marjorie",
            label: "Marjorie",
            why: "The grown-up echo years later — the evermore tribute to her grandmother that turns the same family gratitude toward grief and memory."
          }
        ],
        sources: [
          {
            name: "The Best Day (Taylor Swift song) — Wikipedia",
            url: "https://en.wikipedia.org/wiki/The_Best_Day_(Taylor_Swift_song)",
            reliability_score: 2
          },
          {
            name: "The Best Day by Taylor Swift — Songfacts",
            url: "https://www.songfacts.com/facts/taylor-swift/the-best-day",
            reliability_score: 3
          }
        ]
      },
    },
    {
      slug: 'change',
      trackNumber: 13,
      trackTitle: 'Change',
      youtubeId: 'jwWR1cQTKyw', // oEmbed-verified official Taylor Swift channel
      release: 'Fearless',
      releaseDate: '2008-11-11',
      writers: ['Taylor Swift'],
      producers: ['Nathan Chapman', 'Taylor Swift'],
      isSingle: true,
      note: 'Written as an underdog anthem for her tiny label — released early as an AT&T Team USA song for the 2008 Beijing Olympics.',
      summary:
        'A fight song about believing the scrappy operation you belong to will win someday — the closing promise that whatever stands in the way will give.',
      inspiration:
        'Reportedly inspired by being on Big Machine, then a startup label competing against giants; its Olympics placement made it the album’s advance single.',
      themes: ['underdogs', 'perseverance', 'victory'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Change_(Taylor_Swift_song)',
      sources: [
        wiki(
          'Change (Taylor Swift song)',
          'Change_(Taylor_Swift_song)',
          'song article: Big Machine and Olympics background',
        ),
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "The song Swift wrote about her own underdog fight — being signed to Big Machine, a brand-new label with no money going up against the majors — and it doubles as the album's most improbable origin story. It was released early, in August 2008, as part of the AT&T Team USA soundtrack for the Beijing Olympics, months before Fearless itself arrived. A private label anthem became, briefly, a national one, playing under NBC's Olympic highlight reels with its proceeds going to the U.S. Olympic team.",
          "As the closing track of Fearless, \"Change\" is where the album stops narrating romance and makes a promise instead: that the scrappy operation you belong to will win, that the barriers in front of it will give way. It is the earliest example of a mode Swift returns to for the rest of her career — the defiant, we-were-doubted-and-we-won anthem — and hearing it as track thirteen recasts the whole record as a bet that paid off."
        ],
        meaning: {
          confirmed: [
            "Written solo by Swift and produced by Nathan Chapman and Swift; she has said it was inspired by being signed to Big Machine Records when it was a fledgling startup competing against far larger labels.",
            "It was released on Aug. 8, 2008 to promote the AT&T Team USA Soundtrack for the U.S. team at the 2008 Beijing Olympics, and was used in NBC's Olympic highlight coverage that month — an advance release ahead of Fearless (Nov. 11, 2008).",
            "The song peaked at No. 10 on the Billboard Hot 100, No. 21 on the Pop 100 and No. 57 on Hot Country Songs; proceeds from the Olympic soundtrack were donated to the U.S. Olympic team.",
            "It closes the standard edition of Fearless as its thirteenth track; the music video, directed by Shawn Robbins, shows Swift performing with a band, with an alternate cut incorporating footage of the U.S. Olympic team."
          ],
          supported: [
            "The lyric's fight-song register — belief, perseverance, an inevitable victory — reads as autobiography aimed at a label's long odds rather than at a romance, which sets it apart from everything around it on the album.",
            "Its Olympic placement gave Swift an early taste of a song functioning as a national-event soundtrack, a scale she would later reach routinely."
          ],
          fanTheories: [
            "Fans often hear \"Change\" retroactively as a mission statement for the whole Big Machine era — and, after the 2019 masters dispute and the Taylor's Version re-recordings, as an unintentionally ironic one, given how that underdog story with the label ended."
          ]
        },
        connections: [
          {
            relatedId: "song:long-live",
            label: "Long Live",
            why: "The Speak Now victory lap to this song's opening bet — \"Change\" promises the barriers will give way, \"Long Live\" celebrates the night they did."
          },
          {
            relatedId: "song:mean",
            label: "Mean",
            why: "The other early underdog-answers-the-doubters song — \"Change\" against the majors, \"Mean\" against a specific critic, both certain the giants don't get the last word."
          },
          {
            relatedId: "song:love-story",
            label: "Love Story",
            why: "Fearless's two advance singles that broke the album before it arrived — \"Love Story\" the crossover smash, \"Change\" the Olympic-soundtrack curveball."
          }
        ],
        sources: [
          {
            name: "Change (Taylor Swift song) — Wikipedia",
            url: "https://en.wikipedia.org/wiki/Change_(Taylor_Swift_song)",
            reliability_score: 2
          },
          {
            name: "Change by Taylor Swift — Songfacts",
            url: "https://www.songfacts.com/facts/taylor-swift/change",
            reliability_score: 3
          }
        ]
      },
    },
    {
      slug: 'jump-then-fall',
      trackNumber: 14,
      trackTitle: 'Jump Then Fall',
      youtubeId: 'vUHDR6Rg3Y4', // oEmbed-verified official Taylor Swift channel
      release: 'Fearless (Platinum Edition)',
      releaseDate: '2009-10-26',
      writers: ['Taylor Swift'],
      producers: ['Nathan Chapman', 'Taylor Swift'],
      note: 'The sunniest of the Platinum Edition additions — all butterflies, no warnings.',
      summary:
        'An invitation to skip the cautious phase entirely: she promises to catch someone who is willing to fall first.',
      inspiration: null,
      themes: ['infatuation', 'trust', 'joy'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Fearless_(Taylor_Swift_album)',
      sources: [ALBUM],
    },
    {
      slug: 'untouchable',
      trackNumber: 15,
      trackTitle: 'Untouchable',
      youtubeId: '8bNlGwnEUAs', // oEmbed-verified official Taylor Swift channel
      release: 'Fearless (Platinum Edition)',
      releaseDate: '2009-10-26',
      writers: ['Cary Barlowe', 'Nathan Barlowe', 'Tommy Lee James', 'Taylor Swift'],
      producers: ['Nathan Chapman', 'Taylor Swift'],
      note: 'The rare Taylor cover: a Luna Halo rock song she rearranged so completely into a dreamy waltz that she earned a writing credit.',
      summary:
        'Longing for someone permanently out of reach, rendered as a starlit trance — distance as the whole romance.',
      inspiration:
        'Originally by the band Luna Halo; Swift’s radical rearrangement is the documented story here — her version bears little resemblance to the original.',
      themes: ['unattainable love', 'yearning', 'dream logic'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Fearless_(Taylor_Swift_album)',
      sources: [ALBUM, TV],
    },
    {
      slug: 'come-in-with-the-rain',
      trackNumber: 17,
      trackTitle: 'Come In with the Rain',
      youtubeId: 'ePjcjLRHPOo', // oEmbed-verified official Taylor Swift channel
      release: 'Fearless (Platinum Edition)',
      releaseDate: '2009-10-26',
      writers: ['Taylor Swift', 'Liz Rose'],
      producers: ['Nathan Chapman', 'Taylor Swift'],
      note: 'A Platinum Edition slow-burner about keeping a way back in for someone you have stopped chasing.',
      summary:
        'She is done fighting for someone’s attention but not done hoping — surrender that still leaves a door unlocked.',
      inspiration: null,
      themes: ['resignation', 'quiet hope', 'letting go'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Fearless_(Taylor_Swift_album)',
      sources: [ALBUM],
    },
    {
      slug: 'superstar',
      trackNumber: 18,
      trackTitle: 'Superstar',
      youtubeId: 'IsCik8wznlU', // oEmbed-verified official Taylor Swift channel
      release: 'Fearless (Platinum Edition)',
      releaseDate: '2009-10-26',
      writers: ['Taylor Swift', 'Liz Rose'],
      producers: ['Nathan Chapman', 'Taylor Swift'],
      note: 'A fan-in-the-front-row daydream about loving someone famous — written before she became the superstar in everyone else’s version.',
      summary:
        'A crush on a rock star from the crowd: invisible to him by definition, devoted anyway — an inversion fans love given how her own fame turned out.',
      inspiration: null,
      themes: ['celebrity crushes', 'distance', 'daydreams'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Fearless_(Taylor_Swift_album)',
      sources: [ALBUM],
    },
    {
      slug: 'the-other-side-of-the-door',
      trackNumber: 19,
      trackTitle: 'The Other Side of the Door',
      youtubeId: '425n1NoRtgA', // oEmbed-verified official Taylor Swift channel
      release: 'Fearless (Platinum Edition)',
      releaseDate: '2009-10-26',
      writers: ['Taylor Swift'],
      producers: ['Nathan Chapman', 'Taylor Swift'],
      note: 'The Platinum cut about telling someone to go while hoping he will not — with a bridge that explodes exactly the way the argument did.',
      summary:
        'A post-fight standoff where pride says one thing and the heart means the opposite; she wants the grand gesture, not the silence.',
      inspiration: null,
      themes: ['stubbornness', 'push and pull', 'grand gestures'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Fearless_(Taylor_Swift_album)',
      sources: [ALBUM],
    },
    {
      slug: 'today-was-a-fairytale',
      trackNumber: 20,
      trackTitle: 'Today Was a Fairytale',
      youtubeId: 'xSWVPqnKcXQ', // oEmbed-verified official Taylor Swift channel
      release: "Valentine's Day soundtrack / Fearless (Taylor's Version)",
      releaseDate: '2010-01-19',
      writers: ['Taylor Swift'],
      producers: ['Nathan Chapman', 'Taylor Swift'],
      singleReleaseDate: '2010-01-19',
      note: 'Cut for the Valentine’s Day movie (which she also acted in), it debuted at No. 2 on the Hot 100 — then finally joined the album family on Fearless (Taylor’s Version).',
      summary:
        'A perfect ordinary date replayed in storybook terms — the thesis that magic is a Tuesday afternoon with the right person.',
      inspiration:
        'Recorded for the 2010 film Valentine’s Day, in which Swift had a cameo; its Hot 100 debut set a then-record for her.',
      themes: ['storybook romance', 'living in the moment', 'giddiness'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Today_Was_a_Fairytale',
      sources: [
        wiki(
          'Today Was a Fairytale',
          'Today_Was_a_Fairytale',
          'song article: soundtrack origin and chart debut',
        ),
        TV,
      ],
      dossier: {
        whyItMatters: [
          "Billboard's February 5, 2010 review called it a new song written for the film Valentine's Day, arriving on the heels of Fearless winning album of the year at the Grammys, and noted its lyrics lean on sweeping emotion rather than the specific, youth-focused imagery of singles like 'Fifteen' and 'You Belong With Me.'",
          "Billboard's Eras Tour surprise-song list reports Swift played it at the piano on the second of three Houston shows in April 2023, with a dedication to the crowd."
        ],
        meaning: {
          confirmed: [
            "Before playing it at the second Houston Eras Tour show, Swift told the crowd, 'You make every day on this tour feel like a fairytale,' as quoted by Billboard. She also said, Billboard reported, that the tour had basically become her 'entire personality.'"
          ],
          supported: [
            "Billboard's reviewer heard 'growing maturity' in her vocals and framed the song as one that could help her reach an even broader audience. That is the reviewer's assessment."
          ]
        },
        live: [
          {
            date: "April 22, 2023",
            event: "The Eras Tour, Houston (NRG Stadium)",
            note: "Billboard lists it as a piano surprise song, noting it was originally on the soundtrack of the 2010 film Valentine's Day."
          }
        ],
        sources: [
          {
            name: "Taylor Swift, \"Today Was a Fairytale\" - Billboard",
            url: "https://www.billboard.com/articles/review/1069774/taylor-swift-today-was-a-fairytale"
          },
          {
            name: "All the Surprise Songs Taylor Swift Performed on The Eras Tour - Billboard",
            url: "https://www.billboard.com/lists/taylor-swift-eras-tour-surprise-songs/"
          }
        ]
      },
    },
    {
      slug: 'you-all-over-me',
      trackNumber: 21,
      trackTitle: 'You All Over Me',
      youtubeId: '1uKi3ZD75RE', // oEmbed-verified official Taylor Swift - Topic channel
      release: "Fearless (Taylor's Version) — From The Vault",
      releaseDate: '2021-04-09',
      writers: ['Taylor Swift', 'Scooter Carusoe'],
      producers: ['Taylor Swift', 'Aaron Dessner'],
      isFromTheVault: true,
      isSingle: true,
      note: 'The first From The Vault song ever released — a 2008 castoff with Maren Morris harmonies, previewing the whole re-recording project.',
      summary:
        'Being clean but not new: a breakup leaves a residue that outlasts every attempt to move on. Wiser and wearier than anything that made the 2008 cut.',
      inspiration:
        'Written for the original Fearless and left off; released March 2021 with Maren Morris as the debut vault track.',
      themes: ['lingering heartbreak', 'memory', 'experience as scar tissue'],
      sourceUrl: 'https://en.wikipedia.org/wiki/You_All_Over_Me',
      sources: [
        wiki('You All Over Me', 'You_All_Over_Me', 'song article: vault release details'),
        TV,
      ],
      dossier: {
        whyItMatters: [
          "The first previously unheard 'From the Vault' song Swift released, ahead of Fearless (Taylor's Version). Rolling Stone and Billboard both reported it arrived at midnight on March 26, 2021, with Maren Morris on backing vocals, following Swift's fully remade 'Love Story'. Swift announced it on Twitter the Wednesday before and teased a snippet on Good Morning America on Thursday morning.",
          "It also set the template for the vault releases: new songs written in the original era, finished with a current-day collaborator. Billboard reported the song was dreamed up during sessions for the 2008 Fearless album and that it was one of six never-before-released songs on the re-recording."
        ],
        meaning: {
          confirmed: [
            "Announcing it, Swift tweeted (as quoted by Rolling Stone) that one thing she was loving about the From the Vault songs is that they have never been heard, so she can experiment, play, and even include some of her favorite artists, and that she was excited to have Maren Morris singing background vocals on this one."
          ],
          supported: [
            "Rolling Stone and Billboard both report it was produced by Aaron Dessner and written by Swift with Scooter Carusoe.",
            "Rolling Stone described it as a mid-tempo, melancholy song about the struggle to move on after a relationship ends, with Morris on the lower harmonies. That is the outlet's description of the song, not a statement from Swift about its subject.",
            "Billboard noted it was the first recorded collaboration between Swift and Morris, though far from their first interaction."
          ],
          fanTheories: [
            "Because the song dates from the original Fearless era, fans tend to read it against Swift's teenage relationships. None of the sources cited here has Swift naming anyone, and this guide does not either."
          ]
        },
        live: [
          {
            date: "June 3, 2023",
            event: "The Eras Tour, Chicago",
            note: "Taste of Country reported that Morris joined Swift for a surprise live performance of the song, each playing an acoustic guitar. Swift told the crowd the two had not shared a stage since the Reputation Tour."
          }
        ],
        connections: [
          {
            relatedId: "song:mr-perfectly-fine",
            label: "Mr. Perfectly Fine",
            why: "The next From the Vault song Swift released ahead of the album, on April 7, 2021."
          },
          {
            relatedId: "song:thats-when",
            label: "That's When",
            why: "The vault duet with Keith Urban; Rolling Stone's April 9 piece on that track notes the album's other vault collaboration is this one, with Morris."
          }
        ],
        voices: [
          {
            who: "Taylor Swift",
            context: "Introducing Morris onstage in Chicago, June 2023, as reported by Taste of Country",
            note: "She called Morris one of her favorite artists and said everything she does is 'so thoughtful, and so brilliant.'"
          }
        ],
        sources: [
          {
            name: "Hear Taylor Swift's 'You All Over Me' With Maren Morris - Rolling Stone",
            url: "https://www.rollingstone.com/music/music-news/taylor-swift-you-all-over-me-maren-morris-1146967/"
          },
          {
            name: "Taylor Swift Releases 'You All Over Me (From the Vault)': Stream It Now - Billboard",
            url: "https://www.billboard.com/music/country/taylor-swift-you-all-over-me-from-the-vault-stream-maren-morris-9546651/"
          },
          {
            name: "A Timeline of Taylor Swift & Maren Morris' Friendship - Billboard",
            url: "https://www.billboard.com/music/country/taylor-swift-maren-morris-timeline-9546540/"
          },
          {
            name: "WATCH: Maren Morris Joins Taylor Swift For a Surprise Onstage Duet in Chicago - Taste of Country",
            url: "https://tasteofcountry.com/maren-morris-taylor-swift-you-all-over-me-chicago/"
          }
        ]
      },
    },
    {
      slug: 'mr-perfectly-fine',
      trackNumber: 22,
      trackTitle: 'Mr. Perfectly Fine',
      youtubeId: 'rFjJs6ZjPe8', // oEmbed-verified official Taylor Swift channel
      release: "Fearless (Taylor's Version) — From The Vault",
      releaseDate: '2021-04-09',
      writers: ['Taylor Swift'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      isFromTheVault: true,
      isSingle: true,
      note: 'The vault’s sharpest 2008-era kiss-off — a boy who moved on suspiciously fast, skewered with the Mr.-titles gimmick.',
      summary:
        'A catalog of an offhandedly unkind ex’s personas, from charming to checked-out — teenage Swift already perfecting the receipts-song format.',
      inspiration:
        'Written in the Fearless era and shelved until 2021; Swift has not named the song’s subject.',
      themes: ['double standards in moving on', 'wit as armor', 'receipts'],
      fanLore:
        'Fan reading (contested, unconfirmed): the song’s subject has been debated since release.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Mr._Perfectly_Fine',
      sources: [
        wiki(
          'Mr. Perfectly Fine',
          'Mr._Perfectly_Fine',
          'song article: vault context and reception',
        ),
        TV,
      ],
      dossier: {
        whyItMatters: [
          "A vault song from the Fearless re-recording, and the second 'From the Vault' track released ahead of the album. CNN reported Swift surprise-released it on April 7, 2021, ahead of the Friday debut of Fearless (Taylor's Version); Billboard noted the only earlier vault release was 'You All Over Me' with Maren Morris.",
          "The rollout was a game. Variety reported that Swift first teased the vault titles as scrambled anagrams, then posted the full track list after fans cracked the codes, writing 'You cracked the codes and guessed all the From The Vault titles.'"
        ],
        meaning: {
          confirmed: [
            "Announcing the song on Twitter, Swift joked about two eras at once: in 2020 she was writing songs based in fiction to avoid drama and feeling pretty grown up, while her '2008 music from the vault' was demanding to be released. That dates the song to the Fearless era in her own words.",
            "Swift released it on Wednesday, April 7, 2021, per Billboard, with the full album due that Friday."
          ],
          supported: [
            "Billboard heard it as a classic Fearless-era tale of romantic woe, coming after the character-driven folklore and evermore: the narrator runs through the epithets for a man who is all polish and good timing before changing his mind. That is the outlet's description, not an account of the song's subject."
          ],
          fanTheories: [
            "Fans have long attached the song to a specific teenage-era relationship. Swift has not named anyone in the sources cited here, and this guide does not either."
          ]
        },
        connections: [
          {
            relatedId: "song:you-all-over-me",
            label: "You All Over Me",
            why: "Billboard noted this was the first 'From the Vault' song released, with Maren Morris on background vocals, before Swift surprise-released this one."
          },
          {
            relatedId: "song:thats-when",
            label: "That's When",
            why: "Variety confirmed Keith Urban is a full duet partner on this vault track from the same release."
          },
          {
            relatedId: "song:we-were-happy",
            label: "We Were Happy",
            why: "Variety confirmed Urban also contributes harmonies to this vault track."
          }
        ],
        voices: [
          {
            who: "Taylor Swift",
            context: "Announcing the song on Twitter, April 7, 2021, as quoted by Billboard",
            note: "She joked that her 2020 self was writing fiction to avoid drama while her 2008 vault music demanded release."
          }
        ],
        sources: [
          {
            name: "Taylor Swift Kisses Off 'Mr. Perfectly Fine' in Latest 'From the Vault' Release: Listen - Billboard",
            url: "https://www.billboard.com/music/pop/taylor-swift-mr-perfectly-fine-9552574/"
          },
          {
            name: "Taylor Swift surprise releases second 'From the Vault' song, 'Mr. Perfectly Fine' - CNN",
            url: "https://www.cnn.com/2021/04/07/entertainment/taylor-swift-surprise-song/index.html"
          },
          {
            name: "Taylor Swift Reveals Track List for 'Fearless (Taylor's Version)'; Keith Urban Delighted to 'Join the Band' - Variety",
            url: "https://variety.com/2021/music/news/taylor-swift-fearless-bonus-track-titles-anagrams-1234943302/"
          }
        ]
      },
    },
    {
      slug: 'we-were-happy',
      trackNumber: 23,
      trackTitle: 'We Were Happy',
      youtubeId: 'seU5y5EgIwk', // oEmbed-verified official Taylor Swift channel
      release: "Fearless (Taylor's Version) — From The Vault",
      releaseDate: '2021-04-09',
      writers: ['Taylor Swift', 'Liz Rose'],
      producers: ['Taylor Swift', 'Aaron Dessner'],
      isFromTheVault: true,
      note: 'A Liz Rose co-write from the vault that grieves the good version of a relationship — the happiness itself is what hurts to remember.',
      summary:
        'Instead of cataloging the ending, she catalogs the golden middle: farm fields, big plans, a love that worked right up until it did not.',
      inspiration: null,
      themes: ['grieving the good times', 'nostalgia', 'quiet loss'],
      sourceUrl: "https://en.wikipedia.org/wiki/Fearless_(Taylor's_Version)",
      sources: [TV],
    },
    {
      slug: 'thats-when',
      trackNumber: 24,
      trackTitle: "That's When",
      youtubeId: 'aOa6D6ku3dM', // oEmbed-verified official Taylor Swift channel
      release: "Fearless (Taylor's Version) — From The Vault",
      releaseDate: '2021-04-09',
      writers: ['Taylor Swift', 'Brad Warren', 'Brett Warren'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      isFromTheVault: true,
      note: 'A conversation duet with Keith Urban — an apology and its answer, traded verse by verse.',
      summary:
        'Two people who asked for space negotiate the way back: he asks when he can return, she answers with every when she has.',
      inspiration:
        'Recorded with Keith Urban for the vault; Swift was Urban\'s opening act during the Fearless era, closing an old loop.',
      themes: ['reconciliation', 'forgiveness', 'timing'],
      sourceUrl: "https://en.wikipedia.org/wiki/That's_When",
      sources: [wiki("That's When", "That's_When", 'song article: Urban collaboration'), TV],
      dossier: {
        whyItMatters: [
          "Variety called Keith Urban a full-on duet partner on this vault track, and Rolling Stone described the structure as a conversation: Swift sings the first verse and chorus, Urban arrives for the second verse, and they harmonize together on the chorus. Urban also sings harmonies on 'We Were Happy'.",
          "Rolling Stone reported Swift wrote it early in her career with the sibling songwriting duo the Warren Brothers, and co-produced the new recording with Jack Antonoff."
        ],
        meaning: {
          confirmed: [
            "Revealing the track list on Twitter on April 3, 2021, Swift said she was honored that Urban was part of the project, duetting on 'That's When' and singing harmonies on 'We Were Happy.' She said she was his opening act during the Fearless album era and that his music has inspired her endlessly. Both Rolling Stone and Variety quote the post."
          ],
          supported: [
            "Rolling Stone's April 3 report said the track was originally written during the sessions for the 2008 Fearless album.",
            "Rolling Stone's April 9 review of the release called it an introspective retelling of a romance at the brink. That is the outlet's description of the song, not a statement from Swift about its subject."
          ]
        },
        connections: [
          {
            relatedId: "song:we-were-happy",
            label: "We Were Happy",
            why: "Urban's other appearance on the album: Rolling Stone and Variety both report he sings harmonies on that vault track."
          },
          {
            relatedId: "song:you-all-over-me",
            label: "You All Over Me",
            why: "The other vault track built around a country guest, with Maren Morris on backing vocals; Rolling Stone's April 9 review mentions the two together."
          }
        ],
        voices: [
          {
            who: "Keith Urban",
            context: "Tweeting about the news, as quoted by Variety, April 2021",
            note: "He wrote that Jack Antonoff and Aaron Dessner asked if he would join their band and he said 'hell yes,' and that he and Swift 'got to sing together and were so happy.'"
          }
        ],
        sources: [
          {
            name: "Taylor Swift Reveals 'Fearless (Taylor's Version)' Track List, Including Keith Urban Duet - Rolling Stone",
            url: "https://www.rollingstone.com/music/music-news/taylor-swift-fearless-taylors-version-track-list-keith-urban-1150599/"
          },
          {
            name: "Taylor Swift Duets With Keith Urban on 'From the Vault' Track 'That's When' - Rolling Stone",
            url: "https://www.rollingstone.com/music/music-country/taylor-swift-fearless-keith-urban-thats-when-1153656/"
          },
          {
            name: "Taylor Swift Reveals Track List for 'Fearless (Taylor's Version)'; Keith Urban Delighted to 'Join the Band' - Variety",
            url: "https://variety.com/2021/music/news/taylor-swift-fearless-bonus-track-titles-anagrams-1234943302/"
          }
        ]
      },
    },
    {
      slug: 'dont-you',
      trackNumber: 25,
      trackTitle: "Don't You",
      youtubeId: 'dHdAN4FXzmc', // oEmbed-verified official Taylor Swift channel
      release: "Fearless (Taylor's Version) — From The Vault",
      releaseDate: '2021-04-09',
      writers: ['Taylor Swift', 'Tommy Lee James'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      isFromTheVault: true,
      note: 'The dreamiest vault production — running into an ex who acts like nothing happened, and hating how well it works on you.',
      summary:
        'A chance encounter with someone who broke her heart, and the unfair chemistry that survives the breakup; she asks him not to smile at her like that.',
      inspiration: null,
      themes: ['unresolved feelings', 'chance encounters', 'self-protection'],
      sourceUrl: "https://en.wikipedia.org/wiki/Fearless_(Taylor's_Version)",
      sources: [TV],
    },
    {
      slug: 'bye-bye-baby',
      trackNumber: 26,
      trackTitle: 'Bye Bye Baby',
      youtubeId: 'yuFuwXd-B9E', // oEmbed-verified official Taylor Swift channel
      release: "Fearless (Taylor's Version) — From The Vault",
      releaseDate: '2021-04-09',
      writers: ['Taylor Swift', 'Liz Rose'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      isFromTheVault: true,
      note: 'The vault’s closing exhale — a goodbye that is sadder than it is angry, ending the expanded Fearless on acceptance.',
      summary:
        'The relationship is over and nobody is screaming; she watches the whole future they planned drive away and lets it.',
      inspiration: null,
      themes: ['acceptance', 'goodbyes', 'what might have been'],
      sourceUrl: "https://en.wikipedia.org/wiki/Fearless_(Taylor's_Version)",
      sources: [TV],
    },
];

export default {
  eraSlug: 'fearless',
  tracks: TRACKS,
};
