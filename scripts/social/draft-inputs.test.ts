// Bots v2 W8: the deterministic pre-compute Tree's daily run reads instead of searching.
import { describe, expect, it } from 'vitest';
import { BACKLOG_SKIP_AT, activeRules, buildDraftInputs, filledBeats, hiddenCluesFacts, parseCalendarBeats, parsePhotoHints, parseRedraftNotes, parseScheduledEvents, recentRejections, summarizeInputs, uncoveredEvents } from './lib/draft-inputs.mjs';
import { assignBeatPhotos, buildPhotoLedger, eraAvailability, eraTagsOf, photoIdOf } from './lib/photo-ledger.mjs';

const photo = (id: string, tags: string[] = ['eras-tour'], credit = 'Real Person (CC BY 2.0)') => ({
  id, mediaPath: `/social/library/photos/${id}.jpg`, credit, source: `https://example.com/${id}`, alt: `alt ${id}`, tags,
});
const LIB = [
  photo('a-red-1', ['red', 'eras-tour']), photo('a-red-2', ['red', 'eras-tour']), photo('b-fan-1', ['fan-photo', 'eras-tour']),
  photo('b-fan-2', ['fan-photo', 'eras-tour'], 'u/unknown via r/TaylorSwiftPictures'), photo('c-lover-1', ['lover', 'eras-tour']),
];
const item = (platform: string, photoId: string, campaign: string, scheduledAt = '2026-10-01T23:00:00Z') => ({ platform, photoId, campaign, scheduledAt, body: 'b', why: 'w' });
const entry = (ref: string, data: Record<string, unknown>) => ({ ref, data });

