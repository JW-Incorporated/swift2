// Batch-file rules for scripts/news/correct-live-batch.mjs (docs/decisions.md 2026-12-02): the name
// check, the one fixed directory a batch is read from, and strict whole-file validation. A malformed
// file throws here, before anything is read from or written to the database.

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const BATCH_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'batches');
export const BATCH_NAME = /^[a-z0-9][a-z0-9-]{0,80}\.json$/;
export const MAX_OPS = 200;
export const TEXT_FIELDS = ['headline', 'summary', 'detail'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const COMMON_KEYS = ['op', 'id', 'basis', 'verified'];
const KEYS = {
  text: [...COMMON_KEYS, 'field', 'old', 'new'],
  facts: [...COMMON_KEYS, 'field', 'factId', 'old', 'new', 'claim'],
  merge: [...COMMON_KEYS, 'into', 'reason'],
  retire: [...COMMON_KEYS, 'reason'],
};

const text = (value) => typeof value === 'string' && value.trim().length > 0;

export function checkBatchName(name) {
  if (typeof name !== 'string' || !BATCH_NAME.test(name)) {
    throw new Error(`BATCH must be a file name matching ${BATCH_NAME}, resolved inside scripts/news/batches/; got ${JSON.stringify(name)}`);
  }
  return name;
}

function validateOp(op, where) {
  const fail = (message) => { throw new Error(`malformed batch: op ${where}: ${message}`); };
  if (!op || typeof op !== 'object' || Array.isArray(op)) fail('not an object');
  if (!UUID.test(op.id ?? '')) fail('id must be a uuid');
  if ('carry' in op) fail('carry is not supported; put carried facts in an edit on the survivor');
  if (op.verified !== undefined && typeof op.verified !== 'boolean') fail('verified must be true or false');
  const kind = op.op === 'edit' ? (op.field === 'facts' ? 'facts' : 'text') : op.op;
  const unknown = KEYS[kind] ? Object.keys(op).find((key) => !KEYS[kind].includes(key)) : undefined;
  if (unknown !== undefined) fail(`unknown key ${JSON.stringify(unknown)} (allowed: ${KEYS[kind].join(', ')})`);
  if (op.op === 'edit') {
    if (TEXT_FIELDS.includes(op.field)) {
      if (!text(op.old) || !text(op.new)) fail('old and new must be non-empty strings');
      if (op.old === op.new) fail('old and new are identical');
    } else if (op.field === 'facts') {
      if (!text(op.factId)) fail('factId must be a non-empty string');
      if (!text(op.claim ?? op.new)) fail('claim (or new) must be a non-empty string');
      if (op.old !== undefined && !text(op.old)) fail('old, when given, must be a non-empty string');
    } else fail(`unknown field ${JSON.stringify(op.field)}`);
  } else if (op.op === 'merge') {
    if (!UUID.test(op.into ?? '')) fail('into must be a uuid');
    if (!text(op.reason)) fail('reason must be a non-empty string');
  } else if (op.op === 'retire') {
    if (!text(op.reason)) fail('reason must be a non-empty string');
  } else fail(`unknown op ${JSON.stringify(op.op)}`);
}

export function parseBatch(source) {
  let ops;
  try { ops = JSON.parse(source); } catch (error) { throw new Error(`malformed batch: not valid JSON (${error.message})`, { cause: error }); }
  if (!Array.isArray(ops) || ops.length === 0) throw new Error('malformed batch: expected a non-empty JSON array of operations');
  if (ops.length > MAX_OPS) throw new Error(`malformed batch: ${ops.length} operations; at most ${MAX_OPS} per run`);
  ops.forEach((op, index) => validateOp(op, `#${index + 1}`));
  return ops;
}

export async function loadBatch(name, dir = BATCH_DIR) {
  checkBatchName(name);
  let source;
  try { source = await readFile(path.join(dir, name), 'utf8'); } catch (error) { throw new Error(`cannot read batch ${name}: ${error.code ?? error.message}`, { cause: error }); }
  return parseBatch(source);
}
