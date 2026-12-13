import { describe, expect, it } from 'vitest';
// @ts-expect-error — plain .mjs module, no type declarations
import { a1, a1h, h1, n1, n2, n3, n3l, p1, runAssertions, s1, s2, s3, s4, v1 } from './assertions.mjs';

const NOW = Date.parse('2026-12-02T12:00:00Z');
const H = 3_600_000;
const iso = (msAgo: number) => new Date(NOW - msAgo).toISOString();
const level = (r: { level: string }) => r.level;

const GOOD_SUMMARY =
  'Taylor Swift was inducted into the Nashville Songwriters Hall of Fame tonight. Fans celebrated the honor as recognition of two decades of songwriting. It caps a busy month.';
const goodItem = (over: Record<string, unknown> = {}) => ({
  id: 'ci-1', headline: 'Taylor Swift inducted into Nashville Songwriters Hall of Fame', summary: GOOD_SUMMARY,
  detail: Array(70).fill('word').join(' '), imageUrl: 'https://www.people.com/photo.jpg', redlineOk: true,
  updatedAt: iso(2 * H), observedOn: '2026-12-02', mediaKind: 'image', ...over,
});

describe('N1 newest live item age, worker numbers unreadable', () => {
  const feed = (msAgo: number) => ({ items: [goodItem({ updatedAt: iso(msAgo) }), goodItem({ updatedAt: iso(msAgo + 99 * H) })] });
  it('is green at and under 30h, yellow above, red above 60h', () => {
    expect(level(n1(feed(30 * H), NOW))).toBe('green');
    expect(level(n1(feed(30 * H + 1000), NOW))).toBe('yellow');
    expect(level(n1(feed(60 * H), NOW))).toBe('yellow');
    expect(level(n1(feed(60 * H + 1000), NOW))).toBe('red');
  });
  it('is red for an empty feed and unknown when the feed is missing', () => {
    expect(level(n1({ items: [] }, NOW))).toBe('red');
    expect(level(n1(null, NOW))).toBe('unknown');
    expect(level(n1({ items: null }, NOW))).toBe('unknown');
  });
  it.each([[null], [{ cycles: [] }], [{ cycles: [{ at: iso(H), ok: false, stats: {} }] }]])('keeps the age rule for %j', (cycles) => {
    expect(level(n1(feed(61 * H), NOW, cycles))).toBe('red');
    expect(n1(feed(61 * H), NOW, cycles).line).toContain('could not be read');
  });
});

