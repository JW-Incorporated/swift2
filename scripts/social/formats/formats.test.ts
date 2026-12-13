// The planner of stories and carousels against the real archive, with a fake renderer. GitHub is a fake too.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import { ROOT } from '../../lib/generated-content.mjs';
import { buildCarousel } from '../carousel/build.mjs';
import { checkCarouselDraft } from '../check-drafts.mjs';
import { reelItem } from '../lib/reel-test-item.ts';
import { loadStrategyParams } from '../lib/strategy-params.mjs';
import { isTreeDraftRef } from '../lib/tree-draft-ref.mjs';
import { addDays, weekOf } from '../planner/plan.mjs';
import { VARIANTS, captionOf } from './captions.mjs';
import { carouselBriefs, dayStories, FACTS, loadPool, pairsFor, storiesOf, storyBriefs } from './choose.mjs';
import { branchOf, draftBranches, historyOf } from './history.mjs';
import { makeDue, placesDue } from './make.mjs';
import { putPiece, reelsToOpen } from './place.mjs';
import { THEMES } from './themes.mjs';
import { WEEK } from './week.mjs';

const plan = vi.hoisted(() => ({ accepted: true }));
vi.mock('../lib/reel-policy.mjs', async (original) => {
  const real = await original<object>();
  return { ...real, get REEL_PLAN_ACCEPTED() { return plan.accepted; } };
});
beforeEach(() => { plan.accepted = true; });

type Piece = { kind: string; id: string; date: string; counts: boolean; stories: string[]; pair?: string[]; theme?: string };
type Brief = { kind: string; story?: string; eras?: string[]; pieceId: string; facts: { story: string }[]; captions: string[] };
const real = loadStrategyParams(ROOT);
const params = { ...real, media: { ...real.media, allowedKinds: ['photo', 'reel', 'carousel', 'story'] } };
const pool = { ...(await loadPool()), posts: [] };
const ctx = (pieces: Piece[] = []) => ({ ...pool, params, history: { pieces } }) as never;
const piece = (over: Partial<Piece>): Piece => ({ kind: 'story', id: 'x', date: '2026-12-14', counts: true, stories: [], ...over });
let drawn = 0;
const render = async (slides: object[]) => slides.map(() => Buffer.from(`picture ${(drawn += 1)}`));
const items = { queue: [], posted: [], failed: [] };
const MONDAY = '2026-12-14';
const folder = () => mkdtempSync(join(tmpdir(), 'formats-'));
const make = (over: object = {}) => {
  const [root, out] = [folder(), folder()];
  const history = { pieces: [] as Piece[] };
  return makeDue({ root, out, today: '2026-12-15', now: Date.parse('2026-12-15T09:00:00Z'), params, items, pool, history, render, log: () => {}, ...over } as never).then((r) => ({ ...r, root, out, history }));
};

describe('the history', () => {
  it('remembers refused drafts by the name of their branch, and does not count them for the week', () => {
    const { pieces } = historyOf({ items, branches: [
      { ref: 'tree/draft/story-2026-12-14-speak-now-vs-1989', state: 'CLOSED', date: MONDAY },
      { ref: 'tree/draft/carousel-opening-nights-2026-12-17', state: 'OPEN', date: MONDAY },
      { ref: 'tree/draft/2026-12-14', state: 'OPEN', date: MONDAY },
    ] }) as { pieces: Piece[] };
    expect(pieces).toEqual([
      expect.objectContaining({ kind: 'story', date: MONDAY, pair: ['speak-now', '1989'], counts: false }),
      expect.objectContaining({ kind: 'carousel', date: '2026-12-17', theme: 'opening-nights', counts: true }),
    ]);
  });
  it('counts a piece with records on two platforms and a branch once', async () => {
    const { made } = await make();
    const item = made[0] as unknown as { pieceId: string };
    const { pieces } = historyOf({ items: { queue: [{ data: item }], posted: [{ data: item }], failed: [] } as never, branches: [{ ref: branchOf(item), state: 'MERGED', date: MONDAY }] });
    expect(pieces).toHaveLength(1);
  });
  it('stops when GitHub does not answer, or does not show everything', () => {
    expect(() => draftBranches(() => { throw new Error('HTTP 502'); })).toThrow('502');
    expect(() => draftBranches(() => JSON.stringify(Array(1000).fill({ headRefName: 'x', state: 'OPEN', createdAt: '2026-12-14T00:00:00Z' })))).toThrow('too many');
  });
});

