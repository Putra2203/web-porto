/**
 * One Continuous Roll Controller
 * Connects all 7 newspaper pages into one continuous vertical web, updating URL silently via
 * history.replaceState when crossing cutlines, and firing WebGL Press page turns on link clicks.
 */
import { syncSlugPage } from './slug';

export interface RollCallbacks {
  enter: (view: HTMLElement) => () => void;
  scrollTo: (y: number) => void;
  shift: (deltaY: number) => void;
  resized: () => void;
  glide: (y: number, durationMs: number) => Promise<void>;
  startTurn?: (container: HTMLElement) => { to: (forward: boolean) => Promise<void> } | null;
}

export interface RollHandle {
  go: (path: string, hash?: string) => Promise<void>;
  jump: (path: string) => Promise<void>;
  current: () => HTMLElement | null;
  live: () => boolean;
  destroy: () => void;
}

const normPath = (p: string) => (p.endsWith('/') ? p : `${p}/`);

export function initRoll(
  container: HTMLElement,
  callbacks: RollCallbacks,
  initialLeave: () => void,
): RollHandle | null {
  const root = document.documentElement;
  let paths: string[] = [];
  try {
    paths = JSON.parse(document.getElementById('roll-pages')?.textContent ?? '[]') as string[];
  } catch {
    return null;
  }

  const firstView = container.querySelector<HTMLElement>(':scope > [data-taxi-view]');
  const startIdx = paths.indexOf(normPath(location.pathname));
  if (!firstView || startIdx < 0) return null;

  interface Entry {
    path: string;
    view: HTMLElement;
    title: string;
    height: number;
    leave: () => void;
  }

  const entries = new Map<number, Entry>();
  const cache = new Map<number, Promise<{ view: HTMLElement; title: string } | null>>();
  let busy = false;
  let dead = false;
  let firstLoaded = startIdx;
  let lastLoaded = startIdx;
  let activeIdx = startIdx;
  const ac = new AbortController();

  const ro = new ResizeObserver((list) => {
    let shiftY = 0;
    for (const item of list) {
      const found = [...entries.entries()].find(([, v]) => v.view === item.target);
      if (!found) continue;
      const [idx, entry] = found;
      const nextH = entry.view.offsetHeight;
      if (idx < activeIdx) shiftY += nextH - entry.height;
      entry.height = nextH;
    }
    if (shiftY !== 0 && !busy) callbacks.shift(shiftY);
    callbacks.resized();
    schedulePrefetch();
  });

  const register = (idx: number, view: HTMLElement, title: string, leave = () => {}) => {
    entries.set(idx, { path: paths[idx], view, title, height: view.offsetHeight, leave });
    ro.observe(view);
  };

  register(startIdx, firstView, document.title, initialLeave);

  const fetchPage = (idx: number) => {
    if (idx < 0 || idx >= paths.length) return Promise.resolve(null);
    let p = cache.get(idx);
    if (!p) {
      p = fetch(paths[idx], { credentials: 'same-origin' })
        .then((r) => (r.ok ? r.text() : null))
        .then((html) => {
          if (!html) return null;
          const doc = new DOMParser().parseFromString(html, 'text/html');
          const v = doc.querySelector<HTMLElement>('[data-taxi-view]');
          if (!v) return null;
          return { view: document.importNode(v, true), title: doc.title };
        })
        .catch(() => null);
      cache.set(idx, p);
      p.then((res) => {
        if (res === null) cache.delete(idx);
      });
    }
    return p;
  };

  let appendQueue = Promise.resolve(true);
  const ensureUpTo = (targetIdx: number) => {
    appendQueue = appendQueue.then(async () => {
      while (lastLoaded < targetIdx) {
        const res = await fetchPage(lastLoaded + 1);
        if (!res || dead) return false;
        container.append(res.view);
        lastLoaded += 1;
        register(lastLoaded, res.view, res.title);
        const e = entries.get(lastLoaded)!;
        e.leave = callbacks.enter(res.view);
        callbacks.resized();
      }
      return true;
    });
    return appendQueue;
  };

  const getAnchor = (v: HTMLElement) => v.querySelector<HTMLElement>(':scope > .press-margin') ?? v;
  const getPressrun = (v: HTMLElement) => v.querySelector<HTMLElement>(':scope > [data-pressrun]');

  const prependEarlier = async () => {
    if (firstLoaded === 0) return;
    const earlier = await Promise.all(
      Array.from({ length: firstLoaded }, (_, i) => fetchPage(i)),
    );
    if (earlier.some((x) => x === null) || dead) return;
    await document.fonts.ready;
    if (dead) return;

    const anchorView = entries.get(firstLoaded)!.view;
    const cut = anchorView.querySelector<HTMLElement>(':scope > .cutline');
    const topSpace = () => (cut?.offsetHeight ?? 0) + (getPressrun(anchorView)?.offsetHeight ?? 0);
    const beforeSpace = topSpace();

    const marker = document.createElement('div');
    container.insertBefore(marker, anchorView);
    const beforeTop = marker.getBoundingClientRect().top;

    earlier.forEach((item, i) => {
      if (!item) return;
      container.insertBefore(item.view, marker);
      register(i, item.view, item.title);
    });
    firstLoaded = 0;
    earlier.forEach((item, i) => {
      if (!item) return;
      const e = entries.get(i)!;
      e.leave = callbacks.enter(item.view);
    });

    const delta = marker.getBoundingClientRect().top - beforeTop + topSpace() - beforeSpace;
    marker.remove();
    entries.forEach((e) => {
      e.height = e.view.offsetHeight;
    });
    callbacks.shift(delta);
    callbacks.resized();
  };

  const setActive = (idx: number, replaceHistory: boolean) => {
    const entry = entries.get(idx);
    if (!entry) return;
    const changed = idx !== activeIdx;
    activeIdx = idx;
    document.title = entry.title;
    syncSlugPage(entry.view);
    if (replaceHistory && changed) {
      try {
        history.replaceState(history.state, '', entry.path);
      } catch {
        // ignore
      }
    }
    if (changed) {
      root.dispatchEvent(new CustomEvent('fold:page', { detail: entry.view }));
    }
  };

  const detectActive = () => {
    const pivot = window.innerHeight * 0.4;
    let found = activeIdx;
    for (const [idx, entry] of entries) {
      const rect = entry.view.getBoundingClientRect();
      const pr = getPressrun(entry.view);
      const top = pr && pr.offsetHeight > 0 ? pr.getBoundingClientRect().bottom : rect.top;
      if (top <= pivot && rect.bottom > pivot) {
        found = idx;
      }
    }
    return found;
  };

  let loadingNext = false;
  let lastScrollTime = 0;
  const isPressBusy = () =>
    root.hasAttribute('data-press') || document.querySelector('canvas.press:not(.unfold__press):not(.pressrun__press)') !== null;

  const maybeLoadNext = async () => {
    if (loadingNext || dead || lastLoaded >= paths.length - 1) return;
    const tail = entries.get(lastLoaded)!;
    const nearBottom = tail.view.getBoundingClientRect().bottom < window.innerHeight * 2.2;
    if (nearBottom) {
      loadingNext = true;
      await ensureUpTo(lastLoaded + 1);
      loadingNext = false;
      schedulePrefetch();
    } else if (performance.now() - lastScrollTime > 400 && !isPressBusy() && !cache.has(lastLoaded + 1)) {
      // Prefetch next page HTML into memory without mutating the live DOM until scrolled near
      void fetchPage(lastLoaded + 1);
    }
  };

  let prefetchRaf = 0;
  const schedulePrefetch = () => {
    if (!prefetchRaf) {
      prefetchRaf = requestAnimationFrame(() => {
        prefetchRaf = 0;
        void maybeLoadNext();
      });
    }
  };

  let scrollRaf = 0;
  const onScrollFrame = () => {
    scrollRaf = 0;
    if (busy || dead) return;
    setActive(detectActive(), true);
    void maybeLoadNext();
  };

  window.addEventListener(
    'scroll',
    () => {
      lastScrollTime = performance.now();
      if (!scrollRaf) scrollRaf = requestAnimationFrame(onScrollFrame);
    },
    { passive: true, signal: ac.signal },
  );

  const timer = window.setInterval(() => void maybeLoadNext(), 500);

  const getTargetY = (idx: number, hash = '') => {
    const view = entries.get(idx)!.view;
    const anchor = getAnchor(view);
    let el = anchor;
    if (hash.length > 1) {
      const target = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (target && view.contains(target)) el = target;
    }
    if (el === anchor && idx === firstLoaded) return 0;
    return Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY));
  };

  const land = (idx: number, hash: string, push: boolean) => {
    callbacks.resized();
    callbacks.scrollTo(getTargetY(idx, hash));
    if (push) history.pushState(null, '', paths[idx] + hash);
    setActive(idx, false);
    root.dispatchEvent(new CustomEvent('fold:landed'));
  };

  const turnTo = async (idx: number, hash: string, push: boolean, animate: boolean) => {
    if (busy || dead) return;
    busy = true;
    root.setAttribute('data-turning', '');
    const fromY = window.scrollY;
    const turn = animate && callbacks.startTurn ? callbacks.startTurn(container) : null;
    try {
      if (idx < firstLoaded) await earlierPromise;
      if (idx < firstLoaded || !(await ensureUpTo(idx))) {
        location.href = paths[idx] + hash;
        return;
      }
      land(idx, hash, push);
      await turn?.to(window.scrollY >= fromY);
    } finally {
      root.removeAttribute('data-turning');
      busy = false;
      schedulePrefetch();
    }
  };

  const glideTo = async (idx: number) => {
    if (busy || dead) return;
    busy = true;
    try {
      const prH = getPressrun(entries.get(idx)!.view)?.offsetHeight ?? 0;
      const dur = Math.min(3400, Math.max(900, Math.round((4200 * (prH + window.innerHeight)) / (window.innerHeight * 4))));
      await callbacks.glide(getTargetY(idx), dur);
      if (normPath(location.pathname) !== paths[idx]) {
        history.pushState(null, '', paths[idx]);
      }
      setActive(idx, false);
    } finally {
      busy = false;
    }
  };

  document.addEventListener(
    'click',
    (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const a = (e.target as Element | null)?.closest<HTMLAnchorElement>('a[href]');
      if (!a || a.target || a.hasAttribute('download') || a.hasAttribute('data-taxi-ignore')) return;
      const rawHref = a.getAttribute('href') || '';
      if (rawHref.startsWith('#')) return;
      const url = new URL(a.href, location.href);
      if (dead || url.origin !== location.origin || url.search) return;
      const idx = paths.indexOf(normPath(url.pathname));
      if (idx < 0) return;

      const pr = entries.has(idx) ? getPressrun(entries.get(idx)!.view) : null;
      if (idx === activeIdx + 1 && url.hash.length <= 1 && pr && pr.offsetHeight > 0) {
        e.preventDefault();
        void glideTo(idx);
        return;
      }
      if (idx === activeIdx && url.hash.length > 1) return;
      e.preventDefault();
      if (idx === activeIdx && entries.has(idx) && Math.abs(window.scrollY - getTargetY(idx)) < 4) {
        return;
      }
      void turnTo(idx, url.hash, true, true);
    },
    { signal: ac.signal },
  );

  window.addEventListener(
    'popstate',
    () => {
      if (dead) return;
      const idx = paths.indexOf(normPath(location.pathname));
      if (idx < 0) {
        location.reload();
        return;
      }
      if (idx === activeIdx && location.hash.length <= 1) return;
      void turnTo(idx, location.hash, false, idx !== activeIdx);
    },
    { signal: ac.signal },
  );

  const earlierPromise = prependEarlier().then(() => {
    setActive(detectActive(), false);
    schedulePrefetch();
  });

  window.setTimeout(() => {
    if (lastLoaded < paths.length - 1) void fetchPage(lastLoaded + 1);
  }, 1000);
  schedulePrefetch();

  return {
    go: (path: string, hash = '') => {
      const idx = paths.indexOf(normPath(path));
      return idx < 0 ? Promise.resolve() : turnTo(idx, hash, true, true);
    },
    jump: (path: string) => {
      const idx = paths.indexOf(normPath(path));
      return idx < 0 ? Promise.resolve() : turnTo(idx, '', true, false);
    },
    current: () => entries.get(activeIdx)?.view ?? null,
    live: () => !dead,
    destroy() {
      dead = true;
      ac.abort();
      clearInterval(timer);
      cancelAnimationFrame(scrollRaf);
      cancelAnimationFrame(prefetchRaf);
      ro.disconnect();
      entries.forEach((e) => e.leave());
    },
  };
}