describe('N1 quiet or broken, with worker numbers', () => {
  const feed = (hours: number) => ({ items: [goodItem({ updatedAt: iso(hours * H) })] });
  const cycle = (hoursAgo: number, stats: Record<string, unknown>) => ({ at: iso(hoursAgo * H), ok: true, stats: { skipped: 0, v2Held: 0, dedupeMerged: 0, dedupeDiscarded: 0, ...stats } });
  const judged = (n: number) => ({ cycles: [cycle(5, { skipped: n - 3, v2Held: 1, dedupeMerged: 1, dedupeDiscarded: 1 })] });
  it('is green while the worker judges stories and none is important enough', () => {
    const r = n1(feed(72), NOW, judged(67));
    expect(r).toMatchObject({ level: 'green', line: 'News: newest live item is 3.0d old; quiet: the worker checked 67 stories in 48h and found nothing important enough to publish' });
    expect(level(n1(feed(31), NOW, judged(67)))).toBe('green');
  });
  it('is red past 60h with fewer than 5 judged in 48h, and not before', () => {
    expect(level(n1(feed(61), NOW, judged(4)))).toBe('red');
    expect(level(n1(feed(61), NOW, judged(5)))).toBe('green');
    expect(level(n1(feed(60), NOW, judged(4)))).toBe('green');
  });
  it('is yellow past 7 days however busy the worker looks, and red there when it judges nothing', () => {
    expect(level(n1(feed(168), NOW, judged(67)))).toBe('green');
    expect(level(n1(feed(169), NOW, judged(67)))).toBe('yellow');
    expect(level(n1(feed(169), NOW, judged(4)))).toBe('red');
  });
  it('does not count cycles older than 48h, new stories nobody judged, deferred ones, or the published count', () => {
    expect(level(n1(feed(61), NOW, { cycles: [cycle(49, { skipped: 50 })] }))).toBe('red');
    expect(level(n1(feed(61), NOW, { cycles: [cycle(1, { newStories: 50, clustersConsidered: 50, deferred: 50, extracted: 50 })] }))).toBe('red');
  });
  const busy = (extra: Record<string, unknown>[], hoursAgo = 20) => ({ cycles: [...extra.map((x, i) => cycle(hoursAgo - i, x)), ...judged(67).cycles] });
  it('says when the worker checked nothing', () => {
    expect(n1(feed(61), NOW, { cycles: [cycle(1, {})] }).line).toContain('; the worker checked no stories in 48h');
    expect(n1(feed(61), NOW, { cycles: [cycle(1, { skipped: 1 })] }).line).toContain('checked 1 story in 48h');
  });
  it('is yellow when important stories were found but not published (13 December: the writing check held all 4)', () => {
    const r = n1(feed(105), NOW, busy([{ tierCounts: { 2: 1 } }, { tierCounts: { 2: 1, 3: 1 } }, { tierCounts: { 1: 1, 3: 1 } }, { tierCounts: { 2: 1 } }]));
    expect(r).toMatchObject({ level: 'yellow', line: 'News: newest live item is 4.4d old; important news failed to reach the site 4 times (one story can count up to 3 times); the worker checked 67 stories in 48h' });
  });
  it('stays green with 1 or 2, and never calls that quiet', () => {
    const r = n1(feed(72), NOW, busy([{ tierCounts: { 2: 1 } }]));
    expect(r).toMatchObject({ level: 'green', line: expect.stringContaining('; important news failed to reach the site once;') });
    expect(r.line).not.toContain('quiet');
    expect(level(n1(feed(72), NOW, busy([{ tierCounts: { 2: 2 } }])))).toBe('green');
  });
  it.each([
    ['a dead judge', { significanceDeferred: 1 }],
    ['a dead writer', { tierCounts: { 2: 1 }, v2Deferred: 1 }],
    ['a writing check that fails everything', { tierCounts: { 2: 1 }, v2Held: 1 }],
    ['a stale public feed', { tierCounts: { 2: 1 }, itemsPublished: 1, extracted: 1 }],
  ])('%s turns it yellow while the worker looks busy', (_name, stats) => {
    expect(level(n1(feed(72), NOW, busy([stats, stats, stats])))).toBe('yellow');
  });
  it('names the stories nobody could rate', () => {
    expect(n1(feed(72), NOW, busy([{ significanceDeferred: 3, tierCounts: { 2: 1 } }])).line).toContain('important news failed to reach the site 4 times (one story can count up to 3 times); 3 of these could not be rated and may not be important');
  });
  it('counts from one hour after the newest item: the cycle that published it is not a blocked one', () => {
    expect(n1(feed(72), NOW, busy([{ tierCounts: { 2: 5 } }], 71.5)).line).toContain('quiet:');
    expect(level(n1(feed(72), NOW, busy([{ tierCounts: { 2: 5 } }], 71)))).toBe('yellow');
  });
  it('is red for an empty feed however busy the worker is', () => {
    expect(level(n1({ items: [] }, NOW, judged(67)))).toBe('red');
  });
  it('gets the worker numbers from the verdict run', () => {
    const rows = runAssertions({ feed: feed(72), newsCycles: judged(67) }, NOW);
    expect(rows.find((r: { id: string }) => r.id === 'N1')).toMatchObject({ level: 'green' });
  });
});

