import Link from 'next/link';
import type { Era } from '@swift2/experience';
import { eraPhrase, storyPath, type EraPageStory } from '@/lib/longlive/findable';
import { Qualifier, eyebrow, sectionHeading } from './shared';

// Every story of the era, each a plain link to its own page
// (docs/specs/2026-12-12-findable-pages.md §6.5): the list a crawler follows
// from an era to all of its stories. A moment another story covers is not
// listed; its text is on the covering story's page.
//
// The current era has close to two hundred rows, so the list is styled once on
// the `<ol>` and each row carries only its date, address and headline.
const rows = [
  'mt-8 grid list-none gap-x-10 gap-y-4 p-0 md:grid-cols-2',
  '[&_time]:block [&_time]:text-xs [&_time]:uppercase [&_time]:tracking-widest [&_time]:text-[color:var(--era-ink-soft)]',
  '[&_a]:mt-1 [&_a]:inline-block [&_a]:rounded-sm [&_a]:py-0.5 [&_a]:leading-snug [&_a]:underline [&_a]:decoration-[color:var(--era-line)] [&_a]:underline-offset-4',
  '[&_a:hover]:decoration-[color:var(--era-accent)]',
  '[&_a:focus-visible]:outline-none [&_a:focus-visible]:ring-2 [&_a:focus-visible]:ring-[color:var(--era-ink)] [&_a:focus-visible]:ring-offset-2 [&_a:focus-visible]:ring-offset-[color:var(--era-bg)]',
].join(' ');

export function EraStories({ era, stories }: { era: Era; stories: EraPageStory[] }) {
  if (stories.length === 0) return null;
  return (
    <section aria-labelledby="stories-heading" className="border-t border-[color:var(--era-line)]">
      <div className="mx-auto max-w-5xl px-4 py-12 sm:py-16">
        <p className={eyebrow}>The whole record</p>
        <h2 id="stories-heading" className={`mt-3 ${sectionHeading}`}>
          {stories.length === 1
            ? `The one story of the ${eraPhrase(era)}`
            : `All ${stories.length} stories of the ${eraPhrase(era)}`}
        </h2>
        <p className="mt-2 text-sm text-[color:var(--era-ink-soft)]">
          Oldest first. Each has its own page, with its sources.
        </p>
        <ol className={rows}>
          {stories.map((story) => (
            <li key={story.key}>
              <time dateTime={story.date}>{story.dateLabel}</time>
              <Link href={storyPath(story.key)} prefetch={false}>
                {story.title}
              </Link>
              {story.qualifier ? <Qualifier label={story.qualifier} /> : null}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
