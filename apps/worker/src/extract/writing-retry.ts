// One extra try for a draft held only for its writing (docs/decisions.md 2026-12-12 "One extra rewrite").
// The first two drafts often use up their single rewrite on a mechanical fault, so the writer never hears
// the judge. The extra try gets every reason and the rejected draft, and faces the same gate and judge.
// It runs inside the cycle and the story is then marked extracted, so it can never run twice.

import { creditsRefusedOutlet } from '@swift2/shared';
import { screenTopic } from '@swift2/shared/redline';
import type { ComposeTrace, PreviousDraft } from './compose-post';
import type { ExtractStageResult } from './extract-stage-result';
import { correctHeadline, rejectedHeadlineReason } from './headline-retry';
import { oneLineFenced } from './prompt-fence';
import type { ExtractUsageStore } from './usage-store';
import type { ExtractedFact } from './types';
import { extraRewriteReasons } from './writing-feedback';

type Subject = { headline: string; facts?: ExtractedFact[]; tags?: string[]; entities?: string[] };
type Composed = { v2: { holdReason?: string }; trace: ComposeTrace };

interface RetryArgs<T extends Subject, R extends Composed> {
  result: ExtractStageResult;
  storyId: string;
  writer: ExtractUsageStore;
  item: T;
  first: R;
  compose: (item: T, previous: PreviousDraft) => Promise<R>;
  stillImportant: (item: T) => Promise<boolean>;
  correct?: typeof correctHeadline;
}

const EXCERPT_CHARS = 200;
const REASON_CHARS = 240;

/**
 * One public log line per rejected draft: rule codes and scores always; reasons and the lead only when nothing
 * in the story trips the redline screen or rests on a refused outlet, because the run logs are public.
 */
export function logWritingHold(storyId: string, attempt: 'first' | 'extra', item: Subject, held: Composed): void {
  const { trace } = held;
  const reasons = Object.entries(trace.judgeReasons ?? {}).filter(([, reason]) => reason).map(([name, reason]) => `${name}: ${oneLineFenced(reason).slice(0, REASON_CHARS)}`);
  const gate = trace.gateReasons ?? [];
  const texts = [item.headline, ...(item.tags ?? []), ...(item.entities ?? []), ...gate, trace.lead ?? '', trace.body ?? '', ...Object.values(trace.judgeReasons ?? {}), ...(item.facts ?? []).flatMap((fact) => [fact.claim, fact.attribution])];
  const withheld = texts.some((value) => value && (screenTopic(value) || creditsRefusedOutlet(value)));
  const text = withheld
    ? 'text=withheld'
    : `why=${JSON.stringify(reasons.join(' | '))} lead=${JSON.stringify(oneLineFenced(trace.lead ?? '').slice(0, EXCERPT_CHARS))}`;
  const codes = gate.map((reason) => (withheld ? /^[a-z]+(?:_[a-z]+)+/.exec(reason)?.[0] ?? 'invalid_draft' : oneLineFenced(reason).slice(0, 80))).join(',');
  console.log(`news-worker: writing_hold story=${storyId} try=${attempt} reason=${held.v2.holdReason} scores=${JSON.stringify(trace.judgeScores ?? {})} gate=${codes || 'ok'} ${text}`);
}

/**
 * Runs `compose` once more when `first` was held only for its writing, and returns whichever result stands.
 * `stillImportant` re-runs the importance gate for a corrected headline, because its rules read it. An error
 * keeps the first result: thrown on, it would leave the story pending and repeat the retry every cycle.
 */
export async function retryWritingHold<T extends Subject, R extends Composed>(args: RetryArgs<T, R>): Promise<R> {
  const { result, storyId, first } = args;
  const held = first.v2.holdReason;
  if (!held?.startsWith('writing_quality:')) return first;
  logWritingHold(storyId, 'first', args.item, first);
  result.writingRetries += 1;
  let outcome: string;
  let second: R | undefined;
  try {
    ({ outcome, second } = await tryAgain(args));
  } catch (error) {
    // Never the message: it can quote the model's output, and this log is public.
    outcome = `error:${(error as Error).name}`;
  }
  console.log(`news-worker: writing_retry story=${storyId} from=${held} outcome=${outcome}`);
  if (second) result.writingRetryPassed += 1;
  return second ?? first;
}

async function tryAgain<T extends Subject, R extends Composed>(
  { storyId, writer, item, first, compose, stillImportant, correct = correctHeadline }: RetryArgs<T, R>,
): Promise<{ outcome: string; second?: R }> {
  const { trace } = first;
  let subject = item;
  let previous: PreviousDraft = { reasons: extraRewriteReasons(item.headline, trace), ...(trace.lead && trace.body ? { draft: { lead: trace.lead, body: trace.body } } : {}) };
  const rejected = rejectedHeadlineReason(first.v2.holdReason, trace);
  if (rejected) {
    // The writer never writes the headline, so its own rewrite cannot cure one the judge rejects.
    const headline = await correct(writer, { headline: item.headline, reason: rejected, facts: item.facts ?? [] });
    if (!headline) return { outcome: 'no_headline' };
    subject = { ...item, headline };
    if (!await stillImportant(subject)) return { outcome: 'not_important' };
    previous = { reasons: [`the previous headline was rejected (${oneLineFenced(rejected)}); the HEADLINE above replaces it, so write the post for it`] };
  }
  const second = await compose(subject, previous);
  if (!second.v2.holdReason) return { outcome: 'passed', second };
  if (second.v2.holdReason.startsWith('writing_quality:')) logWritingHold(storyId, 'extra', subject, second);
  return { outcome: `still_held:${second.v2.holdReason}` };
}
