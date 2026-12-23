// Keeps the instruction docs true (`npm run check:doc-drift`, in CI on every PR).
//
// WHY. Every session reads CLAUDE.md and MAP.md, and every scheduled routine
// reads its prompt file. When those say something that stopped being true, an
// agent spends tokens on a dead end or does the wrong thing, and nothing fails.
// Found on 2026-12-23: MAP.md called the orchestration layer retired four
// months after it was restored, the kill switch pointed at a routine fleet
// with no triggers, live prompts still routed work to Wyatt and waited for an
// owner ✅ that two decisions had removed, and half the workflows were missing
// from the index that says it lists them all.
//
// WHAT IT CHECKS, over the files in scripts/lib/doc-drift-rules.mjs plus every
// prompt file a workflow runs:
//   1. path     a backticked repo path points at something that exists
//               (MAP.md: the first cell of each table row, where a row says
//               where a thing lives; elsewhere: the whole text).
//   2. retired  no line still uses a term a decision retired (RETIRED_TERMS).
//   3. prompt   every `prompt_file:` a workflow names exists.
//   4. index    every workflow is named in docs/AUTOMATION.md, or sits in the
//               baseline of 2026-12-23, which only shrinks.
//   5. backup   no `*.bak*` copy of an instruction file sits next to the real one.
//   6. script   every `npm run <name>` is a script of some package.json here.
//
// It reads files only: no network, no git, no model.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMain } from './lib/cli.mjs';
import { isMain } from './lib/is-main.mjs';
import {
  AUTOMATION_UNDESCRIBED,
  INSTRUCTION_FILES,
  INSTRUCTION_GLOBS,
  RETIRED_TERMS,
  RUNTIME_PATHS,
  SKIP_PATH,
  TOP_DIRS,
} from './lib/doc-drift-rules.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WORKFLOWS = '.github/workflows';
const PROMPTS = 'docs/agents/runner-prompts';
const PROMPT_REF = /docs\/agents\/runner-prompts\/[\w./-]+\.md/g;
// Inside a prompt, a sibling prompt is named with or without the folder.
const SIBLING_REF = /(?:runner-prompts\/)?((?:vault-lanes\/)?[\w.-]+\.md)/g;

const read = (root, rel) => readFileSync(join(root, rel), 'utf8');
/** Names in a folder; nothing for a file or a folder that is not there. */
function list(root, rel) {
  try {
    return readdirSync(join(root, rel));
  } catch {
    return [];
  }
}

/** Workflow file names, without the folder. */
export function workflowFiles(root = ROOT) {
  return list(root, WORKFLOWS)
    .filter((f) => /\.ya?ml$/.test(f))
    .sort();
}

