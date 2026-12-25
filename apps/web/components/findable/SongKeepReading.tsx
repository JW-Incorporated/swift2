import Link from 'next/link';
import { storyPath } from '@/lib/longlive/findable-paths';
import type { SongPageModel } from '@/lib/longlive/song';
import { Qualifier, sectionHeading, textLink } from './shared';

// The foot of a song page (docs/specs/2026-12-24-growth.md §4 and §5): the songs and stories the
// track guide connects this song to, each with the guide's reason, then the vault stories that
// name it. These are the links that carry a reader, and a crawler, on to the story pages.

const subHeading =
  'mt-8 text-sm font-bold uppercase tracking-wider text-[color:var(--era-ink-soft)]';
const soft = 'text-[color:var(--era-ink-soft)]';

export function SongKeepReading({ model }: { model: SongPageModel }) {
  const title = model.song.track.title;
  if (model.connections.length === 0 && model.stories.length === 0) return null;
  return (
    <section
      aria-labelledby="keep-heading"
      className="border-t border-[color:var(--era-line)] bg-[color:var(--era-surface)]"
    >
      <div className="mx-auto max-w-2xl px-5 py-12">
        <h2 id="keep-heading" className={sectionHeading}>
          Keep reading
        </h2>
        {model.connections.length > 0 && (
          <>
            <h3 className={subHeading}>Connected to {title}</h3>
            <ul className="mt-4 list-none space-y-5 p-0">
              {model.connections.map((link, i) => (
                <li key={`${i}-${link.href}`}>
                  <Link
                    href={link.href}
                    prefetch={false}
                    className={`inline-block py-0.5 font-era text-xl font-semibold leading-snug ${textLink}`}
                  >
                    {link.label}
                  </Link>
                  {link.qualifier ? <Qualifier label={link.qualifier} /> : null}
                  {link.why && <p className={`mt-1 text-sm leading-relaxed ${soft}`}>{link.why}</p>}
                </li>
              ))}
            </ul>
          </>
        )}
        {model.stories.length > 0 && (
          <>
            <h3 className={subHeading}>Stories that name {title}</h3>
            <ul className="mt-4 list-none space-y-5 p-0">
              {model.stories.map((story) => (
                <li key={story.key}>
                  <p className={`text-xs uppercase tracking-widest ${soft}`}>
                    {story.eraName} · <time dateTime={story.date}>{story.dateLabel}</time>
                    {story.qualifier ? <Qualifier label={story.qualifier} /> : null}
                  </p>
                  <Link
                    href={storyPath(story.key)}
                    prefetch={false}
                    className={`mt-1 inline-block py-0.5 font-era text-xl font-semibold leading-snug ${textLink}`}
                  >
                    {story.title}
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