describe('N2 publish gate', () => {
  it('is green when every visible item passes', () => {
    expect(level(n2({ items: [goodItem(), goodItem({ id: 'b' })] }))).toBe('green');
  });
  it('is red on any failure, naming the reason code but never the headline', () => {
    const r = n2({ items: [goodItem(), goodItem({ id: 'x', headline: 'SECRET HEADLINE', imageUrl: undefined })] });
    expect(level(r)).toBe('red');
    expect(r.line).toContain('1 of 2');
    expect(r.line).not.toContain('SECRET');
  });
  it('is unknown when the feed is missing', () => {
    expect(level(n2(null))).toBe('unknown');
  });
});

describe('N3 current-era video share', () => {
  const era = (withVideo: number, total: number, rail = 0) => ({
    moments: Array.from({ length: total }, (_, i) => ({ id: `m${i}`, video: i < withVideo ? { youtubeId: 'abc', title: 't' } : undefined })),
    videoRecords: Array.from({ length: rail }, (_, i) => ({ slug: `v${i}` })),
  });
  it('pins the formula: (moments with video + rail records) / (moments + rail records)', () => {
    const r = n3(era(33, 172, 40));
    expect(r.line).toBe("Content: 34.4% of the current era's cards are video (73 of 212); target 30%");
    expect(level(r)).toBe('green');
    expect(n3(era(0, 10, 10)).line).toContain('(10 of 20)');
  });
  it('is red under 15%, yellow under 30%, green from 30%', () => {
    expect(level(n3(era(14, 100)))).toBe('red');
    expect(level(n3(era(15, 100)))).toBe('yellow');
    expect(level(n3(era(29, 100)))).toBe('yellow');
    expect(level(n3(era(30, 100)))).toBe('green');
    expect(level(n3(era(0, 90, 10)))).toBe('red');
    expect(level(n3(era(19, 90, 10)))).toBe('yellow');
  });
  it('is unknown with no era data or no cards', () => {
    expect(level(n3(null))).toBe('unknown');
    expect(level(n3({ moments: [] }))).toBe('unknown');
  });
});

describe('N3L live video count', () => {
  it('is always info, counting video items from the last 14 days only', () => {
    const r = n3l({ items: [
      goodItem({ mediaKind: 'video', observedOn: '2026-12-01' }),
      goodItem({ observedOn: '2026-11-30' }),
      goodItem({ mediaKind: 'video', observedOn: '2026-11-01' }),
    ] }, NOW);
    expect(level(r)).toBe('info');
    expect(r.line).toContain('1 of 2');
  });
  it('is unknown without a feed', () => {
    expect(level(n3l(null, NOW))).toBe('unknown');
  });
});