/** `prompt_file:` values of every workflow: [{ workflow, prompt }]. */
export function promptInputs(root = ROOT) {
  const out = [];
  for (const wf of workflowFiles(root)) {
    for (const m of read(root, `${WORKFLOWS}/${wf}`).matchAll(
      /^[ \t]*prompt_file:[ \t]*["']?([^\s"'#]+)/gm,
    )) {
      if (!m[1].includes('${{')) out.push({ workflow: wf, prompt: m[1] });
    }
  }
  return out;
}

/** Prompt files a workflow runs, and the prompt files those tell the agent to read. */
export function livePrompts(root = ROOT) {
  const found = new Set();
  for (const wf of workflowFiles(root)) {
    for (const m of read(root, `${WORKFLOWS}/${wf}`).match(PROMPT_REF) ?? []) {
      if (existsSync(join(root, m))) found.add(m);
    }
  }
  // A prompt may name one sibling file, or a whole folder of lanes (`vault-lanes/`).
  const folders = list(root, PROMPTS).filter((name) => !name.endsWith('.md'));
  const queue = [...found];
  while (queue.length) {
    const text = read(root, queue.pop());
    const named = [...text.matchAll(SIBLING_REF)].map((m) => m[1]);
    for (const folder of folders) {
      if (text.includes(`${folder}/`))
        named.push(
          ...list(root, `${PROMPTS}/${folder}`)
            .filter((n) => n.endsWith('.md'))
            .map((n) => `${folder}/${n}`),
        );
    }
    for (const name of named) {
      const rel = `${PROMPTS}/${name}`;
      if (found.has(rel) || !existsSync(join(root, rel))) continue;
      found.add(rel);
      queue.push(rel);
    }
  }
  return [...found].sort();
}

/** Every file the checks read. */
export function instructionFiles(root = ROOT) {
  const files = new Set(INSTRUCTION_FILES.filter((f) => existsSync(join(root, f))));
  for (const { dir, suffix, nested } of INSTRUCTION_GLOBS) {
    for (const name of list(root, dir)) {
      if (!nested && name.endsWith(suffix)) files.add(`${dir}/${name}`);
      if (nested && existsSync(join(root, dir, name, suffix)))
        files.add(`${dir}/${name}/${suffix}`);
    }
  }
  for (const p of livePrompts(root)) files.add(p);
  return [...files].sort();
}

const PATH_WORD = new RegExp(
  `^(?:\\./)?((?:${TOP_DIRS.map((d) => d.replace('.', '\\.')).join('|')})/[\\w.@\\[\\]/-]+)$`,
);

/** Repo paths named in backticks: [{ line, path }]. `firstCellOnly` reads table rows' first cell alone. */
export function pathRefs(text, { firstCellOnly = false } = {}) {
  const refs = [];
  text.split('\n').forEach((raw, i) => {
    let scope = raw;
    if (firstCellOnly) scope = raw.startsWith('|') ? (raw.split('|')[1] ?? '') : '';
    for (const tick of scope.matchAll(/`([^`]+)`/g)) {
      for (const word of tick[1].split(/\s+/)) {
        const cleaned = word
          .replace(/[,;:)]+$/, '')
          .replace(/[#:]\S*$/, '')
          .replace(/\/+$/, '');
        const m = PATH_WORD.exec(cleaned);
        if (m) refs.push({ line: i + 1, path: m[1] });
      }
    }
  });
  return refs;
}

const isRuntime = (p) =>
  RUNTIME_PATHS.some((r) => p === r.path || (r.prefix && p.startsWith(`${r.path}/`)));

/** Path findings for one file. A path may also be relative to the doc's own folder (docs/AUTOMATION.md links). */
export function deadPaths(file, text, root = ROOT) {
  const out = [];
  for (const { line, path } of pathRefs(text, { firstCellOnly: file === 'MAP.md' })) {
    if (SKIP_PATH.test(path) || isRuntime(path)) continue;
    if (existsSync(join(root, path)) || existsSync(join(root, posix.dirname(file), path))) continue;
    out.push({ check: 'path', file, line, detail: `\`${path}\` does not exist` });
  }
  return out;
}

/** Script names of the root package and of every workspace under apps/ and packages/. */
export function knownScripts(root = ROOT) {
  const dirs = [
    '.',
    ...['apps', 'packages'].flatMap((d) => list(root, d).map((name) => `${d}/${name}`)),
  ];
  const names = new Set();
  for (const dir of dirs) {
    if (!existsSync(join(root, dir, 'package.json'))) continue;
    for (const name of Object.keys(JSON.parse(read(root, `${dir}/package.json`)).scripts ?? {}))
      names.add(name);
  }
  return names;
}

/** `npm run <name>` where no package.json has that script. */
export function deadScripts(file, text, known) {
  const out = [];
  text.split('\n').forEach((line, i) => {
    for (const m of line.matchAll(/\bnpm run ([a-z][\w:.-]*)/g)) {
      const name = m[1].replace(/[.:]+$/, '');
      const detail = `\`npm run ${name}\` is not a script in any package.json`;
      if (!known.has(name)) out.push({ check: 'script', file, line: i + 1, detail });
    }
  });
  return out;
}

