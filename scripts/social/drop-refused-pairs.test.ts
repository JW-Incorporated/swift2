// drop-refused-pairs: one refused pair is dropped from a draft PR so the pairs that cleared can
// still post (2026-12-21, #7897). Never edits a kept file, never fires on an all-refused or
// all-cleared draft.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { clearsJudge, orphanedMedia, planDrop, summaryText } from './drop-refused-pairs.mjs';
import { JUDGE_MODEL, bodyHash } from './lib/judge-rubric.mjs';
import { MACHINERY_SUBJECT_RE } from './judge-target.mjs';
import { judgedContent } from './lib/reel-item.mjs';
import { PEER_REVIEW_VERSION } from './lib/peer-review.mjs';

const SCORES = { onVoice: 5, specific: 5, formula: 5, notEmbarrassed: 5 };
const REVIEW = { v: PEER_REVIEW_VERSION, duplicateHit: null, sameAsPast: false, engaging: 5, voice: 5, speaksAsTaylor: false, notes: {} };
const item = (campaign: string | undefined, platform: string, over: { review?: object; scores?: object; media?: string[] } = {}) => {
  const body = `${campaign ?? 'solo'} ${platform}`;
  return {
    platform,
    campaign,
    body,
    media: over.media,
    critique: { judge: { model: JUDGE_MODEL, scores: over.scores ?? SCORES, at: '2026-12-20T12:00:00Z', bodyHash: bodyHash(body), review: over.review ?? REVIEW } },
  };
};
const oscar = [
  { file: 'oscar-ig.json', item: item('oscar', 'instagram') },
  { file: 'oscar-x.json', item: item('oscar', 'x') },
];
const failingStory = [
  { file: 'story-ig.json', item: item('story', 'instagram') },
  { file: 'story-x.json', item: item('story', 'x', { review: { ...REVIEW, engaging: 2 } }) },
];

describe('planDrop', () => {
  it('drops the whole refused pair (both halves) and keeps the cleared one', () => {
    const plan = planDrop([...oscar, ...failingStory]);
    expect(plan.drop.sort()).toEqual(['story-ig.json', 'story-x.json']);
    expect(plan.keep.sort()).toEqual(['oscar-ig.json', 'oscar-x.json']);
    expect(plan.refusedGroups).toEqual(['campaign:story']);
  });
  it('a judge score below the bar refuses a pair too', () => {
    const plan = planDrop([...oscar, { file: 'a.json', item: item('a', 'x', { scores: { ...SCORES, specific: 3 } }) }]);
    expect(plan.drop).toEqual(['a.json']);
  });
  it('a missing peer review refuses (never a pass)', () => {
    const noReview = { file: 'n.json', item: { ...item('n', 'x'), critique: { judge: { ...item('n', 'x').critique.judge, review: undefined } } } };
    expect(clearsJudge(noReview.item)).toBe(false);
    expect(planDrop([...oscar, noReview]).drop).toEqual(['n.json']);
  });
  it('does nothing when every pair is refused (the rescue handles that)', () => {
    expect(planDrop(failingStory).drop).toEqual([]);
  });
  it('does nothing when every pair cleared', () => {
    expect(planDrop(oscar).drop).toEqual([]);
  });
  it('a file with no campaign is its own group', () => {
    const lone = { file: 'lone.json', item: item(undefined, 'x', { review: { ...REVIEW, voice: 1 } }) };
    expect(planDrop([...oscar, lone]).drop).toEqual(['lone.json']);
  });
  it('a cleared lone half (no campaign, or no sibling) is dropped too: approval would refuse it and strand the rest', () => {
    const noCampaign = { file: 'nc.json', item: item(undefined, 'x') };
    const orphan = { file: 'orphan-x.json', item: item('orphan', 'x') };
    expect(planDrop([...oscar, ...failingStory, noCampaign, orphan]).drop.sort()).toEqual(['nc.json', 'orphan-x.json', 'story-ig.json', 'story-x.json']);
  });
  it('pairs on the trimmed campaign, as check-drafts does', () => {
    const halves = [{ file: 'p-ig.json', item: item('pad', 'instagram') }, { file: 'p-x.json', item: { ...item('pad', 'x'), campaign: 'pad ' } }];
    expect(planDrop([...oscar, ...halves, ...failingStory]).keep.sort()).toEqual(['oscar-ig.json', 'oscar-x.json', 'p-ig.json', 'p-x.json']);
  });
  it('a reel needs no pair partner', () => {
    const base = { ...item('r', 'instagram'), mediaKind: 'reel' };
    const reel = { file: 'reel.json', item: { ...base, critique: { judge: { ...base.critique.judge, bodyHash: bodyHash(judgedContent(base)) } } } };
    expect(planDrop([...oscar, ...failingStory, reel]).keep).toContain('reel.json');
  });
});

