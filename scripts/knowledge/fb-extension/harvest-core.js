/* global URL */
/* Long Live FB export — harvest core (FB-EXTENSION-1).
 *
 * A plain classic script: no import/export. It assigns pure functions onto globalThis.LLFB so the
 * same file runs as an MV3 content script, is importScripts()-ed by the background service
 * worker (classifyPage for off-group redirects), and loads in vitest through node:vm.
 *
 * Ported from scripts/knowledge/fb-export-helpers.mjs and fb-export-harvest.mjs. Behaviour of the
 * ported functions must stay identical to those originals — fb-extension.test.ts runs both on
 * the same synthetic input. DOM functions take (doc, win) instead of reading globals so the test
 * can hand them a jsdom document; the content script passes document/window.
 */
(function (root) {
  'use strict';

  const LLFB = root.LLFB || (root.LLFB = {});

  const DAY_MS = 86_400_000;
  const AGE_STOP_COUNT = 3;
  const STUNTED_SCROLLS = 20;
  const STUNTED_MAX_SLOTS = 3;
  // FB-EXTENSION-1 tab-hidden: Chrome throttles a hidden tab and Facebook's infinite scroll does
  // not load in one, so a hidden tab must never read as a stunted feed.
  const TAB_HIDDEN_MAX_MS = 10 * 60_000; // continuous hidden time → failed{tab-hidden}
  const HIDDEN_RECENT_MS = 60_000; // stunted with hidden time this recent → failed{tab-hidden}
  const DOCUMENT_POSITION_FOLLOWING = 4; // Node.DOCUMENT_POSITION_FOLLOWING

  const MONTHS = new Map(
    [
      'january',
      'february',
      'march',
      'april',
      'may',
      'june',
      'july',
      'august',
      'september',
      'october',
      'november',
      'december',
    ].map((month, index) => [month, index]),
  );

  // ---- fb-export-helpers.mjs ports ------------------------------------------------------------

  function relativeAgeMs(value, now = new Date()) {
    const text = String(value ?? '')
      .trim()
      .replace(/\u00a0/g, ' ');
    if (!text) return null;
    if (/^(?:just now|now)$/i.test(text)) return 0;
    if (/^yesterday(?: at \d{1,2}:\d{2}(?: [ap]m)?)?$/i.test(text)) return DAY_MS;
    const relative = text.match(
      /^(\d+)\s*(m|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days|w|week|weeks)(?:\s+ago)?$/i,
    );
    if (relative) {
      const amount = Number(relative[1]);
      const unit = relative[2].toLowerCase()[0];
      const multiplier =
        unit === 'm' ? 60_000 : unit === 'h' ? 3_600_000 : unit === 'd' ? DAY_MS : 7 * DAY_MS;
      return amount * multiplier;
    }
    const monthDay = text.match(
      /^(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})(?:,?\s+(\d{4}))?(?:\s+at\s+(\d{1,2}):(\d{2})(?:\s*([ap]m))?)?$/i,
    );
    if (monthDay) {
      const [, monthName, dayText, yearText, hourText, minuteText, meridiem] = monthDay;
      let hour = Number(hourText ?? 0);
      if (meridiem) {
        hour %= 12;
        if (meridiem.toLowerCase() === 'pm') hour += 12;
      }
      const year = Number(yearText ?? now.getFullYear());
      const absolute = new Date(
        year,
        MONTHS.get(monthName.toLowerCase()),
        Number(dayText),
        hour,
        Number(minuteText ?? 0),
      );
      if (
        absolute.getFullYear() !== year ||
        absolute.getMonth() !== MONTHS.get(monthName.toLowerCase()) ||
        absolute.getDate() !== Number(dayText) ||
        (!yearText && absolute.getTime() > now.getTime())
      )
        return null;
      return Math.max(0, now.getTime() - absolute.getTime());
    }
    if (!/^\d{4}-\d{2}-\d{2}(?:[T ][0-9:.+-]+(?:Z)?)?$/.test(text)) return null;
    const absolute = new Date(text);
    return Number.isNaN(absolute.getTime())
      ? null
      : Math.max(0, now.getTime() - absolute.getTime());
  }

  function unitAgeMs(unit, now = new Date()) {
    return relativeAgeMs(unit.ownTimestamp ?? unit.timestamps?.[0], now);
  }

  function unitsInFeedOrder(units) {
    return [...units].sort((left, right) => left.position - right.position);
  }

  function trailingOldBoundary(units, now = new Date(), count = AGE_STOP_COUNT) {
    const ordered = unitsInFeedOrder(units);
    const trailingOld = [];
    let boundaryIndex = ordered.length;
    for (let index = ordered.length - 1; index >= 0; index -= 1) {
      const unit = ordered[index];
      if (unit.ignoreForAge) continue;
      const ageMs = unitAgeMs(unit, now);
      if (ageMs === null) continue;
      if (ageMs <= 7 * DAY_MS) break;
      trailingOld.unshift({ index, ageMs });
      boundaryIndex = index;
    }
    if (trailingOld.length < count) return null;
    const stopUnits = trailingOld.slice(-count);
    return {
      boundaryIndex,
      coverageAgeMs: Math.min(...stopUnits.map(({ ageMs }) => ageMs)),
    };
  }

  function isOld(ageMs) {
    return ageMs !== null && ageMs > 7 * DAY_MS;
  }

  // Two independent rules (Codex round 3 #6): the three-trailing-old-posts boundary decides where
  // the feed STOPS, and — whatever the boundary says — ANY unit with a readable timestamp older
  // than seven days never leaves the page. Pinned (ignoreForAge) only matters for the stop
  // boundary, never for this output filter (Codex round 4 #3).
  function recentHarvestUnits(units, now = new Date()) {
    const ordered = unitsInFeedOrder(units);
    const boundary = trailingOldBoundary(ordered, now);
    const beforeBoundary = boundary
      ? ordered.filter(
          (unit, index) =>
            index < boundary.boundaryIndex || unitAgeMs(unit, now) === null || unit.ignoreForAge,
        )
      : ordered;
    return beforeBoundary.filter((unit) => !isOld(unitAgeMs(unit, now)));
  }

  function median(values) {
    const sorted = [...values].sort((left, right) => left - right);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  }

  function harvestCoverageAge(units, now = new Date(), stopReason = null) {
    const boundary = trailingOldBoundary(units, now);
    if (stopReason === 'seven-days' && boundary) return boundary.coverageAgeMs;
    const ages = recentHarvestUnits(units, now)
      .map((unit) => unitAgeMs(unit, now))
      .filter(Number.isFinite);
    if (!ages.length) return null;
    const comparison = ages.slice(-20);
    const outlierLimit = 2 * median(comparison);
    const inliers = ages.filter((ageMs) => ageMs <= outlierLimit);
    return inliers.length ? Math.max(...inliers) : null;
  }

  function stopDecision({
    ageStopMet = false,
    stagnantScrolls,
    scrollCount,
    elapsedMs = 0,
    scrollCap = 250,
    wallBudgetMs = 20 * 60_000,
  }) {
    if (ageStopMet) return { stop: true, reason: 'seven-days', ageRuleMet: true };
    if (stagnantScrolls >= 3) return { stop: true, reason: 'feed-end', ageRuleMet: true };
    if (scrollCount >= scrollCap) return { stop: true, reason: 'scroll-cap', ageRuleMet: false };
    if (elapsedMs >= wallBudgetMs) return { stop: true, reason: 'wall-budget', ageRuleMet: false };
    return { stop: false, reason: null, ageRuleMet: false };
  }

  // Extension rule (Codex round 2 #3 — deliberately diverges from the CDP original, which scanned
  // all page text): checkpoint/captcha/login come ONLY from the URL or from dedicated challenge UI
  // (`challenge`, found by inspectPage), never from text, because members' posts can say "2FA" or
  // "captcha". A page with a rendered group feed (`hasFeed`) is ready whatever its post text says;
  // the "isn't available" text is only read when there is no feed (shared posts in a feed say it).
  function classifyPage({
    url = '',
    text = '',
    hasPassword = false,
    hasJoinGroup = false,
    hasFeed = false,
    challenge = null,
  }) {
    if (/\/checkpoint(?:[/?#]|$)|two_step_verification|two[._-]?factor|approvals_code/i.test(url))
      return 'checkpoint';
    if (/captcha/i.test(url)) return 'captcha';
    if (/facebook\.com\/login(?:[/.?#]|$)/i.test(url)) return 'login';
    if (challenge === 'captcha' || challenge === 'checkpoint') return challenge;
    if (hasJoinGroup) return 'not-member';
    if (hasPassword) return 'login';
    if (hasFeed) return 'ready';
    if (/this content isn['’]t available/i.test(text)) return 'unavailable';
    return 'ready';
  }

  // ---- fb-export-harvest.mjs ports ------------------------------------------------------------

  function neutralizeArticleRoles(html) {
    return html.replace(/\brole\s*=\s*(["'])article\1/gi, 'data-fb-role="comment-article"');
  }

  function firstOwnTimestamp(values, now = new Date()) {
    return values.find((value) => relativeAgeMs(value, now) !== null) ?? null;
  }

  function maxCount(left, right) {
    const a = Number.isFinite(left) ? left : null;
    const b = Number.isFinite(right) ? right : null;
    if (a === null) return b;
    if (b === null) return a;
    return Math.max(a, b);
  }

  // Identical to the original for every original field. Extension addition: `reactions` and
  // `commentCount` ride along (larger known value wins, null when never seen).
  function mergeHarvest(state, snapshot) {
    const units = new Map(state.units.map((unit) => [unit.key, unit]));
    let nextSyntheticPosition = state.nextSyntheticPosition;

    for (const capture of snapshot.units) {
      if (capture.textLength <= 300 && !capture.hasAuthor) continue;
      const key = capture.position ? `pos:${capture.position}` : `direct:${capture.identity}`;
      const previous = units.get(key);
      const position = capture.position ?? previous?.position ?? nextSyntheticPosition++;
      const ownTimestamp =
        previous?.ownTimestamp ??
        capture.ownTimestamp ??
        firstOwnTimestamp(capture.timestamps ?? []) ??
        null;
      const reactions = maxCount(previous?.reactions, capture.reactions);
      const commentCount = maxCount(previous?.commentCount, capture.commentCount);
      const permalink = previous?.permalink ?? capture.permalink ?? null;
      const candidate = {
        key,
        position,
        // null = sanitizeUnitElement dropped it (comment residue); a clean capture always wins.
        html: typeof capture.html === 'string' ? neutralizeArticleRoles(capture.html) : null,
        ownTimestamp,
        ignoreForAge: previous?.ignoreForAge || capture.ignoreForAge || false,
        reactions,
        commentCount,
        permalink,
      };
      if (!previous || (candidate.html?.length ?? -1) > (previous.html?.length ?? -1))
        units.set(key, candidate);
      else
        units.set(key, {
          ...previous,
          ownTimestamp,
          ignoreForAge: previous.ignoreForAge || capture.ignoreForAge || false,
          reactions,
          commentCount,
          permalink,
        });
    }

    return {
      units: [...units.values()],
      nextSyntheticPosition,
      maxPosinset: Math.max(state.maxPosinset, snapshot.maxPosinset),
    };
  }

  function emptyHarvest() {
    return { units: [], nextSyntheticPosition: 1, maxPosinset: 0 };
  }

  function visibleIn(win) {
    return (element) => {
      const rect = element.getBoundingClientRect();
      return rect.bottom >= 0 && rect.top <= win.innerHeight;
    };
  }

  // Port of the page.evaluate body of expandVisibleUnits.
  function expandVisibleUnits(doc, win) {
    const visible = visibleIn(win);
    const feed = doc.querySelector('[role="feed"]');
    const positioned = [...(feed ?? doc).querySelectorAll('[aria-posinset]')];
    const units = positioned.length ? positioned : [...(feed?.children ?? [])];
    let count = 0;
    for (const unit of units.filter(visible)) {
      for (const control of unit.querySelectorAll('button, [role="button"]')) {
        const name = (control.getAttribute('aria-label') || control.textContent || '').trim();
        if (/^See more$/i.test(name)) {
          control.click();
          count += 1;
        }
      }
    }
    return count;
  }

  // "12", "1,204", "1.2K", "3M" → number; anything else → null.
  function parseCount(value) {
    const match = String(value ?? '')
      .replace(/\u00a0/g, ' ')
      .trim()
      .match(/^(\d[\d,]*(?:\.\d+)?)\s*([KkMm])?$/);
    if (!match) return null;
    const base = Number(match[1].replace(/,/g, ''));
    if (!Number.isFinite(base)) return null;
    const scale = !match[2] ? 1 : match[2].toLowerCase() === 'k' ? 1_000 : 1_000_000;
    return Math.round(base * scale);
  }

  const COUNT = String.raw`(\d[\d,]*(?:\.\d+)?\s*[KkMm]?)`;
  const REACTION_PATTERNS = [
    new RegExp(`^All reactions:?\\s*${COUNT}$`, 'i'),
    // "14 reactions", and the live 2026-09-30 label "14 reactions; see who reacted to this".
    new RegExp(`^${COUNT}\\s+reactions?(?:$|[;:,.])`, 'i'),
  ];
  const COMMENT_PATTERN = new RegExp(`^${COUNT}\\s+comments?$`, 'i');
  const BARE_COUNT = new RegExp(`^${COUNT}$`);
  // Per-reaction breakdown in the "See who reacted to this" toolbar: "Love: 12 people".
  const BREAKDOWN_PATTERN = new RegExp(`^[\\p{L}]{2,20}:\\s*${COUNT}\\s+\\S+$`, 'iu');

  // The count rendered inside an action button (live shape 2026-09-30: the Like button holds the
  // reaction count, the Comment button the comment count, next to the icon). null = no number.
  function buttonCount(button) {
    if (!button) return null;
    const walker = button.ownerDocument.createTreeWalker(button, 4 /* SHOW_TEXT */);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = squash(node.nodeValue);
      if (BARE_COUNT.test(text)) return parseCount(text);
    }
    return null;
  }

  // Engagement numbers from the unit's post region plus its action row (the row holds the counts
  // in the live shape, and it is the region's end anchor). Read in this order:
  //  1. the counts inside the Like / Comment buttons (anchored by data-ad-rendering-role); a
  //     Comment button that shows no number is a CONFIRMED zero (the live feed omits the count
  //     for posts nobody commented on), never "unknown";
  //  2. label / text shapes: "All reactions: 14", "14 reactions[; see who reacted…]", "14 comments";
  //  3. the per-reaction breakdown ("Love: 12 people" + "Like: 2 people") summed.
  // Unknown → null. Also returns `countElement`, the first element a count was read from —
  // buildPostHtml uses it as a positive lower bound for post media.
  function extractEngagement(unit, region = postRegion(unit)) {
    let reactions = null;
    let commentCount = null;
    let countElement = null;
    const own = (el) =>
      region.inRegion(el) || (region.footer && region.footer.contains(el) && region.inPost(el));

    const likeButton = ownedButton(region, LIKE_MARKER);
    const commentButton = ownedButton(region, COMMENT_MARKER);
    if (likeButton) {
      reactions = buttonCount(likeButton);
      if (reactions !== null) countElement = likeButton;
    }
    if (commentButton) {
      commentCount = buttonCount(commentButton) ?? 0;
      countElement ??= commentButton;
    }
    if (reactions === null && likeButton && !region.scope.querySelector(REACTIONS_TOOLBAR))
      reactions = 0;

    for (const element of unit.querySelectorAll('[aria-label], span, a, div[role="button"]')) {
      if (reactions !== null && commentCount !== null) break;
      if (!own(element)) continue;
      const labels = [element.getAttribute('aria-label'), element.textContent]
        .filter(Boolean)
        .map((value) =>
          value
            .replace(/\u00a0/g, ' ')
            .replace(/\s+/g, ' ')
            .trim(),
        )
        .filter((value) => value.length <= 40);
      for (const label of labels) {
        if (reactions === null) {
          for (const pattern of REACTION_PATTERNS) {
            const match = label.match(pattern);
            if (match) {
              reactions = parseCount(match[1]);
              countElement ??= element;
              break;
            }
          }
        }
        if (commentCount === null) {
          const match = label.match(COMMENT_PATTERN);
          if (match) {
            commentCount = parseCount(match[1]);
            countElement ??= element;
          }
        }
      }
    }
    if (reactions === null) {
      let sum = 0;
      let seen = 0;
      for (const toolbar of region.scope.querySelectorAll(REACTIONS_TOOLBAR)) {
        if (!own(toolbar)) continue;
        for (const el of toolbar.querySelectorAll('[aria-label]')) {
          const match = squash(el.getAttribute('aria-label')).match(BREAKDOWN_PATTERN);
          const count = match ? parseCount(match[1]) : null;
          if (count === null) continue;
          sum += count;
          seen += 1;
          countElement ??= el;
        }
      }
      if (seen) reactions = sum;
    }
    return { reactions, commentCount, countElement };
  }

  // The closest button around an action-row marker (data-ad-rendering-role="like_button" /
  // "comment_button" / "share_button"), when it is the post's own (not a comment's).
  function ownedButton(region, selector) {
    for (const marker of region.scope.querySelectorAll(selector)) {
      if (!region.inPost(marker)) continue;
      return marker.closest(CONTROL_SELECTOR) ?? marker;
    }
    return null;
  }

  // Comments are PRIVATE (PLAN schema v1): they may only leave the page through comments.js into
  // the local private store, never inside the uploaded unit HTML. The CDP harvester captured the
  // unit's full outerHTML, which carries every rendered comment/reply subtree.
  //
  // Codex rounds 2 #1 / 3 #1: stripping comments out of that outerHTML is a denylist, fail-open by
  // construction — a comment Facebook renders in a shape the strip does not know reaches the
  // upload. So the uploaded html is now built POSITIVELY (buildPostHtml): only elements that are
  // identified as the post's own go in, in a fixed order, and nothing else is ever copied:
  //   1. the author header: the first own `a[aria-label]` before the message
  //   2. the permalink + the own `abbr`/`time` elements before the message (the timestamps)
  //   3. the message body: Facebook's story-message container (MESSAGE_SELECTOR), cloned whole
  //   4. own media (`img`/`video` src + alt) after the message
  //   5. the reaction / comment COUNT labels, re-emitted as "<n> reactions" / "<n> comments" from
  //      the numbers extractEngagement read (the exact form the real parser's regexes consume)
  // "Own" = inside the post's own article and BEFORE the first comment marker (postRegion). A unit
  // with no message container in that region has no established post/comment boundary: its html
  // is dropped (null) and buildCoverage counts it in coverage.sanitizeDropped.
  //
  // What the uploader needs (apps/worker/src/sources/facebook-groups-parser.ts, via
  // scripts/community/fb-export-ingest.mjs): one role=article block per post (buildHarvestedHtml
  // adds it), the first aria-label as the author, the stripped text (redline screen + lead
  // excerpt), "<n> reactions" and "<n> comments". comments.js additionally reads the permalink
  // href out of unit.html (postUrlFromUnit).
  //
  // DOM GUESS (like the rest of this file): comments and replies are role=article elements nested
  // inside the post's own article (aria-label "Comment by …" / "Reply by …"); the composer is a
  // textbox/contenteditable/form; the comment list controls are buttons like "View more comments";
  // the Like / Comment / Share row sits between the post and its comments.
  const COMMENT_LABEL = /^(?:comment|reply) by\b/i;
  const COMPOSER_LABEL = /^(?:write a (?:public )?(?:comment|reply)|comment as|reply as)\b/i;
  const COMMENT_LIST_CONTROL =
    /^(?:(?:view|see|hide)\s+(?:more|all|previous|\d[\d.,]*\s*[km]?\s+(?:more\s+)?)?\s*(?:comments?|repl(?:y|ies))\b|most relevant|newest|all comments|\d[\d.,]*\s*[km]?\s+repl(?:y|ies)$)/i;
  const COMPOSER_SELECTOR =
    'form, [contenteditable="true"], [role="textbox"], textarea, input[type="text"], [role="combobox"]';
  const MESSAGE_SELECTOR =
    '[data-ad-preview="message"], [data-ad-comet-preview="message"], ' +
    '[data-ad-rendering-role="story_message"]';
  const PERMALINK_SELECTOR = 'a[href*="/posts/"], a[href*="story_fbid"], a[href*="permalink"]';
  const CONTROL_SELECTOR = 'button, [role="button"]';
  const TOOLBAR_LIKE = /^(?:like|react)$/i;
  const TOOLBAR_COMMENT = /^(?:comment|leave a comment|write a comment)$/i;
  const TOOLBAR_MAX_TEXT = 120;
  const RESIDUAL_LINK = 'a[href*="comment_id="]'; // also matches reply_comment_id=
  const RESIDUAL_LABEL = /^(?:comment|reply)/i;
  const NEVER_COPIED = 'script, style, iframe, noscript, template, object, embed';

  // Live feed shape, read from the 2026-09-30 DOM skeletons (117 units, 8 groups; structure
  // only, no text): the post card is NOT a role=article any more — every role=article inside a
  // feed unit is a comment. Facebook's own data-ad-rendering-role markers are the stable anchors:
  //   profile_name (author header) → story_message / data-ad-preview (text body, absent on
  //   photo / video / shared-only posts) → attachments (a[href^="/photo/"] img, video, reel) →
  //   meta > title / description (link / share preview) → the ACTION ROW: Like button (holding
  //   the reaction count) + like_button, Comment button ("Leave a comment", holding the comment
  //   count) + comment_button, Share + share_button, the "See who reacted to this" toolbar →
  //   comment articles ("Comment by …") → the composer form.
  // Post permalinks are lazy (href="/" until hovered) and there are no abbr/time elements; the
  // timestamp is an `a` whose aria-label is the full date and whose text is the short age.
  const LIKE_MARKER = '[data-ad-rendering-role="like_button"]';
  const COMMENT_MARKER = '[data-ad-rendering-role="comment_button"]';
  const SHARE_MARKER = '[data-ad-rendering-role="share_button"]';
  const PROFILE_NAME_SELECTOR = '[data-ad-rendering-role="profile_name"]';
  const META_SELECTOR = '[data-ad-rendering-role="meta"]';
  const META_TEXT_SELECTOR =
    '[data-ad-rendering-role="title"], [data-ad-rendering-role="description"]';
  const REACTIONS_TOOLBAR = '[role="toolbar"], [aria-label*="who reacted" i]';
  // Anchors that mark an element as the POST's (never a comment's); order = preference.
  const POST_ANCHOR_SELECTOR = `${MESSAGE_SELECTOR}, ${PROFILE_NAME_SELECTOR}, ${LIKE_MARKER}, ${COMMENT_MARKER}`;
  const ACTIONS_BUTTON = /^actions for this post\b/i;
  const DATE_LABEL =
    /^(?:[\p{L}]+,\s*)?(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}(?:,\s*\d{4})?(?:\s+at\s+\d{1,2}:\d{2}\s*(?:[AaPp][Mm])?)?$/u;
  const WEEKDAY_PREFIX = /^[\p{L}]+,\s*/u;
  const SHORT_AGE =
    /^(?:\d{1,3}\s?(?:m|h|d|w|min|mins|hr|hrs|hour|hours|day|days|week|weeks)(?:\s+ago)?|just now|now|yesterday(?: at \d{1,2}:\d{2}(?: [ap]m)?)?)$/i;

  const squash = (value) =>
    String(value ?? '')
      .replace(/\u00a0/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const controlName = (el) => squash(el.getAttribute('aria-label') || el.textContent);

  // DOM GUESS, two detectors, earliest in document order wins:
  //  - structural (language-neutral): an element owned by the post (not inside a nested
  //    role=article) with 3–6 element children where EVERY child is or holds a button /
  //    role=button and carries ≤ 40 chars of text — the Like / Comment / Share (/ Send) row.
  //  - labelled (English): the nearest ancestor of the first own "Like" control that also holds
  //    an own "Comment" control.
  // Either candidate must carry ≤ 120 chars of text so a match can never swallow the post body.
  // The POSITIVE action row (live shape): the nearest ancestor of the post's own like_button
  // marker that also holds the comment_button or share_button marker. null when absent.
  function findActionRow(scope, primary) {
    const own = (el) => el.closest('[role="article"]') === primary;
    const like = [...scope.querySelectorAll(LIKE_MARKER)].find(own);
    if (!like) return null;
    for (let node = like.parentElement; node && node !== scope; node = node.parentElement)
      if (node.querySelector(`${COMMENT_MARKER}, ${SHARE_MARKER}`)) return node;
    return null;
  }

  function findActionToolbar(clone, primary, actionRow = findActionRow(clone, primary)) {
    if (actionRow) return actionRow; // the anchored row beats every heuristic
    const own = (el) => el.closest('[role="article"]') === primary;
    const small = (el) => squash(el.textContent).length <= TOOLBAR_MAX_TEXT;
    const holdsControl = (el) => el.matches(CONTROL_SELECTOR) || el.querySelector(CONTROL_SELECTOR);
    const candidates = [];

    const structural = [...clone.querySelectorAll('*')].find((el) => {
      if (!own(el) || el === primary) return false;
      const children = [...el.children];
      return (
        children.length >= 3 &&
        children.length <= 6 &&
        small(el) &&
        children.every((child) => holdsControl(child) && squash(child.textContent).length <= 40)
      );
    });
    if (structural) candidates.push(structural);

    const controls = [...clone.querySelectorAll(CONTROL_SELECTOR)].filter(own);
    const like = controls.find((el) => TOOLBAR_LIKE.test(controlName(el)));
    if (like) {
      for (let node = like.parentElement; node && node !== clone; node = node.parentElement) {
        if (node === primary || !small(node)) break;
        if (controls.some((el) => node.contains(el) && TOOLBAR_COMMENT.test(controlName(el)))) {
          candidates.push(node);
          break;
        }
      }
    }
    if (!candidates.length) return null;
    return candidates.reduce((first, next) =>
      first.compareDocumentPosition(next) & DOCUMENT_POSITION_FOLLOWING ? first : next,
    );
  }

  // `b` follows `a` in document order (descendants of `a` count as following).
  function follows(a, b) {
    return Boolean(a.compareDocumentPosition(b) & DOCUMENT_POSITION_FOLLOWING);
  }

  // Everything that marks the COMMENT side of a unit, earliest in document order wins: a nested
  // role=article, a comment permalink, a composer, a "Comment by"/"Reply by" or composer label, a
  // comment-list control, the action toolbar. Read-only: works on the live element.
  function firstCommentMarker(scope, primary, actionRow = null) {
    const markers = [];
    for (const el of scope.querySelectorAll('[role="article"]'))
      if (el !== primary) markers.push(el);
    for (const el of scope.querySelectorAll(`${RESIDUAL_LINK}, ${COMPOSER_SELECTOR}`))
      markers.push(el);
    for (const el of scope.querySelectorAll('[aria-label]')) {
      const label = (el.getAttribute('aria-label') || '').trim();
      if ((el !== primary && COMMENT_LABEL.test(label)) || COMPOSER_LABEL.test(label))
        markers.push(el);
    }
    for (const el of scope.querySelectorAll(CONTROL_SELECTOR))
      if (COMMENT_LIST_CONTROL.test(controlName(el))) markers.push(el);
    const toolbar = findActionToolbar(scope, primary, actionRow);
    if (toolbar) markers.push(toolbar);
    if (!markers.length) return null;
    return markers.reduce((first, next) => (follows(first, next) ? first : next));
  }

  // The post's primary article: the unit when it is one; else the first article holding a post
  // anchor (legacy shape: the post article with comments nested inside it); else, when the unit
  // carries post anchors outside any article (live shape), none — every article is a comment.
  // A unit with no anchors at all keeps the legacy reading (its first article is the post).
  function postPrimary(unit) {
    if (unit.matches('[role="article"]')) return unit;
    const articles = [...unit.querySelectorAll('[role="article"]')];
    const anchored = articles.find((article) => article.querySelector(POST_ANCHOR_SELECTOR));
    if (anchored) return anchored;
    return unit.querySelector(POST_ANCHOR_SELECTOR) ? null : (articles[0] ?? null);
  }

  // Which detector produced a comment marker (capture mode records it per unit — a diagnosis,
  // never a behaviour change). Same tests as firstCommentMarker, in its priority order.
  function markerKind(el, primary, actionRow = null) {
    if (!el) return null;
    if (actionRow && el === actionRow) return 'action-row';
    if (el !== primary && el.matches('[role="article"]')) return 'nested-article';
    if (el.matches(RESIDUAL_LINK)) return 'comment-link';
    if (el.matches(COMPOSER_SELECTOR)) return 'composer';
    const label = (el.getAttribute('aria-label') || '').trim();
    if (el !== primary && COMMENT_LABEL.test(label)) return 'comment-label';
    if (COMPOSER_LABEL.test(label)) return 'composer-label';
    if (el.matches(CONTROL_SELECTOR) && COMMENT_LIST_CONTROL.test(controlName(el)))
      return 'list-control';
    return 'toolbar';
  }

  // The post's own region: the post article (the unit itself or its first role=article), minus
  // everything from the first comment marker on. `inRegion(el)` is the single ownership test every
  // positive copy below uses.
  // `inPost(el)`: owned by the post, not by a comment article (true on both sides of the cut);
  // `inRegion(el)`: inPost AND before the cut. `footer` is the action row (or the heuristic
  // toolbar) — the post's own end anchor, where the live shape keeps the counts.
  function postRegion(unit) {
    const primary = postPrimary(unit);
    const scope = primary ?? unit;
    const inPost = (el) => el.closest('[role="article"]') === primary;
    const actionRow = findActionRow(scope, primary);
    const cut = firstCommentMarker(scope, primary, actionRow);
    const cutKind = markerKind(cut, primary, actionRow);
    const footer = actionRow ?? (cutKind === 'toolbar' ? cut : null);
    const inRegion = (el) =>
      inPost(el) && !(cut && (el === cut || cut.contains(el) || follows(cut, el)));
    return { primary, scope, cut, cutKind, actionRow, footer, inPost, inRegion };
  }

  // The post's author: the profile_name block's link (live shape), else the first own
  // `a[aria-label]` before `before` (legacy). {el, name, href} or null. `name` may be '' when
  // the block is present but its text is not (the anchor still bounds the post).
  function findAuthor(region, before) {
    const profileName = [...region.scope.querySelectorAll(PROFILE_NAME_SELECTOR)].find(
      region.inRegion,
    );
    if (profileName) {
      const link = [...profileName.querySelectorAll('a')].find((a) => squash(a.textContent));
      return {
        el: link ?? profileName,
        name: squash((link ?? profileName).textContent).slice(0, 80),
        href: link?.getAttribute('href') ?? null,
      };
    }
    const link = [...region.scope.querySelectorAll('a[aria-label]')].find(
      (el) => region.inRegion(el) && (!before || follows(el, before)),
    );
    return link
      ? {
          el: link,
          name: squash(link.getAttribute('aria-label')).slice(0, 80),
          href: link.getAttribute('href'),
          legacy: true,
        }
      : null;
  }

  // The post's own timestamp links (live shape): an `a` in the region, before `before`, whose
  // aria-label is a full date or whose short text is a relative age ("2h", "3 d", "just now").
  function timestampLinks(region, before) {
    return [...region.scope.querySelectorAll('a')].filter((a) => {
      if (!region.inRegion(a) || (before && !follows(a, before))) return false;
      const text = squash(a.textContent);
      return (
        DATE_LABEL.test(squash(a.getAttribute('aria-label'))) ||
        (text.length <= 16 && SHORT_AGE.test(text))
      );
    });
  }

  function canonicalPostPermalink(href, groupId, baseUrl = 'https://www.facebook.com/') {
    let url;
    try {
      url = new URL(String(href ?? '').replaceAll('&amp;', '&'), baseUrl);
    } catch {
      return null;
    }
    if (!/^(?:[a-z0-9-]+\.)*facebook\.com$/i.test(url.hostname)) return null;
    const gid =
      String(groupId ?? '').trim() || /\/groups\/([^/?#]+)/i.exec(url.pathname)?.[1] || null;
    const postId =
      /\/(?:posts|permalink)\/([\w.-]+)/i.exec(url.pathname)?.[1] ||
      url.searchParams.get('story_fbid') ||
      /(?:^|[.,])gm\.([\w.-]+)/i.exec(url.searchParams.get('set') ?? '')?.[1] ||
      null;
    if (!gid || !postId) return null;
    return `https://www.facebook.com/groups/${encodeURIComponent(gid)}/posts/${encodeURIComponent(postId)}/`;
  }

  function stableDomPostId(unit, region = postRegion(unit)) {
    for (const element of [unit, region.scope]) {
      for (const name of ['data-post-id', 'data-story-id']) {
        const value = element?.getAttribute?.(name)?.trim();
        if (value && /^[\w.-]{1,128}$/.test(value)) return value;
      }
      const id = element?.getAttribute?.('id') ?? '';
      const idFragment = /(?:^|[_-])(?:post|story)[_-]([\w.-]{1,128})$/i.exec(id)?.[1];
      if (idFragment) return idFragment;
    }
    for (const anchor of region.scope.querySelectorAll('a[href]')) {
      if (!region.inRegion(anchor) || /comment_id=/i.test(anchor.getAttribute('href') || '')) continue;
      let url;
      try {
        url = new URL(anchor.getAttribute('href'), unit.ownerDocument.location?.href);
      } catch {
        continue;
      }
      const postId =
        /\/(?:posts|permalink)\/([\w.-]+)/i.exec(url.pathname)?.[1] ||
        url.searchParams.get('story_fbid') ||
        /(?:^|[.,])gm\.([\w.-]+)/i.exec(url.searchParams.get('set') ?? '')?.[1];
      if (postId && postId.length <= 128) return postId;
    }
    return null;
  }

  function postPermalink(unit, region, groupId, baseUrl) {
    for (const anchor of region.scope.querySelectorAll('a[href]')) {
      if (!region.inRegion(anchor) || /comment_id=/i.test(anchor.getAttribute('href') || '')) continue;
      const canonical = canonicalPostPermalink(anchor.getAttribute('href'), groupId, baseUrl);
      if (canonical) return canonical;
    }
    return null;
  }

  // Live shape since December 2026: the time is drawn without text or label, so timestampLinks
  // cannot know it. It is the first link after the author that shows no words, and it goes to
  // "/?..." until it is hovered. Only that one: a link further down can belong to a shared post.
  function blankTimeLink(region, before) {
    const author = findAuthor(region, before)?.el;
    if (!author) return null;
    const first = [...region.scope.querySelectorAll('a[href]')].find((a) =>
      region.inRegion(a) && follows(author, a) && (!before || follows(a, before)) && !squash(a.textContent) && !a.getAttribute('aria-label'),
    );
    return first?.getAttribute('href').startsWith('/?') ? first : null;
  }

  const hoverTries = new WeakMap();
  const MAX_HOVER_TRIES = 3;

  // Facebook leaves live timestamp hrefs as "/" until interaction. Focus and hover every visible
  // post timestamp, then yield once so React can replace the lazy href before capture reads it.
  async function resolveVisiblePermalinks(doc, win) {
    const visible = visibleIn(win);
    const feed = doc.querySelector('[role="feed"]');
    const positioned = [...(feed ?? doc).querySelectorAll('[aria-posinset]')];
    const units = positioned.length ? positioned : [...(feed?.children ?? [])];
    let touched = 0;
    for (const unit of units.filter(visible)) {
      const region = postRegion(unit);
      const message = [...region.scope.querySelectorAll(MESSAGE_SELECTOR)].find(region.inRegion);
      const blank = blankTimeLink(region, message);
      const tries = blank ? (hoverTries.get(blank) ?? 0) : 0;
      if (blank) hoverTries.set(blank, tries + 1);
      const links = timestampLinks(region, message);
      if (blank && tries < MAX_HOVER_TRIES && !links.includes(blank)) links.push(blank);
      for (const anchor of links) {
        anchor.focus?.({ preventScroll: true });
        for (const type of ['pointerover', 'mouseover', 'mouseenter'])
          anchor.dispatchEvent(new win.MouseEvent(type, { bubbles: true }));
        touched += 1;
      }
    }
    if (touched) await new Promise((resolve) => win.setTimeout(resolve, 50));
    return touched;
  }

  function activityLogEntries(doc, job = {}) {
    const allowed = new Set((job.groupIds ?? []).map((value) => String(value).toLowerCase()));
    const entries = [];
    const seen = new Set();
    for (const block of doc.querySelectorAll('[role="article"], [data-llfb-activity-entry]')) {
      // This phrase is used only as an in-page ownership check. It never leaves the page.
      if (!/\byou commented\b/i.test(block.textContent ?? '')) continue;
      const commentAnchor = [...block.querySelectorAll('a[href*="comment_id="]')].find((a) => {
        try {
          const url = new URL(a.getAttribute('href'), doc.location?.href);
          const gid = /\/groups\/([^/?#]+)/i.exec(url.pathname)?.[1]?.toLowerCase();
          return !allowed.size || (gid && allowed.has(gid));
        } catch {
          return false;
        }
      });
      if (!commentAnchor) continue;
      const raw = new URL(commentAnchor.getAttribute('href'), doc.location?.href);
      const postPermalink = canonicalPostPermalink(raw.href, null, doc.location?.href);
      const commentId = raw.searchParams.get('comment_id');
      if (!postPermalink || !commentId || seen.has(commentId)) continue;
      seen.add(commentId);
      let reactionCount = 0;
      let replyCount = 0;
      for (const el of block.querySelectorAll('[aria-label], span, [role="button"]')) {
        const value = `${el.getAttribute('aria-label') ?? ''} ${el.textContent ?? ''}`;
        const reactions = new RegExp(`${COUNT}\\s*(?:reactions?|likes?)\\b`, 'i').exec(value);
        const replies = new RegExp(`${COUNT}\\s*repl(?:y|ies)\\b`, 'i').exec(value);
        if (reactions) reactionCount = Math.max(reactionCount, parseCount(reactions[1]));
        if (replies) replyCount = Math.max(replyCount, parseCount(replies[1]));
      }
      const time = block.querySelector('time[datetime], abbr[title]');
      entries.push({
        postPermalink,
        commentUrl: `${postPermalink}?comment_id=${encodeURIComponent(commentId)}`,
        commentId,
        reactionCount,
        replyCount,
        commentedAt: time?.getAttribute('datetime') ?? time?.getAttribute('title') ?? null,
      });
    }
    return entries;
  }

  // Timestamp candidate strings in the order firstOwnTimestamp tries them: the permalink's
  // attributes (legacy), each date link's label (weekday stripped — relativeAgeMs reads
  // "September 30, 2026 at 3:15 PM") then its short text, then abbr/time (legacy).
  function timestampValues(region, permalink, before) {
    const attrs = (el) => [
      el.getAttribute('datetime'),
      el.getAttribute('title'),
      el.getAttribute('aria-label'),
      el.textContent,
    ];
    const abbrs = [...region.scope.querySelectorAll('abbr, time')].filter(
      (el) => region.inRegion(el) && (!before || follows(el, before)),
    );
    return [
      ...(permalink ? attrs(permalink) : []),
      ...timestampLinks(region, before).flatMap((a) => [
        squash(a.getAttribute('aria-label')).replace(WEEKDAY_PREFIX, ''),
        a.textContent,
      ]),
      ...abbrs.flatMap(attrs),
    ].filter(Boolean);
  }

  function holdsResidue(clone) {
    return (
      Boolean(clone.querySelector(`[role="article"], ${RESIDUAL_LINK}, ${COMPOSER_SELECTOR}`)) ||
      [clone, ...clone.querySelectorAll('[aria-label]')].some((el) =>
        RESIDUAL_LABEL.test((el.getAttribute('aria-label') || '').trim()),
      )
    );
  }

  // The verdict buildPostHtml is built on: the post's message container inside the post region
  // and, when the unit is dropped, the reason code. Capture mode (skeleton.js) records the reason
  // per unit so the live markup can be read without any post text leaving the page.
  //   ok | ok-no-message | no-message-container | message-outside-region | message-holds-article
  //   | message-holds-comment-link-or-composer | message-holds-comment-label
  // ok-no-message: a photo / video / shared-only post. It is kept only when the post side of
  // the unit holds NO message container at all (one outside the region means the boundary is
  // wrong, not that the post is textless → message-outside-region, dropped) AND the post is
  // positively bounded on both sides — an author anchor in the region and the action row (or
  // toolbar) after it. Without all three there is no established post/comment boundary.
  function postMessageVerdict(unit, region = postRegion(unit)) {
    const messages = [...region.scope.querySelectorAll(MESSAGE_SELECTOR)].filter(region.inPost);
    const message = messages.find(region.inRegion);
    if (!message) {
      if (messages.length) return { message: null, body: null, reason: 'message-outside-region' };
      const anchored = Boolean(findAuthor(region, null)) && Boolean(region.footer);
      return {
        message: null,
        body: null,
        reason: anchored ? 'ok-no-message' : 'no-message-container',
      };
    }
    const body = message.cloneNode(true);
    if (body.querySelector('[role="article"]'))
      return { message, body: null, reason: 'message-holds-article' };
    if (body.querySelector(`${RESIDUAL_LINK}, ${COMPOSER_SELECTOR}`))
      return { message, body: null, reason: 'message-holds-comment-link-or-composer' };
    if (
      [body, ...body.querySelectorAll('[aria-label]')].some((el) =>
        RESIDUAL_LABEL.test((el.getAttribute('aria-label') || '').trim()),
      )
    )
      return { message, body: null, reason: 'message-holds-comment-label' };
    return { message, body, reason: 'ok' };
  }

  const lastInDocumentOrder = (elements) =>
    elements
      .filter(Boolean)
      .reduce((last, next) => (!last || follows(last, next) ? next : last), null);
  const firstInDocumentOrder = (elements) =>
    elements
      .filter(Boolean)
      .reduce((first, next) => (!first || follows(next, first) ? next : first), null);

  function copyAttributes(from, to, names) {
    for (const name of names) {
      const value = from.getAttribute(name);
      if (value) to.setAttribute(name, value);
    }
  }

  // Positive build of the uploaded html (see the block comment above). Returns the html string, or
  // null when the post/comment boundary cannot be established for this unit.
  function buildPostHtml(unit, region = postRegion(unit), canonicalPermalink = null) {
    const { message, body, reason } = postMessageVerdict(unit, region);
    if (!/^ok/.test(reason)) return null;
    if (body) for (const el of body.querySelectorAll(NEVER_COPIED)) el.remove();

    const doc = unit.ownerDocument;
    const out = doc.createElement('div');
    out.setAttribute('data-llfb-post', '');
    const domPostId = stableDomPostId(unit, region);
    if (domPostId) out.setAttribute('data-llfb-dom-post-id', domPostId);
    const part = (name) => {
      const el = doc.createElement('div');
      el.setAttribute('data-llfb-part', name);
      out.appendChild(el);
      return el;
    };
    const beforeMessage = (el) => region.inRegion(el) && (!message || follows(el, message));

    const author = findAuthor(region, message);
    if (author?.name) {
      const a = doc.createElement('a');
      a.setAttribute('aria-label', author.name);
      if (author.href) a.setAttribute('href', author.href);
      a.textContent = author.legacy ? squash(author.el.textContent) : author.name;
      part('author').appendChild(a);
    }

    const time = part('time');
    const permalink = [...region.scope.querySelectorAll(PERMALINK_SELECTOR)].find(
      (el) => region.inRegion(el) && !/comment_id=/i.test(el.getAttribute('href') || ''),
    );
    if (canonicalPermalink || permalink) {
      const a = doc.createElement('a');
      if (permalink) copyAttributes(permalink, a, ['aria-label', 'title']);
      a.setAttribute('href', canonicalPermalink || permalink.getAttribute('href'));
      a.textContent = permalink ? squash(permalink.textContent) : '';
      time.appendChild(a);
    }
    const dateLinks = timestampLinks(region, message).filter((a) => a !== permalink);
    for (const el of dateLinks) {
      const a = doc.createElement('a');
      copyAttributes(el, a, ['href', 'aria-label', 'title']);
      a.textContent = squash(el.textContent);
      time.appendChild(a);
    }
    for (const el of region.scope.querySelectorAll('abbr, time')) {
      if (!beforeMessage(el)) continue;
      const t = doc.createElement(el.tagName.toLowerCase());
      copyAttributes(el, t, ['title', 'datetime', 'aria-label']);
      t.textContent = squash(el.textContent);
      time.appendChild(t);
    }

    if (body) part('message').appendChild(body);

    // Where the header ends: the message; without one, the last header landmark (the post's
    // "Actions for this post" button, the author block, the timestamp links).
    const actionsButton = [...region.scope.querySelectorAll(CONTROL_SELECTOR)].find(
      (el) => region.inRegion(el) && ACTIONS_BUTTON.test(controlName(el)),
    );
    const headerEnd =
      message ?? lastInDocumentOrder([actionsButton, author?.el, permalink, ...dateLinks]);

    // Attachment preview (link / share card): Facebook's meta > title / description texts only,
    // after the header, and only when the block holds no comment residue (else fail closed).
    const meta = [...region.scope.querySelectorAll(META_SELECTOR)].find(
      (el) =>
        region.inRegion(el) && !message?.contains(el) && (!headerEnd || follows(headerEnd, el)),
    );
    if (meta) {
      const clone = meta.cloneNode(true);
      if (holdsResidue(clone)) return null;
      const attachment = part('attachment');
      for (const el of clone.querySelectorAll(META_TEXT_SELECTOR)) {
        const text = squash(el.textContent);
        if (!text) continue;
        const span = doc.createElement('span');
        span.setAttribute('data-llfb-meta', el.getAttribute('data-ad-rendering-role'));
        span.textContent = text;
        attachment.appendChild(span);
      }
    }

    // Post media is positively bounded on both sides: after the header (the message when there
    // is one), before the earliest of the count element / the action row / the cut. Without any
    // lower bound nothing outside the message is media. Reaction icons (role=presentation, the
    // reactions toolbar) are never media.
    const { reactions, commentCount, countElement } = extractEngagement(unit, region);
    const media = part('media');
    const mediaEnd = firstInDocumentOrder([countElement, region.actionRow, region.cut]);
    if (mediaEnd && headerEnd)
      for (const el of region.scope.querySelectorAll('img[src], video[src]')) {
        if (!region.inRegion(el) || message?.contains(el)) continue;
        if (!follows(headerEnd, el) || !follows(el, mediaEnd)) continue;
        if (el.getAttribute('role') === 'presentation' || el.closest(REACTIONS_TOOLBAR)) continue;
        const m = doc.createElement(el.tagName.toLowerCase());
        copyAttributes(el, m, ['src', 'alt']);
        media.appendChild(m);
      }

    const engagement = part('engagement');
    for (const [count, noun] of [
      [reactions, 'reactions'],
      [commentCount, 'comments'],
    ]) {
      if (count === null) continue;
      const span = doc.createElement('span');
      span.textContent = `${count} ${noun}`;
      engagement.appendChild(span);
    }
    return out.outerHTML;
  }

  // Kept under the name content.js / the tests call: the unit's uploadable html, or null.
  function sanitizeUnitElement(unit) {
    return buildPostHtml(unit);
  }

  // Port of captureVisibleUnits: the page.evaluate body plus the ownTimestamp post-processing.
  // Extension additions per unit: reactions, commentCount, and `html` is the sanitized clone
  // (sanitizeUnitElement) instead of the raw outerHTML. Every other field is computed exactly as
  // the original did, from the live element.
  function captureVisibleUnits(doc, win, job = {}) {
    const visible = visibleIn(win);
    const feed = doc.querySelector('[role="feed"]');
    const positioned = [...(feed ?? doc).querySelectorAll('[aria-posinset]')];
    const maxPosinset = positioned.reduce(
      (max, unit) => Math.max(max, Number(unit.getAttribute('aria-posinset')) || 0),
      0,
    );
    const candidates = positioned.length ? positioned : [...(feed?.children ?? [])];
    const units = candidates.filter(visible).map((unit) => {
      const text = (unit.textContent ?? '').trim();
      const author = unit.querySelector('a[aria-label]');
      const permalink = unit.querySelector(
        'a[href*="/posts/"], a[href*="story_fbid"], a[href*="permalink"]',
      );
      // Timestamps: the permalink and own abbr/time before the message (the CDP original), plus
      // the live shape's date links (timestampValues). The post region decides "own".
      const region = postRegion(unit);
      const messageRoot =
        [...region.scope.querySelectorAll(MESSAGE_SELECTOR)].find(region.inRegion) ?? null;
      const values = timestampValues(region, permalink, messageRoot);
      const canonicalPermalink = postPermalink(
        unit,
        region,
        job.groupId,
        doc.location?.href || 'https://www.facebook.com/',
      );
      const markers = [...unit.querySelectorAll('[aria-label], [role="heading"], strong')].map(
        (element) => element.getAttribute('aria-label') || element.textContent || '',
      );
      const ignoreForAge = markers.some((value) =>
        /^(?:pinned|featured|announcement)(?: post)?$/i.test(value.trim()),
      );
      const position = Number(unit.getAttribute('aria-posinset')) || null;
      const { reactions, commentCount } = extractEngagement(unit, region);
      const domPostId = stableDomPostId(unit, region);
      return {
        position,
        identity:
          canonicalPermalink ||
          `${author?.getAttribute('aria-label') ?? ''}|${text.slice(0, 160)}`,
        textLength: text.length,
        hasAuthor: Boolean(author),
        html: buildPostHtml(unit, region, canonicalPermalink),
        ignoreForAge,
        ownTimestamp: firstOwnTimestamp(values),
        reactions,
        permalink: canonicalPermalink,
        commentCount,
        domPostId,
      };
    });
    return { units, maxPosinset };
  }

  // ---- extension-only helpers -----------------------------------------------------------------

  // Dedicated challenge UI only (DOM GUESS, structural — no page text): a captcha iframe/widget or
  // a checkpoint / two-factor form. Returns 'captcha' | 'checkpoint' | null.
  const CAPTCHA_UI =
    'iframe[src*="captcha" i], iframe[title*="captcha" i], [id*="captcha" i], ' +
    '[name*="captcha" i], .g-recaptcha, [data-sitekey]';
  const CHECKPOINT_UI =
    'form[action*="checkpoint"], form[action*="two_step_verification"], ' +
    'input[name="approvals_code"], [autocomplete="one-time-code"]';
  function challengeUi(doc) {
    if (doc.querySelector(CAPTCHA_UI)) return 'captcha';
    if (doc.querySelector(CHECKPOINT_UI)) return 'checkpoint';
    return null;
  }

  // Same inputs the CDP collector's inspectPage() gathered, plus the structural signals classifyPage
  // now relies on (rendered feed, challenge UI). Page text is only used for "isn't available".
  function inspectPage(doc, url) {
    const elements = [...doc.querySelectorAll('button, [role="button"], input')];
    const name = (el) =>
      el.getAttribute('aria-label') || el.textContent || el.getAttribute('value') || '';
    return classifyPage({
      url,
      text: (doc.body?.innerText ?? doc.body?.textContent ?? '').slice(0, 50_000),
      hasPassword: Boolean(doc.querySelector('input[type="password"], input[name="pass"]')),
      hasJoinGroup: elements.some((el) => /^Join group$/i.test(name(el).trim())),
      hasFeed: Boolean(doc.querySelector('[role="feed"], [aria-posinset]')),
      challenge: challengeUi(doc),
    });
  }

  // The group shell has rendered enough to classify (feed/article, or unavailable/join text).
  function shellReady(doc) {
    return Boolean(
      doc.querySelector('[role="feed"], [role="article"]') ||
      /this content isn['’]t available|join group/i.test(
        doc.body?.innerText ?? doc.body?.textContent ?? '',
      ),
    );
  }

  // Who is the page acting as? (Codex round 2 #3: a missing i_user cookie used to count as
  // "personal verified".) Positive signals only:
  //  - Page: the i_user cookie is readable (Facebook sets it while acting as a Page; it may also be
  //    HttpOnly, so its absence proves nothing), or the top-bar account control
  //    ([role="banner"] element whose aria-label starts "Your profile" / "Account") names the
  //    acting Page (actingPage.name, FB_ACTING_PAGE in fb-groups-checklist.mjs) or links to its id.
  //  - personal: that account control is present and names/links to neither.
  //  - neither → 'unverified'. CHOICE: unverified does NOT stop the run — the account control is a
  //    DOM guess, and an unverifiable guess must not block every weekly run; the result carries
  //    coverage.profileVerified=false and the receiver records it.
  //
  // Codex round 3 #2: a Page other than the configured one used to read as personal. Now ANY
  // acting-as-a-Page signal is 'page' — the configured Page's name/id in the account control, or
  // acting-as-a-Page wording anywhere in the banner (PAGE_ACTOR_SIGNAL, DOM GUESS: "Your Page",
  // "acting as", the profile-switch bar's "Switch now" / "Switch back"). While reading as personal
  // every Page signal is wrong-profile, whichever Page it is. The receiver / runner additionally
  // refuse to ledger a not-member / unavailable result from an unverified profile.
  const PAGE_ACTOR_SIGNAL = /\b(?:your page|acting as|switch now|switch back)\b/i;

  function actorSignal(doc, actingPage) {
    const banner = doc?.querySelector?.('[role="banner"]');
    if (!banner) return null;
    const bannerLabels = [...banner.querySelectorAll('[aria-label]')].map((el) =>
      (el.getAttribute('aria-label') || '').trim(),
    );
    const pageWordingInBanner = bannerLabels.some((label) => PAGE_ACTOR_SIGNAL.test(label));
    const control = [...banner.querySelectorAll('[aria-label]')].find((el) =>
      /^(?:your profile|account)\b/i.test((el.getAttribute('aria-label') || '').trim()),
    );
    if (!control) return pageWordingInBanner ? 'page' : null;
    const parts = [control, ...control.querySelectorAll('*')].flatMap((el) => [
      el.getAttribute('aria-label') || '',
      el.getAttribute('href') || '',
      el.getAttribute('xlink:href') || '',
    ]);
    parts.push(control.textContent || '');
    const name = String(actingPage?.name ?? '')
      .trim()
      .toLowerCase();
    const id = String(actingPage?.id ?? '').trim();
    const namesPage = parts.some(
      (part) =>
        (name && part.trim().toLowerCase() === name) ||
        (id && new RegExp(`[=/]${id.replace(/[^\w-]/g, '\\$&')}(?:\\D|$)`).test(part)),
    );
    const pageWording = pageWordingInBanner || parts.some((part) => PAGE_ACTOR_SIGNAL.test(part));
    return namesPage || pageWording ? 'page' : 'personal';
  }

  function profileCheck({ doc, cookie = '', readAs = 'personal', actingPage = null } = {}) {
    const iUser = /(?:^|;\s*)i_user=\d+/.test(String(cookie));
    const actor = iUser ? 'page' : actorSignal(doc, actingPage);
    if (!actor) return { status: 'unverified', profileVerified: false };
    const wanted = readAs === 'page' ? 'page' : 'personal';
    return actor === wanted
      ? { status: 'ok', profileVerified: true }
      : { status: 'wrong-profile', profileVerified: false };
  }

  // Kept for content.js: true = wrong profile, false = verified, null = unverified. `doc` defaults
  // to the content script's own document.
  function detectWrongProfile({ cookie = '', readAs = 'personal', doc, actingPage = null } = {}) {
    const { status } = profileCheck({ doc: doc ?? root.document, cookie, readAs, actingPage });
    return status === 'unverified' ? null : status === 'wrong-profile';
  }

  // Stagnation for a human-paced tick. The CDP loop counted a scroll as stagnant when no new
  // aria-posinset (or unit) appeared; one human tick moves ~350–800 px (the CDP scroll moved
  // ~2 000 px), so a tall post would read as "feed end" after three ticks. Extension rule: a tick
  // is stagnant only when the original rule says so AND we are at the bottom of the page AND the
  // page did not grow.
  function madeProgress({
    snapshotMaxPosinset,
    previousMaxPosinset,
    harvestCount,
    previousHarvestCount,
    nearBottom = true,
    scrollHeight = 0,
    previousScrollHeight = 0,
  }) {
    const original = snapshotMaxPosinset
      ? snapshotMaxPosinset > previousMaxPosinset
      : harvestCount > previousHarvestCount;
    return original || !nearBottom || scrollHeight > previousScrollHeight;
  }

  // Feed slots seen so far. aria-posinset is the primary signal, but when Facebook omits it the
  // capture falls back to the feed's children and maxPosinset stays 0 — so the number of distinct
  // merged units counts too. Without this a posinset-less feed read as "stunted" after 20 scrolls.
  function harvestSlotCount(harvest) {
    return Math.max(Number(harvest?.maxPosinset) || 0, harvest?.units?.length ?? 0);
  }

  // One tick's stop decision: stopDecision plus the stunted-feed rule (slot count still ≤ 3 after
  // 20 scrolls — the CDP symptom). While the feed shows ≤ 3 slots a feed-end stop is suppressed
  // until the stunted check can fire; the seven-days rule, scroll cap and wall budget still apply.
  function tickDecision({
    units,
    slotCount,
    now,
    stagnantScrolls,
    scrollCount,
    elapsedMs,
    scrollCap,
    wallBudgetMs,
  }) {
    const ageStopMet = Boolean(trailingOldBoundary(units, now));
    const lowSlots = slotCount <= STUNTED_MAX_SLOTS;
    if (!ageStopMet && lowSlots && scrollCount >= STUNTED_SCROLLS)
      return { stop: true, status: 'stunted', reason: 'stunted-feed', ageRuleMet: false };
    const decision = stopDecision({
      ageStopMet,
      stagnantScrolls: lowSlots ? 0 : stagnantScrolls,
      scrollCount,
      elapsedMs,
      scrollCap,
      wallBudgetMs,
    });
    return { ...decision, status: decision.stop ? 'collected' : null };
  }

  // Hidden-time bookkeeping for one group (clock = ms). update(visible) is called on every
  // visibilitychange and every poll; snapshot() → {hidden, hiddenMs (cumulative), continuousMs
  // (current hidden stretch), lastHiddenAt (clock of the last hidden moment, null = never),
  // epoch (number of hidden stretches started)}.
  function visibilityTracker(clock, visible = true) {
    let hiddenSince = visible ? null : clock();
    let doneMs = 0;
    let lastHiddenAt = visible ? null : hiddenSince;
    let epoch = visible ? 0 : 1;
    return {
      update(isVisible) {
        const t = clock();
        if (!isVisible) {
          if (hiddenSince == null) {
            hiddenSince = t;
            epoch += 1;
          }
          lastHiddenAt = t;
        } else if (hiddenSince != null) {
          doneMs += t - hiddenSince;
          lastHiddenAt = t;
          hiddenSince = null;
        }
      },
      snapshot() {
        const t = clock();
        const hidden = hiddenSince != null;
        const continuousMs = hidden ? t - hiddenSince : 0;
        return {
          hidden,
          hiddenMs: doneMs + continuousMs,
          continuousMs,
          lastHiddenAt: hidden ? t : lastHiddenAt,
          epoch,
        };
      },
    };
  }

  // A stunted verdict is only trusted for a tab that stayed visible: hidden now, or hidden at
  // any moment in the last HIDDEN_RECENT_MS, turns it into tab-hidden.
  function hiddenRecently(snapshot, nowMs, windowMs = HIDDEN_RECENT_MS) {
    if (!snapshot || snapshot.hiddenMs <= 0) return false;
    if (snapshot.hidden) return true;
    return snapshot.lastHiddenAt != null && nowMs - snapshot.lastHiddenAt <= windowMs;
  }

  // Units + coverage block for POST /result (schema v1). Only recent units leave the page, and
  // only those whose html survived sanitizing; the rest are counted in coverage.sanitizeDropped.
  // profileVerified is profileCheck's verdict; anything but an explicit true reports false.
  function buildCoverage({
    harvest,
    now,
    stopReason,
    ageRuleMet,
    scrolls,
    wallMs,
    profileVerified = false,
  }) {
    const recent = recentHarvestUnits(harvest.units, now);
    const clean = recent.filter((unit) => typeof unit.html === 'string');
    return {
      units: clean.map((unit) => ({
        key: unit.key,
        position: unit.position,
        html: unit.html,
        ownTimestamp: unit.ownTimestamp ?? null,
        ignoreForAge: Boolean(unit.ignoreForAge),
        reactions: Number.isFinite(unit.reactions) ? unit.reactions : null,
        reactionCount: Number.isFinite(unit.reactions) ? unit.reactions : null,
        commentCount: Number.isFinite(unit.commentCount) ? unit.commentCount : null,
        permalink: typeof unit.permalink === 'string' ? unit.permalink : null,
      })),
      coverage: {
        harvestedCount: harvest.units.length,
        recentCount: recent.length,
        slotCount: harvestSlotCount(harvest),
        coverageAgeMs: harvestCoverageAge(harvest.units, now, stopReason),
        partial: ['scroll-cap', 'wall-budget'].includes(stopReason),
        ageRuleMet: Boolean(ageRuleMet),
        scrolls,
        wallMs,
        sanitizeDropped: recent.length - clean.length,
        profileVerified: profileVerified === true,
      },
    };
  }

  // Human rhythm from the proven test extension: scrollBy 350–800 px (smooth), then mostly a
  // 1.2–3.2 s pause, 12 % of the time a 4–8 s "reading" pause.
  function humanScrollStep(random = Math.random) {
    const top = 350 + Math.floor(random() * 451);
    const pauseMs = random() < 0.12 ? 4000 + random() * 4000 : 1200 + random() * 2000;
    return { top, pauseMs };
  }

  // Tab ↔ group binding (Codex round 3 #3). The group segment of a facebook.com group URL,
  // normalized (decoded, lower-cased); null for anything else.
  function groupSegment(url) {
    const match = /^https:\/\/www\.facebook\.com\/groups\/([^/?#]+)/i.exec(String(url ?? ''));
    if (!match) return null;
    let segment = match[1];
    try {
      segment = decodeURIComponent(segment);
    } catch {
      // keep the raw segment
    }
    segment = segment.trim().toLowerCase();
    return segment && !/^\.+$/.test(segment) ? segment : null;
  }

  // Does the page at `url` belong to `job`'s group? Only an exact match of the page's group
  // segment with the job's groupId, the job url's own segment or a configured alias (vanity
  // name) counts; a redirect to another group, a vanity Facebook chose on its own, or any
  // non-group page is a mismatch — reported as failed{redirected}, never harvested.
  function groupMatches(url, job) {
    const page = groupSegment(url);
    if (!page) return false;
    const wanted = [
      job?.groupId,
      groupSegment(job?.url),
      ...(Array.isArray(job?.aliases) ? job.aliases : []),
    ]
      .map((value) =>
        String(value ?? '')
          .trim()
          .toLowerCase(),
      )
      .filter(Boolean);
    return wanted.includes(page);
  }

  Object.assign(LLFB, {
    groupSegment,
    groupMatches,
    postRegion,
    postPrimary,
    postMessageVerdict,
    markerKind,
    findActionRow,
    findAuthor,
    timestampLinks,
    canonicalPostPermalink,
    postPermalink,
    resolveVisiblePermalinks,
    activityLogEntries,
    timestampValues,
    buttonCount,
    buildPostHtml,
    MESSAGE_SELECTOR,
    PERMALINK_SELECTOR,
    DAY_MS,
    AGE_STOP_COUNT,
    STUNTED_SCROLLS,
    STUNTED_MAX_SLOTS,
    TAB_HIDDEN_MAX_MS,
    HIDDEN_RECENT_MS,
    visibilityTracker,
    hiddenRecently,
    relativeAgeMs,
    unitAgeMs,
    trailingOldBoundary,
    recentHarvestUnits,
    harvestCoverageAge,
    stopDecision,
    classifyPage,
    neutralizeArticleRoles,
    firstOwnTimestamp,
    mergeHarvest,
    emptyHarvest,
    expandVisibleUnits,
    captureVisibleUnits,
    sanitizeUnitElement,
    harvestSlotCount,
    parseCount,
    extractEngagement,
    inspectPage,
    shellReady,
    detectWrongProfile,
    profileCheck,
    challengeUi,
    findActionToolbar,
    madeProgress,
    tickDecision,
    buildCoverage,
    humanScrollStep,
  });
})(globalThis);
