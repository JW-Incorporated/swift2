# Carousels: from archive stories to a published post

**State: built, the switches are off, and Tree cannot approve a carousel.** One a week to start: 5 to 8 drawn slides, 1080x1350, for Instagram and Facebook. The rules of sending are the reel lane's, so read [`reels.md`](reels.md) for the records, the retries and the live freeze. This file says only what differs. Daily stories (24-hour posts) are not built yet; what Meta allows for them is at the end.

## What it looks like

A cover, one fact per slide with its date, and a last slide with a question and the address of the site. Every slide uses the colors, font and art of the era its story belongs to, and one line runs through all slides like the site's timeline. The slides are typographic: there is no photograph on them, so no photo rule is touched. The era art is the site's own backdrop and shows objects only. A bare era tile as a post of its own stays banned (`guardrails.md`); here it is the ground behind the words. Whether that is allowed is an open question to the owner; `ERA_ART = false` in `scripts/social/carousel/page.mjs` puts every slide on the plain colors of its era instead.

## What may be on it

`scripts/social/lib/carousel-facts.mjs` checks this when the piece is built, in the draft gates, and again right before it is sent:

- A fact slide copies: the story's headline or whole sentences of its summary, and its date. Nothing is rewritten. A sentence never ends at "No.", "vs.", "Ariz.", an initial or the like, and in doubt it does not end (`lib/carousel-words.mjs`).
- The alt text of every slide is derived from the slide (`altOf`). Any other text is refused.
- Only stories the link engine would use (`scripts/social/links/stories.mjs`, `hold === null`): confirmed, sourced, no politics, health, family, past relationships or feuds.
- The cover and the caption are free words with three limits. **Numbers**, in digits or words, must be in the stories on the slides. **Names** are found in lowercase too, as long as the archive knows them, and must be in those stories. **Big claims** (biggest, best, first, last, only, every, never, ever, most, top, record, history, all time, sold out and the like; the list is `CLAIM` in `lib/carousel-words.mjs`) must be said by every story when they stand on the cover, and by one of them in the caption. If the stories say it in other words, the brief binds the claim: `claims: [{ word: "first", quotes: [one quote per story] }]`. A quote has three words or more, stands in its story, and holds the claim or a word that means the same ("opens" for "first"). The approval message shows the claim and its quotes, and Tree's workflow never approves a piece with `claims`. A number next to a name or another number must share one story with it.
- The last slide uses one of the fixed lines in `END_LINES`, which claim nothing.

**What this does not catch, and only the judge and the person who approves can:** a sentence that uses the right names and numbers in a wrong way, when both are in the same story or in different parts of the sentence ("17 songs, and then Tokyo"); a lowercase name that the archive has never written, or one that is also an ordinary word (red, will, jack in a box); a claim made without one of the listed words ("nobody has topped it since"); a claim that one story makes about something else than the caption does; and whether bound quotes really say what the claim says. The judge sees all slides, the caption, the quotes and the whole stories. It has never scored a real carousel.

- Slides run from the oldest story to the newest.

## Making one

`buildCarousel(brief)` in `scripts/social/carousel/build.mjs` is the one call for the planner. It returns the queue item and one JPEG per slide, and refuses words that are not backed or do not fit. By hand:

`node scripts/social/carousel/build.mjs <brief.json> --out <folder> [--public apps/web/public]`

A brief holds `pieceId`, `cover { title, note }`, `facts [{ story, note, big }]` (`note: true` = the whole summary, `big` = the number to set large), `end { title }`, `claims` when a claim needs binding, `body`, `scheduledAt`. It needs Playwright's Chromium. Look at every slide at phone size before you queue it.

## The queue item

