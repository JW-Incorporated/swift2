import { describe, expect, it } from 'vitest';
import { findDraftPhrases, findSaidToHedges, isAdvisoryDraftReason } from './current-item-draft-checks';
import { evaluateCurrentItemQuality } from './current-item-quality';
import { evaluateCurrentItemWriting, type WritingInput } from './current-item-writing';

const reasons = (text: string) => findDraftPhrases(text).map((hit) => hit.reason);

describe('stock closers (sentences from the live feed, 2026-12-02)', () => {
  it.each([
    ['Losing the streaming crown and keeping the big one anyway is a very Showgirl kind of flex.', 'stock_closer:a very <era> kind of'],
    ['Four bonus tracks turning a slipping album back into a chart-topper on another continent is a very Showgirl kind of encore.', 'stock_closer:a very <era> kind of'],
    ['Longtime fans are going to have a hard time picking a favorite.', 'stock_closer:hard time picking a favorite'],
    ['Swifties will happily spend weeks debating that silver medal.', 'stock_closer:fans will spend weeks debating'],
    ['It is exactly the kind of shot Swifties will zoom in on frame by frame.', 'stock_closer:exactly the kind of X fans will'],
    ['A Showgirl-sized set piece at a Kelce tailgate would be the crossover of the season, and nobody would be mad about it.', 'stock_closer:nobody would be mad about it'],
    ['A locker-room singalong is about the sweetest apology this fandom could ask for.', 'stock_closer:as X as fans could ask for'],
    ['Wearing the boots that started it all to sing the song that started it all is about as sweet a homecoming as a baby Swiftie could ask for.', 'stock_closer:as X as fans could ask for'],
    ['A velvet minidress and a speech about her teenage songwriting days in the same night is about as perfect a Nashville homecoming as anyone could dream up.', 'stock_closer:as X as fans could ask for'],
    ['Going from haunting Dakota on screen to handing her birthday cake on live TV is a lovely way to close the loop on this collaboration.', 'stock_closer:a lovely way to close'],
    ['Swapping a registry for donations that end up helping shelter animals is such a warm way to share the wedding glow.', 'stock_closer:a lovely way to close'],
  ])('flags %s', (sentence, reason) => {
    expect(reasons(sentence)).toEqual([reason]);
  });

  it.each([
    'A Showgirl-sized set piece at a Kelce tailgate would be the crossover of the season.',
    'A batch of vault-fresh songs doing this much lifting this deep into an era is such a fitting way for Showgirl to cross the line.',
    'Fans could buy the vinyl until Friday at midnight.',
    'Her self-directed video for "The Fate of Ophelia" is also up for Video of the Year.',
    'Homma called the set "a lovely way to close the season" in a statement.',
    'Organizers said anyone could ask for a refund until Friday.',
    'Fans could ask for a replacement wristband at the box office.',
    'It was the kind of night the museum plans a year ahead for.',
  ])('leaves alone: %s', (sentence) => {
    expect(reasons(sentence)).toEqual([]);
  });
});

describe('process text', () => {
  it('flags the pipeline describing itself (live item 2783a07f)', () => {
    const sentence = 'Automated monitoring flagged about twenty alerts across the store and the official site, though the alerts do not specify which edits changed.';
    expect(findDraftPhrases(sentence)).toEqual([
      { reason: 'process_text:automated monitoring', match: 'Automated monitoring' },
      { reason: 'process_text:alerts do not specify', match: 'alerts do not specify' },
      { reason: 'process_text:flagged alerts', match: 'flagged about twenty alerts' },
    ]);
  });

  it.each([
    ['Based on the provided facts, the set ran long.', 'process_text:the provided facts'],
    ['The store lists the vinyl [f1] beside a countdown.', 'process_text:leaked fact id'],
    ['Randy Newman picked up an honor, and a headline says Taylor was the one paying tribute to him.', 'process_text:the material speaks'],
    ['The available report doesn’t say where she sat.', 'process_text:the material speaks'],
    ['A published report credits Taylor with honoring Newman.', 'process_text:the material speaks'],
    ['The recognition comes from the society, and the news credits Taylor with honoring Newman at it.', 'process_text:the news credits'],
    ['The word of the honor traces back to a single headline.', 'process_text:comes from a headline'],
    ['We could not open the full article.', 'process_text:could not read'],
  ])('flags %s', (sentence, reason) => {
    expect(reasons(sentence)).toEqual([reason]);
  });

  it.each([
    'The storefront and the official site both picked up a wave of changes, with new listings for digital buyers.',
    'Fans flagged the tracklist change within hours.',
    'Billboard reports the ranking, and the news came on Monday.',
    'She said the headline made her laugh.',
    'The Billboard report says the single held at No. 1.',
    'The Hollywood Reporter says she spoke for ten minutes.',
    'The song comes from the film, and the story says a lot about her.',
    'Fans could not open the store page for an hour.',
    'Ticket alerts went out on Monday morning.',
    'Given context from the 2019 interview, the line reads differently now.',
    'The settlement turns on the facts given by both sides.',
    'Ticketmaster said automated checks flagged bot accounts during the presale.',
    'NWS flagged severe-weather alerts for the stadium on Saturday.',
  ])('leaves alone: %s', (sentence) => {
    expect(reasons(sentence)).toEqual([]);
  });
});

describe('isAdvisoryDraftReason', () => {
  it('stock closers and said-to hedges are advisory; process text and every older reason are not', () => {
    expect(isAdvisoryDraftReason('stock_closer:hard time picking a favorite')).toBe(true);
    expect(isAdvisoryDraftReason('hedge_said_to')).toBe(true);
    for (const strict of ['process_text:automated monitoring', 'hedge_overuse', 'ai_tell:it seems', 'body_too_short']) {
      expect(isAdvisoryDraftReason(strict)).toBe(false);
    }
  });
});