describe('stories', () => {
  const dated = Array.from({ length: 120 }, (_, i) => addDays(MONDAY, i)).find((d) => dayStories(d, ctx()).length > 0)!;
  it('a day with a story worth telling gets its best one', () => {
    const briefs = storyBriefs(dated, ctx()) as unknown as Brief[];
    expect(briefs[0]).toMatchObject({ kind: 'day', story: dayStories(dated, ctx())[0].id });
  });
  it('does not tell a story again within 60 days, wherever it was', () => {
    const [best] = dayStories(dated, ctx());
    const told = [piece({ kind: 'made', date: addDays(dated, -59), counts: false, stories: [best.id] })];
    expect(dayStories(dated, ctx(told)).map((s) => s.id)).not.toContain(best.id);
    expect(dayStories(dated, ctx([{ ...told[0], date: addDays(dated, -60) }])).map((s) => s.id)).toContain(best.id);
  });
  it('a pair rests 30 days in either order, and no era comes twice running', () => {
    const [pair] = pairsFor(MONDAY, ctx());
    const before = (days: number, eras: string[]) => pairsFor(MONDAY, ctx([piece({ date: addDays(MONDAY, -days), pair: eras }), piece({ date: addDays(MONDAY, -1), pair: ['x', 'y'] })])).map((p) => [...p].sort().join());
    expect(before(29, [...pair].reverse())).not.toContain([...pair].sort().join());
    expect(before(30, pair)).toContain([...pair].sort().join());
    expect(pairsFor(MONDAY, ctx([piece({ date: addDays(MONDAY, -1), pair })])).flat()).not.toContain(pair[0]);
  });
  it('a season holds at most one a day and five a week, and no anniversary is lost to a question', () => {
    const pieces: Piece[] = [];
    for (let i = 0; i < 70; i += 1) {
      const date = addDays(MONDAY, i);
      const [brief] = storyBriefs(date, ctx(pieces)) as unknown as Brief[];
      if (brief) pieces.push(piece({ id: `story-${date}`, date, stories: brief.story ? [brief.story] : [], ...(brief.eras ? { pair: brief.eras } : {}) }));
    }
    const weeks = new Map<string, Piece[]>();
    for (const p of pieces) weeks.set(weekOf(p.date), [...(weeks.get(weekOf(p.date)) ?? []), p]);
    expect([...weeks.values()].map((w) => w.length)).toEqual(Array(10).fill(WEEK.story));
    for (const [monday, week] of weeks) {
      const good = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).filter((d) => dayStories(d, ctx(pieces.filter((p) => p.date < d))).length);
      expect(week.filter((p) => p.stories.length)).toHaveLength(Math.min(good.length, WEEK.story));
    }
  });
  it('a day that has or had a draft gets no second one', () => {
    expect(storyBriefs(dated, ctx([piece({ date: dated, counts: false })]))).toEqual([]);
  });
});

describe('carousels', () => {
  it('at least ten themes are full today, each story once, told in order, and a poor theme is named', () => {
    const { briefs, skipped } = carouselBriefs('2026-12-17', ctx()) as unknown as { briefs: Brief[]; skipped: { theme: string; why: string }[] };
    expect(briefs.length).toBeGreaterThanOrEqual(10);
    expect(briefs.length + skipped.length).toBe(THEMES.length);
    for (const s of skipped) expect(s.why).toMatch(/^only \d good stories/);
    for (const { facts } of briefs) expect(new Set(facts.map((f) => f.story)).size).toBe(facts.length);
    for (const { facts } of briefs) expect(facts.length).toBeGreaterThanOrEqual(FACTS.min);
  });
  it('a theme rests ten weeks, also one that was refused; a story 60 days', () => {
    const ids = (pieces: Piece[]) => (carouselBriefs('2026-12-17', ctx(pieces)).briefs as unknown as Brief[]).map((b) => b.pieceId);
    const theme = 'opening-nights';
    const old = (days: number) => [piece({ kind: 'carousel', theme, counts: false, date: addDays('2026-12-17', -days) })];
    expect(ids([])).toContain(`carousel-${theme}-2026-12-17`);
    expect(ids(old(69))).not.toContain(`carousel-${theme}-2026-12-17`);
    expect(ids(old(70)).at(-1)).toBe(`carousel-${theme}-2026-12-17`); // used last, so its turn comes last
    const [first] = storiesOf(THEMES[0], '2026-12-17', ctx());
    expect(storiesOf(THEMES[0], '2026-12-17', ctx([piece({ stories: [first.id] })])).map((s) => s.id)).not.toContain(first.id);
  });
  it('every theme with every caption passes the real draft check', async () => {
    const root = folder();
    const { briefs } = carouselBriefs('2026-12-17', ctx()) as unknown as { briefs: Brief[] };
    for (const brief of briefs) {
      const theme = THEMES.find((t) => brief.pieceId.startsWith(`carousel-${t.id}-`))!;
      for (let n = 0; n < (brief === briefs[0] ? VARIANTS : 60); n += 7) {
        const { item, pictures } = await buildCarousel({ ...brief, body: captionOf(theme, n) } as never, { archive: pool.archive, render } as never);
        for (const [i, media] of (item.media as string[]).entries()) {
          mkdirSync(join(root, 'apps/web/public', media, '..'), { recursive: true });
          writeFileSync(join(root, 'apps/web/public', media), pictures[i]);
        }
        const findings = await checkCarouselDraft({ file: `social/queue/${item.pieceId}.json`, data: { ...item, madeBy: 'planner' } }, { allQueue: [], allFailed: [], params, root, archive: pool.archive } as never);
        expect(findings, `${theme.id} ${n}`).toEqual([]);
      }
    }
  });
});

