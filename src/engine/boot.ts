/**
 * Master Client Boot — Erdin Putra Editorial Broadsheet Portfolio
 * Initializes global chrome + Lenis + One Continuous Roll + code-split page modules.
 * Page-specific engines (Reels, Markup, Leading, Scissors, Puzzles/3D Stone, Pie, Endroll,
 * 404 Spike, Proof Studies, and PRESS view) load on demand via dynamic import() to keep
 * initial load lean with zero change to any visual animation.
 */
import { initContentsDrawer } from './core/contents';
import { initCopyfit } from './core/copyfit';
import { initFocusMark } from './core/focus-mark';
import { getLenis, glideScrollTo, resizeLenis, scrollToInstant, syncLenis } from './core/lenis';
import { formatToday } from './core/motion';
import { initProofer } from './core/proofer';
import { initRoll, type RollHandle } from './core/roll';
import { initSlugProgress, syncSlugPage } from './core/slug';
import { initArrivalAndSlip } from './effects/arrival';
import { initHeroFrontHalftone, initLoopHalftones, initScrollHalftones } from './halftone/loops';
import { initHalftones } from './halftone/renderer';
import { initFold } from './webgl/fold';
import { initPressIntro, initPressrunTransition, startPageTurn } from './webgl/press-choreo';

function initDates(scope: ParentNode = document): () => void {
  const today = formatToday(new Date());
  scope.querySelectorAll<HTMLElement>('[data-today]').forEach((el) => {
    el.textContent = today;
  });
  return () => {};
}

function lazyInit(load: () => Promise<() => void>): () => void {
  let disposed = false;
  let cleanup: (() => void) | null = null;
  void load()
    .then((fn) => {
      if (disposed) fn();
      else cleanup = fn;
    })
    .catch((err) => console.warn('[lazy-init]', err));
  return () => {
    disposed = true;
    cleanup?.();
    cleanup = null;
  };
}

const root = document.documentElement;
const activeCleanups = new Set<() => void>();
let standaloneView: HTMLElement | null = null;
let roll: RollHandle | null = null;

async function swapStandalone(url: string): Promise<boolean> {
  const host = document.querySelector<HTMLElement>('[data-taxi]');
  if (!host) return false;
  const html = await fetch(url, { credentials: 'same-origin' })
    .then((r) => r.text())
    .catch(() => null);
  if (!html) return false;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const next = doc.querySelector<HTMLElement>('[data-taxi-view]');
  if (!next) return false;
  const imported = document.importNode(next, true);
  [...activeCleanups].forEach((fn) => fn());
  roll?.destroy();
  roll = null;
  host.replaceChildren(imported);
  standaloneView = imported;
  scrollToInstant(0);
  history.pushState(null, '', url);
  document.title = doc.title;
  mountView(imported);
  syncSlugPage(imported);
  root.dispatchEvent(new CustomEvent('fold:page', { detail: imported }));
  return true;
}

function mountView(scope: HTMLElement): () => void {
  const fns: Array<() => void> = [
    initHalftones(scope, true),
    initDates(scope),
    initCopyfit(scope),
    initArrivalAndSlip(scope),
  ];

  // Page 1 — Fold & hero halftone
  if (scope.querySelector('.sheet > .fold')) {
    fns.push(initFold(scope));
  }
  if (scope.querySelector('canvas[data-halftone="front"]')) {
    fns.push(initHeroFrontHalftone(scope));
  }
  if (scope.querySelector('canvas[data-halftone="markup"], canvas[data-halftone="leading"], canvas[data-halftone="cut"], canvas[data-halftone="web"]')) {
    fns.push(initScrollHalftones(scope));
  }
  if (scope.querySelector('canvas[data-loop]')) {
    fns.push(initLoopHalftones(scope));
  }
  if (scope.querySelector('[data-pressrun]')) {
    fns.push(initPressrunTransition(scope));
  }

  // Page 2 — Works (10-strip 3D CSS rollers & full-color project modal)
  if (scope.querySelector('.sheet[data-reels], [data-open-project]')) {
    fns.push(
      lazyInit(async () => {
        const { initProjectModal, initWebReels } = await import('./effects/reels');
        const c1 = initWebReels(scope);
        const c2 = initProjectModal(scope);
        return () => {
          c1();
          c2();
        };
      }),
    );
  }

  // Page 3 — Craft (Obey-the-Marks & Blue Pencil Desk)
  if (scope.querySelector('[data-obey]')) {
    fns.push(lazyInit(async () => (await import('./effects/obey')).initObeyMarks(scope)));
  }
  if (scope.querySelector('[data-markup-desk]')) {
    fns.push(lazyInit(async () => (await import('./effects/markup-desk')).initMarkupDesk(scope)));
  }

  // Page 4 — Career (Leading scroll strips & interactive desk)
  if (scope.querySelector('.sheet[data-leading-scroll]')) {
    fns.push(lazyInit(async () => (await import('./effects/leading-scroll')).initLeadingScroll(scope)));
  }
  if (scope.querySelector('[data-leading-desk]')) {
    fns.push(lazyInit(async () => (await import('./effects/leading-desk')).initLeadingDesk(scope)));
  }

  // Page 5 — Contact (3D Scissors cutline snip, Cut & Paste, Coupon form)
  if (scope.dataset.page?.includes('Cut') && scope.querySelector(':scope > .cutline')) {
    fns.push(lazyInit(async () => (await import('./effects/snip')).initCutlineSnip(scope)));
  }
  if (scope.querySelector('[data-cut-word], [data-cut-board], [data-coupon]')) {
    fns.push(
      lazyInit(async () => {
        const { initCouponForms, initCutAndPaste } = await import('./effects/cut-paste');
        const c1 = initCutAndPaste(scope);
        const c2 = initCouponForms(scope);
        return () => {
          c1();
          c2();
        };
      }),
    );
  }

  // Back page — Puzzles (+ 3D Metal Type Composing Stone)
  if (scope.querySelector('[data-puzzle]')) {
    fns.push(lazyInit(async () => (await import('./effects/puzzles')).initPuzzles(scope)));
  }

  // Last page — Colophon (Pied Type gravity sandpile & Last Copy fold/throw)
  if (scope.querySelector('[data-pie]')) {
    fns.push(lazyInit(async () => (await import('./effects/pie')).initColophonPie(scope)));
  }
  if (scope.querySelector('[data-lastcopy]')) {
    fns.push(lazyInit(async () => (await import('./effects/endroll')).initEndroll(scope, swapStandalone)));
  }

  // Design Proof Sheet — Motion Studies
  if (scope.querySelector('[data-study]')) {
    fns.push(lazyInit(async () => (await import('./effects/proof-studies')).initProofStudies(scope)));
  }

  // 404 Spiked Basket — 3D Crumpled Newspaper Balls
  if (scope.querySelector('[data-spike]')) {
    fns.push(
      lazyInit(async () =>
        (await import('./webgl/spike')).initSpike404(scope, (href) => {
          location.href = href;
        }),
      ),
    );
  }

  const leave = () => {
    if (activeCleanups.delete(leave)) {
      fns.forEach((fn) => {
        try {
          fn();
        } catch (err) {
          console.warn('[cleanup]', err);
        }
      });
    }
  };
  activeCleanups.add(leave);
  return leave;
}