describe('S1 daily posts', () => {
  const rec = (platform: string, at: string) => ({ platform, postedAt: at });
  const full = [
    rec('instagram', '2026-12-01T22:00:00Z'), rec('x', '2026-12-01T22:00:00Z'),
    rec('instagram', '2026-11-30T22:00:00Z'), rec('x', '2026-11-30T22:00:00Z'),
    rec('instagram', '2026-11-29T22:00:00Z'), rec('x', '2026-11-29T22:00:00Z'),
  ];
  it('is green when each of the last 3 complete days has both platforms', () => {
    expect(level(s1({ posted: full }, NOW))).toBe('green');
  });
  it('counts a record that exists only in the ledger union just like any other', () => {
    expect(level(s1({ posted: [...full.slice(1), rec('instagram', '2026-12-01T01:00:00Z')] }, NOW))).toBe('green');
  });
  it('is yellow for one missing platform-day and red for two or for a fully missed yesterday', () => {
    expect(level(s1({ posted: full.filter((r) => !(r.platform === 'x' && r.postedAt.startsWith('2026-11-29'))) }, NOW))).toBe('yellow');
    const twoGaps = full.filter((r) => !(r.platform === 'x' && /11-29|11-30/.test(r.postedAt)));
    expect(level(s1({ posted: twoGaps }, NOW))).toBe('red');
    const yesterdayGone = full.filter((r) => !r.postedAt.startsWith('2026-12-01'));
    expect(level(s1({ posted: yesterdayGone }, NOW))).toBe('red');
  });
  it('uses UTC complete days: just after midnight, today is excluded and the three prior days count', () => {
    const justAfterMidnight = Date.parse('2026-12-02T00:30:00Z');
    expect(level(s1({ posted: full }, justAfterMidnight))).toBe('green');
    const lateYesterday = [...full.filter((r) => !r.postedAt.startsWith('2026-12-01')), rec('instagram', '2026-12-01T23:59:00Z'), rec('x', '2026-12-02T00:01:00Z')];
    expect(level(s1({ posted: lateYesterday }, NOW))).toBe('yellow');
    expect(s1({ posted: lateYesterday }, NOW).line).toContain('x 2026-12-01');
  });
  it("does not count today's partial day as a miss", () => {
    expect(level(s1({ posted: full }, Date.parse('2026-12-02T01:00:00Z')))).toBe('green');
  });
  it('is unknown without the ledger, and ignores records with no usable date', () => {
    expect(level(s1(null, NOW))).toBe('unknown');
    expect(level(s1({ posted: [...full, { platform: 'x', postedAt: 'garbage' }] }, NOW))).toBe('green');
  });
});

describe('S2 queue runway', () => {
  const q = (platform: string, hours: number, approved = true) => ({ platform, scheduledAt: iso(-hours * H), approved });
  it('is green when each platform has an approved item due in the next 48h', () => {
    expect(level(s2({ items: [q('instagram', 5), q('x', 47)] }, NOW))).toBe('green');
  });
  it('is yellow when either platform has none, ignoring items without an approval key or beyond 48h', () => {
    expect(level(s2({ items: [q('instagram', 5)] }, NOW))).toBe('yellow');
    expect(level(s2({ items: [q('instagram', 5), q('x', 5, false)] }, NOW))).toBe('yellow');
    expect(level(s2({ items: [q('instagram', 5), q('x', 49)] }, NOW))).toBe('yellow');
    expect(level(s2({ items: [q('instagram', 5), q('x', -1)] }, NOW))).toBe('yellow');
  });
  it('is unknown without a queue', () => {
    expect(level(s2(null, NOW))).toBe('unknown');
    expect(s2(null, NOW).line).toBe('Social: Queue runway could not be read this run');
  });
});

describe('unreadable records', () => {
  it('are counted, never named, in the S1, S2 and S3 lines', () => {
    expect(s1({ posted: [], skipped: 1 }, NOW).line).toContain('(1 unreadable record skipped)');
    expect(s3({ failed: [], skipped: 2 }, NOW).line).toContain('(2 unreadable records skipped)');
    expect(s2({ items: [], skipped: 1 }, NOW).line).toContain('(1 unreadable record skipped)');
    expect(s3({ failed: [], skipped: 0 }, NOW).line).not.toContain('unreadable');
  });
  it('prefix the stage on every unknown line', () => {
    expect(s1(null, NOW).line).toBe('Social: Daily posts could not be read this run');
    expect(n1(null, NOW).line).toBe('News: Newest live item could not be read this run');
  });
});

describe('S3 failed posts', () => {
  const f = (hours: number) => ({ platform: 'x', ts: iso(hours * H) });
  it('is green with none, yellow at 1, red at 3, ignoring records older than 72h', () => {
    expect(level(s3({ failed: [f(73)] }, NOW))).toBe('green');
    expect(level(s3({ failed: [f(72), f(100)] }, NOW))).toBe('yellow');
    expect(level(s3({ failed: [f(1), f(2)] }, NOW))).toBe('yellow');
    expect(level(s3({ failed: [f(1), f(2), f(3)] }, NOW))).toBe('red');
  });
  it('is unknown without the ledger', () => {
    expect(level(s3(null, NOW))).toBe('unknown');
  });
});

