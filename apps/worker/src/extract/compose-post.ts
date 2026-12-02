// Two-pass writer orchestration for one published candidate (docs/decisions.md
// 2026-11-03): writer -> deterministic writing gate -> judge, with exactly one
// rewrite across all three steps. Any deferral or second failure is a hold; the
// pass-A summary/detail text is never a fallback.

import { evaluateCurrentItemWriting, factGrounding, leadFlags, type DraftCheckHit } from '@swift2/shared';
import type { ContextPack } from './context-pack';
import { JUDGE_DIMENSIONS, JUDGE_MIN_SCORES, type JudgeDimension } from './judge-prompt';
import { judgeWriting } from './judge-client';
import type { ExtractedFact } from './types';
import type { ExtractUsageStore } from './usage-store';
import { writePost, type WriterCitation, type WriterParagraph } from './writer-client';

export interface ComposeInput {
  headline: string;
  /** ISO date the story was observed; the judge reads relative dates against it. */
  observedOn: string;
  statusHint: string;
  facts: readonly ExtractedFact[];
  context: ContextPack;
  sources: readonly { outletName: string; url: string }[];
  /** Tuning harness only: override the writer model. */
  writerModel?: string;
}

/** What the last attempt produced, for the shadow-mode report. */
export interface ComposeTrace {
  lead?: string;
  body?: string;
  citations?: WriterCitation[];
  paragraphs?: WriterParagraph[];
  gateReasons?: string[];
  judgeScores?: Record<JudgeDimension, number>;
  judgeReasons?: Record<JudgeDimension, string>;
  /** Measurement only (docs/decisions.md 2026-12-02): lead-style flags for the last attempt; never read by any decision. */
  leadFlags?: string[];
  /** Fresh-draft check trips across every attempt (stock closer, process text, said-to hedge). */
  draftChecks?: DraftCheckHit[];
  rewrites: number;
  /** judgeAll only: the rejected attempt had no usable lead and sentences to score. */
  unjudgeable?: boolean;
}

export type ComposeResult =
  | { status: 'ok'; lead: string; body: string; writingScore: number; trace: ComposeTrace }
  | { status: 'hold'; reason: string; trace: ComposeTrace };

export interface ComposeDeps {
  writer: ExtractUsageStore;
  judge: ExtractUsageStore;
  write?: typeof writePost;
  judgeFn?: typeof judgeWriting;
  /** Tuning harness only: judge a supplied draft once, no rewrite. */
  noRewrite?: boolean;
  /** Tuning harness only: also judge a draft the writing gate rejected; the hold outcome is unchanged. */
  judgeAll?: boolean;
  /** Tests only: the environment the NEWS_WRITER_DRAFT_CHECKS switch is read from. */
  env?: NodeJS.ProcessEnv;
}

const OFF_WORDS = new Set(['off', '0', 'false', 'disabled', 'no']);

/** NEWS_WRITER_DRAFT_CHECKS set to off, 0, false, disabled or no (any case) turns the fresh-draft checks off; unset or anything else leaves them on. */
export function draftChecksEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return !OFF_WORDS.has((env.NEWS_WRITER_DRAFT_CHECKS ?? '').trim().toLowerCase());
}

const DRAFT_FIX: Record<string, string> = {
  stock_closer: 'a stock line that could end any story; cut it and end on a stated fact',
  process_text: 'the post describes how the news was gathered; cut that sentence, readers only get the news',
  hedge_said_to: 'a hedge on a fact the FACTS state; state it plainly',
};

/** Rewrite feedback: a draft-check reason also names the matched text and the fix. */
function feedback(reasons: readonly string[], hits: readonly DraftCheckHit[] = []): string[] {
  return reasons.map((reason) => {
    const hit = hits.find((h) => h.reason === reason);
    return hit ? `${reason}: "${hit.match}" is ${DRAFT_FIX[reason.split(':')[0]!]}` : reason;
  });
}

function lowestDimension(scores: Record<JudgeDimension, number>): JudgeDimension {
  return JUDGE_DIMENSIONS.reduce((lowest, d) => (scores[d] < scores[lowest] ? d : lowest), JUDGE_DIMENSIONS[0]);
}