One file, `social/queue/<pieceId>.json`. `mediaKind: "carousel"`, `pieceId` (starts with `carousel-`, so its records never share a name with a reel's), `targets`, `timing`, `scheduledAt`, `expiresAt`, `body` and `critique` as for reels. `media` and `altText` have one entry per slide. `slides` holds the words, the story and the hash of each picture. `sources` are the stories, and stay in every posted record. The signature covers all of it.

The pictures are Git LFS files under `apps/web/public/social/library/carousels/<pieceId>/`, about 1.5 MB per piece (8 MB is the most, so that they fit in one Discord message), so about 80 MB a year at one a week. LFS files cannot be deleted one by one; at this size that was preferred over a second release store.

## Approval

The plan for reels ([`reels.md`](reels.md), "Open decision for the owner") holds here too, behind the same switch, which is off. What differs:

- **The message** comes after the judge and holds every picture as a file, in order, read from the commit the message names and checked against the hashes in the draft. With it: the whole caption, when it can go out and until when, every bound claim with its quotes, links to the stories, and the alt texts if there is room. A caption, claims or stories that do not fit are refused, not cut.
- **The ✅** counts when the message holds exactly these pictures, in this order, by name (it holds part of the hash) and size. The stamp signs the message and the hash of every picture.
- **The first three** the owner approves himself. Reels do not count for this, nor carousels for reels.
- **A carousel with `claims`** is always his. Tree's workflow ends without an error and says so.

A new format, such as stories, needs an entry in `FORMATS` (`lib/reel-approval.mjs`) and in `SHOWN` (`lib/reel-item.mjs`). Its number is already in `OWNER_APPROVES_FIRST`.

## Slots and switches

- At most one per platform per day, and `carousels.maxPerPlatformPerWeek` (now 1, never over 2) from Monday to Sunday, UTC.
- A run sends photos first, then a reel, then a carousel, and one piece at most. So a carousel can only wait, never take a place.
- Switches: `SOCIAL_CAROUSEL_ENABLED` exactly `"true"`, and `carousel` in `media.allowedKinds`. Without a carousel in the queue the poster does not even load this code.

## When something goes wrong

| What happens | What the poster does |
|---|---|
| A slide is refused, or the upload stops halfway | Nothing is visible: both platforms show a carousel only with the last call. Tried again, three times in all |
| One platform is down | The other goes out; only the missing one is tried again |
| The last call gets no clear answer | `unclear`, never sent again blindly; a later run looks for the caption on the account |
| A story is withdrawn or corrected before posting | Given up as `failed`, with the reason. Nothing is sent |
| The slide on the server is another picture | Given up as `failed` |
| The run happens twice | The record, and the caption on the platform, stop the second one |
| It is withdrawn between the two platforms | The first stays up and the alert below names it; the second is not sent |

## Withdrawn or corrected after posting

`scripts/watchdog/check-withdrawn-posts.mjs` runs daily and keeps one alert, with the links of every photo post, reel and carousel that told the story. Posted records are never edited, so what was handled goes into `social/withdrawn-handled.json`: `{ "<record file>": "<date: what was done>" }`. The alert closes when every piece is there.

It sees a **withdrawn** archive story for every kind of post. It sees a **corrected** one only for carousels, because only they keep the words they told: when the date changed, when a number or a big claim on the slide is no longer in the headline or summary, when a name is no longer in the story, when the story is no longer confirmed, or when more than half of the slide's words are gone. A typo put right, a nicer headline or a new rule about what we may post raises nothing. A change of one ordinary word ("won" to "lost") is not noticed. Posts about live news cannot be checked: those stories are not in the seed. The check prints how many there are. A check that cannot run opens an alert about itself and leaves the other one as it is.

## Open

- Whether the era art may stand behind the words (the image rule).
- Who approves a carousel: the same open decision as for reels, see "Approval".
- Whether Discord keeps the name and size of every picture. The approval depends on both; if not, the ✅ does not count and the channel says so.
- Only a live post can prove: that Meta accepts a first piece with our token, how Instagram crops the cover in the profile grid, and that the Page list shows the caption exactly as sent, which the search after a lost answer relies on.

## What Meta allows for stories

Read in Meta's documentation on 2026-12-13, for the branch that builds them:

- **Instagram:** a still of 9:16 through `media_type=STORIES`. No caption and no alt text. "Publishing stickers (link, poll, or location) is not supported." So no tappable link and no poll; a this-or-that question can only be text. `GET /{ig-user}/stories` lists a story for 24 hours only.
- **Facebook Page:** upload the photo with `published=false`, then `POST /{page}/photo_stories` with its id. The photo must not have been in a published post. The documentation mentions no link, sticker or button.
- A story has no caption, so a lost answer cannot be settled by looking for one, as reels and carousels do.

Sources: [Instagram content publishing](https://developers.facebook.com/docs/instagram-platform/content-publishing), [Page stories](https://developers.facebook.com/docs/page-stories-api/), [Page photos](https://developers.facebook.com/docs/graph-api/reference/page/photos/).