describe('said-to hedges', () => {
  it('finds passive hedges outside quotes', () => {
    expect(findSaidToHedges('Taylor is said to have opened up about her wedding photos in a new conversation with Julia Roberts.')).toEqual(['is said to have']);
    expect(findSaidToHedges('Stevie Nicks was said to be lined up to perform.')).toEqual(['was said to be']);
    expect(findSaidToHedges('The single was reported as the week’s top seller.')).toEqual(['reported as']);
  });

  it('leaves alone attribution, "reported as of" and quoted words', () => {
    expect(findSaidToHedges('Variety says the song’s physical sales dropped to 26,000.')).toEqual([]);
    expect(findSaidToHedges('Billboard reported as of Monday that the album held No. 1.')).toEqual([]);
    expect(findSaidToHedges('Travis and Jason Kelce said the couple skipped the sit-down portion.')).toEqual([]);
    expect(findSaidToHedges('Kelce joked that it "is said to be the best party" of the year.')).toEqual([]);
    expect(findSaidToHedges('What was said to him stayed private.')).toEqual([]);
  });

  it('skips a span the existing hedge counter already matched, so "it is said to be" counts once', () => {
    expect(findSaidToHedges('It is said to be a demo session.', /\bit is said\b/gi)).toEqual([]);
    expect(findSaidToHedges('It is said to be a demo, and she is said to have stayed late.', /\bit is said\b/gi)).toEqual(['is said to have']);
  });
});

// The clean v2 row from current-item-quality.test.ts.
const LEAD =
  'Taylor stepped into a quiet Nashville recording room this week, and the photos that followed have fans wondering what the next chapter of The Life of a Showgirl might sound like. The visit was brief, but the timing lands in a stretch of careful silence.';
const BODY =
  'The photos show Taylor outside Blackbird Studio in Nashville on Tuesday afternoon. She arrived with a small group and left roughly three hours later. Neither her team nor the studio has said what the session was for. Blackbird has hosted sessions for artists across country and pop for decades. Fans noticed the visit within hours and began comparing it with earlier studio sightings. Last autumn the album rollout began with a similarly quiet stretch of studio rumors. That history is why one afternoon outside a recording room now draws such attention. For now the only detail anyone can confirm is the location and the day. Everything about the purpose stays open until Taylor or her representatives say otherwise. Watch her official channels over the coming days, since announcements for this era have usually landed with very little warning, often on a weekday morning.';
const FACTS = [{ id: 'f1', claim: 'Taylor was photographed outside Blackbird Studio.', attribution: 'People', confidence: 'reported' }];
const INPUT: WritingInput = { headline: 'New single announced', lead: LEAD, body: BODY, sources: [] };

const PHRASES: readonly [string, string, string][] = [
  ['body', ' Losing the streaming crown and keeping the big one anyway is a very Showgirl kind of flex.', 'stock_closer:a very <era> kind of'],
  ['body', ' Automated monitoring flagged about twenty alerts, though the alerts do not specify which edits changed.', 'process_text:automated monitoring'],
  ['lead', ' Taylor is said to have booked the room for a full day.', 'hedge_said_to'],
];

describe('fresh draft only: evaluateCurrentItemWriting({ draft: true })', () => {
  it.each(PHRASES)('a draft with a %s phrase fails with the named reason and the matched text', (field, phrase, reason) => {
    const input = field === 'lead' ? { ...INPUT, lead: LEAD + phrase } : { ...INPUT, body: BODY + phrase };
    const result = evaluateCurrentItemWriting(input, { legacy: true, draft: true });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reasons).toContain(reason);
    expect(result.draftHits?.find((hit) => hit.reason === reason)?.match).toBeTruthy();
  });

  it('the same draft without the option passes, and a clean draft passes with it', () => {
    for (const [field, phrase] of PHRASES) {
      const input = field === 'lead' ? { ...INPUT, lead: LEAD + phrase } : { ...INPUT, body: BODY + phrase };
      expect(evaluateCurrentItemWriting(input, { legacy: true })).toEqual({ ok: true });
    }
    expect(evaluateCurrentItemWriting(INPUT, { legacy: true, draft: true })).toEqual({ ok: true });
  });

  it('counts "it is said to be" once (existing counter), not twice, against the body limit of 2', () => {
    const body = `${BODY} It is said to be a demo session. It is said to be a long one.`;
    expect(evaluateCurrentItemWriting({ ...INPUT, body }, { legacy: true, draft: true })).toEqual({ ok: true });
  });

  it('does not count a said-to hedge in the headline, which the writer cannot rewrite', () => {
    expect(evaluateCurrentItemWriting({ ...INPUT, headline: 'New single is said to be coming' }, { legacy: true, draft: true })).toEqual({ ok: true });
  });

  it('keeps hedge_overuse as the single reason when the existing counter already trips', () => {
    const result = evaluateCurrentItemWriting({ ...INPUT, lead: `${LEAD} She reportedly is said to have stayed late.` }, { legacy: true, draft: true });
    expect(result).toEqual({ ok: false, reasons: ['hedge_overuse'] });
  });
});

describe('read time: a stored row with any of these phrases stays servable', () => {
  it.each(PHRASES)('evaluateCurrentItemQuality passes a stored v2 row with a %s phrase', (field, phrase) => {
    const summary = field === 'lead' ? LEAD + phrase : LEAD;
    const detail = field === 'body' ? BODY + phrase : BODY;
    expect(evaluateCurrentItemQuality({
      headline: INPUT.headline, summary, detail, imageUrl: 'https://www.people.com/photo.jpg', redlineOk: true, facts: FACTS,
    })).toEqual({ ok: true });
  });
});
