// Clownbot's no-DB fallback lore — the seed-authored source for
// apps/web/lib/longlive/clownbot-lore.generated.ts.
//
// Migrated 2026-09-04 per Fable ruling FR-t_2745eb60-1 (issue #3515): this
// content used to be hand-edited directly in apps/web/lib/longlive/
// clownbot-lore.ts by the unattended Rumor Desk lane, which put unattended
// content editing directly on runtime app source — a hard limit violation.
// The ruling moved the editing surface here, into the seed-only Vault Run
// lane, while keeping the generated artifact's shape identical.
//
// Lives in its own supabase/seed/clownbot-lore/ directory (not
// supabase/seed/content/) on purpose: scripts/sync-longlive-content.mjs
// scans every *.mjs under supabase/seed/content/ as vault-moment content
// with a completely different { eraSlug, items } shape — dropping this file
// in there would have it silently mis-parsed by that generator too.
//
// REFRESH PATH: docs/content-ops/clownbot-rumor-refresh.md and
// docs/agents/runner-prompts/vault-lanes/4-rumor-desk.md Part C. Edit THIS
// FILE, then run `npm run sync:content` (or
// `node scripts/sync-clownbot-lore.mjs` directly) to regenerate
// clownbot-lore.generated.ts. Never hand-edit the generated file.
//
// THE ONE RULE, unchanged: no source, no ship. Every item carries at least
// one named outlet with a real https URL and a real date — enforced both by
// scripts/sync-clownbot-lore.mjs (drops anything that doesn't qualify, same
// as the era-secrets / theories generators) and by
// apps/web/lib/longlive/clownbot-lore.test.ts on the built output.
//
// Schema (mirrors the `LoreItem` type in apps/web/lib/longlive/types.ts —
// see docs/content-ops/clownbot-rumor-refresh.md for the full field guide):
//   id, status ('rumor'|'reported'|'confirmed'|'debunked'), date,
//   lastCheckedOn, headline, detail, sources: [{ name, url }], prompts?,
//   ledger?: { theory, verdict: 'clowned'|'confirmed', on }, evergreen?, tags?
//
// Bump `updatedOn` below on every editorial sweep — it becomes
// LORE_UPDATED_ON, surfaced to the reader per the "staleness is shown, never
// hidden" rule (docs/content-ops/clownbot-rumor-refresh.md).
export default {
  updatedOn: '2026-12-12',
  items: [
    {
      // Added 2026-11-18 (Vault Run, Rumor Desk). Read directly: the ABC News
      // full nominee list and Stereogum's Album of the Year piece. Mirrors the
      // Vault moment showgirl-2027-grammy-nominations.
      id: 'grammys-2027-nominations',
      status: 'confirmed',
      date: '2026-11-16',
      lastCheckedOn: '2026-11-18',
      headline: 'Five 2027 Grammy nods, and an eighth Album of the Year nomination',
      detail:
        'At the 69th Grammy nominations on 16 November 2026, Taylor earned five nods: Album of the Year for The Life of a Showgirl, Record of the Year for "The Fate of Ophelia", Song of the Year and Best Song Written for Visual Media for "I Knew It, I Knew You", and Best Pop Duo/Group Performance for the title track with Sabrina Carpenter. It is her eighth Album of the Year nomination. Showgirl missed Best Pop Vocal Album, and Raye led the field with 11. The ceremony is 7 February 2027. The four new Encore songs are not in this race: they came out on 25 September 2026, after the window closed on 28 August, and become eligible as individual songs at the 2028 Grammys.',
      sources: [
        {
          name: 'ABC News',
          url: 'https://abcnews.com/GMA/Culture/grammy-nominations-2027-full-list/story?id=138113372',
        },
        {
          name: 'Stereogum',
          url: 'https://stereogum.com/2518141/album-of-the-year-grammy-nominees-2027-include-rosalia-phoebe-bridgers-taylor-swift/news',
        },
        {
          name: 'E! News',
          url: 'https://www.eonline.com/news/1438114/grammys-why-taylor-swifts-life-of-a-showgirl-the-encore-not-nominated',
        },
      ],
      prompts: [
        'Eight Album of the Year nominations and zero Song of the Year wins. Is "I Knew It, I Knew You" the one that finally breaks the streak? Commit.',
      ],
      tags: ['tloas', 'awards', 'grammys'],
    },
    {
      // Added 2026-11-02 (Vault Run, Rumor Desk). The campaign is documented
      // (The Ankler, Showbiz411); the nomination is the open question. It
      // resolves at the Academy shortlist (15 Dec 2026) and nominations
      // (21 Jan 2027).
      id: 'iki-oscar-campaign',
      status: 'reported',
      date: '2026-11-01',
      // Rechecked 2026-11-08 (Vault Run): still `reported`, no nomination yet; the Academy's Original Song shortlist is due Dec. 15.
      // Rechecked 2026-11-10 (Vault Run): nothing in the Nov. 7-10 news digest changes this; status unchanged.
      // Rechecked 2026-11-14 (Vault Run): campaign widened to Golden Globe voters (press conference reported Nov. 13-14, HELLO!); still no nomination, status unchanged.
      // Rechecked 2026-11-18 (Vault Run): the song picked up Song of the Year and Best Song Written for Visual Media nominations at the Nov. 16 Grammy nominations; still no Oscar nomination, status unchanged.
      // Rechecked 2026-11-20 (Vault Run): nothing from the Academy before the 15 Dec shortlist; status unchanged.
      // Rechecked 2026-11-22 (Vault Run): nothing in the Nov. 18-22 news digest touches the Oscar race; the 15 Dec shortlist is still ahead, status unchanged.
      // Rechecked 2026-11-24 (Vault Run): web searches and the Nov. 18-24 news digest show no announcement or resolution; status unchanged.
      // Rechecked 2026-11-26 (Vault Run): the song won Song – Animated Film at the 17th Hollywood Music in Media Awards on Nov. 18 (TheWrap, Steve Pond), a precursor and not the Oscar; the Academy shortlist (15 Dec) is still ahead, status unchanged.
      // Rechecked 2026-11-28 (Vault Run): a web search and the news digest (Nov. 17-20 entries) show no announcement, confirmation or denial; status unchanged.
      // Rechecked 2026-12-02 (Vault Run): web searches and the news digest show no Golden Globe or Academy announcement yet; the 15 Dec shortlist is still ahead, status unchanged.
      // Rechecked 2026-12-04 (Vault Run): no Academy or Golden Globe announcement yet; Golden Globe nominations are set for 7 Dec (AwardsWatch) and the Academy shortlist for 15 Dec. Status unchanged.
      // Rechecked 2026-12-06 (Vault Run): the song was nominated for Best Song at the 32nd Critics Choice Awards on 4 Dec (The A.V. Club, read directly). Variety's Jon Burlingame (5 Dec) lists it among the Oscar contenders. A digest link claiming a Golden Globe nomination redirected to Variety's homepage, and Variety's own predictions piece puts the Globe nominations on Monday 7 Dec, so that claim is not carried. Status unchanged.
      // Rechecked 2026-12-08 (Vault Run): nominated for Best Original Song at the 84th Golden Globes on 7 Dec, her fifth Globe nomination (Billboard, Paul Grein; Stereogum; both read directly). On 6 Dec she did an awards Q&A in Los Angeles with the voice cast, moderated by Conan O'Brien, the day before preliminary Oscar voting opened (Billboard). Still no Oscar nomination; the shortlist is 15 Dec. Status unchanged.
      // Rechecked 2026-12-10 (Vault Run): campaign continues (THR: Toy Story 5 DGA Q&A, then a surprise Dec. 8 Academy Women's Luncheon appearance). Corrected the Globe count: fifth nomination for Best Original Song, sixth Globe nod overall, after "Carolina" (2023) and the Eras Tour film (2024) (NBC Los Angeles). Shortlist still due 15 Dec.
      // Rechecked 2026-12-12 (Vault Run): TheWrap (Steve Pond, Dec. 11, read directly) lists the song among the 67 that qualified for Best Original Song; members vote for up to 15 for the shortlist, and a January round picks five. Qualifying is eligibility, not a nomination. Status unchanged.
      lastCheckedOn: '2026-12-12',
      headline: 'The Oscar campaign for "I Knew It, I Knew You" goes public',
      detail:
        'On 1 November 2026 Taylor did a Q&A with director Andrew Stanton at a for-your-consideration Toy Story 5 screening in New York for guild and Critics Choice voters, then stayed to meet more than 200 people. The next day the song picked up a Hollywood Music in Media nomination (Song — Animated Film), and it won the category on 18 Nov. Taylor has two Oscar shortlistings, but she has never been nominated for an Oscar. In mid-November she took the campaign to Golden Globe voters as well, at a press conference where she called the film\'s take on kids and screens "a parent-to-parent decision." On 16 November the song also earned Grammy nominations for Song of the Year and Best Song Written for Visual Media, on 4 December a Critics Choice nomination for Best Song, and on 7 December a Golden Globe nomination for Best Original Song, her fifth in that category and sixth Globe nod overall (she has never won one). The day before the Globe nominations she was back on the circuit at a Toy Story 5 awards Q&A in Los Angeles, the day before preliminary Oscar voting opened. On 11 December TheWrap\'s list of Oscar qualifiers put it among 67 songs eligible for Best Original Song. The Academy\'s shortlist lands 15 December. Nothing is decided yet.',
      sources: [
        {
          name: 'The Ankler',
          url: 'https://theankler.com/taylor-swift-wooing-oscar-voters-one-at-a-time/',
        },
        {
          name: 'Showbiz411',
          url: 'https://www.showbiz411.com/2026/11/01/taylor-swift-really-wants-the-oscar-for-her-song-in-toy-story-5-today-she-campaigned-at-an-all-guild-screening-in-nyc-watch-video',
        },
        {
          name: 'TheWrap',
          url: 'https://www.thewrap.com/industry-news/awards/hollywood-music-in-media-nominations-the-odyssey-taylor-swift/',
        },
        {
          name: 'TheWrap',
          url: 'https://www.thewrap.com/industry-news/awards/taylor-swift-diane-warren-win-hollywood-music-in-media-awards/',
        },
        {
          name: 'TheWrap',
          url: 'https://www.thewrap.com/industry-news/awards/oscar-music-races-complete-lists/',
        },
        {
          name: 'HELLO!',
          url: 'https://www.hellomagazine.com/us/934978/taylor-swift-rare-comment-on-children-wedding-to-travis-kelce/',
        },
        {
          name: 'ABC News',
          url: 'https://abcnews.com/GMA/Culture/grammy-nominations-2027-full-list/story?id=138113372',
        },
        {
          name: 'The A.V. Club',
          url: 'https://www.avclub.com/the-odyssey-leads-critics-choice-awards-nominations',
        },
        {
          name: 'Variety',
          url: 'https://variety.com/2026/artisans/news/taylor-swift-oscars-original-song-category-1236966263/',
        },
        {
          name: 'Billboard',
          url: 'https://www.billboard.com/music/awards/taylor-swift-nominated-toy-story-5-golden-globe-2027-1236396157/',
        },
        {
          name: 'Billboard',
          url: 'https://www.billboard.com/music/country/taylor-swif-i-knew-it-i-knew-you-song-meaning-toy-story-5-1236396529/',
        },
        {
          name: 'NBC Los Angeles',
          url: 'https://www.nbclosangeles.com/entertainment/entertainment-news/taylor-swift-golden-globes-nomination-best-original-song/3980113/',
        },
      ],
      prompts: [
        'She met 200 guild voters one selfie at a time. Does that get "I Knew It, I Knew You" onto the Dec. 15 shortlist? Give me odds.',
      ],
      tags: ['awards', 'toy-story-5'],
    },
    {
      id: 'showgirl-encore-patient-zero',
      status: 'confirmed',
      date: '2026-09-25',
      lastCheckedOn: '2026-10-08',
      headline: '"The Life of a Showgirl: The Encore" — four new songs, led by "Patient Zero"',
      detail:
        'On 25 Sept 2026 Taylor released "The Life of a Showgirl: The Encore," an expanded edition of her 2025 album adding four brand-new songs — "Patient Zero," "Pink Clouding," "Babylon" and "Cleveland!" — which she said she wrote afterward in Sweden with Max Martin and Shellback. Spotify said the drop made her the most-streamed female artist in a single day in 2026, and "Patient Zero" the most-streamed song by a female artist in a day this year. An official lyric video is out; the full "Patient Zero" video, directed by Taylor with Colin Farrell and Dakota Johnson, is set to premiere at the VMAs.',
      sources: [
        {
          name: 'Variety',
          url: 'https://variety.com/2026/music/news/taylor-swift-breaks-spotify-records-most-streamed-female-1236876086/',
        },
        {
          name: 'Billboard',
          url: 'https://www.billboard.com/music/pop/taylor-swift-spotify-record-single-day-patient-zero-1236348113/',
        },
        {
          name: 'The Hollywood Reporter',
          url: 'https://www.hollywoodreporter.com/music/music-news/taylor-swift-life-of-a-showgirl-the-encore-4-new-songs-1236708341/',
        },
      ],
      prompts: [
        'The zero motif ran across the whole rollout — the bio swap, the countdown, "Patient Zero." Decode it: deliberate cipher, or fans connecting dots after the fact? Commit.',
        'Encore, not TS13. Put a number on the odds this expansion is the last new music before a genuinely new era.',
      ],
      tags: ['tloas', 'release', 'patient-zero'],
    },
    {
      id: 'masters-buyback',
      status: 'confirmed',
      date: '2025-05-30',
      lastCheckedOn: '2026-08-11',
      headline: 'She bought her masters back',
      detail:
        'On 30 May 2025 Taylor announced on her own website that she had purchased the master recordings of her first six albums from Shamrock Capital — "All of the music I\'ve ever made now belongs to me." Six years, four Taylor\'s Versions, and one very public fight, over.',
      sources: [
        {
          name: 'Billboard',
          url: 'https://www.billboard.com/pro/taylor-swift-regains-control-master-recordings-shamrock/',
        },
        {
          name: 'Variety',
          url: 'https://variety.com/2025/music/news/taylor-swift-buys-rights-first-six-albums-shamrock-1236413964/',
        },
        {
          name: 'The Washington Post',
          url: 'https://www.washingtonpost.com/entertainment/music/2025/05/30/taylor-swift-masters-shamrock-capital/',
        },
      ],
      prompts: [
        'She owns the masters now — so what is the actual argument for ever finishing the re-records? Take a side.',
        'Decode the timing: masters in May, album announcement in August. Coincidence, or a plan? Commit.',
      ],
      evergreen: true,
      tags: ['business', 're-records'],
    },
    {
      id: 'rep-tv-debut-tv',
      status: 'rumor',
      date: '2025-05-30',
      // Rechecked 2026-09-26 (Vault Run): the 22 Sept countdown resolved into a
      // NEW single, "Patient Zero," and then "The Life of a Showgirl: The
      // Encore" (four new songs, out 25 Sept) — new music, but NOT a re-record.
      // The longest-running open question stays open; neither reputation TV nor
      // debut TV has been released or dated.
      // Rechecked 2026-10-20 (Vault Run): Parade (via AOL, 18 Oct) still reports
      // no announcement ahead of the debut's 20th anniversary on 24 Oct 2026;
      // the only "out 24 Oct" claims found are on user-edited fan wikis.
      // Rechecked 2026-10-22 (Vault Run): still no announcement of either;
      // coverage remains fan speculation and unconfirmed retail listings.
      // Rechecked 2026-10-24 (Vault Run), the anniversary itself: the website
      // tribute (Elle, 23 Oct) came with no release; still nothing announced.
      // Rechecked 2026-10-26 (Vault Run): the anniversary passed with no
      // release. Variety (24 Oct) says she did not mark it with a deluxe or
      // anything "so obvious or fan-servicing".
      // Rechecked 2026-11-02 (Vault Run): still nothing announced. The
      // Nov 1-2 news cycle was Toy Story 5 awards campaigning, not a re-record.
      // Rechecked 2026-11-04 (Vault Run): web search finds no announcement of
      // either; results are speculation pieces only. Cosmopolitan (2 Nov) still
      // frames fans as "clowning for Debut TV".
      // Rechecked 2026-11-08 (Vault Run): neither reputation TV nor debut TV has been announced or dated.
      // Rechecked 2026-11-10 (Vault Run): nothing in the Nov. 7-10 news digest changes this; status unchanged.
      // Rechecked 2026-11-18 (Vault Run): nothing in the Nov. 15-18 news digest touches this; status unchanged.
      // Rechecked 2026-11-20 (Vault Run): her Nov. 18 CMA set opened in a dressing room of debut-era dresses and E! News (19 Nov) reports fans reading it as a debut re-release hint; still nothing announced or dated. Status unchanged.
      // Rechecked 2026-11-22 (Vault Run): a web search and the Nov. 18-22 news digest show no announcement of either re-record; status unchanged.
      // Rechecked 2026-11-24 (Vault Run): web searches and the Nov. 18-24 news digest show no announcement or resolution; status unchanged.
      // Rechecked 2026-11-26 (Vault Run): a web search finds no announcement of either; the Nov. 18 CMA performance produced easter-egg readings but no confirmed release or date. Status unchanged.
      // Rechecked 2026-11-28 (Vault Run): a web search and the news digest (Nov. 17-20 entries) show no announcement, confirmation or denial; status unchanged.
      // Rechecked 2026-12-02 (Vault Run): web searches and the news digest show no official announcement, confirmation or denial; status unchanged.
      // Rechecked 2026-12-04 (Vault Run): her 2 Dec THR cover interview with Julia Roberts announced neither re-record; status unchanged.
      // Rechecked 2026-12-06 (Vault Run): the Dec. 3-6 news digest has no confirmation, denial or new reputable report on this; status unchanged.
      // Rechecked 2026-12-08 (Vault Run): the Dec. 5-8 news digest has no confirmation, denial or new reputable report on this; status unchanged.
      // Rechecked 2026-12-10 (Vault Run): no re-record announced; the Dec. 7-10 digest carries only fan readings. Status unchanged.
      // Rechecked 2026-12-12 (Vault Run): the Dec. 11-12 digest has fan theories of a birthday (Dec. 13) announcement (Billboard headline, not read: gated), but nothing announced. Status unchanged.
      lastCheckedOn: '2026-12-12',
      headline: "Reputation (Taylor's Version) and the debut re-record: still unreleased",
      detail:
        'Alongside the masters announcement Taylor said she has not re-recorded even a quarter of reputation, and that those two albums could re-emerge "when the time is right" — not from sadness, but "a celebration now." Neither has been released or dated: the debut album turned 20 on 24 October 2026 with no re-record, deluxe, or announcement. This is the fandom\'s longest-running open question and its most reliable source of clowning.',
      sources: [
        {
          name: 'Rolling Stone',
          url: 'https://www.rollingstone.com/music/music-news/taylor-swift-reputation-taylors-version-not-releasing-1235351379/',
        },
        {
          name: 'Billboard',
          url: 'https://www.billboard.com/music/music-news/reputation-taylors-version-taylor-swift-will-she-release-it-1235985800/',
        },
        {
          name: 'Associated Press',
          url: 'https://apnews.com/article/672dc24782f5b0f04c864a6fd86665d8',
        },
        {
          name: 'Parade (via AOL)',
          url: 'https://www.aol.com/articles/taylor-swifts-debut-album-turns-045000000.html',
        },
        {
          name: 'Variety',
          url: 'https://variety.com/2026/music/news/taylor-swift-interview-debut-album-20th-anniversary-1236930352/',
        },
      ],
      prompts: [
        "Decode this: she said she hasn't re-recorded a quarter of reputation. She said nothing about the debut. What does that omission mean?",
        'Rank the odds: reputation TV, debut TV, or neither ever. Commit to a number.',
      ],
      evergreen: true,
      tags: ['re-records', 'open-question'],
    },
    {
      id: 'tloas-countdown-announcement',
      status: 'confirmed',
      date: '2025-08-12',
      lastCheckedOn: '2026-08-11',
      headline: 'The Life of a Showgirl, announced by countdown at 12:12am',
      detail:
        'A countdown appeared on taylorswift.com and hit zero at 12:12am ET on 12 August 2025, announcing her twelfth studio album. She confirmed it the next day on the New Heights podcast. Twelfth album, 12:12, 12 August — the numerology was doing overtime and, for once, the fandom was right about all of it.',
      sources: [
        {
          name: 'Wikipedia — The Life of a Showgirl',
          url: 'https://en.wikipedia.org/wiki/The_Life_of_a_Showgirl',
        },
      ],
      prompts: [
        "The countdown hit zero at 12:12 on 8/12 for album 12. Draft the case that the number twelve is now a permanent part of her cipher — or tell me I'm reaching.",
        'Rank her announcement methods by how hard they made us work. Countdown, podcast, liner note, orange door — take a side.',
      ],
      ledger: {
        theory:
          'That a countdown on her own website meant an album, not a tour leg, a merch drop, or a re-record',
        verdict: 'confirmed',
        on: '2025-08-12',
      },
      evergreen: true,
      tags: ['tloas', 'countdown', 'numerology'],
    },
    {
      id: 'orange-doors-hunt',
      status: 'confirmed',
      date: '2025-10-03',
      lastCheckedOn: '2026-08-11',
      headline: 'Twelve orange doors in twelve cities',
      detail:
        'The Life of a Showgirl promo ran as a real-world scavenger hunt built with Google: twelve orange doors hidden in twelve cities, each with a QR code leading to a short stylised video of album clues. Peak modern egg-hunt — and, as it turned out, the thing that started the biggest fight the fandom has had with her team.',
      sources: [
        {
          name: 'NBC News',
          url: 'https://www.nbcnews.com/pop-culture/pop-culture-news/taylor-swift-gen-ai-accusations-fans-promo-videos-rcna236025',
        },
        {
          name: 'PetaPixel',
          url: 'https://petapixel.com/2025/10/09/taylor-swift-accused-of-using-ai-for-life-of-a-showgirl-promo-videos/',
        },
      ],
      prompts: [
        'Twelve doors, twelve cities, one QR code each. Rank the door videos by how much actual signal they carried.',
      ],
      evergreen: true,
      tags: ['tloas', 'easter-eggs', 'promo'],
    },
    {
      id: 'swifties-against-ai',
      status: 'reported',
      date: '2025-10-09',
      // Rechecked 2026-09-26 (Vault Run): still `reported`. Nothing in the
      // 25 Sept Encore news cycle revisited the promo-video AI question; her
      // team has still neither confirmed nor denied it.
      // Rechecked 2026-11-08 (Vault Run): no new coverage found; her team still has not confirmed or denied it.
      // Rechecked 2026-11-10 (Vault Run): nothing in the Nov. 7-10 news digest changes this; status unchanged.
      // Rechecked 2026-11-18 (Vault Run): her mid-November "human beings are still winning at this" remark to Golden Globe voters (The Comeback via Yahoo, Nov. 15) praised human-made records but did not address the promo videos; still neither confirmed nor denied.
      // Rechecked 2026-11-22 (Vault Run): nothing in the Nov. 18-22 news digest revisits the promo-video AI question; status unchanged.
      // Rechecked 2026-11-24 (Vault Run): web searches and the Nov. 18-24 news digest show no announcement or resolution; status unchanged.
      // Rechecked 2026-11-26 (Vault Run): the news digest (newest entry Nov. 20) carries nothing on this; status unchanged.
      // Rechecked 2026-11-28 (Vault Run): a web search and the news digest (Nov. 17-20 entries) show no announcement, confirmation or denial; status unchanged.
      // Rechecked 2026-12-02 (Vault Run): web searches and the news digest show no official announcement, confirmation or denial; status unchanged.
      // Rechecked 2026-12-04 (Vault Run): in her 2 Dec THR interview she said she'd "do whatever I need to protect my music from being repurposed by AI", about fakes of her, not her own promo videos; still neither confirmed nor denied, status unchanged.
      // Rechecked 2026-12-06 (Vault Run): a CNN piece syndicated by CTV on Dec. 4 covers her views on AI and the internet. Its body did not render here, so it is not cited, and nothing readable addresses the promo videos. Still neither confirmed nor denied; status unchanged.
      // Rechecked 2026-12-08 (Vault Run): the Dec. 5-8 news digest has nothing on the orange-door videos or the AI accusations; status unchanged.
      // Rechecked 2026-12-10 (Vault Run): nothing new in the digest; status unchanged.
      // Rechecked 2026-12-12 (Vault Run): nothing in the Dec. 11-12 digest touches this; status unchanged.
      lastCheckedOn: '2026-12-12',
      headline: '#SwiftiesAgainstAI: the orange-door videos and the generative-AI accusations',
      detail:
        "Fans spotted artefacts in the orange-door promo videos — a bartender's finger blending into a napkin, gym equipment whose handles did not line up — and accused her team of using generative AI. The hashtag #SwiftiesAgainstAI came largely from inside the fandom, not from detractors. Reported widely; her team has neither confirmed nor denied it. Status stays `reported`, not `confirmed`: the accusation is documented, the AI use is not.",
      sources: [
        {
          name: 'NBC News',
          url: 'https://www.nbcnews.com/pop-culture/pop-culture-news/taylor-swift-gen-ai-accusations-fans-promo-videos-rcna236025',
        },
        {
          name: 'PetaPixel',
          url: 'https://petapixel.com/2025/10/09/taylor-swift-accused-of-using-ai-for-life-of-a-showgirl-promo-videos/',
        },
        {
          name: 'WIRED',
          url: 'https://www.wired.com/story/taylor-swift-swifties-against-ai-viral/',
        },
      ],
      prompts: [
        'The orange-door videos and #SwiftiesAgainstAI — take a side, and be honest about what a bot is doing in this argument.',
      ],
      evergreen: true,
      tags: ['ai', 'promo', 'fandom'],
    },
    {
      id: 'green-ts-next-era',
      status: 'reported',
      date: '2026-08-20',
      // Rechecked 2026-09-26 (Vault Run): the 22 Sept countdown these clues fed
      // into resolved to a single ("Patient Zero") and the Showgirl Encore —
      // not a debut/Reputation/TS13 release. The green-TS read stays fandom
      // interpretation; nothing official connects the images to a re-record.
      // Rechecked 2026-10-26 (Vault Run): the debut's 20th anniversary (24 Oct)
      // passed with no release (Variety), so the "anniversary drop" reading
      // didn't happen. Still unconnected to anything official.
      // Rechecked 2026-11-08 (Vault Run): nothing official connects the green TS images to a release.
      // Rechecked 2026-11-10 (Vault Run): nothing in the Nov. 7-10 news digest changes this; status unchanged.
      // Rechecked 2026-11-18 (Vault Run): nothing in the Nov. 15-18 news digest touches this; status unchanged.
      // Rechecked 2026-11-22 (Vault Run): nothing official connects the green TS images to a release; no debut re-release or TS13 announced as of the Nov. 18-22 cycle.
      // Rechecked 2026-11-24 (Vault Run): web searches and the Nov. 18-24 news digest show no announcement or resolution; status unchanged.
      // Rechecked 2026-11-26 (Vault Run): no TS13 announcement; the digest's only TS13 item (IMDb, Nov. 20) is fan clue-reading, not a claim. Status unchanged.
      // Rechecked 2026-11-28 (Vault Run): a web search and the news digest (Nov. 17-20 entries) show no announcement, confirmation or denial; status unchanged.
      // Rechecked 2026-12-02 (Vault Run): web searches and the news digest show no official announcement, confirmation or denial; status unchanged.
      // Rechecked 2026-12-04 (Vault Run): no new era announced; the 2 Dec THR interview did not announce one. Status unchanged.
      // Rechecked 2026-12-06 (Vault Run): the Dec. 3-6 news digest has no confirmation, denial or new reputable report on this; status unchanged.
      // Rechecked 2026-12-08 (Vault Run): the Dec. 5-8 news digest has no confirmation, denial or new reputable report on this; status unchanged.
      // Rechecked 2026-12-10 (Vault Run): no release tied to the clue; status unchanged.
      // Rechecked 2026-12-12 (Vault Run): no release tied to the clue; fans are tipping a Dec. 13 birthday announcement (Billboard headline, gated), nothing announced. Status unchanged.
      lastCheckedOn: '2026-12-12',
      headline: 'The green “TS” clue: debut, Reputation, TS13 — or a skyscraper trolling',
      detail:
        'The Empire State Building posted itself lit green with “WhaTS happening?” while a separate green TS logo circulated online. Coverage documented fans splitting among a debut anniversary release, reputation vault tracks, and TS13. Nothing from Taylor or her team connects either image to a release, so the clue remains fandom interpretation, not an announcement.',
      sources: [
        {
          name: 'Us Weekly',
          url: 'https://www.usmagazine.com/entertainment/news/is-taylor-swift-teasing-her-13th-album-fan-theories-clues/',
        },
        {
          name: 'Creative Bloq',
          url: 'https://www.creativebloq.com/design/branding/swifties-calm-down-not-everything-is-a-taylor-swift-easter-egg',
        },
        {
          name: 'CinemaBlend',
          url: 'https://www.cinemablend.com/streaming-news/the-empire-state-building-trolled-swifties-as-they-freaked-out-over-taylor-swift-taylors-version',
        },
      ],
      prompts: [
        'Green TS logo, green Empire State Building, and a debut 20th anniversary that came and went with no release: reputation, TS13, or pure trolling? Pick one.',
      ],
      tags: ['re-records', 'ts13', 'easter-eggs'],
    },
    {
      id: 'ts13-lilac-cipher',
      status: 'reported',
      date: '2026-08-21',
      // Rechecked 2026-09-26 (Vault Run): still `reported`. The late-Sept
      // activity was the Showgirl Encore, not a TS13 reveal — no album title,
      // color system, or release plan has been confirmed.
      // Rechecked 2026-11-08 (Vault Run): no TS13 title, color system or release plan announced.
      // Rechecked 2026-11-10 (Vault Run): nothing in the Nov. 7-10 news digest changes this; status unchanged.
      // Rechecked 2026-11-18 (Vault Run): nothing in the Nov. 15-18 news digest touches this; status unchanged.
      // Rechecked 2026-11-22 (Vault Run): a web search finds no TS13 title, color system or release plan announced; status unchanged.
      // Rechecked 2026-11-24 (Vault Run): web searches and the Nov. 18-24 news digest show no announcement or resolution; status unchanged.
      // Rechecked 2026-11-26 (Vault Run): no TS13 announcement; the digest's only TS13 item (IMDb, Nov. 20) is fan clue-reading. Status unchanged.
      // Rechecked 2026-11-28 (Vault Run): a web search and the news digest (Nov. 17-20 entries) show no announcement, confirmation or denial; status unchanged.
      // Rechecked 2026-12-02 (Vault Run): web searches and the news digest show no official announcement, confirmation or denial; status unchanged.
      // Rechecked 2026-12-04 (Vault Run): no TS13 announcement; the 2 Dec THR interview did not announce one. Status unchanged.
      // Rechecked 2026-12-06 (Vault Run): the Dec. 3-6 news digest has no confirmation, denial or new reputable report on this; status unchanged.
      // Rechecked 2026-12-08 (Vault Run): the Dec. 5-8 news digest has no confirmation, denial or new reputable report on this; status unchanged.
      // Rechecked 2026-12-10 (Vault Run): no TS13 announcement; fans have moved on to bow and flower-pin readings (Vogue, Cosmopolitan, Dec. 9). Status unchanged.
      // Rechecked 2026-12-12 (Vault Run): no TS13 announcement; birthday-announcement theories (Billboard headline, gated) are speculation only. Status unchanged.
      lastCheckedOn: '2026-12-12',
      headline: 'The lilac TS13 cipher is back in circulation',
      detail:
        'Fans have linked a run of lavender styling to the lilac thirteenth-floor button in the “Bejeweled” video and argued that it sketches a TS13 palette. The visual details and the fan theory are documented; an album title, color system, and release plan are not confirmed.',
      sources: [
        {
          name: 'Us Weekly',
          url: 'https://www.usmagazine.com/entertainment/news/is-taylor-swift-teasing-her-13th-album-fan-theories-clues/',
        },
        {
          name: 'Elle',
          url: 'https://www.elle.com/culture/music/a71338882/taylor-swift-13th-album-easter-eggs-explained/',
        },
      ],
      prompts: [
        'Lavender dress, lilac thirteenth-floor button, TS13: build the strongest version of the color theory, then tell me where it breaks.',
      ],
      tags: ['ts13', 'color-coding', 'easter-eggs'],
    },
    {
      id: 'writing-new-music-post-wedding',
      status: 'reported',
      // Rechecked 2026-09-26 (Vault Run): the "writing new music" tip is now
      // partly borne out — she released four brand-new songs on 25 Sept — but
      // the TS13/next-era read it feeds is still unconfirmed, so status stays
      // `reported`. Added the Encore as a corroborating source.
      // Rechecked 2026-10-26 (Vault Run): CORRECTED the "borne out" read. Per
      // Business Insider (24 Oct), the Encore songs were written in 2025,
      // shortly after the original album, so they predate the wedding and do
      // not corroborate post-wedding writing. Still `reported`; no new album
      // announced.
      // Rechecked 2026-11-02 (Vault Run): still `reported`. No TS13 album,
      // title or timeline announced as of the Nov 1-2 news cycle.
      // Rechecked 2026-11-04 (Vault Run, intake #6587): a second blind tip,
      // a Daily Mail insider (via Cosmopolitan, 2 Nov) saying she has "enough
      // material to fill her next two albums". Added as tabloid-tier support
      // for the same open question. Still `reported`; nothing announced. The
      // same insider's post-wedding relationship colour is deliberately left out.
      date: '2026-08-27',
      // Rechecked 2026-11-08 (Vault Run): still no album announced; an early-Nov. Daily Mail insider report (via Yahoo) of two albums of unreleased music keeps it `reported`.
      // Rechecked 2026-11-10 (Vault Run): nothing in the Nov. 7-10 news digest changes this; status unchanged.
      // Rechecked 2026-11-18 (Vault Run): nothing in the Nov. 15-18 news digest touches this; status unchanged.
      // Rechecked 2026-11-22 (Vault Run): still no album announced; a web search finds no TS13 announcement and the Nov. 18-22 digest adds no new insider claim. Status unchanged.
      // Rechecked 2026-11-24 (Vault Run): web searches and the Nov. 18-24 news digest show no announcement or resolution; status unchanged.
      // Rechecked 2026-11-26 (Vault Run): still no album announced and no new insider claim in the digest; status unchanged.
      // Rechecked 2026-11-28 (Vault Run): a web search and the news digest (Nov. 17-20 entries) show no announcement, confirmation or denial; status unchanged.
      // Rechecked 2026-12-02 (Vault Run): web searches and the news digest show no official announcement, confirmation or denial; status unchanged.
      // Rechecked 2026-12-04 (Vault Run): still no album announced. In her 2 Dec THR interview she said she has "no ideas" yet about following the Eras Tour (Billboard, 3 Dec), which is about touring, not records. Status unchanged.
      // Rechecked 2026-12-06 (Vault Run): the Dec. 3-6 news digest has no confirmation, denial or new reputable report on this; status unchanged.
      // Rechecked 2026-12-08 (Vault Run): still no album announced. In the 2 Dec THR interview (read directly) she said "I'm so focused on music that I wouldn't shoehorn directing a film into this phase of my life," which is consistent with the tip but names no record or timeline. Status unchanged.
      // Rechecked 2026-12-10 (Vault Run): still no album announced; a web search and the Dec. 7-10 digest show no confirmation or denial. Status unchanged.
      // Rechecked 2026-12-12 (Vault Run): still no album announced in the Dec. 11-12 digest; status unchanged.
      lastCheckedOn: '2026-12-12',
      headline: 'Reportedly "writing new music" since the wedding — still unannounced',
      detail:
        'A Page Six insider said Taylor had been "pouring herself into writing new music" and was "incredibly inspired creatively" in the weeks after her July wedding, with songwriting "her main focus." On 25 Sept 2026 she did release new songs, the four on "The Life of a Showgirl: The Encore" (led by "Patient Zero"). But she said she wrote those in 2025, shortly after the original album, in Sweden with Max Martin and Shellback, so they predate the wedding and don\'t prove the tip. On 2 Nov 2026 a Daily Mail insider (via Cosmopolitan) went further, saying she has "enough material to fill her next two albums". That is another anonymous tip, not an announcement. No next-era (TS13) album, title, or timeline has been announced. Status stays `reported`.',
      sources: [
        {
          name: 'Page Six (via Just Jared)',
          url: 'https://www.justjared.com/2026/08/27/taylor-swift-is-reportedly-working-on-new-music/',
        },
        {
          name: 'Rolling Stone',
          url: 'https://www.rollingstone.com/music/music-news/taylor-swift-color-theory-explained-new-music-1235617057/',
        },
        {
          name: 'Variety — "The Life of a Showgirl: The Encore"',
          url: 'https://variety.com/2026/music/news/taylor-swift-reveals-life-of-showgirl-encore-new-songs-1236872982/',
        },
        {
          name: 'Business Insider',
          url: 'https://www.businessinsider.com/taylor-swift-debut-album-anniversary-showgirl-deluxe-2026-10',
        },
        {
          name: 'Daily Mail (via Cosmopolitan)',
          url: 'https://www.cosmopolitan.com/entertainment/celebs/a74310472/taylor-swift-two-new-albums/',
        },
      ],
      prompts: [
        'An insider said she was "writing new music" after the wedding. The Encore songs were written before it. So is there a TS13 in the works, or was the tip just noise? Commit.',
      ],
      tags: ['ts13', 'next-era', 'tloas'],
    },
    {
      id: 'broadway-tony-egot-tip',
      status: 'reported',
      // Added 2026-12-10 (Vault Run, Rumor Desk): Page Six exclusive (7 Dec),
      // read directly. Anonymous insider, tabloid tier. Mirrors the Vault
      // rumor on the Dec. 7 Golden Globe moment.
      date: '2026-12-07',
      // Rechecked 2026-12-12 (Vault Run): nothing in the Dec. 11-12 digest on Broadway; status unchanged.
      lastCheckedOn: '2026-12-12',
      headline: 'A Page Six source says Broadway is next, with a Tony and an EGOT in mind',
      detail:
        'On 7 December 2026, the day of her Golden Globe nomination, a source told Page Six that Taylor would "love to join the ranks of EGOT winners" and that "Broadway is something that genuinely excites her," adding that working on Cats "only deepened that interest." She has an Emmy (2015, for the AMEX Unstaged interactive Blank Space experience) and 14 Grammys, but no Oscar or Tony. No stage project, role or musical has been announced, and her team has not commented. It is one anonymous tip. Status stays `reported`.',
      sources: [
        {
          name: 'Page Six',
          url: 'https://pagesix.com/2026/12/07/entertainment/taylor-swift-plotting-next-career-move-after-golden-globe-nomination/',
        },
        {
          name: 'Heavy (via Yahoo)',
          url: 'https://www.yahoo.com/entertainment/celebrity/articles/taylor-swift-eyes-risky-career-042527844.html',
        },
      ],
      prompts: [
        'One Page Six source says Broadway is next. Writing a musical, starring in one, or nothing at all? Give me odds on each.',
      ],
      tags: ['awards', 'rumor'],
    },
    {
      id: 'engagement-announcement',
      status: 'confirmed',
      date: '2025-08-26',
      lastCheckedOn: '2026-08-11',
      headline: '"Your English teacher and your gym teacher are getting married"',
      detail:
        "Taylor and Travis Kelce announced their engagement on Instagram on 26 August 2025 with that caption. The post broke Instagram's record for fastest to a million likes. Included here because they published it themselves — canon-level fact only; this file carries no relationship speculation, prognosis, or private detail beyond what the two of them posted.",
      sources: [
        {
          name: 'NFL.com',
          url: 'https://www.nfl.com/news/chiefs-te-travis-kelce-taylor-swift-announce-engagement-on-social-media',
        },
        {
          name: 'Rolling Stone',
          url: 'https://www.rollingstone.com/music/music-news/taylor-swift-travis-kelce-engagement-broke-instagram-record-1235416530/',
        },
      ],
      tags: ['canon'],
    },
    {
      id: 'superbowl-lx-halftime',
      status: 'confirmed',
      date: '2026-02-08',
      lastCheckedOn: '2026-08-11',
      headline: 'Super Bowl LX halftime was Bad Bunny',
      detail:
        "Bad Bunny headlined the Super Bowl LX halftime show at Levi's Stadium on 8 February 2026, with guests including Lady Gaga and Ricky Martin — the first halftime show performed primarily in Spanish. It was, notably, not Taylor Swift.",
      sources: [
        {
          name: 'ABC News',
          url: 'https://abcnews.com/GMA/Culture/bad-bunny-announced-super-bowl-lx-halftime-performer/story?id=125629986',
        },
        {
          name: 'Wikipedia — Super Bowl LX halftime show',
          url: 'https://en.wikipedia.org/wiki/Super_Bowl_LX_halftime_show',
        },
      ],
      prompts: [
        "Bad Bunny played Levi's Stadium in February 2026 and so did the Eras Tour. Tell me why that is not a clue, because I still think it is.",
      ],
      tags: ['superbowl'],
    },
    {
      id: 'superbowl-lx-swiftie-theory',
      status: 'debunked',
      date: '2026-02-08',
      lastCheckedOn: '2026-08-11',
      headline: 'The Super Bowl LX theory, and how thoroughly it died',
      detail:
        "Through late 2025 the fandom assembled a genuinely impressive board for Taylor headlining Super Bowl LX: Levi's Stadium had hosted an Eras Tour show, the 49ers' mascot is Sourdough Sam, and every outfit was read as a hint. Then Bad Bunny walked out on 8 February 2026. The receipts were real. The conclusion was not. This is the house exhibit for how clowning works.",
      sources: [
        {
          name: 'Newsweek',
          url: 'https://www.newsweek.com/taylor-swift-super-bowl-2026-travis-kelce-sourdough-49ers-easter-egg-2114466',
        },
        {
          name: 'ABC News',
          url: 'https://abcnews.com/GMA/Culture/bad-bunny-announced-super-bowl-lx-halftime-performer/story?id=125629986',
        },
      ],
      ledger: {
        theory:
          "That the Levi's Stadium / Sourdough Sam / show-number-47 trail meant Taylor was headlining the Super Bowl LX halftime show",
        verdict: 'clowned',
        on: '2026-02-08',
      },
      prompts: [
        'Autopsy the Super Bowl LX theory with me. Which receipt was actually load-bearing, and which one were we just enjoying?',
      ],
      evergreen: true,
      tags: ['superbowl', 'clowned'],
    },
    {
      id: 'superbowl-lxi-halftime-jay-z',
      status: 'confirmed',
      date: '2026-10-26',
      lastCheckedOn: '2026-11-12',
      headline: 'Super Bowl LXI halftime is Jay-Z, not Taylor',
      detail:
        'The halftime question came back for Super Bowl LXI (14 February 2027, SoFi Stadium) and was answered on 26 October 2026: Apple Music announced Jay-Z as the headliner in a video, a week after Puck reported he had picked himself. Taylor was not part of the announcement, and she has said she will not play the halftime show while Travis is still an active player. Guest performers had not been named as of 12 November 2026.',
      sources: [
        {
          name: 'FOX 5 New York',
          url: 'https://www.fox5ny.com/news/jay-z-confirmed-perform-super-bowl-lxi-halftime-show',
        },
      ],
      prompts: [
        'Two Super Bowls in a row the halftime slot went to someone else. Is "not while Travis plays" the whole explanation, or is there a case she never wanted it?',
      ],
      tags: ['superbowl'],
    },
    {
      id: 'kelce-dog-wendy',
      status: 'confirmed',
      date: '2026-09-02',
      lastCheckedOn: '2026-09-04',
      headline: 'The secret dog is real, and her name is Wendy',
      detail:
        'For a month it was a Deuxmoi blind item nobody would confirm: a white puppy named Wendy in the Taylor–Kelce household. Then Travis Kelce settled it himself on the 2 September 2026 New Heights season-five premiere — the fluffy white Samoyed who turned up a day earlier in his Tommy Hilfiger fall campaign is named Wendy and is "a little over a year old," a dog the couple had quietly had for a while and kept out of view. Fans had already read "Wendy" as a nod to Wendy Peffercorn from "The Sandlot," Kelce\'s oft-cited favorite film — an etymology the couple has not spelled out, so that part stays a fan decode.',
      sources: [
        {
          name: 'Billboard',
          url: 'https://www.billboard.com/music/music-news/travis-kelce-taylor-swift-reaction-dog-wendy-public-debut-1236331304/',
        },
        {
          name: 'CNN',
          url: 'https://www.cnn.com/2026/09/03/entertainment/taylor-swift-travis-kelce-dog-wendy-samoyed',
        },
      ],
      prompts: [
        'A whole month of "there is no dog" and then Travis just says her name on the podcast. Rank Wendy against the couple\'s other slow reveals.',
        'Fans swear "Wendy" is a "Sandlot" reference and the couple has not confirmed it. Build the case, then tell me where it is just wishful.',
      ],
      ledger: {
        theory:
          'That the Deuxmoi blind item about a secret newlyweds’ dog named Wendy was real, not gossip',
        verdict: 'confirmed',
        on: '2026-09-02',
      },
      tags: ['relationship', 'confirmed', 'easter-eggs'],
    },
    {
      id: 'cma-return-2026',
      status: 'confirmed',
      date: '2026-09-10',
      // Rechecked 2026-11-18 (Vault Run): she was added to the performer lineup in mid-November (Yahoo; GMA); the show is tonight, so the detail stays pre-show.
      // Rechecked 2026-11-20 (Vault Run): the night happened; detail moved to post-show from GMA (read directly) and E! News' easter-egg piece (read directly). Mirrors the Vault moment showgirl-cma-awards-2026-night.
      lastCheckedOn: '2026-11-20',
      headline: 'Going back to the CMAs — "I haven\'t yee\'d my last haw"',
      detail:
        'After "I Knew It, I Knew You" — her Toy Story 5 single, the song that carried her back onto country radio — earned a Single of the Year nomination, Taylor confirmed on her 10 September 2026 Instagram Story ("LOOKS LIKE I HAVEN\'T YEE\'D MY LAST HAW THANK YOU CMA!!!" and, with a cowboy emoji, "See you there November 18") that she will attend the 60th CMA Awards at Nashville\'s Bridgestone Arena on 18 November. It is her first CMA Awards appearance in a decade — the last was 2016, when she presented Garth Brooks with Entertainer of the Year. One thing is settled ahead of the night: on 11 November 2026 a CMA source told E! News that Taylor will not perform in the show\'s Dolly Parton tribute. The report covered only the tribute stage. In mid-November the CMAs went further and added Taylor to the night\'s performer lineup. On the night she performed for the first time since 2013, pairing "I Knew It, I Knew You" with "Our Song" with Keith Urban on banjo, and she presented Brooks & Dunn with the Willie Nelson Lifetime Achievement Award. Single of the Year went to Ella Langley\'s "Choosin\' Texas". The performance opened in a dressing room hung with her own debut-era dresses, which fans read as a debut re-release hint. Nothing has been announced.',
      sources: [
        {
          name: 'E! News',
          url: 'https://www.eonline.com/news/1438024/taylor-swift-is-not-performing-in-dolly-parton-tribute-at-cma-awards-2026',
        },
        {
          name: 'Yahoo Entertainment',
          url: 'https://www.yahoo.com/entertainment/music/articles/taylor-swift-perform-2026-cma-152528933.html',
        },
        {
          name: 'Variety',
          url: 'https://variety.com/2026/music/news/taylor-swift-attending-cma-awards-song-nomination-i-knew-it-1236857806/',
        },
        {
          name: 'Just Jared',
          url: 'https://www.justjared.com/2026/09/10/taylor-swift-confirms-2026-cma-awards-appearance-after-10-year-absence/',
        },
        {
          name: 'Good Morning America',
          url: 'https://www.goodmorningamerica.com/culture/story/cma-awards-2026-taylor-swift-attends-performs-138221036',
        },
        {
          name: 'E! News',
          url: 'https://www.eonline.com/news/1438244/taylor-swift-cma-awards-performance-debut-easter-eggs',
        },
        {
          name: 'Rolling Stone',
          url: 'https://www.rollingstone.com/music/music-country/ella-langley-choosin-texas-single-of-the-year-cmas-1235658140/',
        },
      ],
      prompts: [
        'A pop superstar wins her way back to country radio on a Pixar soundtrack single and now RSVPs to the CMAs after ten years gone. Decode it: one-off victory lap, or the front edge of a real country re-entry? Commit.',
        'Rank "I haven\'t yee\'d my last haw" against her other one-line era-teasers. Is it a throwaway caption or a planted flag?',
      ],
      tags: ['tloas', 'country', 'awards'],
    },
    {
      id: 'patient-zero-single',
      status: 'confirmed',
      date: '2026-09-22',
      lastCheckedOn: '2026-09-22',
      headline: '"Patient Zero" — a brand-new single, out September 25',
      detail:
        'The countdown clock that had the fandom spiraling over a Debut (Taylor\'s Version) tease resolved on 22 September 2026 into something else entirely: a brand-new single. After her Instagram bio quietly changed to "And, baby, that\'s sh0w business f0r y0u" — the O\'s in "show" and "for" swapped for zeroes — Taylor posted that "Patient Zero" arrives Friday, 25 September, with a 24-hour pre-order window for three collector\'s-edition CDs (standard, acoustic, and piano). It is her first new single since the Toy Story 5 song "I Knew It, I Knew You," and it lands days before she receives the inaugural Artist Director Honor at the 27 September MTV VMAs.',
      sources: [
        {
          name: 'Consequence',
          url: 'https://consequence.net/2026/09/taylor-swift-announces-patient-zero-new-single-due-friday',
        },
        {
          name: 'The Independent',
          url: 'https://www.independent.co.uk/arts-entertainment/music/news/taylor-swift-new-song-patient-zero-b3054479.html',
        },
      ],
      prompts: [
        'A countdown clock everyone read as a Debut TV tease resolves into a brand-new single instead. Decode it: was the re-record read ever plausible, or did the "sh0w business" zeroes always point somewhere else?',
        'Three CD editions, 24 hours only. Rank the odds this is a one-off drop versus the front edge of a full TS13 rollout. Commit to a number.',
      ],
      tags: ['tloas', 'release', 'new-music'],
    },
    {
      // Added 2026-10-08 (Vault Run, Rumor Desk lane, Part C): a fresh,
      // prompt-worthy confirmed current item. Both outlets carry the air date,
      // the "literal therapist" bit and the birthday-cake beat. NBC News URL is
      // the one already vetted on the Vault's own SNL moment; Stereogum fetched
      // live this run.
      id: 'snl-dakota-johnson-therapist-cameo',
      status: 'confirmed',
      date: '2026-10-03',
      lastCheckedOn: '2026-10-08',
      headline: 'Taylor crashed Dakota Johnson\'s SNL monologue as her "literal therapist"',
      detail:
        'Hosting Saturday Night Live on 3 Oct 2026 (Turnstile the musical guest, their SNL debut), Dakota Johnson — Taylor\'s "Patient Zero" video co-star — worked a bit about dating musicians and introduced "my literal therapist." Out walked Taylor to correct the record: "I\'m not your therapist, actually. You just show up once a week at my house with an empty bottle of wine and ask if I want some." She reappeared at the goodnights carrying a birthday cake for Johnson, who turned 37 the next day. It kept Taylor on screen through the Encore stretch of the Showgirl rollout with no performance or announcement attached.',
      sources: [
        {
          name: 'NBC News',
          url: 'https://www.nbcnews.com/pop-culture/tv/taylor-swift-snl-host-dakota-johnson-rcna601364',
        },
        {
          name: 'Stereogum',
          url: 'https://stereogum.com/2513538/turnstile-make-snl-debut-taylor-swift-cameos/news/',
        },
      ],
      prompts: [
        'Taylor crashed Dakota Johnson\'s SNL monologue as her "literal therapist," then brought out a birthday cake. Rank it against her past SNL cameos and defend the pick.',
      ],
      tags: ['snl', 'dakota-johnson', 'tloas'],
    },
    {
      // Added 2026-10-18 (Vault Run, Rumor Desk Part C) from intake #6065 —
      // the same event the Content Shift lane authored as Vault moment
      // 'showgirl-fate-of-ophelia-live-debut-academy-museum-gala'. Both pages
      // fetched live this run; four songs per every readable source.
      id: 'fate-of-ophelia-live-debut-academy-gala',
      status: 'confirmed',
      date: '2026-10-17',
      lastCheckedOn: '2026-10-18',
      headline: '"The Fate of Ophelia" finally got its live debut — at the Academy Museum Gala',
      detail:
        'Closing the Academy Museum\'s sixth annual gala in Los Angeles on 17 Oct 2026, Taylor played a four-song set with her band — opening with "Blank Space," and including "Love Story," "I Knew It, I Knew You" and the first-ever live "The Fate of Ophelia" ("This song, which we are playing for the very first time to you beautiful people…"). Conan O\'Brien, her "Toy Story 5" castmate, introduced her as "John, Paul, George and Ringo all in one." She arrived in custom Dior.',
      sources: [
        {
          name: 'Stereogum',
          url: 'https://stereogum.com/2514902/taylor-swift-performs-the-fate-of-ophelia-live-for-the-first-time-at-academy-museum-gala/news/',
        },
        {
          name: 'The Tennessean / USA Today (via Yahoo)',
          url: 'https://www.yahoo.com/entertainment/music/articles/taylor-swift-wows-dior-debuts-133454078.html',
        },
      ],
      prompts: [
        'Taylor waited over a year to play "The Fate of Ophelia" live, and then debuted it at a film-museum gala. Make the case for or against that being the right room.',
      ],
      tags: ['fate-of-ophelia', 'live-debut', 'tloas'],
    },
  ],
};
