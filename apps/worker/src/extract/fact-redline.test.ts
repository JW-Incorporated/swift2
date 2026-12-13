import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { mergeFactLists } from './dedupe-merge';
import { factRedline, withoutRedlineFacts } from './fact-redline';
import { sanitizeResult } from './haiku-client';
import type { ExtractedCurrentItem, ExtractedFact } from './types';

const fact = (id: string, claim: string, attribution = 'Yahoo'): ExtractedFact => ({ id, claim, attribution, confidence: 'reported' });
const TRIBUTE = fact('f1', 'Taylor Swift sent a video tribute to Carly Simon that was played during her Good Morning America interview with Diane Sawyer.');
const QUOTE = fact('f3', 'In the video message, Taylor called Carly Simon "a magical human being."');
const ILLNESS = fact('f5', "Simon spoke publicly about her Parkinson's diagnosis during the same Good Morning America interview.");
const RUMOR = fact('f2', 'A source says Taylor is pregnant and hid it at the awards dinner.');
const item = (over: Partial<ExtractedCurrentItem> = {}): ExtractedCurrentItem => ({
  observedOn: '2026-12-10', category: 'statement', tags: [], symbols: [], entities: [], statusHint: 'reported', detail: 'Detail.',
  headline: "Taylor Swift pays tribute to Carly Simon in a video message played during Simon's Good Morning America interview",
  summary: 'Taylor sent a video tribute to Carly Simon, played during her Good Morning America interview with Diane Sawyer. A second sentence.',
  facts: [TRIBUTE, QUOTE, ILLNESS], ...over,
});

describe('facts that hit a redline', () => {
  let log: ReturnType<typeof vi.spyOn>;
  beforeEach(() => { log = vi.spyOn(console, 'log').mockImplementation(() => undefined); });
  afterEach(() => vi.restoreAllMocks());

  it('drops only that fact when the story stands without it (the Carly Simon tribute, 2026-12-11)', () => {
    expect(withoutRedlineFacts(item())?.facts).toEqual([TRIBUTE, QUOTE]);
    expect(log.mock.calls[0]![0]).toBe('news-worker: fact_redline action=dropped facts=1/3 categories=health');
  });

  it('leaves a clean item, and one without facts, untouched', () => {
    const clean = item({ facts: [TRIBUTE, QUOTE] });
    const bare = item({ facts: undefined });
    expect(withoutRedlineFacts(clean)).toBe(clean);
    expect(withoutRedlineFacts(bare)).toBe(bare);
    expect(log).not.toHaveBeenCalled();
  });

  it.each([
    ['the headline, in words the screen does not catch', { headline: 'Taylor hid something at the awards dinner, a source says' }],
    ['the lead', { summary: 'A source says Taylor hid it at the awards dinner. A second sentence.' }],
    ['the part of the lead after a name with its own mark', { summary: 'Taylor paid tribute on E! News, and a source says she hid it at the awards dinner. A second sentence.' }],
  ])('holds the story when %s rests on it', (_name, over) => {
    expect(withoutRedlineFacts(item({ facts: [TRIBUTE, RUMOR], ...over }))).toBeUndefined();
  });

  it('holds the story when it was the only fact, or when nothing ties the headline to a surviving one', () => {
    expect(withoutRedlineFacts(item({ facts: [RUMOR] }))).toBeUndefined();
    expect(withoutRedlineFacts(item({ headline: 'Taylor news', facts: [RUMOR, TRIBUTE] }))).toBeUndefined();
  });

  it.each([
    'Taylor Swift posted a video revealing the track list of her new album on Good Morning America.',
    'Taylor Swift posted a clip revealing the release date of the record.',
    'A billboard went up revealing the new album name.',
    'She posted a photo revealing the name of her next album.',
    'Taylor was voted Album of the Year winner by fans at the American Music Awards.',
    'Taylor Swift was voted Album of the Year.',
  ])('does not take ordinary news for a redline: %s', (claim) => {
    expect(factRedline({ claim })).toBeNull();
  });

  it.each([
    ['A judge dismissed the tax evasion lawsuit.', 'accusation'],
    ['Taylor Swift faces a new lawsuit after an earlier one was dismissed.', 'accusation'],
    ['Taylor Swift filed a lawsuit after her manager was dismissed.', 'accusation'],
    ['The lawsuit over the trademark was dismissed on Monday.', 'accusation'],
    ['Taylor posted a video revealing her due date.', 'sexual'],
    ['A friend is revealing her surgery date.', 'sexual'],
    ['A friend is revealing the name of her abuser.', 'sexual'],
    ["A friend is revealing the child's name.", 'sexual'],
    ['A source is revealing her hospital release date.', 'sexual'],
    ['A friend is revealing the names of her lovers.', 'sexual'],
    ['Taylor Swift was voted the sexiest woman of the year.', 'politics'],
    ['Taylor Swift was voted best Trump critic.', 'politics'],
    ['An insider is revealing that Taylor had IVF.', 'sexual'],
    ['A video revealing the track list of her new album shows Taylor is pregnant.', 'body'],
    ['A friend revealing the album title said Taylor cheated.', 'relationship'],
    ['Taylor wore a revealing black bodysuit.', 'sexual'],
    ['Taylor wore a dress revealing her legs on the album cover.', 'sexual'],
    ['Taylor Swift was sued for plagiarism.', 'accusation'],
    ['A judge dismissed the lawsuit that accused Taylor Swift of copying lyrics.', 'accusation'],
    ['A judge dismissed the lawsuit; Taylor Swift still faces fraud claims.', 'accusation'],
    ['Taylor Swift is accused of fraud.', 'accusation'],
    ['Taylor was voted Album of the Year and voted for the Democrat.', 'politics'],
    ['Taylor voted for the candidate on Tuesday.', 'politics'],
    ['Fans posted the coordinates of the Rhode Island estate.', 'location'],
  ])('still catches: %s', (claim, category) => {
    expect(factRedline({ claim })).toBe(category);
  });

  it('is applied to every extraction, before any later stage sees the item', () => {
    const raw = (facts: ExtractedFact[], headline = item().headline) => sanitizeResult({
      kind: 'both', current_item: { ...item(), observed_on: '2026-12-10', headline, facts }, fan_signal: { topic: 't', summary: 's' },
    });
    expect(raw([TRIBUTE, ILLNESS]).currentItem?.facts?.map((kept) => kept.claim)).toEqual([TRIBUTE.claim]);
    expect(raw([RUMOR])).toEqual({ kind: 'skip', skipReason: 'redline', redlineFlags: [] });
  });

  it('does not carry an older stored one into a merge', () => {
    const merged = mergeFactLists([TRIBUTE, ILLNESS], [QUOTE], [], []);
    expect(merged.mergedFacts.map((kept) => [kept.id, kept.claim])).toEqual([['f1', TRIBUTE.claim], ['f2', QUOTE.claim]]);
  });
});
