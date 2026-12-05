/**
 * Master Client Boot — Erdin Putra Editorial Broadsheet Portfolio
 * Initializes global chrome + Lenis + One Continuous Roll + Press View + all 21 view modules.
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
import { initCouponForms, initCutAndPaste } from './effects/cut-paste';
import { initEndroll } from './effects/endroll';
import { initLeadingDesk } from './effects/leading-desk';
import { initLeadingScroll } from './effects/leading-scroll';
import { initMarkupDesk } from './effects/markup-desk';
import { initObeyMarks } from './effects/obey';
import { initColophonPie } from './effects/pie';
import { initProofStudies } from './effects/proof-studies';
import { initPuzzles } from './effects/puzzles';
import { initProjectModal, initWebReels } from './effects/reels';
import { initCutlineSnip } from './effects/snip';
import { initHeroFrontHalftone, initLoopHalftones, initScrollHalftones } from './halftone/loops';
import { initHalftones } from './halftone/renderer';
import { initFold } from './webgl/fold';
import { initPressIntro, initPressrunTransition, startPageTurn } from './webgl/press-choreo';
import { initPressView } from './webgl/pressview';
import { initSpike404 } from './webgl/spike';

function initDates(scope: ParentNode = document): () => void {
  const today = formatToday(new Date());
  scope.querySelectorAll<HTMLElement>('[data-today]').forEach((el) => {
    el.textContent = today;
  });
  return () => {};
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
  const fns = [
    initHalftones(scope, true),
    initDates(scope),
    initCopyfit(scope),
    initProofStudies(scope),
    initFold(scope),
    initMarkupDesk(scope),
    initLeadingDesk(scope),
    initCutAndPaste(scope),
    initCouponForms(scope),
    initLeadingScroll(scope),
    initObeyMarks(scope),
    initArrivalAndSlip(scope),
    initWebReels(scope),
    initProjectModal(scope),
    initHeroFrontHalftone(scope),
    initScrollHalftones(scope),
    initLoopHalftones(scope),
    initPuzzles(scope),
    initCutlineSnip(scope),
    initColophonPie(scope),
    initPressrunTransition(scope),
    initEndroll(scope, swapStandalone),
    initSpike404(scope, (href) => {
      location.href = href;
    }),
  ];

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

// Interactive 3D WebGL2 Press View
initPressView((targetPath) => {
  if (roll?.live()) {
    void roll.jump(targetPath);
  } else {
    location.href = targetPath;
  }
});
