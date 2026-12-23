// The judge records a run meets and leaves: which ones a pass keeps instead of judging again, and their signatures.
// judgedThisRun, signItem and signMode were moved out of judge-drafts.mjs unchanged (2026-12-23), which re-exports the
// first two. New with the same-day rescue: a run that mends an ALREADY held draft keeps records it did not write, so
// it keeps only signed ones (keptRecord) and proves the signatures where the key is (verifyKeptMode, the sign step).
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { JUDGE_MODEL, bodyHash, signJudge, verifyJudgeSig } from './judge-rubric.mjs';
import { judgedContent } from './reel-item.mjs';

const flag = (args, name) => (args.indexOf(name) === -1 ? undefined : args[args.indexOf(name) + 1]);

/**
 * True for a record THIS run already wrote for this exact body: same model, bodyHash still
 * matching. Only ever consulted for a file named by `--already` (the `--judged-out` list of an
 * earlier pass in the same run), where the record's provenance is this process, not the draft —
 * so no signature is needed to trust it. It is what lets judge pass 2 score only the captions
 * the rewrite pass actually changed: re-scoring a caption that already cleared pass 1 would let
 * ordinary judge variance refuse a draft whose rewrite worked (#6890).
 * A run that mends an ALREADY held draft names every target file (docs/decisions.md 2026-12-23): held words are not
 * scored twice. A record kept that way is never signed again here; social-tree-approve.yml verifies every signature.
 */
export function judgedThisRun(item, model = JUDGE_MODEL) {
  const judge = item?.critique?.judge;
  return Boolean(judge) && judge.model === model && judge.bodyHash === bodyHash(judgedContent(item));
}

/** Adds `sig` to an existing judge record; null when there is nothing to sign or no key. */
export function signItem(item, file, key) {
  if (!key || !item?.critique?.judge) return null;
  return { ...item, critique: { ...item.critique, judge: { ...item.critique.judge, sig: signJudge(item.critique.judge, file, key) } } };
}

/**
 * May a pass keep this file's record instead of judging it? `signedOnly` is for the first pass of a run that picks a
 * held draft up again: its `--already` list names files whose records come from the branch, not from this process, so
 * a record there counts only when it carries a signature. The judge step holds no key and cannot prove the signature;
 * the sign step does (verifyKeptMode), and social-tree-approve.yml verifies every one again. Without a signature the
 * file is simply judged, like any other.
 */
export const keptRecord = (item, model = JUDGE_MODEL, { signedOnly = false } = {}) =>
  judgedThisRun(item, model) && (!signedOnly || (typeof item.critique.judge.sig === 'string' && item.critique.judge.sig !== ''));

/** `--sign <list.json>`: signs the judge records of the files the judge step wrote this run. Runs with only SOCIAL_JUDGE_KEY in env; without it the records stay unsigned (rollout). */
export function signMode(args) {
  const key = process.env.SOCIAL_JUDGE_KEY ?? '';
  if (!key) {
    console.warn('::warning::judge records left unsigned: SOCIAL_JUDGE_KEY missing');
    return 0;
  }
  for (const file of JSON.parse(readFileSync(flag(args, '--sign'), 'utf8'))) {
    const signed = signItem(JSON.parse(readFileSync(file, 'utf8')), path.basename(file), key);
    if (signed) writeFileSync(file, `${JSON.stringify(signed, null, 2)}\n`);
  }
  return 0;
}

/** The files of `kept` whose record still carries a signature that does not verify. A record this run wrote anew has none yet. */
export function badSignatures(kept, key, read = (file) => JSON.parse(readFileSync(file, 'utf8'))) {
  return kept.filter((file) => {
    const judge = read(file)?.critique?.judge;
    return Boolean(judge) && typeof judge.sig === 'string' && judge.sig !== '' && !verifyJudgeSig(judge, path.basename(file), key);
  });
}

/**
 * `--verify-kept <list.json>`: the list is what the first pass kept (`--kept-out`). Runs in the sign step, the only one
 * with SOCIAL_JUDGE_KEY. A kept record whose signature is not this workflow's fails the run before anything is signed,
 * pushed or sent to approval: a hold that nobody proved is not rewritten from, and a pass nobody proved clears nothing.
 * Without the key nothing can be proved. In a run that picked a held draft up again (`--rescue`), or wherever a record
 * was kept, that fails too: such a run exists only because a record was signed, so the key is not "not set up yet",
 * it is gone. Only a run that kept nothing and mends nothing passes without it, as `--sign` does (rollout).
 */
export function verifyKeptMode(args) {
  const key = process.env.SOCIAL_JUDGE_KEY ?? '';
  const kept = JSON.parse(readFileSync(flag(args, '--verify-kept'), 'utf8'));
  if (!key) {
    if (!args.includes('--rescue') && kept.length === 0) return 0;
    console.error('::error::SOCIAL_JUDGE_KEY is missing in a run that builds on judge records kept from the branch; they cannot be proved. Nothing is signed, pushed or sent to approval.');
    return 1;
  }
  const bad = badSignatures(kept, key);
  if (bad.length === 0) return 0;
  console.error(`::error::a judge record kept from the branch does not carry this workflow's signature: ${bad.map((f) => path.basename(f)).join(', ')}. Nothing is signed, pushed or sent to approval.`);
  return 1;
}
