// Stories for the link engine's tests: made-up ones by the line, and `fixtures/stories.json`, a few
// real rows copied on 2026-12-13, so that no change to the archive can change a test.
import { liveStory, vaultStory } from '../stories.mjs';

export type Fields = Record<string, unknown>;

export const vault = (slug: string, date: string, title: string, { snippet = '', context = '', photos = [{ url: 'https://img.example/p.jpg', credit: 'AP' }], ...rest }: Fields = {}, looks?: unknown) => {
  const [year, month, day] = date.split('-').map(Number);
  return vaultStory(
    {
      id: `vault-${slug}`,
      slug,
      eraId: 'x',
      item: { year, month, day, title, snippet, category: 'music', moment: { context, sources: [{ outlet: 'AP', url: 'https://apnews.com/a' }], photos }, ...rest },
    },
    looks,
  );
};

export const live = (fields: Fields = {}, looks?: unknown) =>
  liveStory(
    {
      id: 'live-1', observedOn: '2026-11-08', headline: 'Taylor seen with Karlie Kloss at Arrowhead', summary: '', detail: '', status: 'reported',
      confidence: 'reputable_reporting', redlineOk: true, entities: ['Karlie Kloss'], mediaKind: 'image', imageUrl: 'https://img.example/n.jpg',
      sources: [{ name: 'People', url: 'https://people.com/a', tier: 'established' }], ...fields,
    },
    looks,
  );
