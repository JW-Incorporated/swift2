import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { draftBranches, draftItem, madeByRuns, readItems } from './piece-memory.mjs';

const gone = () => { throw Object.assign(new Error('Command failed'), { stderr: 'gh: Not Found (HTTP 404)' }); };
const down = () => { throw Object.assign(new Error('Command failed'), { stderr: 'gh: Bad Gateway (HTTP 502)' }); };

describe('what was made before', () => {
  it('reads every draft PR, closed ones too, and stops when it cannot see them all', () => {
    const pr = { number: 7, headRefName: 'tree/draft/reel-x', state: 'CLOSED', createdAt: '2026-12-13T09:00:00Z' };
    let asked: string[] = [];
    expect(draftBranches((args: string[]) => { asked = args; return JSON.stringify([pr]); })).toEqual([{ number: 7, ref: 'tree/draft/reel-x', state: 'CLOSED', date: '2026-12-13' }]);
    expect(asked.join(' ')).toContain('--state all --label social-draft');
    expect(() => draftBranches(() => JSON.stringify(Array(1000).fill(pr)))).toThrow(/too many/);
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

  it('finds what the last runs made, also of a run that failed afterwards', () => {
    const gh = (args: string[]) => (args[1].includes('/runs/') ? JSON.stringify({ artifacts: [{ name: 'reels-1' }, { name: 'reel-made-x' }] }) : JSON.stringify({ total_count: 2, workflow_runs: [{ id: 2, status: 'in_progress', created_at: '2026-12-13T09:00:00Z' }, { id: 1, status: 'completed', conclusion: 'failure', created_at: '2026-12-13T08:52:00Z' }] }));
    expect(madeByRuns({ workflow: 'w.yml', prefix: 'reel-made-', repo: 'o/r', gh })).toEqual([{ name: 'reel-made-x', date: '2026-12-13' }]);
    expect(() => madeByRuns({ workflow: 'w.yml', prefix: 'x', repo: 'o/r', gh: () => '{"total_count":300,"workflow_runs":[]}' })).toThrow(/no full list/);
    expect(() => madeByRuns({ workflow: 'w.yml', prefix: 'x', repo: 'o/r', gh: gone })).toThrow();
  });

  it('stops at a broken record', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'pieces-'));
    expect(readItems(root)).toEqual({ queue: [], posted: [], failed: [] });
    mkdirSync(path.join(root, 'social', 'posted'), { recursive: true });
    writeFileSync(path.join(root, 'social', 'posted', 'a.json'), '{"mediaKind":');
    expect(() => readItems(root)).toThrow();
  });
});
