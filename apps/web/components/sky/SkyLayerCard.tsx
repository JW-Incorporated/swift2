import Link from 'next/link';
import { storyPath } from '@/lib/longlive/findable-paths';
import { dayName, dayReach, starFacts } from '@/lib/longlive/sky-data';
import {
  Qualifier,
  StarLine,
  cta,
  heading,
  kicker,
  quiet,
  soft,
  type SkyCardProps,
} from './sky-card-parts';

// The card with nothing picked (docs/specs/2026-12-23-the-sky.md): what the layer that is on
// shows, or, with no layer on, the newest star and a link to read it.

export function SkyLayerCard({ data, layer, layerStars, onSelect }: SkyCardProps) {
  if (layer.kind === 'thread') {
    const thread = data.threads.find((t) => t.id === layer.id);
    if (thread) {
      return (
        <>
          <p className={kicker}>A constellation · {thread.kicker}</p>
          <h2 className={heading}>{thread.title}</h2>
          <p className={`mt-2 ${soft}`}>
            {thread.stars.length} stories on this thread, joined oldest to newest. Tap a lit star,
            or start at the first.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className={cta} onClick={() => onSelect(thread.stars[0]!)}>
              Start at the first star
            </button>
            <Link href={thread.href} prefetch={false} className={quiet}>
              Open {thread.title}
            </Link>
          </div>
        </>
      );
    }
  }
  if (layer.kind === 'day') {
    const found = layerStars.path ?? [];
    const name = dayName(layer.month, layer.day);
    return (
      <>
        <p className={kicker}>Your day</p>
        <h2 className={heading}>The sky on {name}</h2>
        <p className={`mt-2 ${soft}`} data-sky-day-note>
          {found.length === 0
            ? `No story in the vault is dated within ${layerStars.window} days of ${name}. Try the day you became a fan.`
            : layerStars.window === 0
              ? `${found.length} stories happened on ${name}, across the years.`
              : `${found.length} ${found.length === 1 ? 'story' : 'stories'} ${dayReach(layerStars.window)} ${name}, across the years.`}
        </p>
        <ul className="mt-3 list-none space-y-1 p-0">
          {found.map((star) => (
            <StarLine key={star} data={data} star={star} onSelect={onSelect} />
          ))}
        </ul>
      </>
    );
  }
  if (layer.kind === 'strings') {
    return (
      <>
        <p className={kicker}>Invisible strings</p>
        <h2 className={heading}>{data.links.length / 2} strings between stories</h2>
        <p className={`mt-2 ${soft}`}>
          Each line joins two stories the vault says belong together. Tap a star to see only its
          own.
        </p>
      </>
    );
  }
  if (layer.kind === 'decode') {
    return (
      <>
        <p className={kicker}>The Decode</p>
        <h2 className={heading}>{data.clues.length} clues and where they landed</h2>
        <p className={`mt-2 ${soft}`}>
          Each arc runs from a planted clue (hollow) to its payoff (gold). A solid arc is confirmed;
          a dashed one is a fan theory. Tap a diamond.
        </p>
      </>
    );
  }
  if (layer.kind === 'eggs') {
    return (
      <>
        <p className={kicker}>The Clue Web</p>
        <h2 className={heading}>{data.eggs.length} Easter eggs, joined</h2>
        <p className={`mt-2 ${soft}`}>
          A blue ring is a clue, a gold dot is a payoff, and a line joins two eggs the Clue Web
          connects. A fan theory is faded with a dashed edge, and any line to it is dashed. Tap one.
        </p>
      </>
    );
  }
  const newest = data.stars.length - 1;
  const star = data.stars[newest];
  if (!star) return null;
  return (
    <>
      <p className={kicker}>The newest star · {star.l}</p>
      <h2 className={heading}>
        <Qualifier label={star.q} />
        {star.t}
      </h2>
      <p className={`mt-2 ${soft}`}>{starFacts(star)}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href={storyPath(star.k)} prefetch={false} className={cta} data-sky-read>
          Read the story
        </Link>
        <button type="button" className={quiet} onClick={() => onSelect(newest)}>
          Find it in the sky
        </button>
      </div>
    </>
  );
}
