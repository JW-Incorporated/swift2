// Validate Vault seed content against the DB constraints and the timeline model
// BEFORE it is seeded — CI runs this so a bad row can't reach prod (the seed
// scripts write straight to the shared Supabase project). Pure file check: no
// DB, no secrets.
//
//   npm run validate:content
//
// Checks each item in supabase/seed/content/*.mjs:
//   - eraSlug is a real era (from eras-data.mjs)
//   - year is an int; month is 1..12
//   - category is one of the month_item CHECK values
//   - title present; snippet + moment.context within their DB CHECK caps
//     (all caps come from scripts/lib/content-caps.mjs — never re-typed here)
//   - confidence (optional) is a known level; moment.rumors entries carry
//     claim (<=400) + reportedBy + reportedOn (ISO) + status + url .... ERROR
//   - has at least one source (link-first model) ...................... WARN
//   - (year,month) falls within the era's month span so it renders ..... WARN
//     (matches monthsInEra(): inclusive of the partial start/end months)
//
// Also checks the non-month-scoped types (audit 2026-07-08 §4b) in
// supabase/seed/{releases,tours,theories,videos}/*.mjs:
//   - stable kebab slug, unique per type; known eraSlug
//   - enums (kind / confidence / outcome / source_type / media kind+rights)
//   - length caps mirroring the DB CHECKs and the audit §5 source-excerpt cap
//     — every number from scripts/lib/content-caps.mjs (DB_CAPS/POLICY_CAPS)
//   - >= 1 source on EVERY record (hard rule for the new types) ....... ERROR
//   - theories: confidence + outcome REQUIRED so nothing renders as fact
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  RUMOR_STATUSES,
  RUMOR_SOURCE_TIERS,
  LOCATION_SPECIFICITY,
  RESOLVED_RUMOR_STATUSES,
  slugify,
} from './lib/content-vocab.mjs';
import { SLUG_TO_ERA_ID } from './lib/longlive-sync-shared.mjs';
// Every length cap lives in ONE module — see the incident note at the top of
// scripts/lib/content-caps.mjs. Never hard-code a cap number in this file.
import { DB_CAPS, POLICY_CAPS } from './lib/content-caps.mjs';
// The moment sourcing gates + the two lists of records that predate them.
// Read the header of that file before touching either list.
import {
  SINGLE_OUTLET_LEGACY,
  TWO_OUTLET_CATEGORIES,
  UNSOURCED_LEGACY,
  classifySource,
  independentOutlets,
  exemptedBy,
  momentKey,
} from './lib/sourcing-gate.mjs';
import {
  blockingRumorRedlineViolations,
  blockingProseRedlineViolations,
  hasOfficialCitation,
  PROSE_REDLINE_LEGACY,
} from './lib/rumor-redlines.mjs';
import { trackConfirmTierFields } from './lib/track-confirm-tier.mjs';
import { PHOTO_HOST_LEGACY, hostOf as photoHostOf } from './lib/photo-host-gate.mjs';
import {
  REFUSED_CREDIT_LEGACY,
  REFUSED_PHOTO_LEGACY,
  isCitingSeedFile,
  refusedCitingFindings,
  refusedCreditMessage,
  refusedCredits,
  refusedOutletFindings,
  refusedSourceReason,
} from './lib/refused-outlet-gate.mjs';
import {
  VIDEO_PRESENTATION_EXCEPTIONS,
  videoPresentationErrors,
} from './lib/video-presentation-gate.mjs';
import {
  SURFACE_MEDIA_LEGACY,
  mediaCorpusErrors,
  merchMediaErrors,
  nonMomentMediaErrors,
  retiredSurfaceMediaKeys,
  socialInboxMediaErrors,
  surfaceMediaLegacyFindings,
  surfaceMediaPublicationVerdict,
} from './lib/moment-media-gate.mjs';
import { cardMediaRatchetFindings } from './lib/card-media-ratchet.mjs';
import { coveredByErrors } from './lib/covered-by.mjs';
import { loadTree } from './lib/seed-moments.mjs';
import { storyNameErrors } from './lib/story-ledger-rules.mjs';
import { textOnlyRatchetFindings } from './lib/text-only-ratchet.mjs';
import { loadKnownSmall, loadSeedFiles, wikimediaOriginalFindings } from './lib/wikimedia-original-gate.mjs';
import { CONFIG } from './content-engine/config.mjs';
import { runMain } from './lib/cli.mjs';
import { runwaySourceErrors } from './lib/runway-sources-gate.mjs';
import { publishedOnErrors } from './lib/published-on.mjs';
import { routeAuthor } from './copy-desk/routing.mjs';

