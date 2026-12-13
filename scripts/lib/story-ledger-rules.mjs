// The rules that keep a story's public names permanent (spec
// docs/specs/2026-12-12-findable-pages.md §3.2, §4.3). A moment answers to its
// id, its slug and its ledger aliases, looked up in that order by the reader,
// then a video slug is tried. Two kinds of rule, both pure:
//   storyNameErrors     what must hold in any one tree (validate-content.mjs)
//   storyHistoryErrors  what must hold between a tree and the one it replaces
//                       (scripts/check-story-urls.mjs)
// `moments` are scripts/lib/seed-moments.mjs namedMoments(); `ledger` is
// loadLedger().
import { legacyKeysOf } from './moment-legacy-keys.mjs';
import { resolver } from './seed-moments.mjs';
import { STORY_SLUG_RE } from './story-slug.mjs';

const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const LEDGER = 'supabase/seed/story-ledger.mjs';

/** Errors in one tree's names. Each is `{ at, message }`. */
export function storyNameErrors({ moments, ledger, videoSlugs = [] }) {
  const errors = [];
  const err = (at, message) => errors.push({ at, message });
  const where = (m) => `${m.file}[${m.index}]`;
  const byId = new Map(moments.map((m) => [m.id, m]));
  const videos = new Set(videoSlugs);
  const eras = new Set(moments.map((m) => m.eraId));
  const bySlug = new Map();

  for (const m of moments) {
    if (!m.explicit) continue;
    const first = bySlug.get(m.slug);
    if (first)
      err(
        where(m),
        `slug "${m.slug}" is already the slug of ${where(first)}: a slug names one story`,
      );
    else bySlug.set(m.slug, m);
    if (!STORY_SLUG_RE.test(m.slug))
      err(where(m), `slug "${m.slug}" must be lower-case words joined by single dashes`);
  }
  for (const m of moments) if (!bySlug.has(m.slug)) bySlug.set(m.slug, m);

  for (const m of moments) {
    if (!m.explicit) continue;
    const other = byId.get(m.slug);
    if (other && other !== m) {
      err(
        where(m),
        `slug "${m.slug}" is the id of ${where(other)}: ids are looked up first, so this slug would open that story`,
      );
    }
    if (videos.has(m.slug))
      err(where(m), `slug "${m.slug}" is a video's slug: the story would hide the video's link`);
    if (Object.hasOwn(ledger.aliases, m.slug)) {
      err(
        where(m),
        `slug "${m.slug}" is a retired name (an alias of "${ledger.aliases[m.slug]}"): a retired name is never reused`,
      );
    }
    if (Object.hasOwn(ledger.gone, m.slug))
      err(
        where(m),
        `slug "${m.slug}" was withdrawn (ledger \`gone\`): a retired name is never reused`,
      );
  }

  for (const [name, target] of Object.entries(ledger.aliases)) {
    const at = `${LEDGER} aliases["${name}"]`;
    if (!NAME_RE.test(name)) err(at, 'is not a name a link can carry');
    const to = bySlug.get(target);
    if (!to) {
      err(
        at,
        `points at "${target}", which is not a live slug: an alias points straight at the story that answers for it`,
      );
    }
    const sameId = byId.get(name);
    if (to && sameId && sameId !== to) {
      err(
        at,
        `is also the id of ${where(sameId)}: ids are looked up first, so the old link would open that story. Change that headline`,
      );
    }
    if (Object.hasOwn(ledger.gone, name)) err(at, 'is also listed under `gone`');
    if (videos.has(name)) err(at, "is a video's slug: the alias would hide the video's link");
  }

  for (const [name, entry] of Object.entries(ledger.gone)) {
    const at = `${LEDGER} gone["${name}"]`;
    if (!NAME_RE.test(name)) err(at, 'is not a name a link can carry');
    if (!DAY_RE.test(String(entry?.on ?? '')) || !String(entry?.reason ?? '').trim()) {
      err(at, "needs `on: 'YYYY-MM-DD'` and a `reason`");
    }
    // Optional: the era the 410 page links back to.
    if (entry?.era !== undefined && !eras.has(entry.era))
      err(at, `era "${entry.era}" is not an era id`);
    if (byId.has(name))
      err(
        at,
        `is the id of ${where(byId.get(name))}: a withdrawn name is never reused. Change that headline`,
      );
    if (videos.has(name)) err(at, "is a video's slug");
  }
  return errors;
}

/** Every name a tree has published: `[{ name, kind, moment }]`. */
function publishedNames(tree) {
  // A row without a slug was only ever published under a rule-given one once
  // the ledger (and with it the effective slug) existed in that tree.
  return tree.moments.flatMap((m) => [
    { name: m.id, kind: 'id', moment: m },
    ...(m.explicit || tree.hasLedger ? [{ name: m.slug, kind: 'slug', moment: m }] : []),
  ]);
}

/**
 * Errors in what `head` does to the names `base` published. Each is
 * `{ name, message }`. Nothing here depends on what changed in between, only
 * on the two trees. `storedKeys(slug, aliases)` says whether other systems hold
 * frozen keys for a story (scripts/lib/moment-legacy-keys.mjs).
 */