describe('S4 switches', () => {
  it('is green when none is set, yellow naming each one that is', () => {
    expect(level(s4({ SOCIAL_FREEZE: '', CONTENT_AUTOMERGE_FREEZE: 'false', ROUTINES_PAUSED: '' }))).toBe('green');
    const r = s4({ SOCIAL_FREEZE: 'true', CONTENT_AUTOMERGE_FREEZE: '', ROUTINES_PAUSED: 'true' });
    expect(level(r)).toBe('yellow');
    expect(r.line).toContain('SOCIAL_FREEZE');
    expect(r.line).toContain('ROUTINES_PAUSED');
    expect(r.line).not.toContain('CONTENT_AUTOMERGE_FREEZE');
  });
  it('is unknown without env', () => {
    expect(level(s4(null))).toBe('unknown');
  });
});

describe('V1 newest vault PR', () => {
  const pr = (msAgo: number) => [{ mergedAt: iso(msAgo + 500 * H) }, { mergedAt: iso(msAgo) }];
  it('is green to 36h, yellow above, red above 60h', () => {
    expect(level(v1(pr(36 * H), NOW))).toBe('green');
    expect(level(v1(pr(36 * H + 1000), NOW))).toBe('yellow');
    expect(level(v1(pr(60 * H), NOW))).toBe('yellow');
    expect(level(v1(pr(60 * H + 1000), NOW))).toBe('red');
  });
  it('is unknown with no data or none found', () => {
    expect(level(v1(null, NOW))).toBe('unknown');
    expect(level(v1([], NOW))).toBe('unknown');
  });
});

