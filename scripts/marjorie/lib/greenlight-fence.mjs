// What a Marjorie-greenlit build may change (#7505), pure. An allowlist: only
// code that decides how the reader looks and orders things. Pages, layouts,
// routes, config, stores, legal text, merch, chat, notifications and every new
// folder are outside it until someone adds them here on purpose.
import { isAustinAllowedPath } from './build-ticket.mjs';

export const MAX_FILES = 5;
export const MAX_LINES = 150;

const FOLDERS = [
  'apps/web/components/ui/',
  'apps/web/components/longlive/',
  ...['community', 'era', 'lib', 'moment', 'search', 'shell', 'threads', 'tracks'].map((d) => `packages/ui/src/reader/${d}/`),
];
const DISPLAY_LOGIC = /^packages\/experience\/src\/[^/]+$/;
// A word in a file or folder name that means the code does more than display.
const SENSITIVE = new Set(
  `account accounts action actions admin adapter advertisers affiliate analytics api auth awin baked beacon buyback chat client clown config consent cookie cookies
  db diag embed env feedback fixture fixtures form generated host inbox legal local login merch middleware mood network networks notification notifications notify payment
  privacy proxy push remote route secret secrets server session settings setup shop snapshot sources storage store submit subscribe supabase telemetry terms token tokens tracking webhook worker`
    .split(/\s+/)
    .filter(Boolean),
);
const words = (value) => value.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase().split(/[^a-z0-9]+/);
const sensitive = (value) => words(value).some((w) => SENSITIVE.has(w));

export function isFencedPath(value) {
  const p = String(value ?? '');
  if (!isAustinAllowedPath(p) || !/^[\w./-]+\.tsx?$/.test(p) || p.endsWith('.d.ts')) return false;
  const folder = FOLDERS.find((f) => p.startsWith(f));
  if (!folder && !DISPLAY_LOGIC.test(p)) return false;
  return !sensitive(p.slice(folder ? folder.length : 'packages/experience/src/'.length));
}

// Checked in the whole file as it would land, and in the lines it removes, so a
// file that already does one of these is refused even for an innocent edit.
const SOURCE = [
  ['the environment', /\bprocess\s*(?:\?\.|\.|\[)|[=(,]\s*process\b\s*(?:[;,)]|$)|import\.meta\b/m],
  ['server code', /['"`](?:use server|server-only|next\/(?:headers|server|cache)|node:[\w/]+)['"`]|\brequire\s*\(/],
  ['a script, frame or form tag', /<\s*(?:script|iframe|object|embed|form)\b|next\/script|createElement\(\s*['"`](?:script|iframe|object|embed|form)/i],
  ['raw HTML or evaluated code', /dangerouslySetInnerHTML|\b(?:inner|outer)HTML\b|insertAdjacentHTML|createContextualFragment|document\s*\.\s*write|\bsrcDoc\b|\beval\b\s*[(;,)]|\bFunction\s*\(|javascript:|data:text\/html/i],
  ['a network call', /\bfetch\b\s*[(;,)\]}.]|=\s*fetch\b|XMLHttpRequest|sendBeacon|\b(?:WebSocket|EventSource)\b|\baxios\b/],
  ['a database write', /supabase|\.from\(\s*['"`]|\.(?:insert|upsert|rpc)\s*\(/i],
  ['cookies', /\bdocument\s*\.\s*cookie|\bcookieStore\b/],
  ['hidden or computed names', /\b(?:globalThis|window|self|document)\s*(?:\?\.)?\[|\bReflect\s*\.|\.constructor\b|\bimport\s*\(\s*(?!['"])|\\u(?:00|\{0*)[4-7][0-9a-f]|\\x[4-7][0-9a-f]/i],
];
const HOST = /(?:(?:https?|wss?):)?\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)+)/gi;
const OWN_HOSTS = new Set(['longlivets.com', 'www.longlivets.com', 'www.w3.org']);
const IMPORT = /(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]+)['"]/g;

/** `patch` is the unified diff of one file, `source` the file at the PR's head. */
export function sourceProblems({ patch, source = '' }) {
  const lines = String(patch).split('\n');
  const pick = (mark) => lines.filter((l) => l.startsWith(mark)).map((l) => l.slice(1)).join('\n');
  const [added, removed] = [pick('+'), pick('-')];
  const found = SOURCE.filter(([, re]) => [source, added, removed].some((text) => re.test(text))).map(([name]) => name);
  if ([...added.matchAll(HOST)].some((m) => !OWN_HOSTS.has(m[1].toLowerCase()))) found.push('a new outside address');
  if ([...added.matchAll(IMPORT)].some((m) => sensitive(m[1]))) found.push('an import of sensitive code');
  return found;
}

const isTest = (p) => /\.(?:test|spec)\.[^/]+$|(?:^|\/)__tests__\//.test(String(p));
const namesOf = (files) => [...new Set(files.flatMap((f) => [f.filename, f.previous_filename].filter(Boolean)))];
function sizeProblems(files) {
  if (!files.length) return ['no changed files could be read'];
  const lines = files.reduce((sum, f) => sum + (f.additions || 0) + (f.deletions || 0), 0);
  return files.length > MAX_FILES || lines > MAX_LINES ? [`${files.length} files and ${lines} lines is over the ${MAX_FILES}-file, ${MAX_LINES}-line limit`] : [];
}

/** The build desk's own charter fence, for a ticket approved only through the Discord relay. */
export function deskProblems(files) {
  const outside = namesOf(files).filter((p) => !isAustinAllowedPath(p));
  return [...sizeProblems(files), ...(outside.length ? [`changes files outside the build desk's scope: ${outside.slice(0, 5).join(', ')}`] : [])];
}

/** `files` as REST `pulls/<n>/files` returns them. `head(path)` gives
 * `{ mode, source }` at the PR's head commit, or undefined. */
export function diffProblems(files, head = () => undefined) {
  const problems = sizeProblems(files);
  const outside = namesOf(files).filter((p) => !isFencedPath(p));
  if (outside.length) problems.push(`changes files outside the display code a greenlight covers: ${outside.slice(0, 5).join(', ')}`);
  if (problems.length) return problems; // nothing below can clear it, and it saves the lookups
  for (const f of files) {
    const gone = f.status === 'removed';
    if ((gone && isTest(f.filename)) || (f.previous_filename && isTest(f.previous_filename) && !isTest(f.filename))) problems.push(`${f.filename}: removes a test`);
    const at = gone ? { mode: '100644', source: '' } : head(f.filename);
    const moved = f.status === 'renamed' && !f.additions && !f.deletions;
    if (!at || (typeof f.patch !== 'string' && !moved)) problems.push(`${f.filename}: its contents could not be read`);
    else if (at.mode !== '100644') problems.push(`${f.filename}: not a plain file`);
    else problems.push(...sourceProblems({ patch: f.patch ?? '', source: at.source }).map((p) => `${f.filename}: touches ${p}`));
  }
  return problems;
}
