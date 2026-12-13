import { expect, it, vi } from 'vitest';
import { dropCuratedVideos } from './curated-videos';
import { SourceSetupError } from './types';

vi.mock('node:fs', async (original) => ({
  ...(await original<typeof import('node:fs')>()),
  readdirSync: () => {
    throw new Error('ENOENT');
  },
}));

// The ingest stage treats anything else an item throws as that source's warning.
it('reports an unreadable seed as our own fault, so the run fails', () => {
  const video = { externalId: 'v', url: 'https://www.youtube.com/watch?v=AbCdEfGhIjK', title: 'Taylor Swift' };
  expect(() => dropCuratedVideos([video])).toThrow(SourceSetupError);
});