describe('a run', () => {
  it('on a Tuesday makes two stories and the carousel, each with its files, signed as the planner\'s and without scores', async () => {
    const { made, dropped, out } = await make();
    expect(dropped).toEqual([]);
    expect(made.map((i: { pieceId: string }) => i.pieceId)).toEqual(['story-2026-12-16', 'story-2026-12-17', expect.stringMatching(/^carousel-.+-2026-12-17$/)]);
    for (const item of made as unknown as { pieceId: string; media: string[] }[]) {
      expect(item).toMatchObject({ madeBy: 'planner' });
      for (const field of ['critique', 'approval', 'claims']) expect(item).not.toHaveProperty(field);
      expect(readdirSync(join(out, item.pieceId)).sort()).toEqual(['item.json', ...item.media.map((m) => m.split('/').at(-1)!)].sort());
      expect(isTreeDraftRef(branchOf(item))).toBe(true);
    }
  });
  it('a second run right after it finds nothing to do', async () => {
    const { history } = await make();
    const due = placesDue({ today: '2026-12-15', now: Date.parse('2026-12-15T09:30:00Z'), params, pool, history, log: () => {} } as never);
    expect(due.filter((p: { briefs: () => unknown[] }) => p.briefs().length)).toEqual([]);
  });
  it('makes nothing while the owner has not accepted the plan, except in a rehearsal', async () => {
    plan.accepted = false;
    expect((await make()).made).toEqual([]);
    expect((await make({ rehearse: true, params: real })).made).toHaveLength(3);
  });
  it('a story that comes too late for its judge and the owner is not made', async () => {
    const { made } = await make({ now: Date.parse('2026-12-15T23:00:00Z') });
    expect(made.map((i: { pieceId: string }) => i.pieceId)).not.toContain('story-2026-12-16');
  });
  it('words that do not fit are drawn again without the notes; another fault takes the next piece', async () => {
    const tight = async (slides: { note?: string; kind: string }[]) => { if (slides.some((s) => s.kind === 'fact' && s.note)) throw new Error('slide 2: the words do not fit: x'); return render(slides); };
    const carousel = (await make({ render: tight })).made.at(-1) as unknown as { slides: { kind: string; note?: string }[] };
    expect(carousel.slides.filter((s) => s.kind === 'fact' && s.note)).toEqual([]);
    let calls = 0;
    const once = async (slides: object[]) => { if ((calls += 1) === 1) throw new Error('broken'); return render(slides); };
    const r = await make({ render: once });
    expect([r.made.length, r.dropped.length]).toEqual([3, 1]);
  });
  it('a missing browser ends the run instead of emptying the list', async () => {
    await expect(make({ render: async () => { throw new Error("browserType.launch: Executable doesn't exist"); } })).rejects.toThrow('launch');
  });
});

