import { describe, expect, it } from 'vitest';
import { clusterBatch, CrossOutletSimilarityProvider, explain, type NewStoryDiagnostic } from '@swift2/shared/news';
import { formatClusterSummary, formatNewStoryLine, hostOf } from './cluster-log';

const provider = new CrossOutletSimilarityProvider();
const SUBJECT = ['taylor swift'];
const key = (title: string, publishedAt: string): string => provider.computeKey({ title, publishedAt }, SUBJECT);

describe('formatNewStoryLine', () => {
  it('names the item, the closest candidate and every signal', () => {
    const near = 'Tour dates announced for Eras finale';
    const seen: NewStoryDiagnostic[] = [];
    clusterBatch(
      [{ id: 'n', title: 'Eras finale tour surprise guests revealed', url: 'https://www.nme.com/n', publishedAt: '2026-12-02T07:00:00Z' }],
      [{ id: 'story-9', similarityKeys: [key(near, '2026-12-02T06:00:00Z')], labels: [{ title: near, host: 'billboard.com' }] }],
      provider,
      { threshold: 1, subjectTerms: SUBJECT, diagnostics: { explain, onNewStory: (d) => seen.push(d) } },
    );
    const line = formatNewStoryLine(seen[0]!);
    expect(line).toBe(
      'news-worker: cluster: new_story host=nme.com title="Eras finale tour surprise guests revealed"' +
        ' closest_host=billboard.com closest_title="Tour dates announced for Eras finale" story=story-9' +
        ' cosine=0.55 shared_entities=[] hours_apart=1.0 same_date=true same_url=false candidates=1',
    );
    expect(line.length).toBeLessThan(400);
  });

  it('says so when there were no candidates', () => {
    const line = formatNewStoryLine({ item: { id: 'a', title: 'Solo', url: 'https://a.com/x' }, host: 'a.com', candidateCount: 0 });
    expect(line).toBe('news-worker: cluster: new_story host=a.com title="Solo" closest=none candidates=0');
  });

  it('truncates long titles and long entity lists to stay under 400 characters', () => {
    const long = 'Word '.repeat(60);
    const line = formatNewStoryLine({
      item: { id: 'a', title: long },
      host: 'a.com',
      candidateCount: 3,
      closest: {
        title: long,
        host: 'b.com',
        newStoryIndex: 2,
        explanation: {
          sameUrl: false,
          cosine: 0.5,
          hoursApart: null,
          sameDate: false,
          sharedEntities: ['aa bb', 'cc dd', 'ee ff', 'gg hh', 'ii jj', 'kk ll', 'mm nn'],
          fires: { url: false, cosine: false, entity: false },
        },
      },
    });
    expect(line.length).toBeLessThan(400);
    expect(line).toContain('batch_story=2');
    expect(line).toContain('shared_entities=[aa bb,cc dd,ee ff+4]');
    expect(line).toContain('hours_apart=unknown');
  });
});

describe('formatClusterSummary', () => {
  it('splits items into attached, batch-mate and new-story', () => {
    const line = formatClusterSummary([
      { existingStoryId: 's1' },
      { newStoryIndex: 0 },
      { newStoryIndex: 0 },
      { newStoryIndex: 1 },
    ]);
    expect(line).toBe('news-worker: cluster: summary items=4 attached_existing=1 joined_batch_mate=1 new_story=2');
  });
});

describe('hostOf', () => {
  it('strips www and tolerates bad input', () => {
    expect(hostOf('https://www.vulture.com/a')).toBe('vulture.com');
    expect(hostOf('nonsense')).toBe('');
    expect(hostOf(null)).toBe('');
  });
});