describe('P1 armed PRs', () => {
  const armed = (number: number, msAgo: number, over: Record<string, unknown> = {}) => ({
    number, isDraft: false, labels: [], autoMergeRequest: { enabledAt: iso(msAgo) }, ...over,
  });
  it('is green with none armed, yellow above 6h, red above 24h', () => {
    expect(level(p1([{ number: 1, isDraft: false, labels: [], autoMergeRequest: null }], NOW))).toBe('green');
    expect(level(p1([armed(1, 6 * H)], NOW))).toBe('green');
    expect(level(p1([armed(1, 6 * H + 1000)], NOW))).toBe('yellow');
    expect(level(p1([armed(1, 24 * H)], NOW))).toBe('yellow');
    expect(level(p1([armed(1, 24 * H + 1000)], NOW))).toBe('red');
  });
  it('skips drafts and the hold labels, and names the stuck PR numbers', () => {
    const r = p1([armed(5, 30 * H), armed(6, 30 * H, { isDraft: true }), armed(7, 30 * H, { labels: ['hold'] }), armed(8, 30 * H, { labels: ['cie:escalate'] }), armed(9, 30 * H, { labels: ['founder-decision'] }), armed(10, 1 * H)], NOW);
    expect(level(r)).toBe('red');
    expect(r.line).toContain('2 armed');
    expect(r.line).toContain('#5');
    expect(r.line).not.toMatch(/#[6789]\b/);
  });
  it('is unknown without data', () => {
    expect(level(p1(null, NOW))).toBe('unknown');
  });
});

describe('A1 watchdog alerts', () => {
  const issue = (number: number, msAgo: number) => ({ number, createdAt: iso(msAgo) });
  it('is green with none, yellow above 48h, red above 5 days', () => {
    expect(level(a1([], NOW))).toBe('green');
    expect(level(a1([issue(1, 48 * H)], NOW))).toBe('green');
    expect(level(a1([issue(1, 48 * H + 1000)], NOW))).toBe('yellow');
    expect(level(a1([issue(1, 120 * H)], NOW))).toBe('yellow');
    expect(level(a1([issue(1, 120 * H + 1000)], NOW))).toBe('red');
  });
  it('gives the count and the old issue numbers', () => {
    const r = a1([issue(11, 100 * H), issue(12, 1 * H)], NOW);
    expect(r.line).toContain('2 open');
    expect(r.line).toContain('#11');
    expect(r.line).not.toContain('#12');
  });
  it('is unknown without data', () => {
    expect(level(a1(null, NOW))).toBe('unknown');
  });
});

describe('H1 stale verdict', () => {
  it('is green up to 26h, red after, and red when nothing was ever computed', () => {
    expect(level(h1({ asOf: iso(26 * H) }, NOW))).toBe('green');
    expect(level(h1({ asOf: iso(26 * H + 1000) }, NOW))).toBe('red');
    expect(level(h1(null, NOW))).toBe('red');
  });
});

describe('runAssertions', () => {
  it('returns unknown for every check when every input is missing, and never throws', () => {
    const out = runAssertions({}, NOW);
    expect(out.map((r: { id: string }) => r.id)).toEqual(['N1', 'N2', 'N3', 'N3L', 'N4', 'N5', 'N6', 'S1', 'S2', 'S3', 'S4', 'V1', 'P1', 'W1', 'A1', 'A1H']);
    expect(out.filter((r: { id: string }) => r.id !== 'A1H').every((r: { level: string }) => r.level === 'unknown')).toBe(true);
    expect(out.find((r: { id: string }) => r.id === 'A1H').level).toBe('info');
  });
});

describe('A1 alerts that wait on the owner', () => {
  const issue = (number: number, msAgo: number, title = 'Watchdog: x') => ({ number, createdAt: iso(msAgo), title });
  const ha = [
    { number: 150, text: '## #150 Replace the token\n**Why:** merch sync (#6660, watchdog #6624).' },
    { number: 144, text: '## #144 Export\nreminder watchdog #6215 is open' },
  ];
  it('does not count an alert an open human action references, and lists it in the info line', () => {
    const issues = [issue(6624, 200 * H), issue(6215, 300 * H)];
    expect(level(a1(issues, NOW, ha))).toBe('green');
    expect(a1(issues, NOW, ha).line).toContain('beyond those waiting on the owner');
    expect(a1h(issues, ha)).toMatchObject({ id: 'A1H', level: 'info', line: 'Alerts: 2 alerts wait on the owner: HA #144, HA #150' });
    expect(a1h([issue(6624, 200 * H)], ha).line).toBe('Alerts: 1 alert waits on the owner: HA #150');
  });
  it('still turns red for an unreferenced old alert and matches whole numbers only', () => {
    const issues = [issue(6624, 200 * H), issue(662, 200 * H)];
    expect(level(a1(issues, NOW, ha))).toBe('red');
    expect(a1(issues, NOW, ha).line).toContain('#662');
    expect(a1(issues, NOW, ha).line).not.toContain('#6624');
    expect(a1h([issue(66, 1 * H)], ha).line).toBe('Alerts: no open alert waits on the owner');
  });
  it('ignores the health alert itself, whatever its age', () => {
    const own = issue(7000, 400 * H, 'Pipeline health is red');
    expect(level(a1([own], NOW, ha))).toBe('green');
    expect(a1([own], NOW, ha).line).toBe('Alerts: no open watchdog alerts');
    expect(a1h([own], ha).line).toBe('Alerts: no open alert waits on the owner');
  });
  it('behaves as before when HUMAN-ACTIONS.md could not be read', () => {
    const issues = [issue(6624, 200 * H)];
    for (const unreadable of [null, undefined]) {
      expect(level(a1(issues, NOW, unreadable))).toBe('red');
      expect(a1h(issues, unreadable).line).toBe('Alerts: HUMAN-ACTIONS.md could not be read, so every open alert is counted');
      expect(a1h(issues, unreadable).level).toBe('info');
    }
  });
});