export function storyHistoryErrors(base, head, { storedKeys = legacyKeysOf } = {}) {
  const errors = [];
  const now = resolver(head.moments, head.ledger);
  const gone = (name) => Object.hasOwn(head.ledger.gone, name);

  for (const { name, kind, moment } of publishedNames(base)) {
    if (!now.known(name)) {
      errors.push({
        name,
        message:
          `the ${kind} "${name}" (${moment.file}, "${String(moment.item?.title ?? '').slice(0, 48)}") no longer opens anything. ` +
          `Add it to \`aliases\` in ${LEDGER} with the slug that answers for it (\`npm run stamp:moments\` does this when it can tell), ` +
          'or to `gone` if the story was withdrawn',
      });
    }
  }
  for (const m of base.moments) {
    const viaId = now.resolve(m.id);
    const viaSlug = m.explicit || base.hasLedger ? now.resolve(m.slug) : null;
    if (viaId && viaSlug && viaId !== viaSlug) {
      errors.push({
        name: m.id,
        message: `the id "${m.id}" now opens "${viaId.slug}" but its slug "${m.slug}" opens "${viaSlug.slug}": one of two old links to the same story would open a different one`,
      });
    }
  }
  // `gone` is for a story that was withdrawn, never for one of a live story's
  // names: marking an old id `gone` while the slug still opens the story would
  // kill that link with every other rule satisfied.
  const leadingTo = new Map();
  for (const [name, target] of Object.entries(base.ledger.aliases))
    leadingTo.set(target, [...(leadingTo.get(target) ?? []), name]);
  for (const m of base.moments) {
    const published = m.explicit || base.hasLedger;
    const all = [
      ...new Set([m.id, ...(published ? [m.slug, ...(leadingTo.get(m.slug) ?? [])] : [])]),
    ];
    const withdrawn = all.filter((n) => gone(n) && !Object.hasOwn(base.ledger.gone, n));
    if (withdrawn.length === 0) continue;
    const alive = all.filter((n) => !gone(n)).find((n) => now.resolve(n));
    if (!alive) continue;
    for (const name of withdrawn) {
      errors.push({
        name,
        message:
          `"${name}" is listed under \`gone\` in ${LEDGER}, but its story is still live ("${alive}" opens "${now.resolve(alive).slug}"). ` +
          `A live story's old name is an alias: move it to \`aliases\` with that slug. \`gone\` is only for a story that was withdrawn`,
      });
    }
  }
  for (const [name, target] of Object.entries(base.ledger.aliases)) {
    if (gone(name)) continue;
    if (!Object.hasOwn(head.ledger.aliases, name)) {
      errors.push({
        name,
        message: `the alias "${name}" was removed from ${LEDGER}: an alias is permanent`,
      });
      continue;
    }
    const was = now.resolve(target);
    const is = now.resolve(head.ledger.aliases[name]);
    if (was && is && was !== is) {
      errors.push({
        name,
        message: `the alias "${name}" was re-pointed from "${target}" to another story ("${is.slug}")`,
      });
    }
  }
  // An alias says "the same story under an older name", and the frozen keys
  // follow it. Pointing one at a story that already existed would hand that
  // story the other's tidewatch records and review approvals.
  const was = resolver(base.moments, base.ledger);
  for (const m of base.moments) {
    const target = head.ledger.aliases[m.slug];
    const other = target === undefined ? undefined : was.bySlug.get(target);
    if (!other || other === m || !storedKeys(m.slug, base.ledger.aliases)) continue;
    errors.push({
      name: m.slug,
      message:
        `"${m.slug}" was made an alias of "${target}", a story that already existed. Other systems hold stored keys for "${m.slug}" ` +
        "(scripts/lib/moment-legacy-keys.mjs) and would read them as that story's. Keep both rows " +
        '(mark one `coveredBy` the other, so one page carries both), or withdraw the story with `gone`',
    });
  }
  for (const name of Object.keys(base.ledger.gone)) {
    if (!gone(name))
      errors.push({
        name,
        message: `"${name}" was withdrawn and must stay under \`gone\` in ${LEDGER}`,
      });
  }
  return errors;
}

/**
 * The aliases that would repair `head` where the row can still be told apart:
 * a headline edit moves the id but not the slug, a slug edit moves the slug
 * but not the id. `[{ name, slug }]`: names to add, and names already in the
 * ledger whose slug was renamed and that must now point at the new one. A row
 * whose id and slug both changed, or that was deleted, is not guessed at.
 */
export function missingAliases(base, head) {
  const now = resolver(head.moments, head.ledger);
  const out = [];
  for (const m of base.moments) {
    const hasSlug = m.explicit || base.hasLedger;
    const viaId = now.resolve(m.id);
    const viaSlug = hasSlug ? now.resolve(m.slug) : null;
    if (!now.known(m.id) && viaSlug) out.push({ name: m.id, slug: viaSlug.slug });
    if (hasSlug && !now.known(m.slug) && viaId) out.push({ name: m.slug, slug: viaId.slug });
  }
  // An alias must point straight at a live slug: follow a renamed slug to its new name.
  const all = { ...head.ledger.aliases, ...Object.fromEntries(out.map((a) => [a.name, a.slug])) };
  for (const [name, target] of Object.entries(head.ledger.aliases)) {
    let to = target;
    for (let hop = 0; hop < 8 && !now.bySlug.has(to) && Object.hasOwn(all, to); hop++) to = all[to];
    if (to !== target && now.bySlug.has(to)) out.push({ name, slug: to });
  }
  return out;
}