/** Retired-term findings for one file. */
export function retiredTerms(file, text, rules = RETIRED_TERMS) {
  const out = [];
  text.split('\n').forEach((line, i) => {
    for (const rule of rules) {
      if (rule.skipFiles?.includes(file)) continue;
      const hit = rule.pattern.exec(line);
      if (!hit || rule.allow?.test(line)) continue;
      out.push({
        check: 'retired',
        file,
        line: i + 1,
        detail: `"${hit[0]}" was retired (${rule.record}). It now means: ${rule.means}`,
      });
    }
  });
  return out;
}

/** A `prompt_file:` that points nowhere. */
export function missingPrompts(root = ROOT) {
  return promptInputs(root)
    .filter(({ prompt }) => !existsSync(join(root, prompt)))
    .map(({ workflow, prompt }) => ({
      check: 'prompt',
      file: `${WORKFLOWS}/${workflow}`,
      line: 0,
      detail: `prompt_file \`${prompt}\` does not exist`,
    }));
}

/** docs/AUTOMATION.md against the workflow folder and the shrinking baseline. */
export function automationIndex(names, automationText, baseline = AUTOMATION_UNDESCRIBED) {
  const out = [];
  const add = (file, detail) => out.push({ check: 'index', file, line: 0, detail });
  const rules = 'scripts/lib/doc-drift-rules.mjs';
  const described = (name) =>
    new RegExp(`(^|[^\\w-])${name}(\\.ya?ml)?([^\\w-]|$)`, 'm').test(automationText);
  for (const name of names) {
    if (described(name) || baseline.includes(name)) continue;
    add(
      'docs/AUTOMATION.md',
      `workflow \`${name}.yml\` has no row: add one in the PR that adds the workflow`,
    );
  }
  for (const name of baseline) {
    if (!names.includes(name)) {
      add(rules, `AUTOMATION_UNDESCRIBED names \`${name}\`, which is not a workflow: remove it`);
    } else if (described(name)) {
      add(
        rules,
        `\`${name}\` is described in docs/AUTOMATION.md now: remove it from AUTOMATION_UNDESCRIBED`,
      );
    }
  }
  return out;
}

/** Backup copies beside the instruction files (the root, `.claude/` and one level below it). */
export function backupCopies(root = ROOT) {
  const dirs = ['.', '.claude', ...list(root, '.claude').map((d) => `.claude/${d}`)];
  const detail = 'a stale copy of an instruction file: delete it, git history is the backup';
  return dirs.flatMap((dir) =>
    list(root, dir)
      .filter((name) => /\.bak(\b|-|$)/.test(name))
      .map((name) => ({ check: 'backup', file: posix.join(dir, name), line: 0, detail })),
  );
}

/** Every finding in the repo at `root`. */
export function checkDocDrift(root = ROOT) {
  const findings = [];
  const known = knownScripts(root);
  for (const file of instructionFiles(root)) {
    const text = read(root, file);
    findings.push(
      ...deadPaths(file, text, root),
      ...retiredTerms(file, text),
      ...deadScripts(file, text, known),
    );
  }
  findings.push(...missingPrompts(root));
  if (existsSync(join(root, 'docs/AUTOMATION.md'))) {
    const names = workflowFiles(root).map((f) => f.replace(/\.ya?ml$/, ''));
    findings.push(...automationIndex(names, read(root, 'docs/AUTOMATION.md')));
  }
  findings.push(...backupCopies(root));
  return findings;
}

function main() {
  const findings = checkDocDrift();
  for (const f of findings)
    console.log(`${f.check.padEnd(7)} ${f.file}${f.line ? `:${f.line}` : ''}  ${f.detail}`);
  console.log(
    findings.length
      ? `\n${findings.length} finding(s). Fix the doc, or record why in scripts/lib/doc-drift-rules.mjs.`
      : `check:doc-drift: ${instructionFiles().length} instruction files are in line with the repo.`,
  );
  return findings.length ? 1 : 0;
}

if (isMain(import.meta.url, process.argv[1])) runMain(main, { name: 'check-doc-drift' });
