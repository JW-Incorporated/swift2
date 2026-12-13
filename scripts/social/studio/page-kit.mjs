/* global document, Element, MutationObserver, innerHeight, innerWidth, MessageChannel, NodeFilter, performance, requestAnimationFrame, window */
// The studio's hands inside the page: time, cards, the finger, and an eye on
// what is showing. One function, since it is sent to the browser as text.
/** Runs in the page before any site script. */
export function installPageKit() {
  const seen = new WeakSet();
  const nativeScrollTo = Element.prototype.scrollTo;
  const root = () => document.scrollingElement;
  const glide = (el, top) => {
    const from = el.scrollTop;
    const start = performance.now();
    const ms = Math.min(700, 260 + Math.abs(top - from) * 0.25);
    const tick = () => {
      const u = Math.min(1, (performance.now() - start) / ms);
      nativeScrollTo.call(el, {
        top: from + (top - from) * (1 - (1 - u) ** 3),
        behavior: 'instant',
      });
      if (u < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  const patch = (owner, name, toElement) => {
    const native = owner[name];
    owner[name] = function patched(...args) {
      if (args[0]?.behavior !== 'smooth') return native.apply(this, args);
      const el = toElement(this);
      if (name === 'scrollIntoView') {
        const before = root().scrollTop;
        native.call(this, { ...args[0], behavior: 'instant' });
        const target = root().scrollTop;
        nativeScrollTo.call(root(), { top: before, behavior: 'instant' });
        return glide(root(), target);
      }
      return glide(
        el,
        name === 'scrollBy' ? el.scrollTop + (args[0].top ?? 0) : (args[0].top ?? el.scrollTop),
      );
    };
  };
  patch(Element.prototype, 'scrollTo', (el) => el);
  patch(Element.prototype, 'scrollBy', (el) => el);
  patch(Element.prototype, 'scrollIntoView', (el) => el);
  patch(window, 'scrollTo', root);
  patch(window, 'scrollBy', root);

  /** A card's id; a look in The Runway carries none, so it goes by its name. */
  const cardId = (el) =>
    el.dataset.llItem?.replace(/^true$/, '') ||
    `look:${el.querySelector('h3')?.textContent.trim()}`;

  window.studio = {
    /** Lines that lost their era word to dateOnly(). */
    redated: 0,
    /** Cuts "1989 · August 21, 2017" down to its date, now and when a page opens later. */
    dateOnly(names) {
      const sweep = () => {
        for (const line of document.querySelectorAll('span, p, div')) {
          const nodes = [...line.childNodes].filter((node) => node.nodeType === 3);
          const [name, ...rest] = nodes
            .map((node) => node.data)
            .join('')
            .split(' · ');
          if (!names.includes(name.trim()) || !/\d{4}/.test(rest[0] ?? '')) continue;
          nodes[0].data = rest.join(' · ');
          for (const node of nodes.slice(1)) node.data = '';
          this.redated += 1;
        }
      };
      sweep();
      new MutationObserver(sweep).observe(document.body, { childList: true, subtree: true });
    },
    /** Takes every card off the page that is not in `ids`, and every link or search row that names one of `titles`, now and when one mounts later. The rail skips a card with no date. */
    only({ ids, titles }) {
      const fit = new Set(ids);
      const unfit = new Set(titles);
      const flat = (text) => text.replace(/\s+/g, ' ').trim();
      const sweep = () => {
        for (const card of document.querySelectorAll('[data-ll-item]:not([data-studio-hide])')) {
          const id = cardId(card);
          if (fit.has(id) || id.startsWith('era-thread-') || id.endsWith('__end')) continue;
          card.setAttribute('data-studio-hide', '');
          card.removeAttribute('data-ll-date');
        }
        const rows = 'button:not([data-studio-hide]), a:not([data-studio-hide]), [role="option"]';
        for (const row of document.querySelectorAll(rows))
          if ([row, ...row.querySelectorAll('*')].some((el) => unfit.has(flat(el.textContent))))
            (row.closest('li') ?? row).setAttribute('data-studio-hide', '');
      };
      sweep();
      new MutationObserver(sweep).observe(document.body, { childList: true, subtree: true });
    },
    /** Ends whatever was moving off camera, so the first frame is a settled page. */
    rest() {
      for (const animation of document.getAnimations()) {
        seen.add(animation);
        if (Number.isFinite(Number(animation.effect?.getComputedTiming().endTime)))
          animation.finish();
        else animation.pause();
      }
    },
    /** Moves every CSS animation and transition on by `dt` ms. One seen for the first time starts at zero. */
    animate(dt) {
      for (const animation of document.getAnimations()) {
        if (!seen.has(animation)) {
          seen.add(animation);
          animation.pause();
          animation.currentTime = 0;
          continue;
        }
        if (animation.playState === 'finished') continue;
        const end = Number(animation.effect?.getComputedTiming().endTime ?? 0);
        const next = Number(animation.currentTime ?? 0) + dt;
        if (next >= end) animation.finish();
        else animation.currentTime = next;
      }
    },
    /** Lets React commit and images on screen finish before the shutter opens. */
    async settle() {
      const turn = () =>
        new Promise((done) => {
          const channel = new MessageChannel();
          channel.port1.onmessage = done;
          channel.port2.postMessage(0);
        });
      await turn();
      await turn();
      const onScreen = [...document.images].filter((img) => {
        const box = img.getBoundingClientRect();
        return box.width > 1 && box.bottom > -200 && box.top < innerHeight + 200;
      });
      const open = onScreen.filter((img) => !img.complete);
      await Promise.all(
        open.map(
          (img) =>
            new Promise((done) => {
              img.addEventListener('load', done, { once: true });
              img.addEventListener('error', done, { once: true });
            }),
        ),
      );
      return onScreen
        .filter((img) => img.complete && img.naturalWidth === 0)
        .map((img) => img.currentSrc || img.src);
    },
    finger(x, y, opacity, press) {
      let dot = document.getElementById('studio-finger');
      if (!dot) {
        dot = document.createElement('div');
        dot.id = 'studio-finger';
        document.documentElement.append(dot);
      }
      dot.style.opacity = opacity;
      dot.style.transform = `translate(${x}px, ${y}px) scale(${1 - press * 0.28})`;
    },
    /** What a viewer could read or see right now, for the content audit. */
    onScreen() {
      const inView = (box) =>
        box.width > 1 &&
        box.height > 1 &&
        box.bottom > 0 &&
        box.top < innerHeight &&
        box.right > 0 &&
        box.left < innerWidth;
      /** In view, not hidden, and on top at one of nine points at least: a card behind an open page is not shown. */
      const showing = (el) => {
        const box = el.getBoundingClientRect();
        if (
          !inView(box) ||
          !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
        )
          return false;
        const [left, right] = [Math.max(0, box.left), Math.min(innerWidth, box.right)];
        const [top, bottom] = [Math.max(0, box.top), Math.min(innerHeight, box.bottom)];
        return [0.15, 0.5, 0.85].some((u) =>
          [0.15, 0.5, 0.85].some((v) =>
            el.contains(
              document.elementFromPoint(left + (right - left) * u, top + (bottom - top) * v),
            ),
          ),
        );
      };
      /** An open page or menu lies over it, so nobody can read it. */
      const covered = (el, box) => {
        const x = (Math.max(0, box.left) + Math.min(innerWidth, box.right)) / 2;
        const y = (Math.max(0, box.top) + Math.min(innerHeight, box.bottom)) / 2;
        const over = document.elementFromPoint(x, y)?.closest('[role="dialog"], [aria-modal]');
        return Boolean(over) && !over.contains(el);
      };
      const images = [...document.images]
        .filter((img) => inView(img.getBoundingClientRect()))
        .map((img) => img.currentSrc || img.src);
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const text = [];
      const range = document.createRange();
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (
          !node.data.trim() ||
          !node.parentElement?.checkVisibility({ opacityProperty: true, visibilityProperty: true })
        )
          continue;
        range.selectNodeContents(node);
        const box = range.getBoundingClientRect();
        if (inView(box) && !covered(node.parentElement, box)) text.push(node.data.trim());
      }
      const items = [...document.querySelectorAll('[data-ll-item]')]
        .filter((el) => showing(el))
        .map(cardId)
        .filter((id) => !id.endsWith('__end'));
      return { images, items, text: text.join(' · ') };
    },
  };
}
