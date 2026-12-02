import { describe, expect, it } from 'vitest';
import {
  clusterBatch,
  type ClusterableItem,
  type ClusterDiagnostics,
  type ExistingStory,
  type NewStoryDiagnostic,
} from './cluster';
import { CrossOutletSimilarityProvider, explain } from './cross-outlet-similarity';

const provider = new CrossOutletSimilarityProvider();
const SUBJECT = ['taylor swift'];
const OPTS = { threshold: 1, subjectTerms: SUBJECT };

const key = (title: string, publishedAt?: string, url?: string, snippet?: string): string =>
  provider.computeKey({ title, publishedAt, url, snippet }, SUBJECT);

describe('explain', () => {
  it('reports a same-date multi-word entity match with identical text', () => {
    const e = explain(
      key('Vera Wang designs a wedding dress for Taylor Swift', '2026-08-20T10:00:00Z'),
      key('Vera Wang designs a wedding dress for Taylor Swift', '2026-08-20T13:30:00Z'),
    );
    expect(e).not.toBeNull();
    expect(e!.cosine.toFixed(2)).toBe('1.00');
    expect(e!.sharedEntities).toEqual(['vera wang']);
    expect(e!.hoursApart).toBe(3.5);
    expect(e!.sameDate).toBe(true);
    expect(e!.sameUrl).toBe(false);
    expect(e!.fires).toEqual({ url: false, cosine: true, entity: true });
  });

  it('reports cosine inside the window but different UTC dates', () => {
    const e = explain(
      key('Swift album news tonight', '2026-08-20T23:00:00Z'),
      key('Swift album news tonight again', '2026-08-21T01:00:00Z'),
    );
    expect(e!.cosine.toFixed(2)).toBe('0.87');
    expect(e!.sharedEntities).toEqual([]);
    expect(e!.hoursApart).toBe(2);
    expect(e!.sameDate).toBe(false);
    expect(e!.fires).toEqual({ url: false, cosine: true, entity: false });
  });

  it('reports a canonical URL match with unknown times', () => {
    const e = explain(
      key('Alpha beta gamma', '2026-08-20T10:00:00Z', 'https://www.a.com/x/'),
      key('Delta', undefined, 'http://a.com/x'),
    );
    expect(e!.sameUrl).toBe(true);
    expect(e!.cosine).toBe(0);
    expect(e!.hoursApart).toBeNull();
    expect(e!.sameDate).toBe(false);
  });

  it('returns null for empty or unparseable keys', () => {
    expect(explain('', key('x'))).toBeNull();
    expect(explain('not json', key('x'))).toBeNull();
  });

  it('never drifts from similarity(): the score is 1 exactly when a signal fires', () => {
    const inputs: { title: string; publishedAt?: string; url?: string; snippet?: string }[] = [
      { title: 'Vera Wang addresses rumors about a possible Taylor Swift wedding dress', publishedAt: '2026-08-20T10:00:00Z', url: 'https://www.vogue.com/a' },
      { title: 'Vera Wang speaks out on the Taylor Swift wedding gown buzz', publishedAt: '2026-08-20T14:30:00Z', url: 'https://wwd.com/b' },
      { title: 'Speculation grows that Vera Wang could design a wedding dress', publishedAt: '2026-08-20T19:00:00Z' },
      { title: 'Taylor Swift Announces New Album at Midnight', publishedAt: '2026-08-20T10:00:00Z', snippet: 'The pop star surprised fans.' },
      { title: 'Taylor Swift Spotted Courtside at Chiefs Game', publishedAt: '2026-08-20T10:05:00Z' },
      { title: 'Taylor Swift Announces New Album at Midnight', publishedAt: '2026-08-23T10:00:00Z' },
      { title: 'Some headline', url: 'https://www.forbes.com/sites/x/story/?utm=1' },
      { title: 'A different headline', url: 'http://forbes.com/sites/x/story/' },
      { title: 'Shaq and Vera Wang attend', publishedAt: '2026-08-20T11:00:00Z' },
      { title: 'Shaq Jordan Attend', publishedAt: '2026-08-20T12:00:00Z' },
    ];
    const keys = inputs.map((i) => key(i.title, i.publishedAt, i.url, i.snippet));
    let fired = 0;
    for (const a of keys) {
      for (const b of keys) {
        const e = explain(a, b)!;
        const any = e.fires.url || e.fires.cosine || e.fires.entity;
        expect(provider.similarity(a, b)).toBe(any ? 1 : 0);
        if (any) fired++;
      }
    }
    expect(fired).toBeGreaterThan(keys.length);
  });
});