async function main() {
const here = dirname(fileURLToPath(import.meta.url));
const seed = join(here, '..', 'supabase', 'seed');

// Keep in sync with the month_item.category CHECK constraint (migrations).
const CATEGORIES = new Set([
  'sighting',
  'fashion',
  'relationship',
  'tour',
  'business',
  'music',
  'release',
  'video',
]);

// Keep in sync with ContentItem.significance (apps/web/lib/longlive/types.ts)
// and the month_item.significance CHECK constraint (migrations). Found in
// review (2026-07-18): the sync script silently drops an unrecognized
// significance value to "routine" (defensive, correct for the generator),
// but with no validator check here that meant a typo like 'defineing'
// passed CI clean and silently lost the item's prominence — exactly the
// failure mode this field exists to prevent. This makes it a hard error.
const SIGNIFICANCE_VALUES = new Set(['defining', 'notable']);

// Keep in sync with packages/shared/src/vault-types.ts + the new-type
// migration CHECK constraints.
const RELEASE_KINDS = new Set(['album', 'rerecording', 'ep', 'deluxe', 'single', 'live']);
const VIDEO_KINDS = new Set([
  // Works she made or headlined.
  'music_video',
  'lyric_video',
  'short_film',
  'tour_film',
  'documentary',
  'performance',
  'visualizer',
  // Appearances — her, as herself, in someone else's programming (2026-08-12).
  'interview',
  'award_speech',
  'speech',
  'press_event',
]);
const THEORY_KINDS = new Set(['easter_egg', 'theory']);
const THEORY_CONFIDENCE = new Set([
  'official',
  'confirmed_interview',
  'reputable_reporting',
  'strong_fan_consensus',
  'plausible',
  'clowning',
  'disproven',
  'joke_meme',
]);
const THEORY_OUTCOMES = new Set([
  'confirmed',
  'partially_confirmed',
  'pending',
  'debunked',
  'abandoned',
  'unfalsifiable',
]);
const SOURCE_TYPES = new Set([
  'official',
  'interview',
  'reputable_press',
  'chart_database',
  'awards_database',
  'fashion_database',
  'fan_forum',
  'wiki',
  'social',
  'video',
  'image_source',
]);
const MEDIA_KINDS = new Set(['oembed', 'owned', 'hotlink_legacy']);
const MEDIA_RIGHTS = new Set(['platform_tos', 'licensed', 'hotlink_legacy']);

// Keep in sync with LensId (apps/web/lib/longlive/types.ts) and
// VALID_THREAD_IDS (sync-longlive-content.mjs). An unknown value here is
// always an authoring typo — sync-longlive-content.mjs silently drops
// unknown threadIds so a bad build doesn't ship broken JS, but that means a
// typo would otherwise fail closed (item just doesn't join the thread) with
// no signal. Catching it here as a hard error is what gives that signal.
const THREAD_IDS = new Set([
  'love-story',
  'fashion',
  'taylors-version',
  'easter-eggs',
  'hidden-clues',
  'the-proposal',
]);

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
// audit §5 — hard cap on verbatim source excerpts
const EXCERPT_CAP = POLICY_CAPS.sourceExcerpt;

const monthIndex = (y, m) => y * 12 + (m - 1);

const { eras } = await import(pathToFileURL(join(seed, 'eras-data.mjs')).href);
const eraSpan = new Map(
  eras.map((e) => [
    e.slug,
    {
      lo: monthIndex(+e.start_date.slice(0, 4), +e.start_date.slice(5, 7)),
      hi: monthIndex(+e.end_date.slice(0, 4), +e.end_date.slice(5, 7)),
    },
  ]),
);

const contentDir = join(seed, 'content');
let errors = 0;
let warnings = 0;
let checked = 0;
const seenSurfaceMediaKeys = new Set();
const exactSurfaceMediaGaps = new Set();

const contentFiles = readdirSync(contentDir)
  .filter((f) => f.endsWith('.mjs') && !f.startsWith('_'))
  .sort();
const loaded = [];
for (const file of contentFiles) {
  const mod = await import(pathToFileURL(join(contentDir, file)).href);
  loaded.push({ file, data: mod.default });
}

for (const finding of mediaCorpusErrors(loaded)) {
  const at = finding.file == null ? 'scripts/lib/moment-media-gate.mjs' : `${finding.file}[${finding.index}]`;
  console.error(`ERROR ${at}: ${finding.message}`);
  errors += 1;
}

for (const finding of cardMediaRatchetFindings(loaded)) {
  console.error(`ERROR scripts/lib/card-media-ratchet.mjs: ${finding.message}`);
  errors += 1;
}

// Story names (docs/specs/2026-12-12-findable-pages.md §3.2, §4.3): a slug is a
// story's permanent public name, so it must be well-formed, its own, not a
// video's, and never a retired name; the ledger must point only at live
// stories. A row with no slug yet is only a warning: the stamper writes it
// (scripts/stamp-moments.mjs), and until then the rule's slug stands in.
// What a change does to names already published is scripts/check-story-urls.mjs.
// A row another story covers (`coveredBy`, spec §4.4) must name a live story
// that has its own page.
{
  const storyTree = await loadTree();
  for (const { at, message } of [...storyNameErrors(storyTree), ...coveredByErrors(storyTree.moments)]) {
    console.error(`ERROR ${at}: ${message}`);
    errors += 1;
  }
  const unstamped = storyTree.moments.filter((m) => !m.explicit);
  if (unstamped.length > 0) {
    const sample = unstamped.slice(0, 3).map((m) => `${m.file}[${m.index}] -> ${m.slug}`).join('; ');
    console.warn(`WARN  ${unstamped.length} moment(s) have no slug yet (${sample}). Run \`npm run stamp:moments\`.`);
    warnings += 1;
  }
}

// Every real `moment:vault-<eraId>-<slug>` id the sync script would generate
// — same id-derivation the sync script uses (title -> slugify, eraSlug ->
// SLUG_TO_ERA_ID mapping) so `relatedIds` can be checked for real resolution,
// not just shape. Found in review (2026-07-19): a wrong eraId prefix
// (vault-tortured-poets-... instead of vault-ttpd-...) shipped silently,
// since relatedIds resolution is best-effort at runtime and never errors.
const validMomentIds = new Set();
for (const { data } of loaded) {
  const fileEra = data?.eraSlug;
  for (const it of Array.isArray(data?.items) ? data.items : []) {
    const eraSlug = it.eraSlug ?? fileEra;
    if (!eraSlug || !it.title) continue;
    const eraId = SLUG_TO_ERA_ID[eraSlug] ?? eraSlug;
    validMomentIds.add(`vault-${eraId}-${slugify(it.title)}`);
  }
}

// Every moment key the corpus actually contains, so a grandfather entry that
// no longer matches anything (record deleted, or title rewritten) fails loudly
// instead of becoming an exemption that silently applies to nothing.
const seenMomentKeys = new Set();

// Every off-allowlist photo host the corpus actually uses, for the
// PHOTO_HOST_LEGACY ratchet below (scripts/lib/photo-host-gate.mjs).
const seenPhotoHosts = new Set();

// Every grandfathered refused-outlet photo credit the corpus still carries, for
// the REFUSED_CREDIT_LEGACY ratchet below (scripts/lib/refused-outlet-gate.mjs).
const seenRefusedCredits = new Set();

for (const { file, data } of loaded) {
  const fileEra = data?.eraSlug;
  const rows = data?.items;
  if (!Array.isArray(rows)) {
    console.error(`ERROR ${file}: default export has no items[] array`);
    errors += 1;
    continue;
  }
  rows.forEach((it, i) => {
    checked += 1;
    const eraSlug = it.eraSlug ?? fileEra;
    const at = `${file}[${i}] "${String(it.title ?? '').slice(0, 42)}"`;
    const err = (msg) => {
      console.error(`ERROR ${at}: ${msg}`);
      errors += 1;
    };
    const warn = (msg) => {
      console.warn(`WARN  ${at}: ${msg}`);
      warnings += 1;
    };

    if (!eraSlug) err('missing eraSlug (not on item or file)');
    else if (!eraSpan.has(eraSlug)) err(`unknown eraSlug "${eraSlug}"`);
    if (!Number.isInteger(it.year)) err(`year is not an integer (${it.year})`);
    if (!(Number.isInteger(it.month) && it.month >= 1 && it.month <= 12))
      err(`month out of 1..12 (${it.month})`);
    // Future-dated moment (t_187359e9, 2026-09-06 founder escalation): the
    // deterministic CIE checker (fact.claim-risk / numeric-date.mjs) already
    // flags a moment dated after today, but only as a nightly-scan finding
    // that can sit unread for days — that is exactly how
    // florida-orchestra-taylor-swift-symphony-era-mahaffey (dated 2026-09-12,
    // authored 2026-09-06) reached `main` and the live site. This file's
    // items record things that happened, so a date in the future relative to
    // the CI run is always an authoring error (wrong date, or an event
    // written up before it occurred) — block it at merge time instead of
    // relying on a scan someone has to notice.
    if (
      Number.isInteger(it.year) &&
      Number.isInteger(it.month) &&
      it.month >= 1 &&
      it.month <= 12
    ) {
      const d = Number.isInteger(it.day) && it.day >= 1 && it.day <= 31 ? it.day : 1;
      const itemDate = Date.UTC(it.year, it.month - 1, d);
      const todayUtc = Date.UTC(
        new Date().getUTCFullYear(),
        new Date().getUTCMonth(),
        new Date().getUTCDate(),
      );
      if (itemDate > todayUtc)
        err(
          `dated in the future (${it.year}-${String(it.month).padStart(2, '0')}-${String(d).padStart(2, '0')}, today is ${new Date().toISOString().slice(0, 10)}) — confirm the event has actually happened and fix the date, or remove/hold this item until it has`,
        );
    }
    for (const problem of publishedOnErrors(it)) err(problem);
    if (!CATEGORIES.has(it.category))
      err(`category "${it.category}" not in ${[...CATEGORIES].join('|')}`);
    if (!it.title) err('missing title');
    if ((it.snippet ?? '').length > DB_CAPS['month_item.snippet'])
      err(`snippet ${it.snippet.length} > ${DB_CAPS['month_item.snippet']} (DB CHECK)`);
    // Raised 2000 -> 4000 on 2026-07-22 (founder decision) together with
    // supabase/migrations/20260722120000_moment_context_4000.sql. Both numbers
    // now come from scripts/lib/content-caps.mjs, whose test parses the
    // migration SQL — they physically cannot desync any more. (If this gate
    // were looser than the DB, a seed would pass CI and then fail at insert;
    // tighter, and authors are blocked by a limit that no longer exists.)
    if ((it.moment?.context ?? '').length > DB_CAPS['moment.context'])
      err(`moment.context ${it.moment.context.length} > ${DB_CAPS['moment.context']} (DB CHECK)`);

    // --- redline scan on prose fields (2026-08-26, #1967) -------------------
    // blockingRumorRedlineViolations below only ever sees moment.rumors[] — a
    // redline claim smuggled into moment.context or snippet (an authoring
    // mistake, or an indirect prompt injection off a fetched page, #1966) had
    // NO merge gate at all. Scan both prose fields the same way, item-level
    // fail-closed: an official-domain citation is required to clear a hit,
    // because prose carries no per-claim sourceTier for RR4's logic to test.
    {
      const citeUrls = [
        it.sourceUrl,
        ...(Array.isArray(it.moment?.sources) ? it.moment.sources.map((s) => s?.url) : []),
      ].filter(Boolean);
      const officialCited = hasOfficialCitation(citeUrls);
      const proseKey = momentKey(file, it);
      const grandfathered = exemptedBy(PROSE_REDLINE_LEGACY, file, it);
      for (const [field, text] of [
        ['snippet', it.snippet],
        ['moment.context', it.moment?.context],
      ]) {
        for (const v of blockingProseRedlineViolations(text, { hasOfficialSource: officialCited })) {
          const msg = `${field} [${v.rule}] ${v.title} — ${v.evidence} FIX: ${v.fix}`;
          if (grandfathered) warn(`${msg} (grandfathered as ${proseKey} — fix or dispute, then delete that entry from PROSE_REDLINE_LEGACY in scripts/lib/rumor-redlines.mjs)`);
          else err(msg);
        }
      }
    }

    // --- sourcing (2026-08-11) --------------------------------------------
    // Typed records have hard-failed with no sources since the audit; moments
    // only ever warned, and 45 of them were shipping to production with
    // nothing behind them on a site whose whole proposition is receipts.
    // Both gates below are ERRORS with a shrinking grandfather list —
    // see the long note at the top of scripts/lib/sourcing-gate.mjs.
    // null for a row with no slug of its own: never exempt, never counted as
    // the row a list entry stands for (scripts/lib/sourcing-gate.mjs).
    const key = momentKey(file, it);
    if (key) seenMomentKeys.add(key);
    const hasSource = Boolean(it.sourceUrl) || it.moment?.sources?.length > 0;
    const grandfathered = exemptedBy(UNSOURCED_LEGACY, file, it);
    if (!hasSource && !grandfathered)
      err(
        'no sourceUrl and no moment.sources — every moment needs at least one source (link-first model)',
      );
    else if (!hasSource)
      warn(`no sources; grandfathered as ${key} — source it and delete that entry`);
    // Having sources is not enough — at least one must be USABLE (a real,
    // parseable web URL). Without this, `sourceUrl: 'not a url'` or a
    // sources array of empty objects satisfies the minimum while citing
    // nothing (Codex review of #2036; measured: no current record trips it).
    if (hasSource) {
      const cites = [
        ...(it.sourceUrl ? [{ url: it.sourceUrl }] : []),
        ...(Array.isArray(it.moment?.sources) ? it.moment.sources : []),
      ];
      if (cites.every((s) => classifySource(s).role === 'unusable'))
        err(
          'sources present but none is usable — every citation must be a real http(s) URL (see classifySource in scripts/lib/sourcing-gate.mjs)',
        );
    }
    // The ratchet: a listed record that HAS been sourced must leave the list,
    // or the list quietly becomes a permanent exemption nobody rechecks.
    if (hasSource && grandfathered)
      err(
        `listed in UNSOURCED_LEGACY as ${key} but now has sources — delete that entry from scripts/lib/sourcing-gate.mjs`,
      );

    // "relationship and business items need two independent outlet sources"
    // (docs/content-ops/editorial-voice-and-pipeline.md) had no implementation
    // anywhere until today. 143 of the 164 records in those two categories
    // already met it; the 21 that did not are listed in SINGLE_OUTLET_LEGACY.
    if (TWO_OUTLET_CATEGORIES.has(it.category) && hasSource) {
      const outlets = independentOutlets(it.moment?.sources);
      const listed = exemptedBy(SINGLE_OUTLET_LEGACY, file, it);
      if (outlets < 2 && !listed)
        err(
          `${it.category} item has ${outlets} independent outlet(s) — this category requires two (wiki/forum/social citations, video-platform links like YouTube, and taylorswift.com all count ZERO toward them — issue #2036; cite real press)`,
        );
      else if (outlets < 2)
        warn(`only ${outlets} independent outlet(s); grandfathered as ${key}`);
      if (outlets >= 2 && listed)
        err(
          `listed in SINGLE_OUTLET_LEGACY as ${key} but now has ${outlets} independent outlets — delete that entry from scripts/lib/sourcing-gate.mjs`,
        );
    }

    // A first-party YouTube upload is a watchable primary artifact, not merely
    // a citation. The feed/detail player is driven only by item.video or
    // moment.video, so require that explicit association before a story ships.
    // A narrow exception is allowed only when its reason is visible in seed
    // review; generic YouTube citations may still be fan archives and do not
    // enter this gate unless their source_type is official.
    const videoException = it.videoPresentationException ?? it.moment?.videoPresentationException;
    if (videoException != null && !VIDEO_PRESENTATION_EXCEPTIONS.has(videoException))
      err(
        `videoPresentationException "${videoException}" not in ${[...VIDEO_PRESENTATION_EXCEPTIONS].join('|')} — exceptions must be explicit and reviewable`,
      );
    for (const message of videoPresentationErrors({
      sources: it.moment?.sources,
      video: it.video ?? it.moment?.video,
      videoPresentationException: videoException,
    })) {
      err(message);
    }

    // --- photo host allowlist (2026-08-24, issue #1968) --------------------
    // CONFIG.hostAllowlist was enforced only in image-liveness.mjs, a
    // post-hoc Karen finding that never blocked a merge — a photo hotlinked
    // from an attacker-controlled host reached the seed and the live page
    // with nothing to stop it. This is the blocking gate: any photo host that
    // is neither on CONFIG.hostAllowlist nor grandfathered in
    // PHOTO_HOST_LEGACY (scripts/lib/photo-host-gate.mjs) is a hard error.
    const photoUrls = [
      ...(it.thumbnailUrl ? [it.thumbnailUrl] : []),
      ...(it.moment?.photos ?? []).map((p) => p?.url).filter(Boolean),
    ];
    for (const url of photoUrls) {
      const host = photoHostOf(url);
      if (!host) {
        err(`photo url "${url}" is not a parseable URL`);
        continue;
      }
      if (CONFIG.hostAllowlist.includes(host)) continue;
      if (PHOTO_HOST_LEGACY.has(host)) {
        seenPhotoHosts.add(host);
        continue;
      }
      err(
        `photo host "${host}" is not on CONFIG.hostAllowlist and not grandfathered in PHOTO_HOST_LEGACY (scripts/lib/photo-host-gate.mjs) — vet the host and add it to one of those lists, or re-source the photo from a reputable host`,
      );
    }

    // --- refused outlets (2026-12-12) ---------------------------------------
    // A gossip tabloid is never a source: not as the row's link, one of its
    // sources, a rumour's reporter, or a photo credit. The outlets are the one
    // shared list (packages/shared/src/refused-outlets.ts); where to look in a
    // row is scripts/lib/refused-outlet-gate.mjs. Hard errors: a warning here
    // is how 43 stories came to cite one.
    for (const message of refusedOutletFindings(it)) err(message);
    for (const { credit, key } of refusedCredits(file, it)) {
      if (key !== null && REFUSED_CREDIT_LEGACY.has(key)) seenRefusedCredits.add(key);
      else err(refusedCreditMessage(credit));
    }

    // Shoppable products (moment.products — see Product in
    // apps/web/lib/longlive/types.ts). Hard errors, not warnings: a malformed
    // row is silently dropped by sync-longlive-content.mjs's productsFrom()
    // (fails closed, nothing broken ships), so — same reasoning as threadIds
    // — this check is the only loud signal an authoring mistake gets.
    if (it.moment?.products != null) {
      if (!Array.isArray(it.moment.products)) err('moment.products must be an array');
      else
        it.moment.products.forEach((p, pi) => {
          const pAt = `products[${pi}]`;
          if (!p || typeof p !== 'object') return err(`${pAt} is not an object`);
          for (const field of ['brand', 'item', 'retailer', 'url']) {
            if (!(typeof p[field] === 'string' && p[field].trim())) err(`${pAt} missing required string "${field}"`);
          }
          if (typeof p.url === 'string' && p.url && !/^https:\/\//.test(p.url)) err(`${pAt} url must be a direct https product page (got "${p.url}")`);
          // Search-page heuristic: a /search path segment or a classic search
          // query key. Deliberately NOT matching a bare `s=` param — boutiques
          // legitimately use ?s= for size/SKU on product pages.
          if (typeof p.url === 'string' && /\/search\b|[?&](q|query|search|keyword|searchterm)=/i.test(p.url)) err(`${pAt} url looks like a SEARCH page, not a product detail page — shop links must point at the exact product`);
          if (typeof p.retailer === 'string' && p.retailer && !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(p.retailer)) err(`${pAt} retailer "${p.retailer}" must be a bare lowercase hostname (e.g. "ralphlauren.com") — it is the affiliate-routing key`);
          // retailer is the affiliate-routing key buildShopUrl() will branch
          // on — silent drift from the url's real host (copy a row, edit the
          // url, forget retailer) would wrap the link for the WRONG partner
          // program once affiliate goes live, with every gate green. So the
          // two must agree at authoring time: retailer equals the url host
          // (minus www.) or a parent domain of it (us.louisvuitton.com ↔
          // louisvuitton.com).
          if (typeof p.url === 'string' && typeof p.retailer === 'string' && /^https:\/\//.test(p.url) && p.retailer) {
            try {
              const host = new URL(p.url).hostname.toLowerCase().replace(/^www\./, '');
              if (host !== p.retailer && !host.endsWith(`.${p.retailer}`)) err(`${pAt} retailer "${p.retailer}" does not match the url's host "${host}" — the affiliate-routing key must agree with the actual link destination`);
            } catch {
              err(`${pAt} url "${p.url}" is not a parseable URL`);
            }
          }
          if (p.price != null && !(typeof p.price === 'string' && p.price.trim())) err(`${pAt} price must be a non-empty display string (e.g. "$319.99") when present`);
          if (p.inStock != null && typeof p.inStock !== 'boolean') err(`${pAt} inStock must be a boolean when present`);
          if (p.isAlternative != null && typeof p.isAlternative !== 'boolean') err(`${pAt} isAlternative must be a boolean when present`);
          if (p.isAlternative === true && !(typeof p.altNote === 'string' && p.altNote.trim())) err(`${pAt} isAlternative:true requires a non-empty altNote explaining why this isn't the exact piece`);
          if (p.altNote != null && p.altNote.length > POLICY_CAPS.productAltNote)
            err(`${pAt} altNote ${p.altNote.length} > ${POLICY_CAPS.productAltNote}`);
          if (p.imageUrl != null && !(typeof p.imageUrl === 'string' && /^https:\/\//.test(p.imageUrl))) err(`${pAt} imageUrl must be a non-empty https URL when present`);
        });
    }

    if (it.threadIds != null) {
      if (!Array.isArray(it.threadIds)) err('threadIds must be an array');
      else
        for (const t of it.threadIds) {
          if (!THREAD_IDS.has(t))
            err(`threadIds contains unknown thread "${t}" — not in ${[...THREAD_IDS].join('|')}`);
        }
    }

    if (it.relatedIds != null) {
      if (!Array.isArray(it.relatedIds)) err('relatedIds must be an array');
      else
        for (const rid of it.relatedIds) {
          if (typeof rid !== 'string' || !rid.startsWith('moment:')) continue; // motif:/egg:/rel:/song: resolve elsewhere, not checked here
          const id = rid.slice('moment:'.length);
          if (!validMomentIds.has(id))
            err(`relatedIds references "${rid}" which doesn't resolve to any real moment id — dead cross-link (resolution is best-effort at runtime and never errors, so this is the only thing that catches a wrong id)`);
        }
    }

    if (it.significance != null && !SIGNIFICANCE_VALUES.has(it.significance)) {
      err(
        `significance "${it.significance}" not in ${[...SIGNIFICANCE_VALUES].join('|')} — a typo here silently loses the item's prominence`,
      );
    }

    // Persona byline (copy-desk spec §3): the category must be routable and an
    // optional explicit `author` override must be a real persona slug.
    try {
      routeAuthor({ surface: 'month_item', category: it.category, override: it.author });
    } catch (e) {
      err(`${e.message} — extend packages/experience/src/copy-desk/routing.ts in the same PR`);
    }

    // photosReviewed (OPTIONAL, 2026-09-05, #762): a note only. Since
    // 2026-09-06 it waives nothing — neither this gate (momentMediaErrors
    // ignores it) nor content.top-of-feed-photo. A published moment always
    // needs authored media; no verifiable image means the item is not emitted.
    if (it.photosReviewed != null && !(typeof it.photosReviewed === 'string' && it.photosReviewed.trim()))
      err('photosReviewed must be a non-empty string reason when present');

    // Rumor tier (2026-07-19). The sync script drops anything malformed
    // (fail-closed: an unattributed rumor never renders), so every drop
    // condition must be a hard error here or the rumor just vanishes. The
    // checks mirror rumorsFrom() (RUMOR_STATUSES is imported from the same
    // module, and string fields are TRIMMED before the presence check —
    // review found a whitespace-only claim passed a bare truthiness check
    // here while the generator dropped it). Both fields are read from both
    // placements, same as the sync script.
    const confidence = it.confidence ?? it.moment?.confidence;
    if (confidence != null && !THEORY_CONFIDENCE.has(confidence)) {
      err(
        `confidence "${confidence}" not a known level — a typo here silently drops the rumor banner and the claim renders as fact`,
      );
    }
    // Embedded social post (moment.socialPost — SocialPost in types.ts,
    // issue #1074). Validated here because the generator DROPS a malformed one
    // silently, which is correct for the generator and invisible to everyone
    // else: the page would simply render without the post it is about, exactly
    // the gap this field exists to close.
    const sp = it.moment?.socialPost ?? it.socialPost;
    if (sp != null) {
      if (typeof sp !== 'object' || Array.isArray(sp)) err('moment.socialPost must be an object');
      else {
        if (sp.platform !== 'instagram')
          err(`socialPost.platform "${sp.platform}" unsupported (only 'instagram')`);
        if (typeof sp.shortcode !== 'string' || !/^[A-Za-z0-9_-]+$/.test(sp.shortcode))
          err(`socialPost.shortcode "${sp.shortcode}" is not a bare Instagram shortcode`);
        // A full URL here is the easy mistake, and it produces a working-looking
        // seed that generates a broken embed src.
        if (typeof sp.shortcode === 'string' && sp.shortcode.includes('/'))
          err('socialPost.shortcode must be the id only, not the full permalink');
        if (typeof sp.label !== 'string' || !sp.label.trim())
          err('socialPost.label is required — it is all a reader sees before opting into the embed');
        if (sp.postedOn != null && !/^\d{4}-\d{2}-\d{2}$/.test(String(sp.postedOn)))
          err(`socialPost.postedOn "${sp.postedOn}" must be YYYY-MM-DD`);
      }
    }

    const rumors = it.moment?.rumors ?? it.rumors;
    if (rumors != null) {
      if (!Array.isArray(rumors)) err('moment.rumors must be an array');
      else
        rumors.forEach((r, ri) => {
          const rAt = `rumors[${ri}]`;
          if (!r || typeof r !== 'object') return err(`${rAt} is not an object`);
          const trimmed = (v) => (typeof v === 'string' ? v.trim() : '');
          if (!trimmed(r.claim)) err(`${rAt} missing claim`);
          if ((r.claim ?? '').length > POLICY_CAPS.rumorText)
            err(`${rAt} claim ${r.claim.length} > ${POLICY_CAPS.rumorText}`);
          if (!trimmed(r.reportedBy))
            err(`${rAt} missing reportedBy — every rumor names who reported it`);
          if (!ISO_DATE_RE.test(trimmed(r.reportedOn)))
            err(`${rAt} reportedOn "${r.reportedOn}" is not YYYY-MM-DD — every rumor is dated`);
          else {
            // Shape isn't enough: '2026-13-05' matches \d{2} but renders a
            // broken attribution line. Round-trip through UTC Date to reject
            // out-of-range months/days and rolled-over dates alike.
            const iso = trimmed(r.reportedOn);
            const d = new Date(`${iso}T00:00:00Z`);
            if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso)
              err(`${rAt} reportedOn "${iso}" is not a real calendar date`);
          }
          if (!RUMOR_STATUSES.has(r.status))
            err(`${rAt} status "${r.status}" not in ${[...RUMOR_STATUSES].join('|')}`);
          if (!/^https?:\/\//.test(trimmed(r.url))) err(`${rAt} url is not an http(s) link`);
          if ((r.note ?? '').length > POLICY_CAPS.rumorText)
            err(`${rAt} note ${r.note.length} > ${POLICY_CAPS.rumorText}`);

          // --- lifecycle integrity (2026-07-20, rumor-pipeline.md) ---------
          // A settled claim must carry the citation that settled it. Without
          // this a bot could promote a rumor to "Since confirmed" on its own
          // say-so, which is exactly the failure the rumor system exists to
          // prevent.
          if (RESOLVED_RUMOR_STATUSES.has(r.status)) {
            const res = r.resolution;
            if (!res || typeof res !== 'object') {
              err(`${rAt} status "${r.status}" requires a resolution { on, url, outlet } — a promotion without a citation is an opinion`);
            } else {
              if (!ISO_DATE_RE.test(trimmed(res.on)))
                err(`${rAt} resolution.on "${res.on}" is not YYYY-MM-DD`);
              if (!/^https?:\/\//.test(trimmed(res.url)))
                err(`${rAt} resolution.url is not an http(s) link — cite what settled it`);
              if (!trimmed(res.outlet)) err(`${rAt} resolution.outlet is required`);
              if ((res.note ?? '').length > POLICY_CAPS.rumorText)
                err(`${rAt} resolution.note ${res.note.length} > ${POLICY_CAPS.rumorText}`);
            }
          } else if (r.resolution != null) {
            err(`${rAt} has a resolution but status is "${r.status}" — only confirmed/debunked resolve`);
          }

          if (r.lastCheckedOn != null && !ISO_DATE_RE.test(trimmed(r.lastCheckedOn)))
            err(`${rAt} lastCheckedOn "${r.lastCheckedOn}" is not YYYY-MM-DD`);
          if (r.sourceTier != null && !RUMOR_SOURCE_TIERS.has(r.sourceTier))
            err(`${rAt} sourceTier "${r.sourceTier}" not in ${[...RUMOR_SOURCE_TIERS].join('|')}`);

          // The privacy matrix, made machine-checkable. An UNRESOLVED claim is
          // speculation by definition, so it is capped at region level — the
          // "expected at the Bowery Hotel" case. Once a claim is confirmed it
          // is a documented event and venue level is fine.
          if (r.locationSpecificity != null) {
            if (!LOCATION_SPECIFICITY.has(r.locationSpecificity))
              err(`${rAt} locationSpecificity "${r.locationSpecificity}" not in ${[...LOCATION_SPECIFICITY].join('|')} (there is no 'address' level — L3 is never publishable)`);
            else if (
              r.locationSpecificity !== 'region' &&
              !RESOLVED_RUMOR_STATUSES.has(r.status)
            )
              err(`${rAt} locationSpecificity "${r.locationSpecificity}" on an unresolved rumor — speculative location is capped at 'region' (privacy-redlines.md Never-OK #1). Coarsen the claim or drop it.`);
          }

          // --- Rumor Desk privacy redlines (2026-08-11) --------------------
          // The deterministic half of the judgment rules — security
          // arrangements, health/body, minors, relationship prognosis,
          // accusations — which the 2026-07-25 auto-merge decision record
          // named as the exposure it was accepting and prescribed exactly this
          // remedy for. Rules live in scripts/lib/rumor-redlines.mjs and bind
          // in two places: the BLOCKING subset here (a violating seed cannot
          // merge, which is the only form of enforcement that helps when
          // content auto-merges with no human read), and every rule as a Karen
          // finding via scripts/content-engine/checkers/rumor-redline.mjs
          // (which catches what is already live).
          //
          // Only the blocking subset runs here, and a rule is blocking only
          // when its remedy is mechanical: relabel a field, add a field, or
          // drop an inadmissible claim. Judgment-shaped rules stay advisory.
          for (const v of blockingRumorRedlineViolations(r, { category: it.category })) {
            err(`${rAt} [${v.rule}] ${v.title} — ${v.evidence} FIX: ${v.fix}`);
          }
        });
    }

    const span = eraSpan.get(eraSlug);
    if (span && Number.isInteger(it.year) && Number.isInteger(it.month)) {
      const mi = monthIndex(it.year, it.month);
      if (mi < span.lo || mi > span.hi)
        warn(
          `${it.year}-${String(it.month).padStart(2, '0')} is outside era "${eraSlug}" span — renders under its own section but check the date`,
        );
    }
  });
}

// The other half of the ratchet. Above, a grandfathered record that got sourced
// is an error so the entry gets deleted. Here, an entry matching NO record is
// an error too — otherwise deleting or retitling a record leaves behind a line
// that looks like a live exemption, and the next reader trusts a list that has
// quietly stopped describing the corpus.
for (const [label, list, home] of [
  ['UNSOURCED_LEGACY', UNSOURCED_LEGACY, 'scripts/lib/sourcing-gate.mjs'],
  ['SINGLE_OUTLET_LEGACY', SINGLE_OUTLET_LEGACY, 'scripts/lib/sourcing-gate.mjs'],
  // Same key, same ratchet: without this a redline exemption whose moment was
  // deleted stayed on the list, ready to exempt whatever took the name next.
  ['PROSE_REDLINE_LEGACY', PROSE_REDLINE_LEGACY, 'scripts/lib/rumor-redlines.mjs'],
]) {
  for (const key of list) {
    if (seenMomentKeys.has(key)) continue;
    console.error(
      `ERROR ${home}: ${label} lists "${key}", which matches no moment — the record was deleted or its slug changed; delete the entry`,
    );
    errors += 1;
  }
}

// Same ratchet for PHOTO_HOST_LEGACY: a listed host no photo in the corpus
// uses any more must be removed, or the list quietly stops describing the
// corpus (scripts/lib/photo-host-gate.mjs).
for (const host of PHOTO_HOST_LEGACY) {
  if (seenPhotoHosts.has(host)) continue;
  console.error(
    `ERROR scripts/lib/photo-host-gate.mjs: PHOTO_HOST_LEGACY lists "${host}", which no photo in the corpus uses — delete the entry`,
  );
  errors += 1;
}

// Same ratchet for REFUSED_CREDIT_LEGACY, plus one line that says the list is
// still open: each entry is a photo credited to a refused outlet that is
// waiting on a decision (scripts/lib/refused-outlet-gate.mjs).
for (const key of REFUSED_CREDIT_LEGACY) {
  if (seenRefusedCredits.has(key)) continue;
  console.error(
    `ERROR scripts/lib/refused-outlet-gate.mjs: REFUSED_CREDIT_LEGACY lists "${key}", which matches no photo credit in the corpus — delete the entry`,
  );
  errors += 1;
}
if (seenRefusedCredits.size > 0) {
  console.warn(
    `WARN  scripts/lib/refused-outlet-gate.mjs: ${seenRefusedCredits.size} photo credit(s) still name a refused outlet (REFUSED_CREDIT_LEGACY) — re-credit or replace the photo, then delete the entry`,
  );
  warnings += 1;
}

// ---------------------------------------------------------------------------
// Non-month-scoped types (releases / tours / theories / videos)
// ---------------------------------------------------------------------------

// Era slugs allowed on new-type records: the seeded eras plus eras the audit
// expects but that land in a separate rollout PR (the-life-of-a-showgirl in
// PR 2) — content for a pending era must not fail validation in this branch.
const PENDING_ERAS = new Set(['the-life-of-a-showgirl']);
const knownEra = (slug) => eraSpan.has(slug) || PENDING_ERAS.has(slug);

async function loadTypeDir(dirName, listKey) {
  const rows = [];
  let files;
  try {
    files = readdirSync(join(seed, dirName))
      .filter((f) => f.endsWith('.mjs') && !f.startsWith('_'))
      .sort();
  } catch {
    return rows; // dir may not exist in older checkouts
  }
  for (const file of files) {
    const mod = await import(pathToFileURL(join(seed, dirName, file)).href);
    const data = mod.default;
    if (!Array.isArray(data?.[listKey])) {
      console.error(`ERROR ${dirName}/${file}: default export has no ${listKey}[] array`);
      errors += 1;
      continue;
    }
    for (const row of data[listKey])
      rows.push({ file: `${dirName}/${file}`, fileEra: data.eraSlug, row });
  }
  return rows;
}

function makeReporters(at) {
  return {
    err: (msg) => {
      console.error(`ERROR ${at}: ${msg}`);
      errors += 1;
    },
    warn: (msg) => {
      console.warn(`WARN  ${at}: ${msg}`);
      warnings += 1;
    },
  };
}

function checkSurfaceMedia(key, item, itemErrors, err) {
  seenSurfaceMediaKeys.add(key);
  const verdict = surfaceMediaPublicationVerdict(key, item, itemErrors);
  if (verdict.legacyGap) exactSurfaceMediaGaps.add(key);
  for (const message of verdict.errors) err(message);
}

// Shared checks for slug/era/sources/media on a new-type record.
function checkCommon({ row, fileEra, file, err }, slugSeen) {
  checked += 1;
  const eraSlug = row.eraSlug ?? fileEra;
  if (!row.slug) err('missing slug (stable identity is required)');
  else if (!SLUG_RE.test(row.slug)) err(`slug "${row.slug}" is not kebab-case`);
  else if (slugSeen.has(row.slug))
    err(`duplicate slug "${row.slug}" (first seen in ${slugSeen.get(row.slug)})`);
  if (row.slug && !slugSeen.has(row.slug)) slugSeen.set(row.slug, file);
  if (!eraSlug) err('missing eraSlug (not on record or file)');
  else if (!knownEra(eraSlug)) err(`unknown eraSlug "${eraSlug}"`);
  if (!row.title) err('missing title');

  const sources = row.sources ?? [];
  if (!Array.isArray(sources) || sources.length === 0)
    err('no sources — every new-type record requires >= 1 source (hard rule)');
  for (const s of sources) {
    if (!s.source_url) err('source entry missing source_url');
    const refused = refusedSourceReason(s, 'source_url');
    if (refused)
      err(`source ${refused}: a gossip tabloid is never a source (docs/decisions.md 2026-12-12)`);
    if (s.source_type != null && !SOURCE_TYPES.has(s.source_type))
      err(`source_type "${s.source_type}" not a known type`);
    if (
      s.reliability_score != null &&
      !(
        Number.isInteger(s.reliability_score) &&
        s.reliability_score >= 1 &&
        s.reliability_score <= 5
      )
    )
      err(`reliability_score ${s.reliability_score} out of 1..5`);
    if (s.accessed_at != null && !ISO_DATE_RE.test(s.accessed_at))
      err(`accessed_at "${s.accessed_at}" is not YYYY-MM-DD`);
    if ((s.excerpt ?? '').length > EXCERPT_CAP)
      err(`source excerpt ${s.excerpt.length} > ${EXCERPT_CAP} (audit §5 hard cap)`);
  }

  for (const m of row.media ?? []) {
    if (!MEDIA_KINDS.has(m.kind))
      err(`media kind "${m.kind}" not in ${[...MEDIA_KINDS].join('|')}`);
    if (!MEDIA_RIGHTS.has(m.rights))
      err(
        `media rights "${m.rights}" not in ${[...MEDIA_RIGHTS].join('|')} — every media ref needs a rights status`,
      );
    if (m.kind === 'oembed' && !m.post_url) err('oembed media entry missing post_url');
    if (m.kind === 'owned' && !(m.asset_path && m.license_ref))
      err('owned media entry missing asset_path/license_ref');
    if (m.kind === 'hotlink_legacy' && !m.url) err('hotlink_legacy media entry missing url');
  }
  checkSurfaceMedia(`${file}#${row.slug}`, row, nonMomentMediaErrors(row), err);
}

const capped = (err, label, text, cap) => {
  if ((text ?? '').length > cap) err(`${label} ${text.length} > ${cap}`);
};

// -- releases --
const releaseSlugs = new Map();
const releaseRows = await loadTypeDir('releases', 'releases');
for (const entry of releaseRows) {
  const { row, file } = entry;
  const { err } = makeReporters(`${file} "${String(row.title ?? row.slug ?? '').slice(0, 42)}"`);
  checkCommon({ ...entry, err }, releaseSlugs);
  if (!RELEASE_KINDS.has(row.kind))
    err(`kind "${row.kind}" not in ${[...RELEASE_KINDS].join('|')}`);
  if (!ISO_DATE_RE.test(row.releaseDate ?? ''))
    err(`releaseDate "${row.releaseDate}" is not YYYY-MM-DD`);
  capped(err, 'note', row.note, DB_CAPS['release.note']);
  if (row.tracklist != null && !Array.isArray(row.tracklist))
    err('tracklist must be an array of track titles');
  if (
    row.trackCount != null &&
    Array.isArray(row.tracklist) &&
    row.tracklist.length > 0 &&
    row.tracklist.length !== row.trackCount
  )
    err(`trackCount ${row.trackCount} != tracklist length ${row.tracklist.length}`);
}
for (const { row, file } of releaseRows) {
  if (row.parentReleaseSlug != null && !releaseSlugs.has(row.parentReleaseSlug)) {
    console.error(
      `ERROR ${file} "${row.slug}": parentReleaseSlug "${row.parentReleaseSlug}" is not a known release slug`,
    );
    errors += 1;
  }
}

// -- tours --
const tourSlugs = new Map();
for (const entry of await loadTypeDir('tours', 'tours')) {
  const { row, file } = entry;
  const { err } = makeReporters(`${file} "${String(row.title ?? row.slug ?? '').slice(0, 42)}"`);
  checkCommon({ ...entry, err }, tourSlugs);
  if (!ISO_DATE_RE.test(row.openedOn ?? '')) err(`openedOn "${row.openedOn}" is not YYYY-MM-DD`);
  if (row.closedOn != null && !ISO_DATE_RE.test(row.closedOn))
    err(`closedOn "${row.closedOn}" is not YYYY-MM-DD`);
  capped(err, 'note', row.note, DB_CAPS['tour.note']);
  capped(err, 'surpriseSongsNote', row.surpriseSongsNote, DB_CAPS['tour.note']);
  for (const leg of row.legs ?? []) {
    if (!leg.name) err('leg missing name');
    if (!ISO_DATE_RE.test(leg.from ?? '') || !ISO_DATE_RE.test(leg.to ?? ''))
      err(`leg "${leg.name}" from/to must be YYYY-MM-DD`);
  }
  for (const show of row.shows ?? []) {
    const sAt = `show ${show.date ?? '?'}`;
    if (!ISO_DATE_RE.test(show.date ?? '')) err(`${sAt}: date is not YYYY-MM-DD`);
    if (!show.city || !show.venue) err(`${sAt}: needs city + venue (venue-level, past-tense only)`);
    capped(err, `${sAt} outfitNote`, show.outfitNote, POLICY_CAPS.showNote);
    capped(err, `${sAt} setlistChange`, show.setlistChange, POLICY_CAPS.showNote);
    if (show.confidence != null && !THEORY_CONFIDENCE.has(show.confidence))
      err(`${sAt}: confidence "${show.confidence}" not a known level`);
  }
}

// -- theories --
const theorySlugs = new Map();
for (const entry of await loadTypeDir('theories', 'theories')) {
  const { row, file } = entry;
  const { err } = makeReporters(`${file} "${String(row.title ?? row.slug ?? '').slice(0, 42)}"`);
  checkCommon({ ...entry, err }, theorySlugs);
  if (!THEORY_KINDS.has(row.kind)) err(`kind "${row.kind}" not in ${[...THEORY_KINDS].join('|')}`);
  if (!row.claim) err('missing claim');
  capped(err, 'claim', row.claim, DB_CAPS['theory.claim']);
  capped(err, 'evidence', row.evidence, DB_CAPS['theory.evidence']);
  if (!THEORY_CONFIDENCE.has(row.confidence))
    err(
      `confidence "${row.confidence}" missing or not a known level — REQUIRED so speculation never renders as fact`,
    );
  if (!THEORY_OUTCOMES.has(row.outcome))
    err(`outcome "${row.outcome}" missing or not a known value — REQUIRED`);
  if (row.relatedSlugs != null && !Array.isArray(row.relatedSlugs))
    err('relatedSlugs must be an array');
}

// -- videos --
const videoSlugs = new Map();
for (const entry of await loadTypeDir('videos', 'videos')) {
  const { row, file } = entry;
  const { err } = makeReporters(`${file} "${String(row.title ?? row.slug ?? '').slice(0, 42)}"`);
  checkCommon({ ...entry, err }, videoSlugs);
  if (!VIDEO_KINDS.has(row.kind)) err(`kind "${row.kind}" not in ${[...VIDEO_KINDS].join('|')}`);
  if (row.releasedOn != null && !ISO_DATE_RE.test(row.releasedOn))
    err(`releasedOn "${row.releasedOn}" is not YYYY-MM-DD`);
  capped(err, 'summary', row.summary, DB_CAPS['video_work.summary']);
  capped(err, 'symbolism', row.symbolism, DB_CAPS['video_work.symbolism']);
  for (const egg of row.easterEggs ?? []) capped(err, 'easterEggs entry', egg, POLICY_CAPS.easterEgg);
}

// -- era secrets (the Era Secret card, #688) --
// One sourced, genuinely-obscure fact per era, greeting every era entry. Every
// secret must be REAL and SOURCED — the generator drops any secret with no
// source, so a fabricated fact can't ship; this makes the same rule a hard,
// authored-early error. Self-contained (not checkCommon): the provisional-v0
// seeds carry source_type values outside the shared new-type enum
// (fan_wiki / reference), which is fine for a fact citation, so this checks the
// things that matter — identity, sourcing, and shape — without that coupling.
// `deeperLink` is an optional hop (song:/moment:/egg:) resolved at render time;
// an unresolvable one degrades to no link, so the shape check is a lint, not a
// cross-existence guarantee.
const ERA_SECRET_DEEPER_LINK_RE = /^(song|moment|egg):.+/;
const ERA_SECRET_PROVENANCE = new Set(['sourced', 'fan_consensus']);
const eraSecretSlugs = new Map();
const textOnlyCounts = {};
const countTextOnly = (name, row) => {
  textOnlyCounts[name] ??= 0;
  if (nonMomentMediaErrors(row).length > 0) textOnlyCounts[name] += 1;
};
for (const entry of await loadTypeDir('era-secrets', 'secrets')) {
  const { row, fileEra, file } = entry;
  checked += 1;
  countTextOnly('Era Secrets', row);
  const { err } = makeReporters(`${file} "${String(row.title ?? row.slug ?? '').slice(0, 42)}"`);
  const eraSlug = row.eraSlug ?? fileEra;
  if (!row.slug) err('missing slug (stable identity is required)');
  else if (!SLUG_RE.test(row.slug)) err(`slug "${row.slug}" is not kebab-case`);
  else if (eraSecretSlugs.has(row.slug))
    err(`duplicate slug "${row.slug}" (first seen in ${eraSecretSlugs.get(row.slug)})`);
  if (row.slug && !eraSecretSlugs.has(row.slug)) eraSecretSlugs.set(row.slug, file);
  if (!eraSlug) err('missing eraSlug (not on record or file)');
  else if (!knownEra(eraSlug)) err(`unknown eraSlug "${eraSlug}"`);
  if (!row.title) err('missing title');
  capped(err, 'title', row.title, POLICY_CAPS.eraSecretTitle);
  if (!row.secret) err('missing secret (the fact itself is required)');
  capped(err, 'secret', row.secret, POLICY_CAPS.eraSecretSecret);
  const sources = row.sources ?? [];
  if (!Array.isArray(sources) || sources.length === 0)
    err('no sources — every Era Secret must be sourced (hard rule; no invented trivia)');
  for (const s of sources) {
    if (!s.source_url) err('source entry missing source_url');
    const refused = refusedSourceReason(s, 'source_url');
    if (refused)
      err(`source ${refused}: a gossip tabloid is never a source (docs/decisions.md 2026-12-12)`);
    if (s.accessed_at != null && !ISO_DATE_RE.test(s.accessed_at))
      err(`accessed_at "${s.accessed_at}" is not YYYY-MM-DD`);
    if (
      s.reliability_score != null &&
      !(Number.isInteger(s.reliability_score) && s.reliability_score >= 1 && s.reliability_score <= 5)
    )
      err(`reliability_score ${s.reliability_score} out of 1..5`);
  }
  if (row.deeperLink != null && !ERA_SECRET_DEEPER_LINK_RE.test(row.deeperLink))
    err(`deeperLink "${row.deeperLink}" must be a song:/moment:/egg: reference`);
  if (row.provenance != null && !ERA_SECRET_PROVENANCE.has(row.provenance))
    err(`provenance "${row.provenance}" not a known value (expected sourced|fan_consensus)`);
}

// -- tracks (song track guide) --
// The track seed files export `{ eraSlug, tracks: [] }` and carry per-era
// `.dossiers.mjs` side modules that export a slug->dossier map instead — skip
// those. We only enforce the machine-checkable shape here: the optional
// `youtubeId` (the song's playable audio) must be a bare 11-char YouTube id,
// same strict shape the tracks generator accepts. The audio-curator flow does
// the oEmbed author-channel verification that a static file check can't.
const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const CONFIRM_TIER_PRINT_PER_FILE = 3;
const confirmTierHits = new Map();
let trackFiles;
try {
  trackFiles = readdirSync(join(seed, 'tracks'))
    .filter((f) => f.endsWith('.mjs') && !f.startsWith('_') && !f.endsWith('.dossiers.mjs'))
    .sort();
} catch {
  trackFiles = []; // dir may not exist in older checkouts
}
for (const file of trackFiles) {
  const mod = await import(pathToFileURL(join(seed, 'tracks', file)).href);
  const data = mod.default;
  if (!Array.isArray(data?.tracks)) {
    console.error(`ERROR tracks/${file}: default export has no tracks[] array`);
    errors += 1;
    continue;
  }
  for (const row of data.tracks) {
    checked += 1;
    const { err } = makeReporters(
      `tracks/${file} "${String(row.trackTitle ?? row.slug ?? '').slice(0, 42)}"`,
    );
    if (row.youtubeId != null && !YOUTUBE_ID_RE.test(String(row.youtubeId)))
      err(`youtubeId "${row.youtubeId}" is not a bare 11-char YouTube id`);
    countTextOnly('track guides (no youtubeId or media)', {
      media: [
        ...(row.media ?? []),
        ...(YOUTUBE_ID_RE.test(String(row.youtubeId ?? ''))
          ? [{ kind: 'oembed', post_url: `https://www.youtube.com/watch?v=${row.youtubeId}` }]
          : []),
      ],
    });
    // track_note.note has a DB CHECK (<= 400, 20260704120000_track_note.sql)
    // that nothing here mirrored — found while consolidating the caps on
    // 2026-08-11. Longest note in the corpus today is 212, so this closes a
    // gap rather than changing behavior: without it an over-long note passes
    // every local gate and then fails at insert against the live project.
    capped(err, 'note', row.note, DB_CAPS['track_note.note']);
    // #5429 step 3: warn-only. The baseline is large, so print the first few
    // per file and summarize the rest; every hit still counts as a warning.
    for (const field of trackConfirmTierFields(row)) {
      const msg = `tracks/${file} "${row.trackTitle ?? row.slug}" field ${field}: confirm-language with only wiki/fan sources (content-audit §5); add a press/primary source with Taylor's words or reword (#5429)`;
      warnings += 1;
      confirmTierHits.set(file, (confirmTierHits.get(file) ?? 0) + 1);
      if (confirmTierHits.get(file) <= CONFIRM_TIER_PRINT_PER_FILE) console.warn(`WARN  ${msg}`);
    }
  }
}
for (const [file, n] of confirmTierHits) {
  if (n > CONFIRM_TIER_PRINT_PER_FILE)
    console.warn(
      `WARN  tracks/${file}: ${n - CONFIRM_TIER_PRINT_PER_FILE} more wiki/fan-only confirm-language warning(s) not shown (${n} total, #5429)`,
    );
}

// -- text-only count ratchet (On This Day pool) --
// This and the loops above publish text with no media field yet; their
// text-only row counts are frozen (scripts/lib/text-only-ratchet.mjs).
for (const row of (await import(pathToFileURL(join(seed, 'on-this-day', 'starter-pool.mjs')).href)).default)
  countTextOnly('On This Day pool', row);
for (const finding of textOnlyRatchetFindings(textOnlyCounts)) {
  if (finding.level === 'error') {
    console.error(`ERROR scripts/lib/text-only-ratchet.mjs: ${finding.message}`);
    errors += 1;
  } else {
    console.warn(`WARN  scripts/lib/text-only-ratchet.mjs: ${finding.message}`);
    warnings += 1;
  }
}

// -- song moods (Mood Chat catalogue scores) --
// Score files under supabase/seed/song-moods/** reference real tracks by slug
// and carry the 8 mood axes. The generator (sync-song-moods.mjs) is the hard
// guard (it exits non-zero on any error, which reddens check:generated), but we
// surface the same errors here so `npm run validate:content` gives authors the
// list before they get that far. Reuses the generator's pure validators.
{
  const { loadTrackBase, loadRawScores, validateScores } = await import(
    pathToFileURL(join(here, 'sync-song-moods.mjs')).href
  );
  const { slugsByEra } = await loadTrackBase();
  const rawScores = await loadRawScores();
  checked += rawScores.length;
  for (const msg of validateScores(rawScores, slugsByEra)) {
    console.error(`ERROR song-moods ${msg}`);
    errors += 1;
  }
}

// -- lenses (Threads / Relationships / Runway / Re-Records / Clue Web / The
//    Decode — R12, redone against packages/experience/src) --
// supabase/seed/lenses/*.mjs is a straight pass-through into
// lenses.generated.ts (sync-longlive-lenses.mjs), so there is no DB shape to
// check against — the invariants below are the structural rules the seed
// data has always had to obey, previously enforced only by the dev guard at
// the bottom of lenses.ts (motif classification) or by hand-audit noted in a
// comment ("plant precedes payoff", lenses.ts's old CLUE_PAIRS header) rather
// than by any machine check. Making them real errors here catches an
// authoring slip before it ships silently wrong.
{
  const lensesDir = join(seed, 'lenses');
  const loadLens = async (file, exportName) => {
    const mod = await import(pathToFileURL(join(lensesDir, file)).href);
    const data = mod[exportName];
    if (!Array.isArray(data)) {
      console.error(`ERROR lenses/${file}: no ${exportName}[] array exported`);
      errors += 1;
      return [];
    }
    return data;
  };

  const threads = await loadLens('threads.mjs', 'THREADS');
  const relationships = await loadLens('relationships.mjs', 'RELATIONSHIPS');
  const singlePeriods = await loadLens('single-periods.mjs', 'SINGLE_PERIODS');
  const runwayLooks = await loadLens('runway-looks.mjs', 'RUNWAY_LOOKS');
  const rerecords = await loadLens('rerecords.mjs', 'RERECORDS');
  const eggNodes = await loadLens('egg-nodes.mjs', 'EGG_NODES');
  const eggLinks = await loadLens('egg-links.mjs', 'EGG_LINKS');
  const motifs = await loadLens('motifs.mjs', 'MOTIFS');
  const cluePairs = await loadLens('clue-pairs.mjs', 'CLUE_PAIRS');
  const motifMembershipMod = await import(
    pathToFileURL(join(lensesDir, 'motif-membership.mjs')).href
  );
  const motifMembership = motifMembershipMod.MOTIF_MEMBERSHIP;
  if (!motifMembership || typeof motifMembership !== 'object' || Array.isArray(motifMembership)) {
    console.error('ERROR lenses/motif-membership.mjs: no MOTIF_MEMBERSHIP object exported');
    errors += 1;
  }

  checked +=
    threads.length +
    relationships.length +
    singlePeriods.length +
    runwayLooks.length +
    rerecords.length +
    eggNodes.length +
    eggLinks.length +
    motifs.length +
    cluePairs.length;

  // Mirrors LensId (packages/experience/src/types.ts) exactly — a lens seed
  // record with an eraId outside this set silently renders nothing (the UI
  // looks up ERAS by id) rather than failing loudly, so it is checked here.
  const ERA_IDS = new Set([
    'debut', 'fearless', 'speak-now', 'red', '1989', 'reputation',
    'lover', 'folklore', 'evermore', 'midnights', 'ttpd', 'tloas',
  ]);
  const uniqueBy = (rows, key, label) => {
    const seenIds = new Map();
    for (const row of rows) {
      const id = row?.[key];
      if (!id) {
        console.error(`ERROR lenses/${label}: entry missing "${key}"`);
        errors += 1;
        continue;
      }
      if (seenIds.has(id)) {
        console.error(`ERROR lenses/${label}: duplicate ${key} "${id}"`);
        errors += 1;
      }
      seenIds.set(id, row);
    }
    return seenIds;
  };

  // -- THREADS: id uniqueness + valid LensId + non-empty hero/kicker/what.
  uniqueBy(threads, 'id', 'threads.mjs');
  for (const t of threads) {
    const { err } = makeReporters(`lenses/threads.mjs "${t.id}"`);
    if (t.id && !THREAD_IDS.has(t.id)) err('not a known LensId');
    if (!t.title) err('missing title');
    if (!t.hero) err('missing hero');
  }

  // -- RELATIONSHIPS: id uniqueness, ISO dates, end >= start, valid eraIds.
  uniqueBy(relationships, 'id', 'relationships.mjs');
  for (const r of relationships) {
    const { err } = makeReporters(`lenses/relationships.mjs "${r.id ?? r.name}"`);
    if (!ISO_DATE_RE.test(r.start ?? '')) err(`start "${r.start}" is not YYYY-MM-DD`);
    if (r.end !== null && !ISO_DATE_RE.test(r.end ?? ''))
      err(`end "${r.end}" is not null or YYYY-MM-DD`);
    if (r.end && r.start && r.end < r.start)
      err(`end "${r.end}" is before start "${r.start}"`);
    // eraIds is required (Relationship.eraIds: EraId[] in types.ts) — lenses.ts's
    // threadPoints() calls r.eraIds.map() directly with no fallback, so a
    // missing/empty array here would throw at runtime instead of failing this
    // content gate.
    if (!Array.isArray(r.eraIds) || r.eraIds.length === 0) {
      err('missing eraIds — needs a non-empty EraId[] array');
    } else {
      for (const eraId of r.eraIds) {
        if (!ERA_IDS.has(eraId)) err(`eraId "${eraId}" is not a known EraId`);
      }
    }
  }

  // -- SINGLE_PERIODS: same date/eraId shape as RELATIONSHIPS.
  uniqueBy(singlePeriods, 'id', 'single-periods.mjs');
  for (const p of singlePeriods) {
    const { err } = makeReporters(`lenses/single-periods.mjs "${p.id}"`);
    if (!ISO_DATE_RE.test(p.start ?? '')) err(`start "${p.start}" is not YYYY-MM-DD`);
    if (!ISO_DATE_RE.test(p.end ?? '')) err(`end "${p.end}" is not YYYY-MM-DD`);
    if (p.end && p.start && p.end < p.start)
      err(`end "${p.end}" is before start "${p.start}"`);
    // eraIds is required (SinglePeriod.eraIds: EraId[] in types.ts) — same
    // reasoning as RELATIONSHIPS above.
    if (!Array.isArray(p.eraIds) || p.eraIds.length === 0) {
      err('missing eraIds — needs a non-empty EraId[] array');
    } else {
      for (const eraId of p.eraIds) {
        if (!ERA_IDS.has(eraId)) err(`eraId "${eraId}" is not a known EraId`);
      }
    }
  }

  // -- RUNWAY_LOOKS: id uniqueness, valid eraId, >=1 image with url/credit.
  uniqueBy(runwayLooks, 'id', 'runway-looks.mjs');
  for (const l of runwayLooks) {
    const { err } = makeReporters(`lenses/runway-looks.mjs "${l.id}"`);
    if (!ERA_IDS.has(l.eraId)) err(`eraId "${l.eraId}" is not a known EraId`);
    if (!Array.isArray(l.images) || l.images.length === 0) err('needs at least one image');
    for (const img of l.images ?? []) {
      if (!img.url) err('image missing url');
      if (!img.credit) err('image missing credit');
    }
    for (const m of runwaySourceErrors(l.sources)) err(m);
  }

  // -- RERECORDS: id uniqueness, originalYear/reclaimedYear shape.
  uniqueBy(rerecords, 'id', 'rerecords.mjs');
  for (const rr of rerecords) {
    const { err } = makeReporters(`lenses/rerecords.mjs "${rr.id}"`);
    if (!Number.isInteger(rr.originalYear)) err('originalYear must be an int');
    if (rr.reclaimedYear !== null && !Number.isInteger(rr.reclaimedYear))
      err('reclaimedYear must be null or an int');
  }

  // -- EGG_NODES: id uniqueness, valid eraId, kind, x/y in [0,100], >=1 source.
  const eggNodeIds = uniqueBy(eggNodes, 'id', 'egg-nodes.mjs');
  const EGG_KINDS = new Set(['clue', 'payoff']);
  for (const n of eggNodes) {
    const { err } = makeReporters(`lenses/egg-nodes.mjs "${n.id}"`);
    if (!ERA_IDS.has(n.eraId)) err(`eraId "${n.eraId}" is not a known EraId`);
    if (!EGG_KINDS.has(n.kind)) err(`kind "${n.kind}" not in clue|payoff`);
    if (!Number.isInteger(n.year)) err('year must be an int');
    if (!(n.x >= 0 && n.x <= 100) || !(n.y >= 0 && n.y <= 100))
      err('x/y must be normalized 0..100 coordinates');
    if (!Array.isArray(n.sources) || n.sources.length === 0) err('needs at least one source');
  }

  // -- EGG_LINKS: from/to must reference real EGG_NODES ids.
  for (const link of eggLinks) {
    const { err } = makeReporters(`lenses/egg-links.mjs "${link.from} -> ${link.to}"`);
    if (!eggNodeIds.has(link.from)) err(`from "${link.from}" is not a known egg node id`);
    if (!eggNodeIds.has(link.to)) err(`to "${link.to}" is not a known egg node id`);
  }

  // -- MOTIFS: id uniqueness, plus MOTIF_MEMBERSHIP (motif-membership.mjs)
  //    references only real motif ids and only real egg-node ids, and every
  //    EGG_NODES id is classified into EXACTLY ONE trail. This used to be
  //    asserted only by a dev-only console.error guard in lenses.ts (runtime,
  //    development builds only) — flagged in review as a real gap: an
  //    unclassified egg could ship silently in production and CI. Now a hard
  //    content-gate error instead.
  const motifIds = uniqueBy(motifs, 'id', 'motifs.mjs');
  if (motifMembership && typeof motifMembership === 'object' && !Array.isArray(motifMembership)) {
    const nodeTrailCount = new Map();
    for (const [motifId, nodeIds] of Object.entries(motifMembership)) {
      const { err } = makeReporters(`lenses/motif-membership.mjs "${motifId}"`);
      if (!motifIds.has(motifId)) {
        err(`"${motifId}" is not a known MOTIFS id`);
        continue;
      }
      if (!Array.isArray(nodeIds)) {
        err(`membership list for "${motifId}" must be an array`);
        continue;
      }
      for (const nodeId of nodeIds) {
        if (!eggNodeIds.has(nodeId)) {
          err(`"${motifId}" lists "${nodeId}", which is not a known EGG_NODES id`);
          continue;
        }
        nodeTrailCount.set(nodeId, (nodeTrailCount.get(nodeId) ?? 0) + 1);
      }
    }
    for (const n of eggNodes) {
      const { err } = makeReporters(`lenses/egg-nodes.mjs "${n.id}"`);
      const count = nodeTrailCount.get(n.id) ?? 0;
      if (count === 0) err('not classified into any MOTIF_MEMBERSHIP trail');
      else if (count > 1) err(`classified into ${count} MOTIF_MEMBERSHIP trails — must be exactly one`);
    }
  }

  // -- CLUE_PAIRS: id uniqueness, valid eraIds, and the invariant the old
  //    lenses.ts header only asserted in prose ("plant precedes payoff") —
  //    now a real check instead of a hand-audit claim.
  uniqueBy(cluePairs, 'id', 'clue-pairs.mjs');
  for (const c of cluePairs) {
    const { err } = makeReporters(`lenses/clue-pairs.mjs "${c.id}"`);
    if (!ISO_DATE_RE.test(c.plant?.date ?? '')) err(`plant.date "${c.plant?.date}" is not YYYY-MM-DD`);
    if (!ISO_DATE_RE.test(c.payoff?.date ?? '')) err(`payoff.date "${c.payoff?.date}" is not YYYY-MM-DD`);
    if (c.plant?.date && c.payoff?.date && c.plant.date > c.payoff.date)
      err(`plant.date "${c.plant.date}" is after payoff.date "${c.payoff.date}" — plant must precede payoff`);
    if (c.plant?.eraId && !ERA_IDS.has(c.plant.eraId))
      err(`plant.eraId "${c.plant.eraId}" is not a known EraId`);
    if (c.payoff?.eraId && !ERA_IDS.has(c.payoff.eraId))
      err(`payoff.eraId "${c.payoff.eraId}" is not a known EraId`);
    if (!Array.isArray(c.sources) || c.sources.length === 0) err('needs at least one source');
  }
}

// Social side-door intents are publication candidates too. Keep the one
// pre-P1-23 text-only appearance intent pinned by exact hash; every new or
// edited intent must bring its media with it.
const socialInboxDir = join(here, '..', 'social', 'inbox');
for (const file of readdirSync(socialInboxDir).filter((name) => name.endsWith('.json')).sort()) {
  const key = `social/inbox/${file}`;
  const { err } = makeReporters(key);
  let intent;
  try {
    intent = JSON.parse(readFileSync(join(socialInboxDir, file), 'utf8'));
  } catch (cause) {
    err(`invalid JSON: ${cause.message}`);
    continue;
  }
  checked += 1;
  checkSurfaceMedia(key, intent, socialInboxMediaErrors(intent), err);
}

// Product rows render independently of their source moments. imageUrl is
// required for every new/changed row; two old official listings remain exact
// hash legacy gaps until their source supplies a usable image.
const merchDir = join(seed, 'merch');
for (const file of readdirSync(merchDir).filter((name) => name.endsWith('.mjs')).sort()) {
  const rows = (await import(pathToFileURL(join(merchDir, file)).href)).default;
  if (!Array.isArray(rows)) continue;
  for (const row of rows) {
    const key = `merch/${file}#${row.sourceId ?? row.url}`;
    const { err } = makeReporters(key);
    checked += 1;
    checkSurfaceMedia(key, row, merchMediaErrors(row), err);
  }
}

const closedInboxDir = join(socialInboxDir, 'closed');
const closedInboxFiles = existsSync(closedInboxDir)
  ? readdirSync(closedInboxDir).filter((name) => name.endsWith('.json'))
  : [];
for (const finding of surfaceMediaLegacyFindings(SURFACE_MEDIA_LEGACY, {
  seen: seenSurfaceMediaKeys,
  exactGaps: exactSurfaceMediaGaps,
  retired: retiredSurfaceMediaKeys(closedInboxFiles),
})) {
  if (finding.level === 'error') {
    console.error(`ERROR scripts/lib/moment-media-gate.mjs: ${finding.message}`);
    errors += 1;
  } else {
    console.warn(`WARN  scripts/lib/moment-media-gate.mjs: ${finding.message}`);
    warnings += 1;
  }
}

// -- refused outlets outside the vault rows --
// Lenses, Clownbot's lore and the staged candidates cite outlets in shapes of
// their own, so these files are read whole (scripts/lib/refused-outlet-gate.mjs).
const seenRefusedPhotos = new Set();
for (const { file, text } of loadSeedFiles(seed).filter((entry) => isCitingSeedFile(entry.file))) {
  const exported = file.endsWith('.mjs')
    ? await import(pathToFileURL(join(seed, file)).href)
    : { default: JSON.parse(text) };
  const { messages, photos } = refusedCitingFindings(exported, text);
  const { err } = makeReporters(file);
  for (const message of messages) err(message);
  for (const photo of photos) seenRefusedPhotos.add(photo);
}
for (const photo of REFUSED_PHOTO_LEGACY) {
  if (seenRefusedPhotos.has(photo)) continue;
  console.error(
    `ERROR scripts/lib/refused-outlet-gate.mjs: REFUSED_PHOTO_LEGACY lists "${photo}", which no seed file uses — delete the entry`,
  );
  errors += 1;
}

// -- Wikimedia hot-link gate --
// A full-size Commons original (or an unserved thumb width) 429s / 400s for
// visitors; seed content must hot-link a /thumb/ URL (scripts/lib/wikimedia-original-gate.mjs).
for (const finding of wikimediaOriginalFindings(
  loadSeedFiles(seed),
  loadKnownSmall(join(here, 'content', 'wikimedia-known-small.json')),
)) {
  console.error(`ERROR scripts/lib/wikimedia-original-gate.mjs: ${finding.message}`);
  errors += 1;
}

console.log(`\nvalidated ${checked} content item(s) — ${errors} error(s), ${warnings} warning(s)`);
if (errors > 0) return 1;
}

runMain(main, { name: 'validate-content' });
