#!/usr/bin/env node
// Answers "is SOCIAL_FREEZE set right now?" for another process, so that the
// poster does not hold the token that can read it (lib/live-freeze.mjs).
// social-poster.yml and social-reel-rehearsal.yml start it in the background; it
// reads one variable, writes nothing to GitHub and stops after an hour.
//
//   FREEZE_READER_DIR=<folder> FREEZE_READ_TOKEN=... node scripts/social/freeze-reader.mjs
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { runMain } from '../lib/cli.mjs';
import { answerFreezeQuestions, readFreeze } from './lib/live-freeze.mjs';

const LIFE_MS = 60 * 60 * 1000;

async function main() {
  const { FREEZE_READER_DIR: dir, FREEZE_READ_TOKEN: token, GITHUB_REPOSITORY: repo } = process.env;
  if (!dir) throw new Error('FREEZE_READER_DIR is missing');
  const end = Date.now() + LIFE_MS;
  await answerFreezeQuestions({ dir, read: () => readFreeze({ token, repo }), stop: () => Date.now() > end });
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) runMain(main, { name: 'freeze-reader' });