describe('opening a draft', () => {
  const put = (dir: string, id: string, over: object = {}) => {
    const root = folder();
    return putPiece({ dir, id, root, params, items, now: Date.parse('2026-12-15T10:00:00Z'), archive: pool.archive, ...over } as never).then((pr) => ({ pr, root }));
  };
  it('puts one item and its pictures into the checkout, on a branch the judge takes', async () => {
    const { out, made } = await make();
    for (const { pieceId, media } of made as unknown as { pieceId: string; media: string[] }[]) {
      const { pr, root } = await put(out, pieceId);
      expect(pr.paths.split(' ')).toEqual([`social/queue/${pieceId}.json`, ...media.map((m) => `apps/web/public${m}`)]);
      for (const file of pr.paths.split(' ')) expect(existsSync(join(root, file))).toBe(true);
      expect(isTreeDraftRef(pr.branch)).toBe(true);
      expect(`${pr.title}${pr.body}`).not.toContain('\n');
    }
  });
  it('refuses a piece with scores, an approval, a changed picture or a path of its own choice', async () => {
    const { out, made } = await make();
    const id = (made[0] as unknown as { pieceId: string }).pieceId;
    const file = join(out, id, 'item.json');
    const item = JSON.parse(readFileSync(file, 'utf8'));
    for (const [change, why] of [[{ critique: { scores: {} } }, 'scores'], [{ approval: {} }, 'approval'], [{ media: ['/social/library/../../../../.github/x.yml'] }, 'outside the library'], [{ body: 'other' }, 'must be the words']] as const) {
      writeFileSync(file, JSON.stringify({ ...item, ...change }));
      await expect(put(out, id)).rejects.toThrow(why);
    }
    writeFileSync(file, JSON.stringify(item));
    writeFileSync(join(out, id, `${id}.jpg`), 'another picture');
    await expect(put(out, id)).rejects.toThrow('not the picture');
    await expect(put(out, '../x')).rejects.toThrow('not the name of a piece');
  });

  const reels = (...ids: string[]) => {
    const dir = folder();
    for (const [i, id] of ids.entries()) {
      const video = Buffer.from(`video ${id}`);
      writeFileSync(join(dir, `${id}.mp4`), video);
      writeFileSync(join(dir, `${id}.jpg`), 'poster');
      const base = reelItem();
      writeFileSync(join(dir, `${id}.json`), JSON.stringify({ ...base, reelId: id, targets: ['instagram'], body: `${base.body} ${i}`, media: [`/social/library/reels/${id}.jpg`], scheduledAt: '2026-12-16T20:00:00Z', video: { ...base.video, sha256: createHash('sha256').update(video).digest('hex') } }));
    }
    return dir;
  };
  const list = (dir: string, pieces: Piece[] = [], over: object = {}) => reelsToOpen({ dir, history: { pieces }, params, now: Date.parse('2026-12-15T10:00:00Z'), log: () => {}, ...over } as never);
  it('opens at most four reels a week, none twice, and none without the yes to the plan', () => {
    const dir = reels('a', 'b', 'c', 'd', 'e');
    expect(list(dir)).toEqual(['a', 'b', 'c', 'd']);
    expect(list(dir, [piece({ kind: 'reel', id: 'a', date: '2026-12-01', counts: false })])).not.toContain('a');
    plan.accepted = false;
    expect(list(dir)).toEqual([]);
  });
  it('stores the video only after every check, and says who made it', async () => {
    const dir = reels('a');
    const store = vi.fn();
    const { pr, root } = await put(dir, 'a', { store });
    expect(store).toHaveBeenCalledTimes(1);
    expect(pr.branch).toBe('tree/draft/reel-a');
    expect(JSON.parse(readFileSync(join(root, 'social/queue/a.json'), 'utf8')).madeBy).toBe('planner');
    store.mockClear();
    writeFileSync(join(dir, 'a.mp4'), 'another video');
    await expect(put(dir, 'a', { store })).rejects.toThrow('not the video');
    plan.accepted = false;
    await expect(put(reels('b'), 'b', { store })).rejects.toThrow('may not become a draft yet');
    expect(store).not.toHaveBeenCalled();
  });
});

describe('social-format-planner.yml', () => {
  const text = readFileSync(join(ROOT, '.github/workflows/social-format-planner.yml'), 'utf8');
  const { jobs } = parse(text);
  const table = JSON.parse(readFileSync(join(ROOT, 'scripts/ops/clock-table.json'), 'utf8')) as { workflow: string; runName: string; inputs: object }[];
  it('is off without its switch, and a rehearsal opens nothing', () => {
    for (const job of [jobs.make, jobs.reels]) expect(job.if).toMatch(/^vars\.SOCIAL_FORMAT_PLANNER_ENABLED == 'true' && /);
    expect(jobs.open.if).toContain("inputs.mode != 'rehearse'");
    expect(jobs.open.needs).toEqual(['make', 'reels']);
  });
  it('the clock starts a real run, under the name that its gap check and the watchdog look for', () => {
    expect(table.find((e) => e.workflow === 'social-format-planner.yml')).toMatchObject({ runName: 'social-format-planner (make)', inputs: { mode: 'make' } });
    expect(text).toContain("|| inputs.mode || 'make' }})");
  });
  it('asks what is due before it installs a browser, and the browser job has no token that can push', () => {
    const steps = jobs.make.steps as { run?: string; if?: string }[];
    const at = (word: string) => steps.findIndex((s) => s.run?.includes(word));
    expect(at('--due')).toBeLessThan(at('playwright install'));
    expect(steps[at('playwright install')].if).toContain('due');
    expect(JSON.stringify([jobs.make, jobs.reels])).not.toContain('secrets.');
    expect(jobs.make.permissions).toEqual({ contents: 'read', 'pull-requests': 'read' });
  });
  it('opens drafts that are not armed, and never approves, posts or merges', () => {
    expect(jobs.open.steps.find((s: { uses?: string }) => s.uses?.includes('commit-and-pr')).with['auto-merge']).toBe('false');
    expect(text).not.toMatch(/post-queue|social-poster\.yml|tree-approve|pr merge|APPROVAL_KEY/);
  });
});
