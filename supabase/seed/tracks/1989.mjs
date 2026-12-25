// Vault track guide — 1989 era (1989 2014 / Taylor's Version 2023, including
// From The Vault). Original prose only — never lyrics; unconfirmed readings
// are labeled. Provenance per docs/content/content-audit-2026-07-08.md §5
// (URLs verified 2026-07-08).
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
  '1989 (album)',
  '1989_(album)',
  'album article: release facts, credits, and cited interviews',
);
const TV = wiki(
  "1989 (Taylor's Version)",
  "1989_(Taylor's_Version)",
  're-recording article: vault-track credits and release facts',
);

export default {
  eraSlug: '1989',
  tracks: [
    {
      slug: 'welcome-to-new-york',
      trackNumber: 1,
      trackTitle: 'Welcome to New York',
      youtubeId: 'FsGdznlfE2U', // oEmbed-verified official Taylor Swift channel
      release: '1989',
      releaseDate: '2014-10-27',
      writers: ['Taylor Swift', 'Ryan Tedder'],
      producers: ['Taylor Swift', 'Ryan Tedder', 'Noel Zancanella'],
      isSingle: true,
      note: 'The synth-doors-flung-open opener about her 2014 move to Manhattan — proceeds went to NYC public schools after the city made her a (much-debated) tourism ambassador.',
      summary:
        'Arrival as rebirth: a new city where nobody knows the old narrative and everyone came to reinvent themselves — the sound of the country exit finalized.',
      inspiration:
        'Confirmed autobiography: written about relocating to New York City, whose energy she credited as the album’s starting gun; she donated its sales to NYC public schools.',
      themes: ['reinvention', 'city as fresh start', 'optimism'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Welcome_to_New_York_(song)',
      sources: [
        wiki(
          'Welcome to New York (song)',
          'Welcome_to_New_York_(song)',
          'song article: NYC context and donation',
        ),
        ALBUM,
        {
          source_url: 'https://abcnews.go.com/Entertainment/taylor-swift-donate-york-proceeds-nyc-public-schools/story?id=26545696',
          source_title: "Taylor Swift to Donate 'Welcome to New York' Proceeds to NYC Public Schools",
          publisher: 'ABC News',
          source_type: 'reputable_press',
          accessed_at: '2026-07-24',
          reliability_score: 4,
          notes: "'Global Welcome Ambassador' title; the October 29, 2014 proceeds pledge on The View",
        },
        {
          source_url: 'https://www.forbes.com/sites/ellenkilloran/2015/02/24/taylor-swift-donates-50000-of-welcome-to-new-york-proceeds-to-nyc-schools/',
          source_title: "Taylor Swift Donates $50,000 Of 'Welcome To New York' Proceeds To NYC Schools",
          publisher: 'Forbes',
          source_type: 'reputable_press',
          accessed_at: '2026-07-24',
          reliability_score: 4,
          notes: 'the $50,000 gift to the NYC Department of Education, confirmed via a public-records request',
        },
      ],
      dossier: {
        whyItMatters: [
          "The synth-doors-flung-open opener of 1989 and one of its most-debated tracks. Issued for download via iTunes on October 20, 2014 — a week ahead of the album — it reached No. 48 on the Billboard Hot 100 as a promotional single and is RIAA-certified platinum. Swift donated its proceeds to the New York City Department of Education, after NYC & Company named her the city's 'Global Welcome Ambassador' in October 2014.",
          "That ambassador title is the source of the song's lasting controversy — and the 'boys and boys and girls and girls' line made it, for many listeners, an early marker of LGBTQ+ visibility in her catalog. 'Welcome to New York (Taylor's Version)' arrived on 1989 (Taylor's Version) on October 27, 2023.",
        ],
        meaning: {
          confirmed: [
            "Written by Swift with Ryan Tedder and produced by Swift, Tedder and Noel Zancanella. Swift recruited Tedder for 1989 and first reached him with a Voice Memo; wanting a 'very 1980s' sound he built the track on a Juno-106 synthesizer, finishing a first draft in about three hours and cutting several more versions while touring in Switzerland.",
            "Swift pledged the single's proceeds to New York City public schools on The View (October 29, 2014); the gift was later confirmed at $50,000 to the NYC Department of Education via a public-records request.",
          ],
          supported: [
            "The line 'you can want who you want / boys and boys and girls and girls' was read by several outlets as a gesture of support for diversity and LGBTQ+ people — notable, one music scholar argued, precisely because Swift was then seen as politically silent. Swift and her team did not frame it that way at release, and no contemporaneous GLAAD statement about the song is on record; her documented LGBTQ+ advocacy (the 'You Need to Calm Down' era, a 2020 GLAAD Vanguard Award) came later.",
            "Critical reception was mixed for an album opener: reviewers often knocked the lyric as an unsophisticated, touristy portrait of the city — PopMatters called it both 'undeniably catchy' and 'completely unlistenable' while allowing it worked because 'it's a manifesto, not an overture' — and some publications dismissed the song as a 'gentrification anthem.' The ambassador role sharpened it: as a recent transplant she was branded a 'carpetbagger' with more in common with the tourists she was selling the city to.",
          ],
        },
        live: [
          {
            date: '2015',
            event: 'The 1989 World Tour',
            note: 'The show opener throughout the tour.',
          },
          {
            date: 'July 20, 2018',
            event: 'Reputation Stadium Tour — surprise song',
            note: 'Performed as a surprise song at East Rutherford, New Jersey.',
          },
          {
            date: 'May 28, 2023 & May 18, 2024',
            event: 'The Eras Tour — surprise song',
            note: 'A surprise-song pick at East Rutherford (May 28, 2023) and reprised as a piano 1989 mashup in Stockholm (May 18, 2024); it otherwise left her main sets after the 1989 cycle.',
          },
        ],
        connections: [
          {
            relatedId: 'moment:vault-1989-new-york-names-her-its-global-welcome-ambassador',
            label: 'New York names her its Global Welcome Ambassador',
            why: "The tourism-ambassador appointment this song is inseparable from — the honor, and the 'carpetbagger' backlash it drew.",
          },
          {
            relatedId: 'moment:vault-red-welcome-to-new-york-with-the-proceeds-going-to-the-citys-sch',
            label: "The proceeds go to NYC's schools",
            why: "Where the money went: Swift's $50,000 gift of the single's proceeds to the New York City Department of Education.",
          },
          {
            relatedId: 'song:clean',
            label: 'Clean',
            why: "The album's closing bookend to this opener — 'Welcome to New York' is arrival as a fresh start, 'Clean' is finally washing the old life out at the record's end.",
          },
        ],
        sources: [
          { name: 'Welcome to New York (song) — Wikipedia', url: 'https://en.wikipedia.org/wiki/Welcome_to_New_York_(song)' },
          { name: "Taylor Swift to Donate 'Welcome to New York' Proceeds to NYC Public Schools — ABC News", url: 'https://abcnews.go.com/Entertainment/taylor-swift-donate-york-proceeds-nyc-public-schools/story?id=26545696' },
          { name: "Taylor Swift Donates $50,000 of 'Welcome to New York' Proceeds to NYC Schools — Forbes", url: 'https://www.forbes.com/sites/ellenkilloran/2015/02/24/taylor-swift-donates-50000-of-welcome-to-new-york-proceeds-to-nyc-schools/' },
        ],
      },
    },
    {
      slug: 'blank-space',
      trackNumber: 2,
      trackTitle: 'Blank Space',
      youtubeId: 'e-ORhEE9VVg', // oEmbed-verified official Taylor Swift channel
      release: '1989',
      releaseDate: '2014-10-27',
      writers: ['Taylor Swift', 'Max Martin', 'Shellback'],
      producers: ['Max Martin', 'Shellback'],
      singleReleaseDate: '2014-11-10',
      note: 'The satire that ate the tabloid caricature — she played the maneater the press invented, and the joke went to No. 1 for seven weeks.',
      summary:
        'A parody self-portrait of the serial-dating psycho the media described: if that is the character they want, she will write it better than they can. The mansion-wrecking video sealed the bit.',
      inspiration:
        'Reported intent: Taylor is widely described as building the song from the media’s jet-setting man-collector caricature of her, treating it as a comic character study.',
      themes: ['satire of celebrity narrative', 'media caricature', 'control of the joke'],
      easterEggs:
        'The misheard Starbucks-lovers line became one of pop’s most famous mondegreens — acknowledged by Swift and even her mother.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Blank_Space',
      sources: [
        wiki('Blank Space', 'Blank_Space', 'song article: satire framing and chart run'),
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "\"Blank Space\" is the pivot point of Taylor Swift's 2014 reinvention: the second single from 1989, the album where she formally left country music behind for full-throttle pop. Rather than deny or rebut the years of tabloid coverage casting her as a serial dater cycling through famous boyfriends, Swift took the caricature and performed it back at the media, turning a narrative that had been used against her into a commercial and critical triumph — it spent seven weeks at No. 1 on the Billboard Hot 100 and became one of the best-selling singles of 2015.",
          "The song matters to Swift's larger artistic story because it marked a turn toward self-aware, winking songwriting about her own public image rather than straightforward diary-style confession — a mode she would return to repeatedly in later eras (from 'Look What You Made Me Do' to 'Anti-Hero'). It also cemented her creative partnership with Max Martin and Shellback, who co-wrote and produced it, and became one of her signature live staples, appearing on the 1989 World Tour, the Reputation Stadium Tour, and the Eras Tour."
        ],
        meaning: {
          confirmed: [
            "Swift has said publicly that media criticism of her personal life has repeatedly served as a creative prompt for her songwriting, specifically citing that a song like 'Blank Space' would not exist without the press narrative that reduced her to a slideshow of ex-boyfriends.",
            "Swift and her co-writers approached the song as a heightened, satirical 'revenge fantasy' persona piece rather than a literal self-portrait, deliberately exaggerating the 'crazy girlfriend' trope for effect."
          ],
          supported: [
            "Critics and commentators broadly read 'Blank Space' as a satire of Swift's own tabloid image as a 'serial dater,' with the narrator's over-the-top instability functioning as a parody of how the press characterized her rather than genuine autobiography.",
            "The song is widely understood as a turning point in how Swift was perceived publicly — shifting her image from a woman seen as a passive subject of gossip to an artist demonstrated to be in full control of her own narrative and savvy about how that narrative gets constructed.",
            "The Joseph Kahn-directed music video, which depicts Swift as an increasingly unhinged, wealthy femme fatale wrecking her boyfriend's car and mansion, is generally interpreted as visually amplifying the song's satirical intent to the point of near self-parody."
          ]
        },
        connections: [
          {
            relatedId: "song:style",
            label: "Style",
            why: "Both songs come from the Max Martin/Shellback-produced run on 1989 and deal with romantic reputation and repetition, contrasting Blank Space's satirical instability with Style's more wistful inevitability."
          },
          {
            relatedId: "song:look-what-you-made-me-do",
            label: "Look What You Made Me Do",
            why: "A later-era sequel in spirit: Swift again weaponizes a media-assigned villain persona, this time in response to a different public feud, continuing the self-aware performance strategy she debuted with Blank Space."
          },
          {
            relatedId: "song:anti-hero",
            label: "Anti-Hero",
            why: "Both tracks turn public perception of Swift into pointed, semi-comic self-caricature, though Anti-Hero trades outward satire for a more inward, self-critical lens."
          },
          {
            relatedId: "song:shake-it-off",
            label: "Shake It Off",
            why: "Released as 1989's lead single just before Blank Space, it tackles the same problem of tabloid narrative control with a lighter, more defiant tone, forming a one-two thematic punch at the top of the album's rollout."
          }
        ],
        sources: [
          { name: "Blank Space - Wikipedia", url: "https://en.wikipedia.org/wiki/Blank_Space" },
          { name: "1989 (album) - Wikipedia", url: "https://en.wikipedia.org/wiki/1989_(album)" },
          { name: "List of songs by Taylor Swift - Wikipedia", url: "https://en.wikipedia.org/wiki/List_of_songs_by_Taylor_Swift" }
        ]
      },
    },
    {
      slug: 'style',
      trackNumber: 3,
      trackTitle: 'Style',
      youtubeId: '2JgvVfOfoWI', // oEmbed-verified official Taylor Swift channel
      release: '1989',
      releaseDate: '2014-10-27',
      writers: ['Taylor Swift', 'Max Martin', 'Shellback', 'Ali Payami'],
      producers: ['Max Martin', 'Shellback', 'Ali Payami'],
      singleReleaseDate: '2015-02-09',
      note: 'The nocturnal drive of the album — a cyclical, can’t-quit attraction costumed in old-Hollywood cool.',
      summary:
        'Two people who keep crashing back together because the chemistry is timeless even when the relationship is not — desire as a classic silhouette that stays current.',
      inspiration:
        'Taylor has not named the song’s subject; she has described the song as being about relationships that circle back forever.',
      themes: ['cyclical attraction', 'timelessness', 'glamour with dread underneath'],
      fanLore:
        'Fan reading (unconfirmed): the title as a wordplay on fashion and personal style.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Style_(Taylor_Swift_song)',
      sources: [
        wiki(
          'Style (Taylor Swift song)',
          'Style_(Taylor_Swift_song)',
          'song article: reception and reporting',
        ),
        ALBUM,
        {
          source_url: 'https://www.grammy.com/news/taylor-swift-1989-oral-history/',
          source_title: "The Making of Taylor Swift's '1989': An Oral History",
          publisher: 'Recording Academy (Grammy.com)',
          source_type: 'interview',
          accessed_at: '2026-07-24',
          reliability_score: 4,
          notes: 'producers Ali Payami and Niklas Ljungfelt on the instrumental Swift overheard and claimed',
        },
        {
          source_url: 'https://americansongwriter.com/taylor-swift-style-song-meaning/',
          source_title: "The Meaning Behind Taylor Swift's 'Style'",
          publisher: 'American Songwriter',
          source_type: 'reputable_press',
          accessed_at: '2026-07-24',
          reliability_score: 3,
          notes: 'Taylor never confirmed a subject; her own coy framing',
        },
      ],
      dossier: {
        whyItMatters: [
          "One of 1989's most enduring singles and a lasting critical favorite. Released to radio on February 9, 2015 as the album's third single, it peaked at No. 6 on the Billboard Hot 100 (chart dated March 21, 2015) — her third straight top-ten hit from the record — and is RIAA-certified triple platinum. Its clean-guitar riff over pulsing synths distilled the funk-inflected, retro-'80s palette that defined the whole 1989 sound.",
          "It is also the 1989 song most bound up with the album's central romance and with Swift's reinvention as a pop craftsman: critics from Rolling Stone's Rob Sheffield to the New York Times' Jon Caramanica singled it out, Billboard placed it among her 20 best songs, and it still lands near the top of best-of-Swift lists a decade on. 'Style (Taylor's Version)' arrived on 1989 (Taylor's Version) on October 27, 2023, produced by Swift with Christopher Rowe.",
        ],
        meaning: {
          confirmed: [
            "Written by Swift with Max Martin, Shellback and Ali Payami. Per the Recording Academy's 1989 oral history, the instrumental began as a track Payami built with guitarist Niklas Ljungfelt for themselves — inspired by Daft Punk and 'funky electronic music' — which Swift overheard Payami playing for Max Martin and claimed; she and Martin then wrote new lyrics over it. It was cut at MXM Studios in Stockholm and Conway in Los Angeles.",
            "Swift's own framing of the song has stayed pointedly coy: she described it around release as a timeless, cyclical attraction — a feeling that 'never goes out of style' in a relationship that is 'always a bit off' — without ever naming its subject.",
          ],
          supported: [
            "The Kyle Newman-directed video (premiered February 13, 2015, co-starring Dominic Sherwood, shot in Los Angeles over four days) drops any clear narrative for fragmented flashbacks glimpsed through broken glass and a rear-view mirror — widely read as a fractured, can't-quite-connect romance, though Newman never stated that intent on the record.",
          ],
          fanTheories: [
            "Fans read the title as a pun and connect the song to a specific past romance — but Taylor has not named the subject, this guide doesn't name anyone, and the frequently quoted line that it is about 'relationships that circle back forever' is a fan paraphrase of her 'never goes out of style' framing, not a verbatim quote.",
            "A recurring fan claim that the chorus melody echoes another song (for instance 'Careless Whisper') is undocumented; the producers cite only Daft Punk and funky-electronic influences.",
          ],
        },
        live: [
          {
            date: '2015',
            event: 'The 1989 World Tour',
            note: "A fixed main-set number, performed standalone on the runway stage. (The tour's documented piano mashup paired 'Wildest Dreams' with 'Enchanted' — not 'Style'.)",
          },
          {
            date: '2023-2024',
            event: 'The Eras Tour — 1989 set',
            note: "A fixture of the 1989 act (Style / Blank Space / Shake It Off / Wildest Dreams / Bad Blood), performed as a standalone song rather than a surprise pick.",
          },
        ],
        connections: [
          {
            relatedId: 'song:out-of-the-woods',
            label: 'Out of the Woods',
            why: "The other 1989 song most tied to the same short, fraught romance the record keeps circling — where 'Style' makes it timeless and glamorous, 'Out of the Woods' makes it anxious and fragile.",
          },
          {
            relatedId: 'song:wildest-dreams',
            label: 'Wildest Dreams',
            why: "Its back-to-back partner in 1989's cinematic mode and in the Eras Tour 1989 set — both trade Swift's diaristic detail for mood, silhouette and dread underneath the gloss.",
          },
          {
            relatedId: 'moment:vault-1989-the-style-video-trades-plot-for-pure-atmosphere',
            label: "The 'Style' video",
            why: 'The Kyle Newman video that turned the song into pure atmosphere — the broken-glass, can\'t-connect staging described here.',
          },
        ],
        sources: [
          { name: "The Making of Taylor Swift's '1989': An Oral History (Recording Academy)", url: 'https://www.grammy.com/news/taylor-swift-1989-oral-history/' },
          { name: 'Style (Taylor Swift song) — Wikipedia', url: 'https://en.wikipedia.org/wiki/Style_(Taylor_Swift_song)' },
          { name: "The Meaning Behind Taylor Swift's 'Style' — American Songwriter", url: 'https://americansongwriter.com/taylor-swift-style-song-meaning/' },
          { name: 'The 1989 World Tour (setlist) — Wikipedia', url: 'https://en.wikipedia.org/wiki/The_1989_World_Tour' },
        ],
      },
    },
    {
      slug: 'out-of-the-woods',
      trackNumber: 4,
      trackTitle: 'Out of the Woods',
      youtubeId: 'JLf9q36UsBk', // oEmbed-verified official Taylor Swift channel
      release: '1989',
      releaseDate: '2014-10-27',
      writers: ['Taylor Swift', 'Jack Antonoff'],
      producers: ['Taylor Swift', 'Jack Antonoff', 'Max Martin'],
      isSingle: true,
      note: 'The first Taylor–Antonoff cut on a Taylor Swift album — anxious love rendered as a chanted loop, with a reported snowmobile crash referenced in the bridge.',
      summary:
        'A fragile relationship where every month felt like a cliffhanger: the same anxious question asked again and again — panic as a chorus you cannot stop repeating.',
      inspiration:
        'Per the song’s Wikipedia article, the bridge’s snowmobile accident is described as a real event that was kept from the press — the song is about a relationship lived in constant fear of the next disaster.',
      themes: ['anxiety in love', 'fragility', 'surviving the crash'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Out_of_the_Woods',
      sources: [
        wiki(
          'Out of the Woods',
          'Out_of_the_Woods',
          'song article: snowmobile confirmation and Antonoff collaboration',
        ),
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          "A synth-pop centerpiece of 1989, and a song whose build never lets up: Jack Antonoff told Billboard 'it doesn't really let up,' that it starts big and then 'explodes even larger' at the chorus. Per its Wikipedia entry it entered the Hot 100 at No. 18, its peak, topped Digital Songs, and was certified platinum; Swift also said while promoting 1989 that it 'best represents' the album.",
          "It has one of the more durable afterlives in the catalog. It opened the 58th Grammy Awards on February 15, 2016, its vocals were sampled in 2022 for 'Question...?', and it resurfaced on the Eras Tour as a surprise song and in mashups. Its repeated refrain, 'Are we out of the woods yet?', is how the song voices its anxiety about whether the relationship will survive."
        ],
        meaning: {
          confirmed: [
            "Track 4 of 1989 (October 27, 2014), written and produced by Swift and Jack Antonoff. Rolling Stone reported that it became available for download soon after fans who pre-ordered 1989 received it, and that it immediately shot to No. 1 on the iTunes songs chart.",
            "Rolling Stone reported that Taylor has said a real incident inspired the imagery of the lyric about hitting the brakes too soon and 'twenty stitches in a hospital room.'",
            "Antonoff told Billboard that 'there's a frantic feeling in the song,' that he was thinking about the band My Morning Jacket and how 'every sound is louder than the last,' and that the idea was 'to keep pushing' rather than drop into a quieter chorus.",
            "Antonoff also told Billboard the two were 'talking about John Hughes movies' and the 'larger-than-life, anthemic' sound of that era's music while hanging out at her house in Rhode Island.",
            "Rolling Stone reported that the video, which premiered on Dick Clark's Rockin' Eve with Ryan Seacrest, was shot on location in New Zealand, where a severe storm interrupted filming for a week, and ends on the title card 'She lost him, but she found herself. And somehow, that was everything.'"
          ],
          supported: [
            "Swift has described the song, per Songfacts, as about 'the fragility and kind of breakable nature of some relationships,' one where 'you never feel like you're standing on solid ground,' and the track is built to sound like that anxious questioning. The song's Wikipedia entry reads the accident as also a metaphor for the relationship's fragility."
          ],
          fanTheories: [
            "Fans have long attached the song to a specific, widely reported short relationship. Swift has never named the person, so this guide doesn't either; the claim is speculation, and the song's meaning stands without it."
          ]
        },
        live: [
          {
            date: "October 27, 2014",
            event: "1989 Secret Sessions",
            note: "Performed in the iHeartRadio and Yahoo livestream on the day the album came out, per its Wikipedia entry."
          },
          {
            date: "September 30, 2015",
            event: "Grammy Museum, Los Angeles",
            note: "A stripped-down piano version from an intimate gig, which Rolling Stone's Jon Blistein covered as a one-year-anniversary video for 1989; Rolling Stone's coverage called the performance chilling."
          },
          {
            date: "February 15, 2016",
            event: "58th Annual Grammy Awards",
            note: "She opened the show with it, per Wikipedia."
          },
          {
            date: "2023-2024",
            event: "The Eras Tour",
            note: "A surprise song at the Nashville stop, later folded into mashups, including with 'Is It Over Now?' in Buenos Aires and Paris, with 'Clean' in London, and with 'Us' in Toronto alongside Gracie Abrams, per Wikipedia."
          }
        ],
        connections: [
          {
            relatedId: "song:question",
            label: "Question...?",
            why: "The 2022 Midnights track opens by sampling the vocals from this song; the sample won 'Favorite Use of a Sample' at the 2023 iHeartRadio Music Awards, per Wikipedia."
          },
          {
            relatedId: "song:i-wish-you-would",
            label: "I Wish You Would",
            why: "The other song Antonoff produced for 1989's standard edition, alongside this one."
          },
          {
            relatedId: "song:clean",
            label: "Clean",
            why: "Swift paired the two in a London mashup on the Eras Tour."
          }
        ],
        voices: [
          {
            who: "Jack Antonoff",
            context: "Speaking to Billboard in 2014",
            note: "He described the song as having a frantic feeling that doesn't let up: the chorus explodes larger, then the bridge gets 'even more huge.'"
          },
          {
            who: "Taylor Swift",
            context: "In a video explaining the song, as quoted by Songfacts",
            note: "She said she wanted the songs on 1989 to sound 'exactly the way that the emotions felt when I felt them.'"
          }
        ],
        sources: [
          {
            name: "Taylor Swift Unveils Synth-Heavy 'Out of the Woods' - Rolling Stone",
            url: "https://www.rollingstone.com/music/music-news/taylor-swift-unveils-synth-heavy-new-track-out-of-the-woods-241292/"
          },
          {
            name: "Taylor Swift's 'Out of the Woods': Jack Antonoff Talks New Song - Billboard",
            url: "https://www.billboard.com/music/music-news/taylor-swift-out-of-the-woods-jack-antonoff-6281680/"
          },
          {
            name: "Watch Taylor Swift Battle Nature in 'Out of the Woods' Video - Rolling Stone",
            url: "https://www.rollingstone.com/music/music-news/watch-taylor-swift-battle-nature-in-out-of-the-woods-video-37464/"
          },
          {
            name: "Taylor Swift Delivers Chilling Acoustic 'Out of the Woods' Performance - Rolling Stone",
            url: "https://www.rollingstone.com/music/music-news/taylor-swift-delivers-chilling-acoustic-out-of-the-woods-performance-67474/"
          },
          {
            name: "Out of the Woods - Wikipedia",
            url: "https://en.wikipedia.org/wiki/Out_of_the_Woods_(song)"
          },
          {
            name: "Out Of The Woods by Taylor Swift - Songfacts",
            url: "https://www.songfacts.com/facts/taylor-swift/out-of-the-woods"
          }
        ]
      },
    },
    {
      slug: 'all-you-had-to-do-was-stay',
      trackNumber: 5,
      trackTitle: 'All You Had to Do Was Stay',
      youtubeId: '_Usd5X5XJXM', // oEmbed-verified official Taylor Swift channel
      release: '1989',
      releaseDate: '2014-10-27',
      writers: ['Taylor Swift', 'Max Martin'],
      producers: ['Max Martin', 'Shellback', 'Mattman & Robin'],
      note: 'Built around a squeaky high note that came to Taylor in an actual dream — she woke up, recorded it, and kept it.',
      summary:
        'An ex comes crawling back and the answer is the title: he had one job. The track-5 slot goes, for once, to exasperation instead of devastation.',
      inspiration:
        'Reportedly, the pitched-up vocal hook came from a dream in which Taylor could only squeak the word at a returning ex; she recreated it in the studio.',
      themes: ['too little too late', 'self-worth', 'closing the door'],
      sourceUrl: 'https://en.wikipedia.org/wiki/All_You_Had_to_Do_Was_Stay',
      sources: [
        wiki(
          'All You Had to Do Was Stay',
          'All_You_Had_to_Do_Was_Stay',
          'song article: dream-origin hook',
        ),
        ALBUM,
      ],
      // Content Shift (Vault Run 2026-12-01), #6338: dossier from the Wikipedia
      // song article, read this run; visual is the oEmbed-verified official
      // lyric video above.
      dossier: {
        whyItMatters: [
          'The hook came out of a dream. Taylor told GQ that an ex "showed up at [her] door" in it, asking him not to leave, and that in the dream the refrain came out as "Stay!" She called the repeated, pitched-up "Stay! Stay! Stay!" mortifying, but kind of a cool vocal part, and kept it.',
          'It has outlived its deep-cut status. Billboard ranked it third on its 2017 list of the 100 best deep cuts by 21st-century pop stars, and when the re-recording arrived in 2023 it debuted at No. 20 on the Hot 100 without ever being a single.',
        ],
        meaning: {
          confirmed: [
            'Written by Taylor and Max Martin in January 2013 and produced by Martin, Shellback and Mattman & Robin, it was recorded at Conway Recording Studios in Los Angeles and mixed by Serban Ghenea. It runs 3:13 as track 5 of 1989.',
            'The original was certified gold by the RIAA. "All You Had to Do Was Stay (Taylor’s Version)," released October 27, 2023 on 1989 (Taylor’s Version), debuted and peaked at No. 20 on the Hot 100, extending her record for the most top-40 entries by a woman.',
          ],
          supported: [
            'Critics who first heard it in 2014 were split: Slant and the Los Angeles Times found it repetitive. The 2023 re-release changed the tone, with Time’s Rachel Sonis calling it criminally underrated and Rob Sheffield of Rolling Stone saying it could have been an excellent single.',
          ],
        },
        live: [
          {
            date: '2015',
            event: 'The 1989 World Tour',
            note: 'Performed on most dates of the tour.',
          },
          {
            date: '2023',
            event: 'The Eras Tour, Detroit',
            note: 'A surprise song at the second Detroit show.',
          },
          {
            date: '2024',
            event: 'The Eras Tour, Zurich',
            note: 'A mashup with "Right Where You Left Me" at the first Zurich show.',
          },
          {
            date: '2024',
            event: 'The Eras Tour, Miami',
            note: 'A mashup with "Out of the Woods" at the third Miami show.',
          },
        ],
        connections: [
          {
            relatedId: 'song:right-where-you-left-me',
            label: 'Right Where You Left Me',
            why: 'Paired with it in a surprise-song mashup in Zurich.',
          },
          {
            relatedId: 'song:out-of-the-woods',
            label: 'Out of the Woods',
            why: 'Paired with it in a surprise-song mashup in Miami, an all-1989 medley.',
          },
        ],
        sources: [
          { name: 'All You Had to Do Was Stay — Wikipedia', url: 'https://en.wikipedia.org/wiki/All_You_Had_to_Do_Was_Stay' },
        ],
      },
    },
    {
      slug: 'shake-it-off',
      trackNumber: 6,
      trackTitle: 'Shake It Off',
      youtubeId: 'nfWlot6h_JM', // oEmbed-verified official Taylor Swift channel
      release: '1989',
      releaseDate: '2014-10-27',
      writers: ['Taylor Swift', 'Max Martin', 'Shellback'],
      producers: ['Max Martin', 'Shellback'],
      singleReleaseDate: '2014-08-18',
      note: 'The lead single that announced the pop pivot with a horn section and a shrug — its chorus catchphrase entered the permanent lexicon.',
      summary:
        'Her policy statement on criticism: her critics, doubters and exes keep doing their thing, and she keeps dancing. Deliberately the album’s most frictionless joy.',
      inspiration:
        'Swift introduced it at the 1989 announcement livestream as her answer to years of public scrutiny — chosen as the lead single precisely because it laughed instead of argued.',
      themes: ['resilience', 'ignoring the noise', 'joy as strategy'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Shake_It_Off',
      sources: [
        wiki('Shake It Off', 'Shake_It_Off', 'song article: chart debut, production, video, lawsuit, awards, certifications, live history'),
        ALBUM,
        {
          source_url: 'https://variety.com/2022/music/news/taylor-swift-shake-it-off-lawsuit-dropped-1235458220/',
          source_title: "Taylor Swift's 'Shake It Off' Copyright Lawsuit Dropped",
          publisher: 'Variety',
          source_type: 'reputable_press',
          accessed_at: '2026-07-24',
          reliability_score: 4,
          notes: 'the December 2022 dismissal with prejudice; writing credits unchanged',
        },
        {
          source_url: 'https://globalnews.ca/news/4025747/taylor-swift-shake-it-off-copyright-lawsuit-dismissed/',
          source_title: "Taylor Swift's 'Shake It Off' copyright lawsuit dismissed",
          publisher: 'Global News',
          source_type: 'reputable_press',
          accessed_at: '2026-07-24',
          reliability_score: 3,
          notes: 'Judge Fitzgerald’s 2018 "banal" ruling (later revived by the Ninth Circuit in 2019)',
        },
        {
          source_url: 'https://www.forbes.com/sites/hughmcintyre/2014/08/27/taylor-swifts-shake-it-off-debuts-at-1/',
          source_title: "Taylor Swift's 'Shake It Off' Debuts At #1",
          publisher: 'Forbes',
          source_type: 'reputable_press',
          accessed_at: '2026-07-24',
          reliability_score: 3,
          notes: 'the No. 1 Hot 100 debut and ~544,000 first-week US downloads',
        },
        {
          source_url: 'https://www.billboard.com/music/music-news/taylor-swift-shake-it-off-single-review-6221814/',
          source_title: "Taylor Swift, 'Shake It Off': The Country Superstar Goes Full Pop",
          publisher: 'Billboard',
          source_type: 'reputable_press',
          accessed_at: '2026-07-24',
          reliability_score: 3,
          notes: 'reception as the lead single announcing the full pop pivot',
        },
      ],
      // Depth ledger #1416 (2026-07-24): the No. 1 debut, production, the
      // Romanek video, the "Playas Gon' Play" suit, awards, certs, live history.
      dossier: {
        whyItMatters: [
          "The lead single that announced the pop pivot debuted at No. 1 on the Billboard Hot 100 dated September 6, 2014 — only the 22nd song ever to launch at the top, and her first to debut there (her second Hot 100 No. 1 overall, after ‘We Are Never Ever Getting Back Together’) — going on to spend four non-consecutive weeks at No. 1. It reached No. 1 in Australia and Canada and No. 2 in the UK, sold roughly 544,000 US downloads in its first week (the year’s biggest sales week at the time), and is RIAA-certified Diamond.",
          "Mark Romanek’s video — released August 18, 2014, the song’s release day, with a live television debut at the August 24 MTV VMAs — shows Swift failing at a parade of dance styles before joining everyday dancers; a twerking segment drew criticism (loudest from Earl Sweatshirt) that Romanek answered by calling the piece ‘massively inclusive.’ The song was nominated for three 2015 Grammys and won none, and its ‘haters gonna hate’ refrain passed into everyday speech.",
        ],
        meaning: {
          confirmed: [
            "Written and produced by Swift with Max Martin and Shellback — an uptempo dance-pop track built on a looping drumline-style beat, a saxophone hook, handclaps and a spoken ‘this sick beat’ bridge; recorded by Sam Holland at Conway Recording Studios (Los Angeles) and Michael Ilbert at MXM Studios (Stockholm), mixed by Serban Ghenea and mastered by Tom Coyne.",
            "The ‘Playas Gon’ Play’ copyright suit: 3LW co-writers Sean Hall and Nathan Butler alleged the ‘players gonna play / haters gonna hate’ hook copied their 2001 song. Judge Michael Fitzgerald dismissed it in February 2018 as too ‘banal’ to protect, the Ninth Circuit revived it in October 2019, and it was dismissed with prejudice by joint stipulation on December 12, 2022 — terms undisclosed and Swift’s writing credits unchanged.",
            "At the 57th Grammy Awards (2015) it was nominated for Record of the Year, Song of the Year and Best Pop Solo Performance, and won none of the three.",
            "It has been a recurring set-closer — the final number of the 1989 World Tour, part of the Reputation Stadium Tour finale, and the close of the 1989 act on the Eras Tour.",
          ],
          supported: [
            "Critics split between reading it as a savvy ‘perfect pivot’ to synth-pop — Rolling Stone’s Rob Sheffield heard it as a ‘trailer’ for her Eighties-synth makeover — and finding it lyrically slight; it placed on numerous 2014 year-end and decade-end best-songs lists.",
          ],
          fanTheories: [
            "Two commonly repeated claims are inaccurate: the video did not set a Vevo 24-hour viewing record (that August 2014 record belonged to another release), and Swift did not open the 2014 American Music Awards with this song — she opened that show with ‘Blank Space.’",
          ],
        },
        live: [
          {
            date: 'August 24, 2014',
            event: '2014 MTV VMAs',
            note: 'Its live television debut.',
          },
          {
            date: '2015',
            event: 'The 1989 World Tour',
            note: 'The tour’s closing number.',
          },
          {
            date: '2018',
            event: 'Reputation Stadium Tour',
            note: 'Part of the show’s finale.',
          },
          {
            date: '2023-2024',
            event: 'The Eras Tour — 1989 set',
            note: 'Closes the 1989 act.',
          },
        ],
        connections: [
          {
            relatedId: 'moment:vault-red-shake-it-off-launches-the-era',
            label: 'Shake It Off launches the era',
            why: 'The moment page for the single that opened the 1989 pop reinvention.',
          },
          {
            relatedId: 'moment:vault-lover-shake-it-off-becomes-her-first-diamond-certified-single',
            label: 'Shake It Off becomes her first Diamond-certified single',
            why: 'The moment page for its RIAA Diamond milestone.',
          },
          {
            relatedId: 'song:bad-blood',
            label: 'Bad Blood',
            why: 'Its 1989 single sibling — the two most bombastic statements of the pop reinvention.',
          },
        ],
        sources: [
          { name: 'Shake It Off — Wikipedia', url: 'https://en.wikipedia.org/wiki/Shake_It_Off' },
          { name: 'Variety — copyright lawsuit dropped', url: 'https://variety.com/2022/music/news/taylor-swift-shake-it-off-lawsuit-dropped-1235458220/' },
          { name: 'Global News — 2018 "banal" dismissal', url: 'https://globalnews.ca/news/4025747/taylor-swift-shake-it-off-copyright-lawsuit-dismissed/' },
          { name: 'Forbes — No. 1 debut and first-week sales', url: 'https://www.forbes.com/sites/hughmcintyre/2014/08/27/taylor-swifts-shake-it-off-debuts-at-1/' },
          { name: 'Billboard — the pop-pivot single review', url: 'https://www.billboard.com/music/music-news/taylor-swift-shake-it-off-single-review-6221814/' },
        ],
      },
    },
    {
      slug: 'i-wish-you-would',
      trackNumber: 7,
      trackTitle: 'I Wish You Would',
      youtubeId: '89aQIli8aVU', // oEmbed-verified official Taylor Swift channel
      release: '1989',
      releaseDate: '2014-10-27',
      writers: ['Taylor Swift', 'Jack Antonoff'],
      producers: ['Taylor Swift', 'Jack Antonoff', 'Max Martin'],
      note: 'Born from an Antonoff guitar loop Taylor heard and claimed on the spot — late-night headlights outside an ex’s street.',
      summary:
        'Two stubborn exes driving past each other’s lives, each wishing the other would make the first move neither will make.',
      inspiration:
        'Studio story as reported: Antonoff sent the instrumental sketch and Taylor wrote the drive-by scenario over it almost immediately.',
      themes: ['pride', 'missed signals', 'late-night regret'],
      sourceUrl: 'https://en.wikipedia.org/wiki/I_Wish_You_Would_(Taylor_Swift_song)',
      sources: [
        wiki(
          'I Wish You Would (Taylor Swift song)',
          'I_Wish_You_Would_(Taylor_Swift_song)',
          'song article: Antonoff loop origin',
        ),
        ALBUM,
      ],
    },
    {
      slug: 'bad-blood',
      trackNumber: 8,
      trackTitle: 'Bad Blood',
      youtubeId: 'QcIy9NiNbmo', // oEmbed-verified official Taylor Swift channel
      release: '1989',
      releaseDate: '2014-10-27',
      writers: ['Taylor Swift', 'Max Martin', 'Shellback'],
      producers: ['Max Martin', 'Shellback'],
      singleReleaseDate: '2015-05-17',
      note: 'The feud anthem — she told Rolling Stone it was about a female peer who tried to sabotage a tour, and the Kendrick Lamar remix video assembled an army.',
      summary:
        'A friendship betrayed at the professional level: not a breakup, a backstab — with a chorus built for stadium-sized grudge-holding.',
      inspiration:
        'Taylor’s 2014 Rolling Stone interview described the subject only as another female artist who attempted to poach her tour dancers, without naming anyone; this guide doesn’t name anyone either.',
      themes: ['betrayed friendship', 'professional sabotage', 'grudges'],
      fanLore:
        'Fans and press speculated about who the song is about; Taylor has not named her, and this guide doesn’t name anyone. The burger-and-fries moment in the You Need to Calm Down video is a documented public reconciliation.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Bad_Blood_(Taylor_Swift_song)',
      sources: [
        wiki(
          'Bad Blood (Taylor Swift song)',
          'Bad_Blood_(Taylor_Swift_song)',
          'song article: writing/production, remix, chart, certifications, awards, live history',
        ),
        ALBUM,
        {
          source_url: 'https://www.officialcharts.com/chart-news/taylor-swift-scores-fourth-us-number-1-with-bad-blood__9464/',
          source_title: 'Taylor Swift scores fourth US Number 1 with Bad Blood',
          publisher: 'Official Charts Company',
          source_type: 'reputable_press',
          accessed_at: '2026-07-24',
          reliability_score: 4,
          notes: 'the remix as Swift’s fourth US No. 1; Kendrick Lamar’s first',
        },
        {
          source_url: 'https://variety.com/2015/music/awards/bad-blood-taylor-swift-watch-music-video-1201498985/',
          source_title: "Taylor Swift Debuts 'Bad Blood' Music Video With Selena Gomez & More Stars",
          publisher: 'Variety',
          source_type: 'reputable_press',
          accessed_at: '2026-07-24',
          reliability_score: 4,
          notes: 'the Joseph Kahn video’s Billboard Music Awards premiere (May 17, 2015) and star cast',
        },
        {
          source_url: 'https://www.rollingstone.com/music/music-news/watch-taylor-swift-katy-perry-you-need-to-calm-down-video-848857/',
          source_title: "Watch Taylor Swift Reunite With Katy Perry in 'You Need to Calm Down' Video",
          publisher: 'Rolling Stone',
          source_type: 'reputable_press',
          accessed_at: '2026-07-24',
          reliability_score: 4,
          notes: 'the June 17, 2019 burger-and-fries video moment, a public reconciliation',
        },
      ],
      // Depth ledger #1376 (2026-07-24): the Kendrick remix, production, the
      // all-star video, charts/certs, awards, the feud’s public arc, and live history.
      dossier: {
        whyItMatters: [
          "The version released as a single on May 17, 2015 is the Kendrick Lamar remix, not the 1989 album cut. It jumped from No. 53 to No. 1 on the Billboard Hot 100 dated June 6, 2015 — Swift’s fourth Hot 100 No. 1 and Lamar’s first — spending one week on top and five more at No. 2, and reached No. 1 in Australia, Canada, New Zealand and Scotland (No. 4 in the UK). It is RIAA-certified 6× Platinum.",
          "Joseph Kahn’s spy-heist video — filmed April 12 and premiered May 17, 2015 at the Billboard Music Awards — assembled roughly seventeen code-named cameos and broke the Vevo 24-hour viewing record (20.1 million views). It won Video of the Year (Swift’s first) and Best Collaboration at the 2015 MTV VMAs and Best Music Video at the 2016 Grammy Awards, cementing a track whose initial album-cut reviews had been lukewarm as a signature moment of the 1989 rollout.",
        ],
        meaning: {
          confirmed: [
            "Written by Swift with Max Martin and Shellback, who produced it (both programmed the track and played keyboards); recorded at Conway Recording Studios (Los Angeles) and MXM Studios (Stockholm), mixed by Serban Ghenea and mastered by Tom Coyne.",
            "The single is Kendrick Lamar’s remix: after the two publicly praised each other’s work, Swift approached Lamar, who added two original rap verses; producer Ilya layered heavier trap/hip-hop percussion and the remix trims some of Swift’s original verses to foreground the chorus and Lamar’s parts.",
            "In a September 2014 Rolling Stone interview Swift said the song was about a fellow female artist — once a friend — who ‘tried to sabotage an entire arena tour’ by hiring people out from under her, stressing it was about losing a friend, not a lover, and pointedly declining to name her.",
            "The video cast carries code names — Swift as Catastrophe, Selena Gomez as Arsyn, Kendrick Lamar as Welvin da Great, Lena Dunham as Lucky Fiori, plus Cara Delevingne, Zendaya, Gigi Hadid, Hailee Steinfeld, Ellie Goulding, Hayley Williams, Karlie Kloss, Cindy Crawford and more.",
          ],
          supported: [
            "Press and fans have speculated about the unnamed subject, but Taylor has not named her and this guide doesn't name anyone; any identification is media inference, not a Taylor confirmation.",
            "The June 17, 2019 ‘You Need to Calm Down’ video ends with Taylor embracing another pop star, the two dressed as fries and a hamburger, a public moment of reconciliation.",
            "Critics were split: the 1989 album cut drew mixed-to-negative reviews as one of the record’s weaker tracks, while the Kendrick remix was received more warmly — the Guardian’s Alexis Petridis called it ‘a masterstroke.’",
          ],
          fanTheories: [
            "A recurring claim that a softer early demo predated the stadium-chant chorus is undocumented in reputable sources — treat it as fan lore. There is likewise no verified record of Kendrick Lamar joining Swift onstage to perform it.",
          ],
        },
        live: [
          {
            date: '2015',
            event: 'The 1989 World Tour',
            note: 'A main-set staple, performed with acrobatic staging.',
          },
          {
            date: '2018',
            event: 'Reputation Stadium Tour',
            note: "Reworked as a mashup with ‘Should’ve Said No’ over a country-tinged guitar riff.",
          },
          {
            date: '2023-2024',
            event: 'The Eras Tour — 1989 set',
            note: 'Part of the main 1989 act (staged with on-screen flames), not a surprise song.',
          },
        ],
        connections: [
          {
            relatedId: 'moment:vault-1989-bad-blood-premieres-at-the-bbmas-and-breaks-the-vevo-record',
            label: 'Bad Blood premieres at the BBMAs and breaks the Vevo record',
            why: 'The moment page for this song’s video premiere and its 24-hour Vevo record.',
          },
          {
            relatedId: 'moment:vault-1989-bad-blood-and-the-friendship-it-ended',
            label: 'Bad Blood and the friendship it ended',
            why: 'The moment page on the professional friendship the song is written about.',
          },
          {
            relatedId: 'song:shake-it-off',
            label: 'Shake It Off',
            why: 'Its lead-single sibling — the two most bombastic statements of the 1989 pop reinvention.',
          },
        ],
        sources: [
          { name: 'Bad Blood (Taylor Swift song) — Wikipedia', url: 'https://en.wikipedia.org/wiki/Bad_Blood_(Taylor_Swift_song)' },
          { name: 'Official Charts — fourth US No. 1', url: 'https://www.officialcharts.com/chart-news/taylor-swift-scores-fourth-us-number-1-with-bad-blood__9464/' },
          { name: 'Variety — video premiere', url: 'https://variety.com/2015/music/awards/bad-blood-taylor-swift-watch-music-video-1201498985/' },
          { name: 'Time — feud timeline', url: 'https://time.com/4914066/taylor-swift-katy-perry-feud-timeline/' },
          { name: 'Rolling Stone — You Need to Calm Down reconciliation', url: 'https://www.rollingstone.com/music/music-news/watch-taylor-swift-katy-perry-you-need-to-calm-down-video-848857/' },
        ],
      },
    },
    {
      slug: 'wildest-dreams',
      trackNumber: 9,
      trackTitle: 'Wildest Dreams',
      youtubeId: 'IdneKLhsWOQ', // oEmbed-verified official Taylor Swift channel
      release: '1989',
      releaseDate: '2014-10-27',
      writers: ['Taylor Swift', 'Max Martin', 'Shellback'],
      producers: ['Max Martin', 'Shellback'],
      singleReleaseDate: '2015-08-31',
      note: 'The breathy, heartbeat-driven fantasy of being remembered gorgeously — re-recorded early in 2021 after a TikTok slow-zoom trend resurrected it.',
      summary:
        'She scripts the memory before the romance even ends: if it has to be doomed, let the recollection of her be cinematic.',
      inspiration:
        'Swift described it as accepting a doomed attraction and pre-writing the nostalgia; its TV version was rush-released in 2021 when the song went viral on TikTok.',
      themes: ['doomed romance', 'curating memory', 'cinematic fantasy'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Wildest_Dreams',
      sources: [
        wiki('Wildest Dreams', 'Wildest_Dreams', 'song article: single run and 2021 TV release'),
        ALBUM,
        {
          source_url: 'https://americansongwriter.com/under-a-microscope-the-story-behind-wildest-dreams-by-taylor-swift/',
          source_title: "The Story Behind 'Wildest Dreams'",
          publisher: 'American Songwriter',
          source_type: 'reputable_press',
          accessed_at: '2026-07-24',
          reliability_score: 3,
          notes: 'writing/production with Max Martin & Shellback; the heartbeat recorded into the percussion',
        },
        {
          source_url: 'https://www.npr.org/sections/goatsandsoda/2015/09/02/436967742/the-director-of-the-taylor-swift-video-defends-his-work',
          source_title: 'The Director Of The Taylor Swift Video Defends His Work',
          publisher: 'NPR (Goats and Soda)',
          source_type: 'reputable_press',
          accessed_at: '2026-07-24',
          reliability_score: 4,
          notes: 'video criticism (no Black African leads) and the African Parks Foundation donation',
        },
        {
          source_url: 'https://www.rollingstone.com/music/music-news/taylor-swift-wildest-dreams-taylors-version-1228197/',
          source_title: "Taylor Swift Drops 'Wildest Dreams (Taylor's Version)' After TikTok Trend",
          publisher: 'Rolling Stone',
          source_type: 'reputable_press',
          accessed_at: '2026-07-24',
          reliability_score: 4,
          notes: 'the September 17, 2021 surprise TV release, out of sequence, credited to the TikTok surge',
        },
      ],
      dossier: {
        whyItMatters: [
          "The fifth single from 1989 (released August 31, 2015), it peaked at No. 5 on the Billboard Hot 100 in November 2015 — the fifth top-ten hit from the album that year — and is RIAA-certified multi-platinum. Written and produced with Max Martin and Shellback, its breathy, widescreen delivery is 1989 at its most cinematic; during recording Swift captured her own heartbeat and folded it into the percussion.",
          "Six years later it became one of her biggest streaming resurrections: a 2021 TikTok 'slow zoom' trend (an automatic zoom-in filter, not the wrinkle/aging filter it is sometimes confused with) sent the song viral, and Swift answered by surprise-releasing 'Wildest Dreams (Taylor's Version)' on September 17, 2021 — out of album sequence, before Red (Taylor's Version) and two years before the full 1989 (Taylor's Version) — telling fans she saw them get it trending and 'thought you should have my version.'",
        ],
        meaning: {
          confirmed: [
            "Written and produced by Swift with Max Martin and Shellback. The 2021 Taylor's Version was produced by Swift with Shellback and Christopher Rowe (Max Martin was not involved), released early specifically because of the TikTok surge.",
            "Its 2015 music video — directed by Joseph Kahn, a 1950s-Hollywood-style romance opposite Scott Eastwood shot against an African-safari backdrop — drew criticism from NPR and other outlets for romanticizing a colonial-era Africa with no Black African leads. Kahn publicly defended the video and said Swift donated all of her proceeds from it to the African Parks Foundation.",
            "Ryan Adams recast the song on his full 2015 track-by-track cover of 1989 as a jangly, Neil Young-tinged rock ballad — part of a covers project Swift publicly praised.",
          ],
          supported: [
            "Critics widely likened the song's breathy, lower-register, cinematic delivery to Lana Del Rey (contemporary reviews called it 'a Lana Del Rey version of a Taylor Swift love song'); there is no record of Swift or her producers responding to the comparison.",
            "Reviewers heard the 2021 Taylor's Version as a brighter, crisper mix with a deeper, slightly slower vocal — trading the original's youthful energy for a more matured read.",
          ],
          fanTheories: [
            "A frequently repeated fan claim that the Taylor's Version more clearly enunciates the 'he's so tall...' line is not documented by critics — treat it as fan lore.",
          ],
        },
        live: [
          {
            date: '2015',
            event: 'The 1989 World Tour',
            note: "Performed as a piano mashup with 'Enchanted' in the main set.",
          },
          {
            date: 'May 11 & November 21, 2018',
            event: 'Reputation Stadium Tour — B-stage surprise song',
            note: 'Played twice as a standalone acoustic B-stage surprise song (Santa Clara, May 11; Tokyo, November 21), not as the 1989-tour Enchanted mashup.',
          },
          {
            date: '2023-2024',
            event: 'The Eras Tour — 1989 set',
            note: "A shortened 'Wildest Dreams' runs inside the main 1989 act rather than as a surprise song.",
          },
        ],
        connections: [
          {
            relatedId: 'song:style',
            label: 'Style',
            why: "Its back-to-back partner in 1989's cinematic mode and in the Eras Tour 1989 set — both trade Swift's diaristic detail for mood, silhouette and dread underneath the gloss.",
          },
          {
            relatedId: 'song:out-of-the-woods',
            label: 'Out of the Woods',
            why: "Another 1989 cut about a romance lived as fragile and doomed — 'Wildest Dreams' pre-mourns it while 'Out of the Woods' panics through it.",
          },
          {
            relatedId: 'moment:vault-midnights-1989-taylors-version-announced-in-head-to-toe-blue-at-sofi-s',
            label: "1989 (Taylor's Version) announced",
            why: "Part of the same re-recordings arc: 'Wildest Dreams (Taylor's Version)' jumped the queue in 2021, two years before this head-to-toe-blue announcement of the full 1989 (Taylor's Version).",
          },
        ],
        sources: [
          { name: "The Story Behind 'Wildest Dreams' — American Songwriter", url: 'https://americansongwriter.com/under-a-microscope-the-story-behind-wildest-dreams-by-taylor-swift/' },
          { name: 'The Director Of The Taylor Swift Video Defends His Work — NPR', url: 'https://www.npr.org/sections/goatsandsoda/2015/09/02/436967742/the-director-of-the-taylor-swift-video-defends-his-work' },
          { name: "'Wildest Dreams (Taylor's Version)' after the TikTok trend — Rolling Stone", url: 'https://www.rollingstone.com/music/music-news/taylor-swift-wildest-dreams-taylors-version-1228197/' },
          { name: 'Taylor Swift reputation tour B-stage surprise songs — Billboard', url: 'https://www.billboard.com/articles/columns/pop/8458025/taylor-swift-reputation-tour-b-stage-songs-list' },
        ],
      },
    },
    {
      slug: 'how-you-get-the-girl',
      trackNumber: 10,
      trackTitle: 'How You Get the Girl',
      youtubeId: 'XQh8zhmTtBg', // oEmbed-verified official Taylor Swift channel
      release: '1989',
      releaseDate: '2014-10-27',
      writers: ['Taylor Swift', 'Max Martin', 'Shellback'],
      producers: ['Max Martin', 'Shellback'],
      note: 'The instruction-manual bop — a step-by-step for winning someone back, delivered with a guitar strum smuggled in from her country years.',
      summary:
        'A how-to for the boy who left: show up in the rain, say the exact right things, mean them for longer than a minute. Sunny on top, pointed underneath.',
      inspiration: null,
      themes: ['winning someone back', 'romantic playbooks', 'pop craftsmanship'],
      sourceUrl: 'https://en.wikipedia.org/wiki/How_You_Get_the_Girl',
      sources: [
        wiki('How You Get the Girl', 'How_You_Get_the_Girl', 'song article: composition'),
        ALBUM,
      ],
    },
    {
      slug: 'this-love',
      trackNumber: 11,
      trackTitle: 'This Love',
      youtubeId: 'r9VzPf8a4kI', // oEmbed-verified official Taylor Swift - Topic channel (re-checked 2026-12-01)
      release: '1989',
      releaseDate: '2014-10-27',
      writers: ['Taylor Swift'],
      producers: ['Taylor Swift', 'Nathan Chapman'],
      isSingle: true,
      note: 'The album’s only solo write — it began as a poem in her journal, and its TV version resurfaced early via The Summer I Turned Pretty.',
      summary:
        'Love as tide: something released that actually comes back — the quietest, most patient song on a maximalist record.',
      inspiration:
        'Per wiki accounts, Taylor wrote it as a poem first, the only 1989 track she wrote alone; the 2022 early release of its re-record for a TV trailer was its second life.',
      themes: ['patience', 'return', 'stillness'],
      sourceUrl: 'https://en.wikipedia.org/wiki/This_Love_(Taylor_Swift_song)',
      sources: [
        wiki(
          'This Love (Taylor Swift song)',
          'This_Love_(Taylor_Swift_song)',
          'song article: poem origin and 2022 TV release',
        ),
        ALBUM,
      ],
      // Content Shift (Vault Run 2026-12-01), #6338: dossier from the Wikipedia
      // song article, read this run; visual is the oEmbed-verified official
      // audio above.
      dossier: {
        whyItMatters: [
          'It is where 1989 began. The liner notes date it to October 17, 2012, in Los Angeles: the first song written for the album, the only one Taylor wrote alone, and the only one Nathan Chapman, her producer since the first record, worked on. It started as a short poem in her journal, and became a song when a melody arrived for it.',
          'It got a second life before the rest of the re-recorded album. A snippet of the re-recording ran in the first trailer for Prime Video’s The Summer I Turned Pretty, and on May 6, 2022 it came out as a digital single with "Wildest Dreams (Taylor’s Version)" as its B-side, 17 months before 1989 (Taylor’s Version).',
        ],
        meaning: {
          confirmed: [
            'Produced by Taylor and Chapman, it was recorded at Pain in the Art Studio in Nashville and mixed by Serban Ghenea. At 4:10 it is one of the slowest tracks on 1989, a midtempo ballad built from acoustic and electronic sounds.',
            'The original reached No. 84 on the Canadian Hot 100 and No. 19 on the Bubbling Under Hot 100, and was certified platinum by the RIAA. The re-recording reached No. 42 on both the Billboard Hot 100 and the UK Singles chart.',
          ],
          supported: [
            'Critics split on it. Rob Sheffield of Rolling Stone named it one of the album’s three best songs and heard 1980s power ballads in it, and Time’s Sam Lansky said the chorus makes it more hopeful than anguished. The Los Angeles Times’ Mikael Wood found the lyrics generic.',
          ],
        },
        live: [
          {
            date: 'May 5, 2015',
            event: 'The 1989 World Tour',
            note: 'On the regular set list from this date.',
          },
          {
            date: '2018',
            event: 'Reputation Stadium Tour, Atlanta',
            note: 'An acoustic surprise song at the first Atlanta show.',
          },
          {
            date: 'May 13, 2023',
            event: 'The Eras Tour, Philadelphia',
            note: 'A surprise song at the second Philadelphia show.',
          },
          {
            date: 'March 4, 2024',
            event: 'The Eras Tour, Singapore',
            note: 'A mashup with "Call It What You Want" at the third Singapore show.',
          },
          {
            date: 'June 29, 2024',
            event: 'The Eras Tour, Dublin',
            note: 'A mashup with "Ours" at the second Dublin show.',
          },
          {
            date: 'November 2, 2024',
            event: 'The Eras Tour, Indianapolis',
            note: 'A mashup with "The Prophecy" at the second Indianapolis show.',
          },
        ],
        connections: [
          {
            relatedId: 'song:wildest-dreams',
            label: 'Wildest Dreams',
            why: 'Its 2022 single came with "Wildest Dreams (Taylor’s Version)" as the B-side.',
          },
          {
            relatedId: 'song:call-it-what-you-want',
            label: 'Call It What You Want',
            why: 'Paired with it in a surprise-song mashup in Singapore in 2024.',
          },
        ],
        sources: [
          { name: 'This Love (Taylor Swift song) — Wikipedia', url: 'https://en.wikipedia.org/wiki/This_Love_(Taylor_Swift_song)' },
        ],
      },
    },
    {
      slug: 'i-know-places',
      trackNumber: 12,
      trackTitle: 'I Know Places',
      youtubeId: '0jTGzm-6cYE', // oEmbed-verified official Taylor Swift channel
      release: '1989',
      releaseDate: '2014-10-27',
      writers: ['Taylor Swift', 'Ryan Tedder'],
      producers: ['Taylor Swift', 'Ryan Tedder', 'Noel Zancanella'],
      note: 'Love as a fox hunt — written about starting a relationship while the paparazzi already had the map.',
      summary:
        'Two people planning a romance like a heist: the onlookers are cast as predators, the couple as their quarry, and privacy is the getaway route.',
      inspiration:
        'Described as written about knowing in advance that any new relationship would be hunted for sport — the hiding plan drafted before the love existed.',
      themes: ['surveillance', 'protecting love', 'us versus the lens'],
      sourceUrl: 'https://en.wikipedia.org/wiki/I_Know_Places',
      sources: [wiki('I Know Places', 'I_Know_Places', 'song article: background'), ALBUM],
      dossier: {
        whyItMatters: [
          'It started as a phone voice memo: Taylor sang the chorus over a piano and sent it to Ryan Tedder, one of several song ideas she brought him, and the two built it out in the studio. The memo itself shipped as a bonus on the Target deluxe edition of 1989, so fans can hear the song before it was a song.',
          'Bustle’s Christine DiStasio called it the most vulnerable song on 1989, more exposed than “Out of the Woods” or “Clean,” because it is about the predator-and-prey relationship between a celebrity and the public’s appetite for her private life.',
        ],
        meaning: {
          confirmed: [
            'Written by Taylor and Ryan Tedder, with Tedder and Noel Zancanella on production, it was recorded at Conway Recording Studios in Los Angeles and runs 3:15 as track 12 of the standard album.',
            'The re-recording on 1989 (Taylor’s Version), released October 27, 2023, was produced again with Tedder and Zancanella.',
          ],
          supported: [
            'Taylor has tied the song to the media scrutiny around her while she was making 1989: a partner who worries about the attention, and her answer that she can find them somewhere out of sight. The predator-and-prey imagery casts the photographers as the pursuers.',
          ],
        },
        live: [
          {
            date: '2015',
            event: 'The 1989 World Tour',
            note: 'A fixed part of the set, staged as a chase with masked dancers and moving doors.',
          },
          {
            date: 'November 20, 2018',
            event: 'Reputation Stadium Tour, Tokyo Dome',
            note: 'A surprise song on the first Tokyo night.',
          },
          {
            date: 'August 8, 2023',
            event: 'The Eras Tour, SoFi Stadium',
            note: 'A surprise song at the fifth Los Angeles show.',
          },
        ],
        connections: [
          {
            relatedId: 'song:out-of-the-woods',
            label: 'Out of the Woods',
            why: 'Its closest sibling on 1989: the same love under the same scrutiny, and the song critics most often compare it with.',
          },
          {
            relatedId: 'song:clean',
            label: 'Clean',
            why: 'Bustle ranked I Know Places as more vulnerable than both Clean and Out of the Woods.',
          },
        ],
        sources: [
          { name: 'I Know Places — Wikipedia', url: 'https://en.wikipedia.org/wiki/I_Know_Places' },
          { name: 'Stereogum — Taylor breaks down her Antonoff and Tedder collaborations (GRAMMY Pro, Oct. 10, 2015)', url: 'https://stereogum.com/1836642/watch-taylor-swift-break-down-her-jack-antonoff-ryan-tedder-collaborations-in-another-grammy-pro-session/video' },
          { name: 'Bustle — "I Know Places" is the most vulnerable song on 1989 (Nov. 7, 2014)', url: 'https://www.bustle.com/articles/48095-taylor-swifts-i-know-places-lyrics-make-it-the-most-vulnerable-song-on-1989' },
          { name: '1989 (album) — Wikipedia (deluxe-edition voice memos)', url: 'https://en.wikipedia.org/wiki/1989_(album)' },
        ],
      },
    },
    {
      slug: 'clean',
      trackNumber: 13,
      trackTitle: 'Clean',
      youtubeId: 'AppsjTInqiw', // oEmbed-verified official Taylor Swift channel
      release: '1989',
      releaseDate: '2014-10-27',
      writers: ['Taylor Swift', 'Imogen Heap'],
      producers: ['Taylor Swift', 'Imogen Heap'],
      note: 'The Imogen Heap closer, written after realizing she had spent two weeks in London without thinking of an ex once — sobriety metaphors and all.',
      summary:
        'Healing framed as detox: the drought, the flood, and finally the morning you notice the wound stopped needing checking. Her tour-speech centerpiece for years.',
      inspiration:
        'Reportedly sparked by the realization that an old love had quietly evaporated; recorded with Heap in London using Heap’s own instrumental setup.',
      themes: ['recovery', 'time as medicine', 'coming out the other side'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Clean_(song)',
      sources: [wiki('Clean (song)', 'Clean_(song)', 'song article: Heap collaboration'), ALBUM],
      dossier: {
        whyItMatters: [
          "The closer of 1989, and the one Swift tied most directly to where she ended up emotionally after the album. She told Elle in May 2015 that 'Shake It Off' and 'Clean' were the last two songs written for the record, 'so it shows you where I ended up mentally.'",
          "Rolling Stone's Rob Sheffield framed it as a stark synth-folk ballad about detoxing from an infatuation, with a big assist from Imogen Heap, and an intense finale to the album's homestretch."
        ],
        meaning: {
          confirmed: [
            "Swift told Elle she wrote 'Clean' as she was walking out of Liberty in London: it hit her that she had been in the same city as someone she used to date for two weeks without thinking about him, and her reaction was a hope that he was doing well, and nothing else. Her first thought, she said, was 'I'm finally clean.'",
            "She described the way heartbreak slows a person's time, and how new habits slowly replace old ones, until one day you are in London and realize you have been fine for two weeks.",
            "She said she wrote it while in a 'media hailstorm' of people having a misconstrued perception of who she was, with snarky headlines focusing on the wrong things.",
            "Swift explained, as Billboard reported in October 2015, that the song's distinctive percussion and texture come from a couple of Imogen Heap's own instruments: a mbira, or thumb piano, and boomwhackers."
          ],
          supported: [
            "The Elle interviewer, Tavi Gevinson, pointed out a message hidden in the album's printed liner notes for the song: 'She lost him but she found herself and somehow that was everything.'",
            "Sheffield's reading of the song as detox from an infatuation is a critic's framing; Swift's own account, above, is about a quieter realization of having moved on."
          ],
          fanTheories: [
            "Fans have attached the song to a specific relationship. Swift's own account in Elle names no one, and this guide does not either."
          ]
        },
        connections: [
          {
            relatedId: "song:shake-it-off",
            label: "Shake It Off",
            why: "Swift told Elle the two were the last songs written for 1989, and that together they show where she ended up mentally."
          }
        ],
        voices: [
          {
            who: "Taylor Swift",
            context: "In an Elle interview with Tavi Gevinson, May 2015",
            note: "She described heartbreak as a state where nothing distracts you and time moves at a different pace, and the moment of realizing she had stopped checking."
          }
        ],
        sources: [
          {
            name: "Taylor Swift Has No Regrets - Elle",
            url: "https://www.elle.com/fashion/a28210/taylor-swift-elle-june-cover-2015/"
          },
          {
            name: "8 Things You Didn't Know About Taylor Swift's '1989' - Billboard",
            url: "https://www.billboard.com/music/music-news/taylor-swift-1989-album-you-didnt-know-6730187/"
          },
          {
            name: "All 286 of Taylor Swift's Songs, Ranked - Rolling Stone",
            url: "https://www.rollingstone.com/music/music-lists/taylor-swift-songs-ranked-rob-sheffield-201800/clean-2014-205630/"
          }
        ]
      },
    },
    {
      slug: 'wonderland',
      trackNumber: 14,
      trackTitle: 'Wonderland',
      youtubeId: 'E048L9PaZsk', // oEmbed-verified official Taylor Swift channel
      release: '1989 (Deluxe Edition)',
      releaseDate: '2014-10-27',
      writers: ['Taylor Swift', 'Max Martin', 'Shellback'],
      producers: ['Max Martin', 'Shellback'],
      note: 'The deluxe track that runs Alice in Wonderland as a relationship allegory — Carroll’s grinning cat, a striking pair of eyes, and a plunge with no bottom.',
      summary:
        'Falling fast into a dazzling, disorienting romance and losing the plot together: madness as the destination both of them chose.',
      inspiration: null,
      themes: ['intoxicating love', 'losing yourself', 'literary allegory'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Wonderland_(Taylor_Swift_song)',
      sources: [
        wiki(
          'Wonderland (Taylor Swift song)',
          'Wonderland_(Taylor_Swift_song)',
          'song article: deluxe release',
        ),
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          'For nearly four months it was a CD-only bonus on the Target-exclusive deluxe edition of 1989. On February 17, 2015 it became the first of the three deluxe songs released to iTunes, which Taylor announced on Twitter as out "LIKE RIGHT NOW."',
          'Her most direct borrowing from Alice in Wonderland: the tumble into Carroll’s underground world stands in for falling in love fast and losing your bearings together.',
        ],
        meaning: {
          confirmed: [
            'Written by Taylor with Max Martin and Shellback and produced by Martin and Shellback, it is an electropop track of about four minutes, track 14 of the deluxe edition.',
            'With 1989 (Taylor’s Version) on October 27, 2023, Taylor shared her handwritten first drafts of Wonderland and New Romantics. The Wonderland draft had an early verse in which the couple play at being royalty in the hallways. It was later reworked into a quieter account of the two parting ways.',
            'The re-recording, produced by Taylor and Christopher Rowe, came out on 1989 (Taylor’s Version) the same day.',
          ],
          supported: [
            'The A.V. Club and Business Insider have both listed it among Taylor’s most underrated songs.',
          ],
        },
        live: [
          {
            date: '2015',
            event: 'The 1989 World Tour',
            note: 'Played on some dates, sometimes on acoustic guitar.',
          },
          {
            date: '2018',
            event: 'Reputation Stadium Tour, Houston',
            note: 'A surprise song at the Houston stop.',
          },
          {
            date: '2024',
            event: 'The Eras Tour, Milan and Vancouver',
            note: 'Mashed up with “The 1” in Milan and with “Haunted” in Vancouver.',
          },
        ],
        connections: [
          {
            relatedId: 'song:new-romantics',
            label: 'New Romantics',
            why: 'The other deluxe-edition bonus song whose first draft Taylor shared with the re-recording.',
          },
          {
            relatedId: 'song:the-1',
            label: 'the 1',
            why: 'Its Eras Tour mashup partner in Milan.',
          },
          {
            relatedId: 'song:haunted',
            label: 'Haunted',
            why: 'Its Eras Tour mashup partner in Vancouver.',
          },
        ],
        sources: [
          { name: 'Wonderland (Taylor Swift song) — Wikipedia', url: 'https://en.wikipedia.org/wiki/Wonderland_(Taylor_Swift_song)' },
          { name: 'The Verge — 1989 bonus songs reach iTunes (Feb. 18, 2015)', url: 'https://www.theverge.com/2015/2/18/8058393/taylor-swift-1989-bonus-songs-itunes' },
          { name: 'E! News — Taylor reveals original lyrics for New Romantics and Wonderland (Oct. 27, 2023)', url: 'https://www.eonline.com/news/1388829/taylor-swift-reveals-original-lyrics-for-1989s-new-romantics-and-wonderland' },
        ],
      },
    },
    {
      slug: 'you-are-in-love',
      trackNumber: 15,
      trackTitle: 'You Are in Love',
      youtubeId: 'a_zwscPcDGM', // oEmbed-verified official Taylor Swift channel
      release: '1989 (Deluxe Edition)',
      releaseDate: '2014-10-27',
      writers: ['Taylor Swift', 'Jack Antonoff'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      note: 'Written over an Antonoff instrumental about a love she had only witnessed, not lived.',
      summary:
        'A definition of real love assembled from small, unglamorous proofs — a spoiled breakfast, a word whispered mid-dance — narrated by someone standing just outside it.',
      inspiration:
        'A song about the ordinary intimacy of a love observed from the outside.',
      themes: ['quiet love', 'witnessing intimacy', 'yearning for the ordinary'],
      sourceUrl: 'https://en.wikipedia.org/wiki/You_Are_in_Love',
      sources: [wiki('You Are in Love', 'You_Are_in_Love', 'song article: inspiration'), ALBUM],
      dossier: {
        whyItMatters: [
          "A deluxe-edition song that became a surprise-song moment on the Eras Tour. Rolling Stone reported it was the surprise song on Aug. 4, 2023 at SoFi Stadium, paired with 'Our Song,' and that Swift later revealed it as the third surprise song added to the Disney+ version of the Eras Tour concert film.",
          "Billboard reported the footage of her performing it on piano had been cut from the theatrical and on-demand releases, and was restored for the March 14, 2024 Disney+ release."
        ],
        meaning: {
          supported: [
            "Billboard's February 2015 report said Swift announced the 1989 deluxe-edition bonus songs, which had been on the Target version since October, would reach iTunes one at a time, starting with 'Wonderland,' with 'You Are in Love' and 'New Romantics' to follow. That is release history, not a statement about the song's subject."
          ]
        },
        live: [
          {
            date: "August 4, 2023",
            event: "The Eras Tour, Inglewood (SoFi Stadium)",
            note: "Billboard's surprise-song list and Rolling Stone both place it at SoFi Stadium on Aug. 4. Rolling Stone says it was paired with 'Our Song.'"
          },
          {
            date: "March 14, 2024",
            event: "The Eras Tour (Taylor's Version) on Disney+",
            note: "Swift confirmed it on Good Morning America as the third of four added acoustic songs. Swift shared a sneak-peek clip of the SoFi performance, sitting at the flower-painted piano as fans waved light-up bracelets."
          }
        ],
        sources: [
          {
            name: "Taylor Swift Reveals 'You Are in Love' as Third Surprise Song for 'Eras Tour' Disney+ Version - Rolling Stone",
            url: "https://www.rollingstone.com/music/music-news/taylor-swift-you-are-in-love-surprise-song-eras-tour-disney-1234987508/"
          },
          {
            name: "Taylor Swift Confirms This '1989' Fan Favorite Is the Third Acoustic Song in Disney+ 'Eras Tour': Watch - Billboard",
            url: "https://www.billboard.com/music/music-news/taylor-swift-you-are-in-love-eras-tour-film-disney-sneak-peek-1235632866/"
          },
          {
            name: "Taylor Swift Releasing '1989' Bonus Songs to iTunes - Billboard",
            url: "https://www.billboard.com/music/music-news/taylor-swift-1989-bonus-songs-itunes-6473113/"
          },
          {
            name: "All the Surprise Songs Taylor Swift Performed on The Eras Tour - Billboard",
            url: "https://www.billboard.com/lists/taylor-swift-eras-tour-surprise-songs/"
          }
        ]
      },
    },
    {
      slug: 'new-romantics',
      trackNumber: 16,
      trackTitle: 'New Romantics',
      youtubeId: '3-BcH7KowGE', // oEmbed-verified official Taylor Swift channel
      release: '1989 (Deluxe Edition)',
      releaseDate: '2014-10-27',
      writers: ['Taylor Swift', 'Max Martin', 'Shellback'],
      producers: ['Max Martin', 'Shellback'],
      singleReleaseDate: '2016-02-23',
      note: 'The deluxe cut fans insisted was the best song on the record until it got promoted to single — a generation shrugging brightly at its own heartbreak.',
      summary:
        'An anthem for treating heartbreak as raw material: bored, broke, and making something grand out of what was hurled at you. Fans consider its non-album status a historic injustice, affectionately.',
      inspiration: null,
      themes: ['generational irony', 'heartbreak as material', 'collective joy'],
      sourceUrl: 'https://en.wikipedia.org/wiki/New_Romantics_(song)',
      sources: [
        wiki('New Romantics (song)', 'New_Romantics_(song)', 'song article: single promotion'),
        ALBUM,
      ],
      dossier: {
        whyItMatters: [
          'Left off the standard album and first heard only on the Target-exclusive deluxe CD, it reached iTunes in early 2015 with the other bonus songs. In February 2016 it became the seventh and final single from 1989, sent to US pop radio on February 23. It peaked at No. 46 on the Hot 100.',
          'Critics took the fans’ side. Rob Sheffield of Rolling Stone ranked it the second-best song of 2014, and Rolling Stone’s list of the best songs of the 2010s called its bonus-track status “one of pop’s greatest crimes,” describing it as the album’s actual thesis.',
        ],
        meaning: {
          confirmed: [
            'Written by Taylor with Max Martin and Shellback, who produced it. It was recorded at MXM Studios in Stockholm and Conway Recording Studios in Los Angeles.',
            'The video, directed by Jonas Åkerlund, is cut from 1989 World Tour concert and backstage footage, with Taylor talking to fans over it. It premiered as an Apple Music exclusive on April 6, 2016 and went free on YouTube and Vevo a week later.',
            'The handwritten first draft Taylor shared with 1989 (Taylor’s Version) on October 27, 2023 shows the bridge began with a different image. A discarded verse used the phrase “anti-hero,” which she would reuse as the title of a Midnights single eight years later.',
          ],
          supported: [
            'The title nods to the New Romantic movement of late-1970s and 1980s British pop, in keeping with the album’s Eighties synth-pop palette.',
            'Not everyone agreed: The Washington Post’s Chris Richards called it one of the album’s weakest lyrical moments when 1989 came out.',
          ],
        },
        live: [
          {
            date: '2015',
            event: 'The 1989 World Tour',
            note: 'On the main set list; footage from the tour later became its music video.',
          },
          {
            date: 'October 22, 2016',
            event: 'Formula 1 United States Grand Prix, Circuit of the Americas',
            note: 'Part of her headline set at the race weekend in Austin.',
          },
          {
            date: 'August 9, 2023',
            event: 'The Eras Tour, SoFi Stadium',
            note: 'The acoustic surprise song on the night she announced 1989 (Taylor’s Version).',
          },
          {
            date: 'May 19, 2024',
            event: 'The Eras Tour, Friends Arena, Stockholm',
            note: 'A guitar medley with “Message in a Bottle” and “How You Get the Girl,” dedicated to Max Martin in his hometown.',
          },
        ],
        connections: [
          {
            relatedId: 'song:anti-hero',
            label: 'Anti-Hero',
            why: 'The phrase sat in a discarded New Romantics verse years before it became a Midnights title.',
          },
          {
            relatedId: 'song:wonderland',
            label: 'Wonderland',
            why: 'Its fellow deluxe-edition bonus song, whose first draft was shared alongside it.',
          },
        ],
        sources: [
          { name: 'New Romantics (song) — Wikipedia', url: 'https://en.wikipedia.org/wiki/New_Romantics_(song)' },
          { name: 'Rolling Stone — the 100 best songs of the 2010s: New Romantics', url: 'https://www.rollingstone.com/music/music-lists/the-100-best-songs-of-the-2010s-917532/taylor-swift-new-romantics-917602/' },
          { name: 'The Verge — 1989 bonus songs reach iTunes (Feb. 18, 2015)', url: 'https://www.theverge.com/2015/2/18/8058393/taylor-swift-1989-bonus-songs-itunes' },
          { name: 'E! News — Taylor reveals original lyrics for New Romantics and Wonderland (Oct. 27, 2023)', url: 'https://www.eonline.com/news/1388829/taylor-swift-reveals-original-lyrics-for-1989s-new-romantics-and-wonderland' },
        ],
      },
    },
    {
      slug: 'slut',
      trackNumber: 17,
      trackTitle: '"Slut!"',
      youtubeId: 'qrxsceexTBw', // oEmbed-verified official Taylor Swift channel
      release: "1989 (Taylor's Version) — From The Vault",
      releaseDate: '2023-10-27',
      writers: ['Taylor Swift', 'Jack Antonoff', 'Patrik Berger'],
      producers: ['Taylor Swift', 'Jack Antonoff', 'Patrik Berger'],
      isFromTheVault: true,
      note: 'The vault title that made everyone brace for a diss track — and turned out to be a dreamy shrug: if the tabloids will call her that anyway, this love is worth the headline.',
      summary:
        'Written from inside the 2014 slut-shaming coverage: instead of anger, it floats — choosing the romance and letting the name-calling be the tax. The quotation marks in the title do the heavy lifting.',
      inspiration:
        'Swift’s 1989 TV prologue discussed the era’s dating-life pile-on directly; the song is the vault’s comment on that coverage.',
      themes: ['slut-shaming', 'choosing love anyway', 'defusing a slur'],
      sourceUrl: 'https://en.wikipedia.org/wiki/%22Slut!%22',
      sources: [
        wiki('"Slut!" (song)', '%22Slut!%22', 'song article: vault context and reception'),
        TV,
      ],
      dossier: {
        whyItMatters: [
          "Billboard reported that Swift revealed the title on Instagram on Sept. 20, 2023, as one more 'From the Vault' track, alongside the full track list for 1989 (Taylor's Version).",
          "On release it debuted at No. 3 on the Hot 100 dated Nov. 11, 2023, behind two other 1989 vault songs, per Billboard's chart report."
        ],
        meaning: {
          supported: [
            "Rolling Stone's review called it a hazy, shimmering ode to being unabashedly in love, even if you are shamed and sexualized for it, and noted it was written when the word was far more common than it is now. That is the reviewer's reading.",
            "The Guardian's reviewer heard something different in the same song: a shimmering tale of inappropriate sexual adventure, as Swift channels Lana Del Rey cosplaying a moonlit ingenue. The two outlets read its tone differently; these are reviewers' readings."
          ]
        },
        sources: [
          {
            name: "Taylor Swift's Full '1989 (Taylor's Version)' Track List Is Here With No Features & One More 'Vault' Track - Billboard",
            url: "https://www.billboard.com/music/pop/taylor-swift-1989-taylors-version-track-list-no-features-1235416961/"
          },
          {
            name: "Taylor Swift Charts All 21 Songs From '1989 (Taylor's Version)' on the Hot 100 - Billboard",
            url: "https://www.billboard.com/music/chart-beat/taylor-swift-1989-taylors-version-all-songs-hot-100-1235464591/"
          },
          {
            name: "'1989 (Taylor's Version)' Is Our Deepest Look Yet Into the Record That Made Everyone a Swiftie - Rolling Stone",
            url: "https://www.rollingstone.com/music/music-album-reviews/taylor-swift-1989-taylors-version-review-2-1234804286/"
          },
          {
            name: "Taylor Swift: 1989 (Taylor's Version) review – subtle bonus tracks add new depths to a classic - The Guardian",
            url: "https://www.theguardian.com/music/2023/oct/27/taylor-swift-1989-taylors-version-review-republic"
          }
        ]
      },
    },
    {
      slug: 'say-dont-go',
      trackNumber: 18,
      trackTitle: "Say Don't Go",
      youtubeId: 'C-z-IckrQK8', // oEmbed-verified official Taylor Swift channel
      release: "1989 (Taylor's Version) — From The Vault",
      releaseDate: '2023-10-27',
      writers: ['Taylor Swift', 'Diane Warren'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      isFromTheVault: true,
      note: 'The one-time-only Diane Warren co-write, rescued from the 2014 cutting-room floor.',
      summary:
        'Loving someone who lets you twist: she keeps waiting for him to fight for it, and the silence is its own answer. A legendary songwriter pairing fans did not know existed until the vault opened.',
      inspiration:
        'Written with Warren during the 1989 sessions, per Wikipedia — Warren later said she had wondered for years if it would ever surface.',
      themes: ['one-sided devotion', 'waiting to be chosen', 'lost collaborations'],
      sourceUrl: "https://en.wikipedia.org/wiki/Say_Don't_Go",
      sources: [wiki("Say Don't Go", "Say_Don't_Go", 'song article: Warren co-write'), TV],
      dossier: {
        whyItMatters: [
          "Billboard reported that Swift and Diane Warren co-wrote the song in 2013, and that on release it launched at No. 5 on the Hot 100 dated Nov. 11, 2023, giving Warren her 33rd career top 10 and her first since 2001.",
          "Rolling Stone reported that Warren had wondered why the song did not make the original 1989 tracklist, and that she learned from her lawyer that Swift would finally release it nearly ten years later."
        ],
        meaning: {
          supported: [
            "Warren told Rolling Stone that she and Swift 'sat down and wrote the song' from scratch in the last few days of 2013, and that they demoed it on New Year's Day, with Swift playing it on acoustic guitar. She said Swift was 'very particular about how she said certain things.' This is the co-writer's account; the interview does not quote Swift on the song's subject.",
            "Warren also told Rolling Stone the released version kept the lyrics they wrote nine years earlier: 'It still stands. It's timeless.'",
            "Rolling Stone's album review called it a distant cousin of the album's 'I Wish You Would,' reimagined as a straight-up power ballad. That is the reviewer's comparison."
          ]
        },
        voices: [
          {
            who: "Diane Warren",
            context: "Speaking to Rolling Stone around the October 27, 2023 release",
            note: "'Everything has its time, you know? It took a while to see the light of day, but I'm glad it finally did. It was worth the wait.'"
          }
        ],
        sources: [
          {
            name: "Taylor Swift and Diane Warren Wrote 'Say Don't Go' 9 Years Ago. She Still Thinks It's a 'F-cking Hit' - Rolling Stone",
            url: "https://www.rollingstone.com/music/music-features/taylor-swift-diane-warren-writing-1989-vault-track-say-dont-go-1234864465/"
          },
          {
            name: "Diane Warren Earns Her 33rd Hot 100 Top 10 as a Writer Thanks to Taylor Swift's 'Say Don't Go (Taylor's Version)' - Billboard",
            url: "https://www.billboard.com/music/chart-beat/diane-warren-hot-100-top-10-taylor-swift-say-dont-go-1235464596/"
          },
          {
            name: "'1989 (Taylor's Version)' Is Our Deepest Look Yet Into the Record That Made Everyone a Swiftie - Rolling Stone",
            url: "https://www.rollingstone.com/music/music-album-reviews/taylor-swift-1989-taylors-version-review-2-1234804286/"
          }
        ]
      },
    },
    {
      slug: 'now-that-we-dont-talk',
      trackNumber: 19,
      trackTitle: "Now That We Don't Talk",
      youtubeId: 'yF4ulRTCn44', // oEmbed-verified official Taylor Swift channel
      release: "1989 (Taylor's Version) — From The Vault",
      releaseDate: '2023-10-27',
      writers: ['Taylor Swift', 'Jack Antonoff'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      isFromTheVault: true,
      note: 'The shortest track on 1989 (Taylor\'s Version) at 2:26 — a disco-strut post-mortem that lists the borrowed tastes she can finally drop.',
      summary:
        'After the silence sets in, the wins count themselves: no more faking a taste for his music, his friends, his idea of her. Petty, precise, and over in under two and a half minutes.',
      inspiration:
        'Fans immediately mapped its details to the mid-2010s chapter the 1989 vault covers (unconfirmed); the documented fact is its brevity — at 2:26 the shortest track on 1989 (Taylor\'s Version).',
      themes: ['post-breakup clarity', 'identity reclaimed', 'brevity as flex'],
      fanLore:
        'Fan reading (unconfirmed): the yacht-and-long-hair details fans link to a specific 2015–16 relationship.',
      sourceUrl: "https://en.wikipedia.org/wiki/Now_That_We_Don't_Talk",
      sources: [
        wiki(
          "Now That We Don't Talk",
          "Now_That_We_Don't_Talk",
          'song article: length record and reception',
        ),
        TV,
      ],
      // Depth ledger #1479 (2026-07-24): verify the length record, the production
      // story, the No. 2 chart run vs the other four vault tracks, named
      // reception, live history, and the reveal/rollout.
      discussion: [
        'At 2 minutes 26 seconds "Now That We Don\'t Talk" is the shortest track on 1989 (Taylor\'s Version), and at release it was widely noted as among the briefest studio recordings in her catalog. Swift and Jack Antonoff wrote and produced it during the original 1989 era but left it off the 2014 album because, as Swift put it, they "couldn\'t get it right at the time"; the finished vault version is a synth-pop and disco hybrid — disco grooves, thrumming synths and a falsetto chorus — tracked across Conway, Electric Lady, Sharp Sonics and Rough Customer studios, with Antonoff programming and playing synths, guitar and background vocals, Serban Ghenea mixing and Randy Merrill mastering.',
        'It was the best-charting of the five From The Vault tracks after "Is It Over Now?": it debuted and peaked at No. 2 on the Billboard Hot 100 (chart dated Nov. 11, 2023) — one of Swift\'s record run of No. 2 hits — with matching No. 2 peaks in Australia, Canada, New Zealand, the UK and on the Global 200, ahead of "Slut!," "Say Don\'t Go" and "Suburban Legends." No RIAA certification for the track has been reported; internationally it went Platinum in Australia, Gold in Brazil and New Zealand, and Silver in the UK. Critics singled it out as a vault standout: Rolling Stone\'s Rob Sheffield praised its "acerbic wit," Paste\'s Elizabeth Braaten called it "an inevitable instant classic in Swiftian lore," The Line of Best Fit\'s Kelsey Barnes found the falsetto "deliciously infectious," and NME\'s Hollie Geraghty named it the best of the five vault songs — though Clash\'s reviewer counted it among the album\'s slighter cuts.',
        'The 1989 (Taylor\'s Version) vault titles were revealed in September 2023 through a Google search-puzzle promotion Swift ran with the company, and the song received an official lyric video on her YouTube channel alongside the re-recording. Unusually for a vault cut, it entered the Eras Tour setlist: Swift performed it as an acoustic surprise song in São Paulo on Nov. 24, 2023, and again in Lisbon on May 25, 2024 as part of a guitar mash-up with "The Tortured Poets Department." No standalone streaming record has been documented for the track beyond its chart run, so any such milestone stays unclaimed here.',
      ],
      discussionSources: [
        wiki(
          "Now That We Don't Talk",
          "Now_That_We_Don't_Talk",
          'runtime record, production credits, chart peaks, certifications, reception, and Eras Tour performances',
        ),
        TV,
        {
          source_url: 'https://www.rollingstone.com/music/music-album-reviews/taylor-swift-1989-taylors-version-review-2-1234804286/',
          source_title: "Taylor Swift's '1989 (Taylor's Version)' Review: Best Vault Tracks Yet",
          publisher: 'Rolling Stone',
          source_type: 'reputable_press',
          accessed_at: '2026-07-24',
          reliability_score: 4,
          notes: 'Sheffield naming it and "Is It Over Now?" the vault highlights, on its "acerbic wit"',
        },
        {
          source_url: 'https://www.nme.com/reviews/album/taylor-swift-1989-taylors-version-review-lyrics-tracklist-3522001',
          source_title: "Taylor Swift - '1989 (Taylor's Version)' review: still her best album",
          publisher: 'NME',
          source_type: 'reputable_press',
          accessed_at: '2026-07-24',
          reliability_score: 4,
          notes: 'Hollie Geraghty naming it the best vault track',
        },
      ],
    },
    {
      slug: 'suburban-legends',
      trackNumber: 20,
      trackTitle: 'Suburban Legends',
      youtubeId: 'ZGBPKYbzSXs', // oEmbed-verified official Taylor Swift channel
      release: "1989 (Taylor's Version) — From The Vault",
      releaseDate: '2023-10-27',
      writers: ['Taylor Swift', 'Jack Antonoff'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      isFromTheVault: true,
      note: 'A vault daydream about a love that was supposed to be hometown-mythology material — the kind people tell stories about at reunions.',
      summary:
        'She casts the two of them as destined local legend, then watches him wreck the legend on schedule — grandiose romance meeting ordinary disappointment.',
      inspiration: null,
      themes: ['mythologizing love', 'destiny versus reality', 'forgiving too fast'],
      sourceUrl: 'https://en.wikipedia.org/wiki/Suburban_Legends_(song)',
      sources: [
        wiki('Suburban Legends (song)', 'Suburban_Legends_(song)', 'song article: vault release'),
        TV,
      ],
      dossier: {
        whyItMatters: [
          "Billboard reported that Swift surprised the Rio de Janeiro crowd by playing it on piano on Nov. 17, 2023, in the acoustic set of the Eras Tour show at Estadio Olimpico Nilton Santos, and described it as the song's live debut.",
          "On release it entered the Hot 100 at No. 10 on the chart dated Nov. 11, 2023, per Billboard's chart report."
        ],
        meaning: {
          supported: [
            "Rolling Stone's album review called it a euphoric, dizzying rush, with Jack Antonoff's production likened to the soundtrack to an addictive arcade game. That is the reviewer's description.",
            "The Guardian's reviewer described it as a doomed schooldays romance full of perfect lines. That is the reviewer's reading; neither review quotes Swift on the song's meaning."
          ]
        },
        live: [
          {
            date: "November 17, 2023",
            event: "The Eras Tour, Rio de Janeiro (Estadio Olimpico Nilton Santos)",
            note: "Billboard reported the piano performance as the song's live debut, and that the crowd screamed from the first line."
          }
        ],
        sources: [
          {
            name: "Taylor Swift Performs 'Suburban Legends' Live for the First Time in Rio de Janeiro - Billboard",
            url: "https://www.billboard.com/music/music-news/taylor-swift-suburban-legends-live-rio-de-janeiro-brazil-eras-tour-1235491862/"
          },
          {
            name: "Taylor Swift Charts All 21 Songs From '1989 (Taylor's Version)' on the Hot 100 - Billboard",
            url: "https://www.billboard.com/music/chart-beat/taylor-swift-1989-taylors-version-all-songs-hot-100-1235464591/"
          },
          {
            name: "'1989 (Taylor's Version)' Is Our Deepest Look Yet Into the Record That Made Everyone a Swiftie - Rolling Stone",
            url: "https://www.rollingstone.com/music/music-album-reviews/taylor-swift-1989-taylors-version-review-2-1234804286/"
          },
          {
            name: "Taylor Swift: 1989 (Taylor's Version) review – subtle bonus tracks add new depths to a classic - The Guardian",
            url: "https://www.theguardian.com/music/2023/oct/27/taylor-swift-1989-taylors-version-review-republic"
          }
        ]
      },
    },
    {
      slug: 'is-it-over-now',
      trackNumber: 21,
      trackTitle: 'Is It Over Now?',
      youtubeId: 'tNxUxm3-658', // oEmbed-verified official Taylor Swift channel
      release: "1989 (Taylor's Version) — From The Vault",
      releaseDate: '2023-10-27',
      writers: ['Taylor Swift', 'Jack Antonoff'],
      producers: ['Taylor Swift', 'Jack Antonoff'],
      isFromTheVault: true,
      isSingle: true,
      note: 'The vault’s parting shot — it debuted at No. 1, nine years after the sessions that produced it, and set fans loose on its very specific imagery.',
      summary:
        'The question you ask when a breakup never got a clean ending: who ended what, and when, and why is he already photographed with someone new. The sharpest-elbowed writing in the 1989 vault.',
      inspiration:
        'Fans connect its wardrobe and boat-trip imagery to heavily photographed 2013–14 tabloid moments (unconfirmed by Swift); its Hot 100 No. 1 debut in 2023 is the documented headline.',
      themes: ['ambiguous endings', 'receipts', 'delayed vindication'],
      fanLore:
        'Fan reading (unconfirmed): the paparazzi-era references fans treat as timestamping the subject.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Is_It_Over_Now%3F',
      sources: [
        wiki(
          'Is It Over Now?',
          'Is_It_Over_Now%3F',
          'song article: chart debut and speculation coverage',
        ),
        TV,
      ],
      dossier: {
        whyItMatters: [
          "'Is It Over Now?' is the closing 'From the Vault' track on 1989 (Taylor's Version), a song Swift wrote with Jack Antonoff in 2014 but shelved before the original album's release. Its 2023 debut let fans hear, essentially for the first time, a missing piece of the emotional puzzle from Swift's pop reinvention era — and it landed immediately, debuting at No. 1 on the Billboard Hot 100 and making Swift the first female soloist to replace herself atop that chart twice (it knocked her own 'Cruel Summer' from the top spot).",
          "The song matters to the 1989 story specifically because critics and fans widely heard it as a direct continuation of the album's central breakup narrative, functioning almost as a hidden final chapter to songs like 'Out of the Woods' and 'I Wish You Would.' Its release as part of the re-recording project also reinforced the broader significance of the Taylor's Version era: previously unheard vault material reshaping how audiences understand a decade-old album."
        ],
        meaning: {
          confirmed: [
            "Swift confirmed the song was written for 1989 in 2014 but left off the final tracklist, and that she wrote and produced it with longtime collaborator Jack Antonoff for the 2023 re-recording.",
            "In a voice recording shared publicly around the album's release, Swift said she always thought of 'Is It Over Now?' as a 'sister' song to 'Out of the Woods' and 'I Wish You Would,' explicitly linking it to the same emotional territory as those 1989 tracks."
          ],
          supported: [
            "Critics widely praised 'Is It Over Now?' as one of the standout vault tracks and one of Swift's strongest songs of 2023, highlighting its internal rhyme scheme, rhetorical-question structure, and its role as an emotional coda to the original album's breakup arc.",
            "Multiple outlets drew direct musical and narrative parallels between 'Is It Over Now?' and 'Out of the Woods,' framing the newer song as effectively answering the earlier song's central question about whether the relationship survived."
          ],
          fanTheories: [
            "Widely repeated fan theory (not confirmed by Taylor): the song is about a past relationship, based on lyrical details fans connect to that era, including 'blue dress on a boat,' read as a reference to a paparazzi photo of Taylor alone on a boat. Taylor has not named the subject, and this guide doesn't name anyone.",
            "Fans have also speculated about who a lyric about a successor who resembles the narrator refers to, though this reading is speculative and unconfirmed."
          ]
        },
        connections: [
          {
            relatedId: "song:out-of-the-woods",
            label: "Out of the Woods",
            why: "Swift herself called the two songs 'sisters'; critics read Is It Over Now? as narratively and musically answering the open question Out of the Woods poses about whether a relationship survived."
          },
          {
            relatedId: "song:i-wish-you-would",
            label: "I Wish You Would",
            why: "Swift grouped this track with Is It Over Now? and Out of the Woods as belonging to the same emotional cluster of songs from the 1989 era dealing with a fraught, unresolved relationship."
          },
          {
            relatedId: "song:style",
            label: "Style",
            why: "Both songs are widely read by fans as referencing the same ex-partner and share a preoccupation with jealousy, infidelity, and a former lover moving on to someone new."
          },
          {
            relatedId: "song:slut",
            label: "'Slut!'",
            why: "As the vault track immediately preceding Is It Over Now? on 1989 (Taylor's Version), it shares the retrospective, image-reckoning perspective that colors much of the vault material added to the reissue."
          }
        ],
        sources: [
          { name: "Is It Over Now? - Wikipedia", url: "https://en.wikipedia.org/wiki/Is_It_Over_Now%3F" },
          { name: "1989 (Taylor's Version) - Wikipedia", url: "https://en.wikipedia.org/wiki/1989_(Taylor%27s_Version)" },
          { name: "How Taylor Swift's new song 'Is It Over Now?' answers her big relationship question from 'Out of the Woods' - Entertainment Weekly", url: "https://ew.com/music/taylor-swift-is-it-over-now-answers-out-of-the-woods-question-1989-taylors-version/" },
          { name: "Taylor Swift References Viral Boat Photo in New Vault Track 'Is It Over Now?' - People", url: "https://people.com/taylor-swift-references-viral-boat-photo-in-vault-track-is-it-over-now-8383895" }
        ]
      },
    },
  ],
};