const item = (id: string, title: string, extra: Partial<ClusterableItem> = {}): ClusterableItem => ({
  id,
  title,
  ...extra,
});

const collect = (): { diagnostics: ClusterDiagnostics; seen: NewStoryDiagnostic[] } => {
  const seen: NewStoryDiagnostic[] = [];
  return { seen, diagnostics: { explain, onNewStory: (d) => seen.push(d) } };
};

const WEDDING_GROUP: ClusterableItem[] = [
  item('a', 'Taylor Swift Talks Wedding Photos, Her Next Tour and Film Plans', {
    url: 'https://www.yahoo.com/entertainment/a',
    publishedAt: '2026-12-02T07:00:00Z',
  }),
  item('b', "Taylor Swift's Hollywood Reporter Interview: The Biggest Revelations", {
    url: 'https://www.cosmopolitan.com/b',
    publishedAt: '2026-12-02T08:00:00Z',
  }),
  item('c', 'Taylor Swift Says Fake Wedding Photos and AI-Prompted Songs Are Why She Trademarked Her Voice', {
    url: 'https://www.thecut.com/c',
    publishedAt: '2026-12-02T09:00:00Z',
  }),
  item('d', 'Taylor Swift Moves to Shield Her Music and Likeness From AI', {
    url: 'https://www.eonline.com/d',
    publishedAt: '2026-12-02T10:00:00Z',
  }),
  item('e', "Taylor Swift Confirms Her Searchlight Feature Film Isn't Happening", {
    url: 'https://www.vulture.com/e',
    publishedAt: '2026-12-02T11:00:00Z',
  }),
];

