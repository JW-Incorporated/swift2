// A small checkout on disk for the sponsor tests: two dated snapshots, one TikTok reel record, one
// posted item, and files the reader must leave alone (groups/, a file with another name, bad JSON).
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

export function checkout(instagram: number) {
  const root = mkdtempSync(path.join(tmpdir(), 'sponsor-'));
  for (const d of ['social/metrics/posts/2026-12', 'social/metrics/groups', 'social/posted', 'social/state']) mkdirSync(path.join(root, d), { recursive: true });
  const put = (rel: string, value: unknown) => writeFileSync(path.join(root, rel), typeof value === 'string' ? value : JSON.stringify(value));
  put('social/metrics/2026-12-01.json', { date: '2026-12-01', followers: { x: 1, instagram: Math.max(0, instagram - 10), facebook: 11 } });
  put('social/metrics/2026-12-24.json', { date: '2026-12-24', followers: { x: 1, instagram, facebook: 11 } });
  put('social/metrics/groups/2026-12-21.json', { date: '2026-12-21', followers: { instagram: 999999 }, offered: 9 });
  put('social/metrics/notes.json', { date: '2026-12-25', followers: { instagram: 999999 } });
  put('social/metrics/posts/2026-12/1.json', { postId: '1', platform: 'tiktok', postedAt: '2026-12-23T22:00:00Z', views: 133 });
  put('social/metrics/posts/2026-12/bad.json', '{not json');
  put('social/posted/a.json', { platform: 'instagram', postedAt: '2026-12-23T22:00:00Z' });
  return root;
}