describe('orphanedMedia', () => {
  const m = (name: string) => `/social/${name}.png`;
  it('removes a refused item\'s picture and card sidecar, never a kept item\'s or one main holds', () => {
    const drop = [item('s', 'x', { media: [m('s'), m('shared'), m('onmain')] })];
    const keep = [item('o', 'x', { media: [m('shared')] })];
    const got = orphanedMedia(drop, keep, (p: string) => p.includes('onmain'));
    expect(got.sort()).toEqual(['apps/web/public/social/s.json', 'apps/web/public/social/s.png']);
  });
});

describe('summaryText', () => {
  it('lists removed and kept files, nothing when there is no plan', () => {
    expect(summaryText(planDrop(oscar))).toBe('');
    const text = summaryText(planDrop([...oscar, ...failingStory]));
    expect(text).toContain('removed `story-x.json`');
    expect(text).toContain('kept `oscar-ig.json`');
  });
});

describe('the CLI', () => {
  const roots: string[] = [];
  afterEach(() => roots.splice(0).forEach((r) => rmSync(r, { recursive: true, force: true })));
  const setup = () => {
    const root = mkdtempSync(join(tmpdir(), 'drop-pairs-'));
    roots.push(root);
    mkdirSync(join(root, 'social', 'queue'), { recursive: true });
    mkdirSync(join(root, 'apps', 'web', 'public', 'social'), { recursive: true });
    const paths = [...oscar, ...failingStory].map(({ file, item: it }) => {
      const media = file.startsWith('story') ? ['/social/only-story.png'] : undefined;
      const p = join(root, 'social', 'queue', file);
      writeFileSync(p, JSON.stringify({ ...it, media }, null, 2));
      return p;
    });
    writeFileSync(join(root, 'apps', 'web', 'public', 'social', 'only-story.png'), 'x');
    return { root, paths };
  };
  const run = (paths: string[], root: string) => {
    const out = join(root, 'gh-output');
    writeFileSync(out, '');
    const res = spawnSync('node', ['scripts/social/drop-refused-pairs.mjs', '--summary', join(root, 'sum.md'), '--main-ref', 'HEAD', ...paths], { encoding: 'utf8', env: { ...process.env, GITHUB_OUTPUT: out } });
    return { res, out: readFileSync(out, 'utf8') };
  };
  it('deletes only the refused pair and its own picture, leaves the kept files byte-identical', () => {
    const { root, paths } = setup();
    const before = readFileSync(paths[0], 'utf8');
    const { res, out } = run(paths, root);
    expect(res.status).toBe(0);
    expect(out).toContain('dropped=true');
    expect(existsSync(paths[2])).toBe(false);
    expect(existsSync(paths[3])).toBe(false);
    expect(existsSync(join(root, 'apps', 'web', 'public', 'social', 'only-story.png'))).toBe(false);
    expect(readFileSync(paths[0], 'utf8')).toBe(before);
    expect(existsSync(paths[1])).toBe(true);
  });
  it('touches nothing when only the cleared pair is given', () => {
    const { root, paths } = setup();
    const { res, out } = run(paths.slice(0, 2), root);
    expect(res.status).toBe(0);
    expect(out).toContain('dropped=false');
    expect(existsSync(paths[0])).toBe(true);
  });
});

describe('the workflow wiring', () => {
  const yml = readFileSync('.github/workflows/social-draft-judge.yml', 'utf8').replace(/\r\n/g, '\n');
  it('drops only after the verdict refused, commits as the judge does, then dispatches approval', () => {
    expect(yml).toMatch(/id: drop\n\s+if: steps\.verdict\.outputs\.refused == 'true'/);
    expect(yml).toContain('node scripts/social/drop-refused-pairs.mjs');
    expect(yml).toMatch(/if: steps\.dropcommit\.outputs\.pushed == 'true'\n\s+env:\n\s+GH_TOKEN: \$\{\{ secrets\.SOCIAL_POSTER_PAT \}\}\n\s+run: gh workflow run social-tree-approve\.yml/);
  });
  it('the drop commit subject keeps the judge machinery skip rule matching', () => {
    expect(yml).toContain('git commit -m "social: independent judge scores (refused pairs dropped, PR #$PR)"');
    expect(MACHINERY_SUBJECT_RE.test('social: independent judge scores (refused pairs dropped, PR #7897)')).toBe(true);
  });
  it('the same-day rescue is skipped when pairs were dropped (the draft branch stays open for approval)', () => {
    expect(yml).toContain("needs.judge.outputs.refused == 'true' && needs.judge.outputs.dropped != 'true'");
  });
});