export async function composePost(deps: ComposeDeps, input: ComposeInput): Promise<ComposeResult> {
  const write = deps.write ?? writePost;
  const judge = deps.judgeFn ?? judgeWriting;
  let rewriteReasons: string[] | undefined;
  const trace: ComposeTrace = { rewrites: 0 };
  const sources = input.sources.map((s) => ({ name: s.outletName, url: s.url }));
  const { factAttributions, factClaims } = factGrounding(input.facts);
  const factLines = input.facts.map((f) => `[${f.id}] ${f.claim} (${f.attribution}, ${f.confidence})`);
  const draft = draftChecksEnabled(deps.env);

  /** Harness only (judgeAll): score a draft the gate or validation rejected; the hold outcome is unchanged. */
  const scoreAnyway = async (lead: string, body: string, citations: WriterParagraph['sentences']): Promise<void> => {
    const scored = await judge(deps.judge, {
      observedOn: input.observedOn,
      headline: input.headline,
      lead,
      body,
      facts: factLines,
      attributions: factAttributions,
      context: input.context.text,
      citations,
    });
    if (scored.status === 'deferred') return;
    trace.judgeScores = scored.scores;
    trace.judgeReasons = scored.reasons;
  };

  /** Records where the lead reads like a teaser. Trace and one log line only: nothing branches on it. */
  const recordLeadFlags = (lead: string | undefined): void => {
    const flags = lead ? leadFlags(input.headline, lead) : [];
    trace.leadFlags = flags;
    if (flags.length > 0) console.log(`news-worker: lead flags=${flags.join(',')} headline=${JSON.stringify(input.headline)}`);
  };

  for (;;) {
    const written = await write(deps.writer, {
      headline: input.headline,
      statusHint: input.statusHint,
      facts: input.facts,
      context: input.context,
      ...(input.writerModel ? { model: input.writerModel } : {}),
      ...(rewriteReasons ? { rewriteReasons } : {}),
    });
    if (written.status === 'deferred') return { status: 'hold', reason: 'writer_deferred', trace };

    let failure: { hold: string; reasons: string[] } | undefined;
    if (written.status === 'invalid') {
      const { lead, body, citations, paragraphs } = written.attempt ?? {};
      Object.assign(trace, { lead, body, citations, paragraphs, gateReasons: written.reasons, judgeScores: undefined, judgeReasons: undefined, unjudgeable: undefined });
      recordLeadFlags(lead);
      if (deps.judgeAll) {
        const sentences = (paragraphs ?? []).flatMap((p) => p.sentences);
        if (lead && sentences.length > 0) {
          const known = new Set([...input.facts.map((f) => f.id), ...input.context.items.map((i) => i.id)]);
          await scoreAnyway(lead, body ?? '', sentences.map((s) => ({ ...s, refs: s.refs.filter((r) => known.has(r)) })));
        } else {
          trace.unjudgeable = true;
        }
      }
      failure = { hold: 'writing_quality:invalid_draft', reasons: written.reasons };
    } else {
      const { lead, body, citations, paragraphs } = written.draft;
      Object.assign(trace, { lead, body, citations, paragraphs, gateReasons: undefined, judgeScores: undefined, judgeReasons: undefined, unjudgeable: undefined });
      recordLeadFlags(lead);
      const gate = evaluateCurrentItemWriting({
        headline: input.headline,
        lead,
        body,
        sources,
        factAttributions,
        factClaims,
        sentenceRefs: paragraphs.flatMap((p) => p.sentences.map((sentence) => sentence.refs)),
      }, { draft });
      if (!gate.ok) {
        trace.gateReasons = gate.reasons;
        if (gate.draftHits) trace.draftChecks = [...(trace.draftChecks ?? []), ...gate.draftHits];
        if (deps.judgeAll) await scoreAnyway(lead, body, paragraphs.flatMap((p) => p.sentences));
        failure = { hold: `writing_quality:${gate.reasons[0]}`, reasons: feedback(gate.reasons, gate.draftHits) };
      } else {
        const verdict = await judge(deps.judge, {
          observedOn: input.observedOn,
          headline: input.headline,
          lead,
          body,
          facts: factLines,
          attributions: factAttributions,
          context: input.context.text,
          citations: paragraphs.flatMap((p) => p.sentences),
        });
        if (verdict.status === 'deferred') return { status: 'hold', reason: 'judge_deferred', trace };
        trace.judgeScores = verdict.scores;
        trace.judgeReasons = verdict.reasons;
        if (verdict.pass) return { status: 'ok', lead, body, writingScore: verdict.writingScore, trace };
        const lowest = lowestDimension(verdict.scores);
        failure = {
          hold: `writing_quality:${lowest}`,
          reasons: JUDGE_DIMENSIONS
            .filter((d) => verdict.scores[d] < JUDGE_MIN_SCORES[d])
            .map((d) => `${d} scored ${verdict.scores[d]}/5: ${verdict.reasons[d] || 'no reason given'}`),
        };
      }
    }

    if (rewriteReasons || deps.noRewrite) return { status: 'hold', reason: failure.hold, trace };
    rewriteReasons = failure.reasons;
    trace.rewrites = 1;
  }
}