// Slide bottom slug bar in once UI font loads
document.fonts
  .load('700 13px "Barlow Condensed"')
  .then(() => root.setAttribute('data-bar', ''))
  .catch(() => root.setAttribute('data-bar', ''));
window.setTimeout(() => root.setAttribute('data-bar', ''), 500);

// Global Chrome
initProofer();
initContentsDrawer();
initFocusMark();
syncLenis();
root.addEventListener('fold:proof', syncLenis);
window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', syncLenis);

// Mount initial view + Opening Press Intro
const taxiHost = document.querySelector<HTMLElement>('[data-taxi]');
const initialView = taxiHost?.querySelector<HTMLElement>('[data-taxi-view]') ?? null;

let initialLeave = () => {};
if (initialView) {
  const leaveView = mountView(initialView);
  const leaveIntro = initPressIntro(initialView);
  initialLeave = () => {
    leaveIntro();
    leaveView();
  };
  syncSlugPage(initialView);
} else {
  root.removeAttribute('data-press');
}

// One Continuous Roll (active on the 7 newspaper routes)
if (taxiHost) {
  roll = initRoll(
    taxiHost,
    {
      enter: mountView,
      scrollTo: scrollToInstant,
      shift(delta) {
        root.dispatchEvent(new CustomEvent('fold:shift', { detail: delta }));
        scrollToInstant(window.scrollY + delta);
      },
      resized: resizeLenis,
      glide: glideScrollTo,
      startTurn: startPageTurn,
    },
    initialLeave,
  );
}

// Reading Progress Ruler on Bottom Slug Bar
initSlugProgress(() => standaloneView ?? roll?.current() ?? initialView);

// Smooth scroll to top when clicking "ERDIN PUTRA" on front page
document.querySelector('.slug__home')?.addEventListener('click', (e) => {
  if (document.querySelector('.pressview')) return;
  if (location.pathname === '/') {
    e.preventDefault();
    e.stopPropagation();
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(0, { duration: 1.1, force: true });
    else window.scrollTo({ top: 0, behavior: 'smooth' });
  }
});

// Lazy-loaded Interactive 3D WebGL2 Press View (pre-warmed on hover, mounted on click)
let pressViewReady: Promise<void> | null = null;
let pressViewMounted = false;
const ensurePressView = () => {
  if (!pressViewReady) {
    pressViewReady = import('./webgl/pressview').then(({ initPressView }) => {
      initPressView((targetPath) => {
        if (roll?.live()) {
          void roll.jump(targetPath);
        } else {
          location.href = targetPath;
        }
      });
      pressViewMounted = true;
    });
  }
  return pressViewReady;
};

document.querySelectorAll<HTMLButtonElement>('[data-press-view]').forEach((btn) => {
  const warm = () => {
    void ensurePressView();
  };
  btn.addEventListener('pointerenter', warm, { once: true, passive: true });
  btn.addEventListener('focus', warm, { once: true });
  btn.addEventListener(
    'click',
    (e) => {
      if (pressViewMounted) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      void ensurePressView().then(() => btn.click());
    },
    { once: true, capture: true },
  );
});
