import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { MOST_RUNS, draftBranches, draftItem, madeByRuns, readItems } from './piece-memory.mjs';

const gone = () => { throw Object.assign(new Error('Command failed'), { stderr: 'gh: Not Found (HTTP 404)' }); };
const down = () => { throw Object.assign(new Error('Command failed'), { stderr: 'gh: Bad Gateway (HTTP 502)' }); };

describe('what was made before', () => {
  it('reads every draft PR, closed ones too, and stops when it cannot see them all', () => {
    const pr = { number: 7, headRefName: 'tree/draft/reel-x', state: 'CLOSED', createdAt: '2026-12-13T09:00:00Z' };
    let asked: string[] = [];
    expect(draftBranches((args: string[]) => { asked = args; return JSON.stringify([pr]); })).toEqual([{ number: 7, ref: 'tree/draft/reel-x', state: 'CLOSED', date: '2026-12-13' }]);
    expect(asked.join(' ')).toContain('--state all --label social-draft');
    const many = Array.from({ length: 2300 }, (_, i) => ({ ...pr, number: 2300 - i, createdAt: new Date(Date.parse('2027-12-13T09:00:00Z') - i * 3_600_000).toISOString() }));
    const search = (args: string[]) => many.filter(({ createdAt }) => createdAt <= (/created:<=(\S+)/.exec(args.join(' '))?.[1] ?? '9')).slice(0, 1000);
    expect(new Set(draftBranches((args: string[]) => JSON.stringify(search(args))).map(({ number }) => number)).size).toBe(2300);
    expect(() => draftBranches(() => JSON.stringify(many.slice(0, 1000)))).toThrow(/twice/);
    expect(() => draftBranches(() => '{"message":"Bad credentials"}')).toThrow(/no list/);
    expect(() => draftBranches(down)).toThrow();
  });

  it('reads the item of a draft from its head, knows one that was taken out, and stops at any other trouble', () => {
    let asked = '';
    const content = Buffer.from('{"reelId":"x"}').toString('base64');
    expect(draftItem({ number: 7, id: 'x', repo: 'o/r', gh: (args: string[]) => { asked = args[1]; return JSON.stringify({ content }); } })).toEqual({ reelId: 'x' });
    expect(asked).toBe('repos/o/r/contents/social/queue/x.json?ref=refs/pull/7/head');
    expect(draftItem({ number: 7, id: 'x', repo: 'o/r', gh: gone })).toBeNull();
    expect(() => draftItem({ number: 7, id: 'x', repo: 'o/r', gh: down })).toThrow();
  });

  it('finds what the last runs made, and not what one that still runs is making', () => {
    const gh = (args: string[]) => (args[1].includes('/runs/') ? JSON.stringify({ artifacts: [{ name: 'reels-1' }, { name: 'reel-made-x' }] }) : JSON.stringify({ total_count: 2, workflow_runs: [{ id: 2, status: 'in_progress', created_at: '2026-12-13T09:00:00Z', head_branch: 'main', head_repository: { full_name: 'o/r' } }, { id: 1, status: 'completed', conclusion: 'success', created_at: '2026-12-13T08:52:00Z', head_branch: 'main', head_repository: { full_name: 'O/r' } }] }));
    expect(madeByRuns({ workflow: 'w.yml', prefix: 'reel-made-', repo: 'o/r', gh })).toEqual([{ name: 'reel-made-x', date: '2026-12-13' }]);
    expect(() => madeByRuns({ workflow: 'w.yml', prefix: 'x', repo: 'o/r', gh: () => '{"total_count":300,"workflow_runs":[]}' })).toThrow(/no full list/);
    expect(() => madeByRuns({ workflow: 'w.yml', prefix: 'x', repo: 'o/r', gh: () => '{"message":"Bad credentials"}' })).toThrow(/no list/);
    expect(() => madeByRuns({ workflow: 'w.yml', prefix: 'x', repo: 'o/r', gh: gone })).toThrow();
  });

  describe('when a workflow ran more than a hundred times', () => {
    const run = (id: number, more: object = {}) => ({ id, status: 'completed', conclusion: 'success', created_at: '2026-12-13T08:52:00Z', head_branch: 'main', head_repository: { full_name: 'o/r' }, ...more });
    /** GitHub with these runs, newest first. `between` happens after the first page was read. */
    const github = (runs: ReturnType<typeof run>[], between = () => {}) => {
      const asked: string[] = [];
      const gh = (args: string[]) => {
        asked.push(args[1]);
        const id = /\/runs\/(\d+)\//.exec(args[1])?.[1];
        if (id) return JSON.stringify({ artifacts: [{ name: `reel-made-${id}` }] });
        const page = Number(/[?&]page=(\d+)/.exec(args[1])?.[1] ?? 1);
        const answer = JSON.stringify({ total_count: runs.length, workflow_runs: runs.slice((page - 1) * 100, page * 100) });
        if (page === 1) between();
        return answer;
      };
      return { gh, asked };
    };
    const many = (n: number) => Array.from({ length: n }, (_, i) => run(n - i));
    const made = (gh: (args: string[]) => string) => madeByRuns({ workflow: 'w.yml', prefix: 'reel-made-', repo: 'o/r', gh }).map(({ name }) => name);

    it('reads every page, and asks only for runs of main', () => {
      for (const n of [100, 101, 250, MOST_RUNS]) {
        const { gh, asked } = github(many(n));
        expect(new Set(made(gh)).size).toBe(n);
        const lists = asked.filter((url) => url.includes('/workflows/'));
        expect(lists).toHaveLength(Math.ceil(n / 100));
        for (const url of lists) expect(url).toContain('branch=main');
      }
    });
    it('believes no run of a branch on a later page either, and does not ask a skipped one', () => {
      const runs = many(130);
      runs[110] = run(20, { head_branch: 'fix/x' });
      runs[111] = run(19, { conclusion: 'skipped' });
      const { gh, asked } = github(runs);
      const names = made(gh);
      expect(names).toHaveLength(128);
      for (const id of [20, 19]) { expect(names).not.toContain(`reel-made-${id}`); expect(asked.join(' ')).not.toContain(`/runs/${id}/`); }
    });
    it('counts nothing twice and stays calm when a run starts between two pages', () => {
      const runs = many(150);
      const names = made(github(runs, () => runs.unshift(run(151, { status: 'in_progress' }))).gh);
      expect(names).toHaveLength(150);
      expect(new Set(names).size).toBe(150);
    });
    it('gives up after six pages when GitHub repeats itself', () => {
      let asked = 0;
      const same = JSON.stringify({ total_count: 300, workflow_runs: many(100) });
      expect(() => made(() => { asked += 1; if (asked > 20) throw new Error('never ends'); return same; })).toThrow(/again and again/);
      expect(asked).toBe(6);
    });
    it('stops with the reason above the limit, and when a page is missing', () => {
      const { gh, asked } = github(many(MOST_RUNS + 1));
      expect(() => made(gh)).toThrow(/ran 501 times on main in 14 days/);
      expect(asked).toHaveLength(1);
      const runs = many(150);
      expect(() => made(github(runs, () => runs.splice(120)).gh)).toThrow(/no full list/);
    });
  });

  it('believes only a run of main in this repo, and none that does not say', () => {
    const made = (where: object) => madeByRuns({ workflow: 'w.yml', prefix: 'reel-made-', repo: 'o/r', gh: (args: string[]) => JSON.stringify(args[1].includes('/runs/') ? { artifacts: [{ name: 'reel-made-x' }] } : { total_count: 1, workflow_runs: [{ id: 1, status: 'completed', created_at: '2026-12-13T08:52:00Z', ...where }] }) });
    const here = { full_name: 'o/r' };
    expect(made({ head_branch: 'main', head_repository: here })).toHaveLength(1);
    for (const where of [{ head_branch: 'fix/x', head_repository: here }, { head_branch: 'main', head_repository: { full_name: 'stranger/r' } }, { head_branch: 'main' }, { head_branch: 'main', head_repository: null }, { head_repository: here }, {}]) expect(made(where), JSON.stringify(where)).toEqual([]);
  });

  it('stops at a broken record', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'pieces-'));
    expect(readItems(root)).toEqual({ queue: [], posted: [], failed: [] });
    mkdirSync(path.join(root, 'social', 'posted'), { recursive: true });
    writeFileSync(path.join(root, 'social', 'posted', 'a.json'), '{"mediaKind":');
    expect(() => readItems(root)).toThrow();
  });
});