describe('photo ledger', () => {
  it('treats posted, queued and open-PR photos as ineligible and reports where each is held', () => {
    const ledger = buildPhotoLedger(LIB, { posted: [entry('p', item('x', 'a-red-1', 'c1'))], queue: [entry('q', item('x', 'b-fan-1', 'c2'))], openDrafts: [entry('PR #1', item('x', 'c-lover-1', 'c3'))] });
    expect(ledger.eligible.map((e: { id: string }) => e.id)).toEqual(['a-red-2', 'b-fan-2']);
    expect(ledger.used.get('c-lover-1')).toEqual([{ kind: 'open-pr', ref: 'PR #1' }]);
  });

  // Issue #7251 — the pre-compute offered wikimedia-3214601 on 11-30 and again
  // on 12-01 because "never used" was decided from the entry's OWN id, while the
  // picture had already shipped under debut-live-2007-4. check-drafts' perceptual
  // same-picture check (#5990) rejected it both times, costing a re-pick per run.
  describe('a second copy of one photograph (duplicateOf)', () => {
    const DUP_LIB = [...LIB, { ...photo('a-red-1-recompressed', ['red', 'eras-tour']), duplicateOf: 'a-red-1' }];

    it('is never offered once the picture has shipped under its original id', () => {
      const ledger = buildPhotoLedger(DUP_LIB, { posted: [entry('p', item('x', 'a-red-1', 'c1'))] });
      const ids = ledger.eligible.map((e: { id: string }) => e.id);
      expect(ids).not.toContain('a-red-1-recompressed');
      expect(ids).not.toContain('a-red-1');
      expect(assignBeatPhotos([{ date: 'd1' }, { date: 'd2' }, { date: 'd3' }], ledger).map((o: { photo: { photoId: string } | null }) => o.photo?.photoId))
        .not.toContain('a-red-1-recompressed');
      // The reverse binding too: posting the copy retires the original.
      expect(buildPhotoLedger(DUP_LIB, { posted: [entry('p', item('x', 'a-red-1-recompressed', 'c1'))] }).eligible.map((e: { id: string }) => e.id))
        .not.toContain('a-red-1');
    });

    it('never fills a second beat alongside its original, and is not counted as another photo', () => {
      const ledger = buildPhotoLedger(DUP_LIB);
      expect(ledger.total).toBe(LIB.length);
      const ids = assignBeatPhotos([{ date: 'd1' }, { date: 'd2' }, { date: 'd3' }, { date: 'd4' }, { date: 'd5' }], ledger)
        .map((o: { photo: { photoId: string } | null }) => o.photo?.photoId);
      expect(ids.filter((id: string | undefined) => id === 'a-red-1' || id === 'a-red-1-recompressed')).toHaveLength(1);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it('is not offered as an era\'s next pick when its original already went to a beat', () => {
      const ledger = buildPhotoLedger(DUP_LIB);
      expect(eraAvailability(DUP_LIB, ledger, ['a-red-1']).red).toMatchObject({ total: 2, next: { photoId: 'a-red-2' } });
    });
  });

  it('identifies a used photo by its media path when photoId is absent', () => {
    expect(photoIdOf({ media: ['/social/library/photos/a-red-2.jpg'] }, LIB)).toBe('a-red-2');
    expect(photoIdOf({}, LIB)).toBeNull();
  });

  it('drops photos Instagram cannot accept when told which ids are usable, and counts them', () => {
    const ledger = buildPhotoLedger(LIB, {}, { igUsable: new Set(['a-red-1', 'b-fan-1']) });
    expect(ledger.eligible.map((e: { id: string }) => e.id)).toEqual(['a-red-1', 'b-fan-1']);
    expect(ledger.igBlockedUnused).toBe(3);
  });

  it('hands every beat a DISTINCT photo: the calendar hint, then untagged-by-era; a missing credit never ranks a photo down', () => {
    const ledger = buildPhotoLedger(LIB);
    const out = assignBeatPhotos([{ date: 'd1' }, { date: 'd2', hintId: 'a-red-2' }, { date: 'd3' }], ledger);
    const ids = out.map((o: { photo: { photoId: string } | null }) => o.photo?.photoId);
    expect(new Set(ids).size).toBe(3);
    expect(ids[0]).toBe('b-fan-1'); // no era tag
    expect(ids[1]).toBe('a-red-2'); // the calendar hint wins its beat
    expect(out[1].fromCalendar).toBe(true);
    expect(ids[2]).toBe('b-fan-2'); // uncredited (owner rule 2026-10-01) is eligible and no longer last
  });

  it('gives a beat photo: null (never a repeat) once the pool is spent, and omits mediaCredit for an unknown uploader', () => {
    const ledger = buildPhotoLedger(LIB.slice(3, 4));
    const [first, second] = assignBeatPhotos([{ date: 'd1' }, { date: 'd2' }], ledger);
    expect(first.photo.photoId).toBe('b-fan-2');
    expect(first.photo).not.toHaveProperty('mediaCredit');
    expect(assignBeatPhotos([{ date: 'd1' }], buildPhotoLedger(LIB.slice(0, 1))).at(0).photo.mediaCredit).toBe('Real Person (CC BY 2.0)');
    expect(second.photo).toBeNull();
  });

  it('reports era availability, exhausted eras and the next pick per era', () => {
    const ledger = buildPhotoLedger(LIB, { posted: [entry('p', item('x', 'c-lover-1', 'c1'))] });
    const eras = eraAvailability(LIB, ledger);
    expect(eras.lover).toMatchObject({ total: 1, unused: 0, exhausted: true, next: null });
    expect(eras.red).toMatchObject({ total: 2, unused: 2, exhausted: false });
    expect(eras.red.next.photoId).toBe('a-red-1');
    expect(eraAvailability(LIB, ledger, ['a-red-1']).red.next.photoId).toBe('a-red-2');
    expect(eraTagsOf(LIB[2])).toEqual([]);
  });

  // #7111: the official-video stills imported under the 2026-10-07 "frames yes"
  // decision carry credit "Taylor Swift (official video)" + a youtube.com watch
  // URL, which is exactly what check-drafts.mjs's VIDEO_THUMBNAIL_CREDIT_RE
  // hard-fails. They were valid, never-used entries, so the pool ranked them
  // first and every Showgirl beat drew a photo the gate then refused.
  const still = (id: string, era: string) => ({
    id,
    mediaPath: `/social/library/photos/${id}.jpg`,
    credit: 'Taylor Swift (official video)',
    source: `https://www.youtube.com/watch?v=${id}`,
    alt: `alt ${id}`,
    tags: ['official-video', era],
  });

  it('never offers a library entry check-drafts would refuse as a rehosted video thumbnail', () => {
    const lib = [...LIB, still('official-video-aaa-maxres1', 'red'), still('official-video-bbb-maxres2', 'red')];
    const ledger = buildPhotoLedger(lib);
    expect(ledger.eligible.map((e: { id: string }) => e.id)).toEqual(LIB.map((e) => e.id));
    expect(ledger.total).toBe(LIB.length);
    // Not merely ranked last: a themed beat for an era that HAS stills still picks a real photo.
    expect(eraAvailability(lib, ledger).red.next.photoId).toBe('a-red-1');
    expect(assignBeatPhotos([{ date: 'd1', hintId: 'official-video-aaa-maxres1' }], ledger).at(0).photo.photoId).not.toMatch(/^official-video-/);
  });

  it('reports an era whose whole inventory is unshippable stills as exhausted, so the beat defers', () => {
    const showgirl = [still('official-video-ccc-maxres1', 'the-life-of-a-showgirl'), still('official-video-ccc-maxres2', 'the-life-of-a-showgirl')];
    const lib = [...LIB, ...showgirl];
    const eras = eraAvailability(lib, buildPhotoLedger(lib));
    // The era key is still listed (a themed beat reads `exhausted`, not `undefined`), and `total` counts only shippable photos.
    expect(eras['the-life-of-a-showgirl']).toEqual({ total: 0, unused: 0, exhausted: true, next: null });
  });

  it('still attributes a stills entry that HAS been used, so nothing is double-counted', () => {
    const lib = [...LIB, still('official-video-ddd-maxres1', 'red')];
    const ledger = buildPhotoLedger(lib, { posted: [entry('p', item('x', 'official-video-ddd-maxres1', 'c1'))] });
    expect(ledger.used.get('official-video-ddd-maxres1')).toEqual([{ kind: 'posted', ref: 'p' }]);
    expect(ledger.byId.get('official-video-ddd-maxres1')).toBeDefined();
  });
});

const CALENDAR = `# Social calendar

## 🟢 THE CHANGE
text
### Photo assignment
| Day | IG tile |
|---|---|
| 10-01 | \`b-fan-2\` | u/unknown |
| 10-02 | \`a-red-2\` | named |

## 2026-10-01 (Thu) — Blank Spaces timeline
- **23:00Z** the beat

## 2026-10-02 (Fri) — The Decode
- **23:00Z** the next beat

## Ledger
- not a day
`;

describe('calendar parsing', () => {
  it('extracts exactly the requested day sections, stopping at the next heading', () => {
    const [one, two, three] = parseCalendarBeats(CALENDAR, ['2026-10-01', '2026-10-02', '2026-10-09']);
    expect(one.heading).toBe('2026-10-01 (Thu) — Blank Spaces timeline');
    expect(one.text).toBe('- **23:00Z** the beat');
    expect(two.text).toBe('- **23:00Z** the next beat'); // the "## Ledger" heading ends it
    expect(three).toEqual({ date: '2026-10-09', heading: null, text: null });
  });

  it('reads the photo-assignment table as hints keyed by MM-DD', () => {
    expect([...parsePhotoHints(CALENDAR)]).toEqual([['10-01', 'b-fan-2'], ['10-02', 'a-red-2']]);
  });

  it('groups what already covers a day by campaign with its platforms', () => {
    const items = [entry('PR #1 a', item('instagram', 'a-red-1', 'c1')), entry('PR #1 b', item('x', 'a-red-1', 'c1')), entry('q', item('x', 'b-fan-1', 'c2', '2026-10-02T23:00:00Z'))];
    expect(filledBeats(items, '2026-10-01')).toEqual([{ campaign: 'c1', platforms: ['instagram', 'x'], where: 'PR #1 a' }]);
  });
});

describe('rules, rejections and events', () => {
  it('lists active rules only, with their operative text', () => {
    const md = '### L001 — Never re-use\n\n- **Status:** active\n- **First seen:** 2026-09-21 (PR #1)\n- **Times fired:** 2\n- **Last fired:** 2026-09-22 (PR #2)\n- **Evidence:** [x](u)\n- **Codify:** —\n\n**You said:** "no"\n\n**So I:** do the thing\n';
    expect(activeRules(md)).toEqual([{ id: 'L001', title: 'Never re-use', rule: 'do the thing', timesFired: 2 }]);
  });

  it('keeps reject: reasons from the last 14 days and ignores retired: closes and silent ones', () => {
    const now = Date.parse('2026-10-01T11:00:00Z');
    const prs = [
      { number: 1, closedAt: '2026-09-29T00:00:00Z', comments: [{ body: 'reject: a.json — repeat photos' }, { body: 'nice' }] },
      { number: 2, closedAt: '2026-09-29T00:00:00Z', comments: [{ body: 'retired: open 111h with no founder approval stamp' }] },
      { number: 3, closedAt: '2026-08-01T00:00:00Z', comments: [{ body: 'reject: old' }] },
    ];
    expect(recentRejections(prs, now)).toEqual([{ pr: 1, closedAt: '2026-09-29T00:00:00Z', reasons: ['reject: a.json — repeat photos'] }]);
  });

  it('reports only intake events from the last 48h that no social item covers', () => {
    const now = Date.parse('2026-10-01T11:00:00Z');
    const issues = [
      { number: 10, title: "intake: Taylor Swift's 'Patient Zero' video premieres", createdAt: '2026-09-30T20:00:00Z' },
      { number: 11, title: 'intake: Dior designer confirmed for the wedding dress', createdAt: '2026-09-30T20:00:00Z' },
      { number: 12, title: "intake: Old news about 'Opalite'", createdAt: '2026-09-20T20:00:00Z' },
      { number: 13, title: 'codify: L001', createdAt: '2026-09-30T20:00:00Z' },
    ];
    const social = [entry('p', { body: "the 'Patient Zero' video is here", campaign: 'c', why: 'w' })];
    const out = uncoveredEvents(issues, social, now);
    expect(out.considered).toBe(2);
    expect(out.uncovered.map((e: { number: number }) => e.number)).toEqual([11]);
  });
});

describe('buildDraftInputs', () => {
  const base = {
    now: '2026-10-01T11:00:00Z', library: LIB, calendarMd: CALENDAR, lessonsMd: '', posted: [], queue: [], openDrafts: [], closedPrs: [], intents: [], intakeIssues: [],
  };

  it('assigns each unfilled beat its own never-used photo and leaves a filled beat alone', () => {
    const openDrafts = [entry('PR #1 a', item('instagram', 'a-red-1', 'c1')), entry('PR #1 b', item('x', 'a-red-1', 'c1'))];
    const inputs = buildDraftInputs({ ...base, openDrafts });
    expect(inputs.beats[0]).toMatchObject({ date: '2026-10-01', needsDraft: false, photo: null });
    expect(inputs.beats[1]).toMatchObject({ date: '2026-10-02', needsDraft: true });
    expect(inputs.beats[1].photo.photoId).not.toBe('a-red-1'); // the open-PR draft's photo is spent
    expect(inputs.photos.heldInOpenPrs).toEqual(['a-red-1']);
  });

  it('reserves a spare photo for an event draft, distinct from every beat', () => {
    const inputs = buildDraftInputs(base);
    const beatIds = inputs.beats.map((b: { photo: { photoId: string } | null }) => b.photo?.photoId);
    expect(inputs.eventPhoto).not.toBeNull();
    expect(beatIds).not.toContain(inputs.eventPhoto.photoId);
  });

  it('tells the model to skip calendar drafting at the backlog threshold, counting open-PR drafts', () => {
    const many = Array.from({ length: BACKLOG_SKIP_AT }, (_, i) => entry(`PR #${i}`, item('x', 'a-red-1', `c${i}`)));
    expect(buildDraftInputs({ ...base, openDrafts: many }).backlog).toMatchObject({ heldItems: BACKLOG_SKIP_AT, skipCalendarDrafting: true });
    expect(buildDraftInputs(base).backlog.skipCalendarDrafting).toBe(false);
  });

  it('marks a day with no calendar entry as nothing to draft, never an invented slot', () => {
    const inputs = buildDraftInputs({ ...base, now: '2026-10-08T11:00:00Z' });
    expect(inputs.beats.map((b: { needsDraft: boolean }) => b.needsDraft)).toEqual([false, false]);
  });

  it('summarises itself in a few lines, naming a beat with no photo left', () => {
    const inputs = buildDraftInputs({ ...base, library: [], warnings: ['x was unreadable'] });
    const out = summarizeInputs(inputs);
    expect(out).toContain('NO never-used photo left');
    expect(out).toContain('! x was unreadable');
  });

  it('hands the model a re-draft request left in the calendar, whichever day section it sits in', () => {
    const calendarMd = `${CALENDAR}\n> RE-DRAFT ask #4675 by 2026-10-03: the 09-23 Mood pair and the 09-24 timeline\n`;
    const inputs = buildDraftInputs({ ...base, calendarMd });
    expect(inputs.redrafts).toEqual([{ ask: 4675, by: '2026-10-03', items: 'the 09-23 Mood pair and the 09-24 timeline', alreadyDrafted: false }]);
    expect(summarizeInputs(inputs)).toContain('re-draft ask #4675 by 2026-10-03');
  });

  it('hands over the LATEST new-on-site feed (by file date) and keeps it out of the open-intent list', () => {
    const feed = (date: string, ids: string[]) => ({
      file: `new-on-site-${date}.json`,
      data: { kind: 'new-on-site', moments: ids.map((id) => ({ id, title: id, significance: 'notable', deepLink: `https://longlivets.com/?item=${id}`, mediaKind: 'photo', media: 'https://x.test/a.jpg' })) },
    });
    const intents = [feed('2026-10-14', ['old-a']), feed('2026-10-15', ['new-a', 'new-b']), { file: 'new-on-site-notes.json', data: { moments: [{ id: 'bogus' }] } }];
    const inputs = buildDraftInputs({ ...base, intents });
    expect(inputs.newOnSite).toMatchObject({ file: 'new-on-site-2026-10-15.json', date: '2026-10-15', count: 2 });
    expect(inputs.newOnSite.moments.map((m: { id: string }) => m.id)).toEqual(['new-a', 'new-b']);
    expect(inputs.inbox).toEqual([]);
    expect(summarizeInputs(inputs)).toContain('new on site (2026-10-15): 2 moment(s)');
    expect(buildDraftInputs(base).newOnSite).toBeNull();
  });
});

// Issue #6505: the Decode thread-hero `behind-the-data` beat deferred because the draft
// job could not count lens membership without a built content-vault. The count now comes
// off the seed — and must still be OMITTED, never guessed, when that seed cannot be read.
describe('hidden-clues lens count', () => {
  const base = {
    now: '2026-10-01T11:00:00Z', library: LIB, calendarMd: CALENDAR, lessonsMd: '', posted: [], queue: [], openDrafts: [], closedPrs: [], intents: [], intakeIssues: [],
  };

  it('matches a direct count of live lens members in the seed, and lists its source file', async () => {
    const { CLUE_PAIRS } = await import('../../supabase/seed/lenses/clue-pairs.mjs');
    const facts = hiddenCluesFacts(CLUE_PAIRS);
    expect(facts.clues).toBe(CLUE_PAIRS.length); // every seeded pair is live — DecodeThread filters none
    expect(facts.confirmed + facts.theory).toBe(CLUE_PAIRS.length);
    expect(facts.confirmed).toBe(CLUE_PAIRS.filter((c: { confirmed?: boolean }) => c.confirmed === true).length);
    expect(facts.sources).toEqual(['supabase/seed/lenses/clue-pairs.mjs']);
    expect(facts.earliestPlant).toBe(CLUE_PAIRS.map((c: { plant: { date: string } }) => c.plant.date).sort()[0]);
    expect(buildDraftInputs({ ...base, cluePairs: CLUE_PAIRS }).lenses['hidden-clues'].clues).toBe(CLUE_PAIRS.length);
  });

  it('counts eras, the densest era and the longest plant→payoff gap off the same rows', () => {
    const pair = (id: string, plant: string, payoff: string, eraId: string, confirmed = true) => ({
      id, title: `t ${id}`, plant: { date: plant, eraId }, payoff: { date: payoff, eraId }, confirmed,
    });
    const facts = hiddenCluesFacts([
      pair('a', '2018-01-01', '2019-01-01', 'reputation'),
      pair('b', '2019-01-01', '2024-07-01', 'lover', false),
      pair('c', '2019-06-01', '2020-01-01', 'lover'),
    ]);
    expect(facts).toMatchObject({
      lens: 'hidden-clues', clues: 3, confirmed: 2, theory: 1, erasWithClues: 2,
      earliestPlant: '2018-01-01', latestPayoff: '2024-07-01',
      densestEra: { eraId: 'lover', clues: 2 }, longestGap: { id: 'b', years: 5 },
    });
  });

  it('omits the count entirely when the seed is unread, and says so in the summary', () => {
    expect(hiddenCluesFacts(null)).toBeNull();
    expect(hiddenCluesFacts([])).toBeNull();
    const inputs = buildDraftInputs(base);
    expect('lenses' in inputs).toBe(false);
    expect(summarizeInputs(inputs)).toContain('hidden-clues lens: not counted (seed unread)');
  });
});

describe('re-draft notes', () => {
  const md = ['## 2026-10-02 (Fri) — x', '- **RE-DRAFT ask #11 by 2026-10-05: Mood pair**', 'RE-DRAFT ask #12 by 2026-09-30: stale one', 'RE-DRAFT ask 13: no deadline', 'prose about a re-draft ask #14 by 2026-10-05: mid-line'].join('\n');

  it('reads the fixed one-line syntax and drops past-deadline and malformed lines', () => {
    expect(parseRedraftNotes(md, '2026-10-01')).toEqual([{ ask: 11, by: '2026-10-05', items: 'Mood pair', alreadyDrafted: false }]);
    expect(parseRedraftNotes(undefined, '2026-10-01')).toEqual([]);
  });

  it('marks a request drafted once an item names its ask in why', () => {
    const social = [entry('q', { why: 'Re-draft for ask #11 (Mood).' }), entry('r', { why: 'ask #110 is another' })];
    expect(parseRedraftNotes(md, '2026-10-01', social)[0].alreadyDrafted).toBe(true);
    expect(parseRedraftNotes(md, '2026-10-01', [entry('r', { why: 'ask #110 is another' })])[0].alreadyDrafted).toBe(false);
  });
});

// Issue #7012: a pre-announced event is surfaced by `uncoveredEvents` only while its
// ANNOUNCEMENT intake issue is inside the 48h window, so Taylor's 2026-11-18 CMA Awards
// performance (sourced by intake #6840, filed 2026-11-13) left `events.uncovered[]` empty
// on the day it happened; the 11-19 news reserve shipped its fallback and the performance
// posted on 11-21, three days late.
describe('scheduled events pre-announced in the calendar', () => {
  const CMA = 'SCHEDULED EVENT 2026-11-18 #6840: Taylor performs at the 60th CMA Awards, live on ABC';
  const md = [
    '## 2026-11-18 (Wed) — pre-show',
    `- **${CMA}**`,
    'SCHEDULED EVENT 2026-12-13 #6900: a future booking',
    'SCHEDULED EVENT 2026-11-18: no intake issue',
    'prose about a SCHEDULED EVENT 2026-11-18 #6840: mid-line',
  ].join('\n');

  it('reads the fixed one-line syntax and drops lines with no sourcing intake issue', () => {
    expect(parseScheduledEvents(md)).toEqual([
      { date: '2026-11-18', intake: 6840, headline: 'Taylor performs at the 60th CMA Awards, live on ABC' },
      { date: '2026-12-13', intake: 6900, headline: 'a future booking' },
    ]);
    expect(parseScheduledEvents(undefined)).toEqual([]);
  });

  it('surfaces an event on the day it happens even though its intake issue is days old', () => {
    const now = Date.parse('2026-11-18T11:00:00Z');
    const scheduled = parseScheduledEvents(md);
    const out = uncoveredEvents([], [], now, { scheduled });
    expect(out.uncovered).toEqual([
      {
        number: 6840,
        headline: 'Taylor performs at the 60th CMA Awards, live on ABC',
        createdAt: '2026-11-18T00:00:00Z',
        source: 'calendar-scheduled',
        scheduledFor: '2026-11-18',
        covered: false,
      },
    ]);
    expect(out.considered).toBe(1);
  });

  it('never surfaces a future-dated booking, and lets a passed one fall out after the window', () => {
    const scheduled = parseScheduledEvents(md);
    expect(uncoveredEvents([], [], Date.parse('2026-11-17T23:00:00Z'), { scheduled }).uncovered).toEqual([]);
    expect(uncoveredEvents([], [], Date.parse('2026-11-19T11:00:00Z'), { scheduled }).uncovered.map((e: { number: number }) => e.number)).toEqual([6840]);
    expect(uncoveredEvents([], [], Date.parse('2026-11-22T11:00:00Z'), { scheduled }).uncovered).toEqual([]);
  });

  it('drops a scheduled event a posted item already covers, and sorts the rest ahead of fresh intake', () => {
    const now = Date.parse('2026-11-18T11:00:00Z');
    const scheduled = parseScheduledEvents(md);
    const social = [entry('p', { body: 'Taylor performs at the 60th CMA Awards tonight', campaign: 'news', why: 'w' })];
    expect(uncoveredEvents([], social, now, { scheduled }).uncovered).toEqual([]);

    const issues = [{ number: 7001, title: 'intake: Dior designer confirmed for the wedding dress', createdAt: '2026-11-18T09:00:00Z' }];
    expect(uncoveredEvents(issues, [], now, { scheduled }).uncovered.map((e: { number: number }) => e.number)).toEqual([6840, 7001]);
  });

  it('lists it once when the booking issue is itself inside the window', () => {
    const now = Date.parse('2026-11-18T11:00:00Z');
    const issues = [{ number: 6840, title: 'intake: Taylor Swift to perform at the CMAs', createdAt: '2026-11-17T20:00:00Z' }];
    const out = uncoveredEvents(issues, [], now, { scheduled: parseScheduledEvents(md) });
    expect(out.uncovered.map((e: { number: number }) => e.number)).toEqual([6840]);
    expect(out.considered).toBe(1);
  });

  it('reaches the model through buildDraftInputs and names itself in the summary', () => {
    const inputs = buildDraftInputs({
      now: '2026-11-18T11:00:00Z', library: LIB, calendarMd: md, lessonsMd: '', posted: [], queue: [], openDrafts: [], closedPrs: [], intents: [], intakeIssues: [],
    });
    expect(inputs.events.uncovered.map((e: { number: number }) => e.number)).toEqual([6840]);
    expect(summarizeInputs(inputs)).toContain('scheduled event 2026-11-18 (intake #6840), nothing covers it:');
  });
});
