import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { titleIsAboutTaylor, titleNamesTaylor } from '@swift2/shared/youtube-channels';
import { FALLON, fakeDb, item, oembed, run, source, vid, type Row } from './embed-pass.test-helpers';
import { nearbyItems } from './video-offer';

const THR = 'https://www.youtube.com/@hollywoodreporter';
const speech = { title: 'Taylor Swift Accepts Sherry Lansing Leadership Award | Full Speech', author_url: THR };
const live = (over: Row = {}) => item({ headline: 'Taylor accepts the Sherry Lansing award with a speech on leadership', observed_on: '2026-12-02', ...over });
const heldStory = (over: Row = {}): Row => ({
  id: 'st-v', merged_into_item: null, extract_outcome: 'held', extract_detail: 'writing_quality:body_too_short', extract_at: '2026-12-02T11:55:00.000Z', ...over,
});
const videoSource = () => source({ story_id: 'st-v', outlet_name: 'The Hollywood Reporter', tier: 'established' });
const says = (match_id: string | null, certainty = 'certain') => vi.fn(async () => ({ status: 'ok', data: { match_id, certainty, reason: '' } }));

describe('title rules', () => {
  it.each([
    'Taylor Swift Accepts Sherry Lansing Leadership Award | Full Speech',
    "#TaylorSwift reflects on her career trajectory while speaking at THR's #WomenInEntertainment gala",
    'WATCH: Taylor Swift performs at the CMA Awards',
  ])('is about her: %s', (title) => {
    expect([titleNamesTaylor(title), titleIsAboutTaylor(title)]).toEqual([true, true]);
  });

  it.each([
    "Greta Gerwig praises Taylor Swift at THR's #WomenInEntertainment gala",
    'Joan Cusack praises #TaylorSwift for her support of #ToyStory5',
    "Mckenna Grace Shares Why She's the \"Biggest\" Taylor Swift Fan",
    "Taylor Swift Fans React to the Speech",
    "Taylor Swift's Brother Speaks Out",
    "Taylor Swift & Travis Kelce's Complete Relationship Timeline",
    'Taylor Swift, Beef and The Odyssey Score Golden Globe Nods',
    '‘The Odyssey,’ Taylor Swift, ‘Beef,’ Score Golden Globe Nods',
  ])('names her but is not about her: %s', (title) => {
    expect([titleNamesTaylor(title), titleIsAboutTaylor(title)]).toEqual([true, false]);
  });

  it('does not read her name into another hashtag', () => {
    expect(titleNamesTaylor('#TaylorSwiftTok compilation')).toBe(false);
    expect(titleNamesTaylor('Mindy Kaling accepts an award')).toBe(false);
  });
});

describe('nearbyItems', () => {
  const row = (id: string, headline: string, observed_on: string) => ({ id, headline, summary: '', observed_on });
  it('needs a distinctive shared word and a date within two days', () => {
    const video = { title: speech.title, uploadedAt: '2026-12-03T00:19:29.000Z' };
    const items = [
      row('same', 'Taylor accepts the Sherry Lansing award', '2026-12-02'),
      row('old', 'Sherry Lansing award announced for Taylor', '2026-11-11'),
      row('generic', 'Taylor wins an award for a song', '2026-12-02'),
    ];
    expect(nearbyItems(video, items).map((hit) => hit.id)).toEqual(['same']);
  });
});

describe('nearbyItems with initials', () => {
  it('counts show and award initials as distinctive', () => {
    const video = { title: 'Taylor Swift - Our Song (Live From The 60th CMA Awards)', uploadedAt: '2026-11-19' };
    const items = [{ id: 'cma', headline: 'Taylor returns to the CMAs stage', summary: '', observed_on: '2026-11-18' }];
    expect(nearbyItems(video, items)).toHaveLength(1);
  });
});

describe('offering a held story video to a live item', () => {
  let log: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    vi.stubEnv('CLAUDE_CODE_OAUTH_TOKEN', 'test');
    log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });
  const offers = () => log.mock.calls.map((call: unknown[]) => String(call[0])).filter((line: string) => line.includes('video offer'));

  async function offer(over: { items?: Row[]; story?: Row; answer?: ReturnType<typeof says>; video?: { title: string; author_url: string } } = {}) {
    const items = over.items ?? [live()];
    const stories = [over.story ?? heldStory()];
    const claude = over.answer ?? says('ci-1');
    const { db } = fakeDb({ items, sources: [videoSource()], stories });
    const result = await run(db, oembed({ [vid('A')]: over.video ?? speech }).fetchImpl, { claude: claude as never });
    return { result, items, stories, claude };
  }

  it('attaches it to the live item about the same event and records the match on the story', async () => {
    const { result, items, stories } = await offer();
    expect(result).toEqual({ checked: 1, attached: 1, cleared: 0, warnings: [] });
    expect(items[0]!.embed).toMatchObject({ videoId: vid('A'), channelId: 'UCZ8Sxmkweh65HetaZfR8YuA' });
    expect(stories[0]).toMatchObject({ merged_into_item: 'ci-1', extract_outcome: 'held' });
    expect(offers()).toEqual([`news-worker: video offer video=${vid('A')} story=st-v outcome=matched item=ci-1`]);
  });

  it.each([
    ['the model is unsure', { answer: says('ci-1', 'unsure') }],
    ['the model finds no match', { answer: says(null) }],
    ['the model names an item it was not shown', { answer: says('ci-other') }],
    ['the model is out', { answer: vi.fn(async () => ({ status: 'unavailable', reason: 'limit' })) as never }],
  ])('attaches nothing when %s', async (_name, over) => {
    const { result, items, stories } = await offer(over);
    expect(result.attached).toBe(0);
    expect(items[0]!.embed).toBeNull();
    expect(stories[0]!.merged_into_item).toBeNull();
  });

  it.each([
    ['the title is about someone else', { video: { title: 'Greta Gerwig praises Taylor Swift for the Sherry Lansing award', author_url: THR } }],
    ['the channel is not allowlisted', { video: { title: speech.title, author_url: 'https://www.youtube.com/@SomeoneElse' } }],
    ['no live item is near its date', { items: [live({ observed_on: '2026-11-11' })] }],
    ['the live item already has a video', { items: [live({ embed: { videoId: vid('Z') } })] }],
    ['the live item is itself held', { items: [live({ redline_ok: false })] }],
    ['the story was held in an earlier cycle', { story: heldStory({ extract_at: '2026-12-02T10:55:00.000Z' }) }],
    ['the story was held for a redline', { story: heldStory({ extract_detail: 'screened_out' }) }],
    ['the story was published', { story: heldStory({ extract_outcome: 'item_written', extract_detail: null }) }],
  ])('asks no model when %s', async (_name, over) => {
    const { result, claude } = await offer(over);
    expect(claude).not.toHaveBeenCalled();
    expect(result.attached).toBe(0);
  });

  it('does not attach a merged story video whose title is about someone else', async () => {
    const items = [live()];
    const { db } = fakeDb({ items, sources: [videoSource()], stories: [{ id: 'st-v', merged_into_item: 'ci-1' }] });
    const result = await run(db, oembed({ [vid('A')]: { title: 'Jimmy Fallon thanks Taylor Swift', author_url: FALLON } }).fetchImpl);
    expect(result).toMatchObject({ checked: 1, attached: 0 });
    expect(log).toHaveBeenCalledWith(expect.stringContaining('its title is not about Taylor herself'));
  });
});
