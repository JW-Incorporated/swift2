// The independent judge for a daily story. It SEES the still, in full and at phone size.
// The rules are the carousel judge's (lib/carousel-judge.mjs).
import { fileURLToPath } from 'node:url';
import { drawnPrompt } from './carousel-judge.mjs';
import { assertApproved } from './carousel-lane.mjs';
import { resolveImageBytes } from './image-ledger.mjs';
import { askVisualJudge, readSources } from './reel-judge.mjs';
import { validateStoryItem } from './story-item.mjs';
import { STORY_INTRO } from './story-rubric.mjs';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const PROMPT = drawnPrompt(STORY_INTRO, 'still');

export async function storyEvidence(item, { root = ROOT, read = resolveImageBytes, sources = readSources } = {}) {
  const findings = validateStoryItem(item);
  if (findings.length) throw new Error(findings.join(' '));
  const [still] = assertApproved(item, [await read(item.media[0], { root })]);
  const { default: sharp } = await import('sharp');
  return { sheets: [still, await sharp(still).resize(390).jpeg({ quality: 85 }).toBuffer()], sourceText: item.sources.length ? await sources(item.sources) : '' };
}
export const judgeStory = (item, { root, evidence = (i) => storyEvidence(i, { root }), ...options } = {}) =>
  askVisualJudge(item, { ...options, evidence, noun: 'story', prompt: PROMPT, platform: () => `24-hour story for ${item.targets.join(', ')}`, words: () => `WORDS ON THE STILL:\n${item.body}` });