describe('clusterBatch diagnostics', () => {
  it('produces identical clustering with and without diagnostics', () => {
    const existing: ExistingStory[] = [
      { id: 's1', similarityKeys: [key('Vera Wang on a Taylor Swift wedding dress', '2026-12-02T06:00:00Z')] },
    ];
    const batches: ClusterableItem[][] = [
      WEDDING_GROUP,
      [
        item('x', 'Vera Wang addresses a possible Taylor Swift wedding dress', { publishedAt: '2026-12-02T07:00:00Z' }),
        item('y', 'Vera Wang speaks out on the Taylor Swift wedding gown', { publishedAt: '2026-12-02T09:00:00Z' }),
        item('z', 'Chiefs game recap', { publishedAt: '2026-12-02T09:30:00Z' }),
      ],
    ];
    for (const items of batches) {
      const plain = clusterBatch(items, existing, provider, OPTS);
      const { diagnostics } = collect();
      const observed = clusterBatch(items, existing, provider, { ...OPTS, diagnostics });
      expect(observed).toEqual(plain);
    }
  });

  it('clusters identically when the explainer or the logger throws', () => {
    const plain = clusterBatch(WEDDING_GROUP, [], provider, OPTS);
    const boom = () => {
      throw new Error('diagnostics failure');
    };
    expect(clusterBatch(WEDDING_GROUP, [], provider, { ...OPTS, diagnostics: { explain: boom, onNewStory: () => {} } })).toEqual(plain);
    expect(clusterBatch(WEDDING_GROUP, [], provider, { ...OPTS, diagnostics: { explain, onNewStory: boom } })).toEqual(plain);
  });

  it('does not mutate the caller\'s existing-story labels', () => {
    const labels = [{ title: 'Old', host: 'old.com' }];
    const existing: ExistingStory[] = [
      { id: 's1', similarityKeys: [key('Old', '2026-12-02T06:00:00Z')], labels },
    ];
    clusterBatch([item('n', 'Brand new topic', { publishedAt: '2026-12-02T07:00:00Z' })], existing, provider, {
      ...OPTS,
      diagnostics: collect().diagnostics,
    });
    expect(labels).toHaveLength(1);
  });

  it('reports no closest candidate when nothing was compared', () => {
    const { diagnostics, seen } = collect();
    clusterBatch([item('a', 'Lonely headline', { url: 'https://a.com/x', publishedAt: '2026-12-02T07:00:00Z' })], [], provider, {
      ...OPTS,
      diagnostics,
    });
    expect(seen).toHaveLength(1);
    expect(seen[0]!.candidateCount).toBe(0);
    expect(seen[0]!.closest).toBeUndefined();
    expect(seen[0]!.host).toBe('a.com');
  });

  it('reports the closest candidate (highest cosine) with its title, host and story id', () => {
    const near = 'Tour dates announced for Eras finale';
    const far = 'Chiefs game recap tonight';
    const existing: ExistingStory[] = [
      {
        id: 'story-far',
        similarityKeys: [key(far, '2026-12-02T05:00:00Z')],
        labels: [{ title: far, host: 'espn.com' }],
      },
      {
        id: 'story-near',
        similarityKeys: [key(near, '2026-12-02T06:00:00Z')],
        labels: [{ title: near, host: 'billboard.com' }],
      },
    ];
    const { diagnostics, seen } = collect();
    const result = clusterBatch(
      [item('n', 'Eras finale tour surprise guests revealed', { url: 'https://www.nme.com/n', publishedAt: '2026-12-02T07:00:00Z' })],
      existing,
      provider,
      { ...OPTS, diagnostics },
    );
    expect(result.newStoryCount).toBe(1);
    expect(seen).toHaveLength(1);
    const d = seen[0]!;
    expect(d.candidateCount).toBe(2);
    expect(d.host).toBe('nme.com');
    expect(d.closest?.storyId).toBe('story-near');
    expect(d.closest?.title).toBe(near);
    expect(d.closest?.host).toBe('billboard.com');
    expect(d.closest?.explanation.cosine.toFixed(2)).toBe('0.55');
    expect(d.closest?.explanation.hoursApart).toBe(1);
  });

  it('breaks cosine ties by fewest hours apart and labels batch-mates', () => {
    const { diagnostics, seen } = collect();
    clusterBatch(
      [
        item('m1', 'Quiet unrelated headline one', { url: 'https://one.com/1', publishedAt: '2026-12-02T01:00:00Z' }),
        item('m2', 'Another unrelated matter entirely', { url: 'https://two.com/2', publishedAt: '2026-12-02T08:00:00Z' }),
        item('m3', 'Third distinct subject here', { url: 'https://three.com/3', publishedAt: '2026-12-02T09:00:00Z' }),
      ],
      [],
      provider,
      { ...OPTS, diagnostics },
    );
    expect(seen).toHaveLength(3);
    const last = seen[2]!;
    expect(last.candidateCount).toBe(2);
    expect(last.closest?.explanation.cosine).toBe(0);
    expect(last.closest?.explanation.hoursApart).toBe(1);
    expect(last.closest?.host).toBe('two.com');
    expect(last.closest?.newStoryIndex).toBe(1);
    expect(last.closest?.storyId).toBeUndefined();
  });

  it('does not cluster the five-outlet interview fixture today, and explains each new story', () => {
    const { diagnostics, seen } = collect();
    const result = clusterBatch(WEDDING_GROUP, [], provider, { ...OPTS, diagnostics });
    expect(result.newStoryCount).toBe(5);
    expect(seen).toHaveLength(5);
    expect(seen.map((d) => d.item.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(seen.map((d) => d.candidateCount)).toEqual([0, 1, 2, 3, 4]);
    expect(seen[0]!.closest).toBeUndefined();
    for (const d of seen.slice(1)) {
      expect(d.closest).toBeDefined();
      expect(d.closest!.explanation.cosine).toBeLessThan(0.85);
      expect(d.closest!.title).toBeTruthy();
      expect(d.closest!.host).toBeTruthy();
    }
  });
});
