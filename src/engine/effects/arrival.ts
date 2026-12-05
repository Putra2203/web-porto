/**
 * Content Printing In & Scroll Velocity Misregistration Engine
 * - Scroll-drawn horizontal rules (scaleX 0 -> 1)
 * - 3-pass CMYK headline registration (Cyan -> Magenta -> Black via WAAPI)
 * - Word-by-word ink block stamping (.inking cycling --cyan, --magenta, --yellow, --ink)
 * - Decorative [data-arrive] objects (.slab, .leadbar, .piece, .marks)
 * - Scroll velocity CMYK slip (--slip on headlines & halftones) and entering split (--off drop-shadow)
 */
import { getCssTime, getCssVar, isMotionOn } from '../core/motion';

const HED_SEL = '.banner, .hed-1, .hed-2, .hed-3, .bill';
const OBJ_SEL = '[data-arrive]';
const SKIP_SEL =
  'button, form, table, pre, nav, svg, canvas, select, [aria-live], [aria-hidden="true"], .visually-hidden, .pgrid, .markup__sheet, .markup__tools, .cut__sheet, .cut__board, .leading__forme, [data-leads], [data-obey-live], .mini, .marks, .piece, .masthead, .pie';
const SLIP_SEL = '.banner, .hed-1, .hed-2, .hed-3, .folio__name, .bill, .halftone canvas';
const PLATES = ['--cyan', '--magenta', '--yellow', '--ink'];

const WORD_STEP_MS = 24;
const LINE_STEP_MS = 64;
const STAMP_DUR_MS = 540;

export function stampHeadline3Pass(el: HTMLElement): void {
  const cyan = getCssVar('--cyan') || '#2295b7';
  const magenta = getCssVar('--magenta') || '#c45f86';
  const color = getComputedStyle(el).color;
  const off = Math.max(2, parseFloat(getComputedStyle(el).fontSize) * 0.075);
  const shadow = (magCol: string, k: number) =>
    `${(-off * k).toFixed(2)}px ${(-off * 0.5 * k).toFixed(2)}px 0 ${cyan}, ${(off * k).toFixed(2)}px ${(off * 0.5 * k).toFixed(2)}px 0 ${magCol}`;

  el.animate(
    [
      { color: 'transparent', textShadow: shadow('transparent', 1), easing: 'steps(1, end)' },
      { offset: 0.24, color: 'transparent', textShadow: shadow(magenta, 1), easing: 'steps(1, end)' },
      { offset: 0.48, color, textShadow: shadow(magenta, 1), easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)' },
      { color, textShadow: shadow(magenta, 0) },
    ],
    { duration: 680 },
  );
}

export function initArrivalAndSlip(scope: ParentNode = document): () => void {
  const sheet = scope.querySelector<HTMLElement>('.sheet');
  if (!sheet || !isMotionOn()) return () => {};

  const root = document.documentElement;
  const hasReels = sheet.hasAttribute('data-reels');
  const pending = new Map<HTMLElement, 'rule' | 'hed' | 'text' | 'picture' | 'object'>();
  const timers = new Set<number>();
  let queueEnd = 0;

  const clearApart = (el: HTMLElement) => {
    el.removeAttribute('data-apart');
    el.style.removeProperty('--off');
  };

  const reveal = (el: HTMLElement) => {
    pending.delete(el);
    el.removeAttribute('data-rule');
    el.removeAttribute('data-unprinted');
    clearApart(el);
  };

  const findTextBlocks = () => {
    const set = new Set<HTMLElement>();
    const walker = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      if (!/\S\S/.test(node.data)) continue;
      let p = node.parentElement;
      while (p && p !== sheet && getComputedStyle(p).display.startsWith('inline')) {
        p = p.parentElement;
      }
      if (!p || p === sheet || set.has(p)) continue;
      const disp = getComputedStyle(p).display;
      if (/flex|grid/.test(disp) || !p.closest('.band') || p.closest(SKIP_SEL) || p.closest(HED_SEL)) {
        continue;
      }
      set.add(p);
    }
    return [...set].filter((el) => ![...set].some((other) => other !== el && other.contains(el)));
  };

  const view = sheet.closest<HTMLElement>('[data-taxi-view]');

  if (!hasReels) {
    const cutY = window.innerHeight * 0.98;
    const addMatches = (sel: string, kind: 'rule' | 'hed' | 'picture' | 'object') => {
      sheet.querySelectorAll<HTMLElement>(sel).forEach((el) => {
        if (el.getBoundingClientRect().top < cutY) return;
        if (kind === 'rule') el.setAttribute('data-rule', '');
        else if (kind === 'hed' || kind === 'object') el.setAttribute('data-unprinted', '');
        pending.set(el, kind);
      });
    };
    addMatches(':scope > hr', 'rule');
    addMatches(`.band :is(${HED_SEL})`, 'hed');
    findTextBlocks().forEach((el) => {
      if (el.getBoundingClientRect().top < cutY) return;
      el.setAttribute('data-unprinted', '');
      pending.set(el, 'text');
    });
    addMatches('.band .halftone', 'picture');
    addMatches(`.band ${OBJ_SEL}`, 'object');
  }

  const playObject = (el: HTMLElement) => {
    el.setAttribute('data-arriving', '');
    const id = window.setTimeout(() => {
      timers.delete(id);
      el.removeAttribute('data-arriving');
    }, 1300);
    timers.add(id);
  };

  const cleanupInking = (el: HTMLElement) => {
    el.removeAttribute('data-inking');
    el.querySelectorAll<HTMLElement>('.inking').forEach((sp) => {
      sp.replaceWith(document.createTextNode(sp.textContent ?? ''));
    });
    el.normalize();
  };

  const stampParagraph = (el: HTMLElement) => {
    const splitNode = (node: Text, re: RegExp) => {
      const spans: HTMLSpanElement[] = [];
      const frag = document.createDocumentFragment();
      for (const part of node.data.split(re)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) {
          frag.append(part);
          continue;
        }
        const sp = document.createElement('span');
        sp.className = 'inking';
        sp.textContent = part;
        frag.append(sp);
        spans.push(sp);
      }
      node.replaceWith(frag);
      return spans;
    };

    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);

    let spans: HTMLSpanElement[] = [];
    for (const node of nodes) {
      if (!node.data.trim()) continue;
      if (node.parentElement?.closest('[data-obey="caret"]:not([data-obeyed])')) continue;
      spans.push(...splitNode(node, /(\s+)/));
    }

    spans = spans.flatMap((sp) => {
      if (sp.getClientRects().length < 2 || !(sp.firstChild instanceof Text)) return [sp];
      const pieces = splitNode(sp.firstChild, /([^-]*-)/);
      sp.replaceWith(...sp.childNodes);
      return pieces;
    });
    if (spans.length === 0) return;

    const lineH = parseFloat(getComputedStyle(el).lineHeight) || 22;
    let lastMid = -Infinity;
    let lineIdx = -1;
    let wordIdx = 0;
    const delays = spans.map((sp) => {
      const r = sp.getBoundingClientRect();
      const mid = (r.top + r.bottom) / 2;
      if (Math.abs(mid - lastMid) > lineH * 0.6) {
        lineIdx += 1;
        wordIdx = 0;
        lastMid = mid;
      } else {
        wordIdx += 1;
      }
      return lineIdx * LINE_STEP_MS + wordIdx * WORD_STEP_MS;
    });

    const now = performance.now();
    const wait = Math.min(420, Math.max(0, queueEnd - now));
    queueEnd = now + wait + Math.max(0, lineIdx - 1) * LINE_STEP_MS;

    spans.forEach((sp, i) => {
      sp.style.setProperty('--at', `${Math.round(wait + delays[i])}ms`);
      sp.style.setProperty('--plate', `var(${PLATES[i % PLATES.length]})`);
    });
    el.setAttribute('data-inking', '');

    const id = window.setTimeout(() => {
      timers.delete(id);
      if (el.isConnected && el.hasAttribute('data-inking')) cleanupInking(el);
    }, wait + Math.max(...delays) + STAMP_DUR_MS + 90);
    timers.add(id);
  };

  // Reveal above-fold elements once unfold completes
  const foldEl = sheet.querySelector<HTMLElement>(':scope > .fold');
  const isBelowFold = (el: HTMLElement) =>
    foldEl !== null && Boolean(foldEl.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);

  const mo = new MutationObserver(() => {
    if (sheet.hasAttribute('data-folded')) return;
    const vh = window.innerHeight;
    [...pending.keys()].forEach((el) => {
      if (el.getBoundingClientRect().top < vh) reveal(el);
    });
  });
  mo.observe(sheet, { attributes: true, attributeFilter: ['data-folded'] });

  const onLanded = () => {
    const cut = window.innerHeight * 0.98;
    [...pending.keys()].forEach((el) => {
      if (el.getBoundingClientRect().top < cut) reveal(el);
    });
  };
  root.addEventListener('fold:landed', onLanded);

  const onFirstScreen = (e: Event) => {
    const target = (e as CustomEvent<Element | undefined>).detail;
    if (target && view && target !== view && !target.contains(view)) return;
    const anchor = view?.querySelector<HTMLElement>(':scope > .press-margin') ?? sheet;
    const topEdge = anchor.getBoundingClientRect().top;
    const cut = topEdge + window.innerHeight * 0.98;
    [...pending.keys()].forEach((el) => {
      const top = el.getBoundingClientRect().top;
      if (top >= topEdge - 1 && top < cut) reveal(el);
    });
  };
  root.addEventListener('fold:firstscreen', onFirstScreen);

  // Proof sheet replay buttons ("Stamp this again" / "Print this again")
  const onReplayClick = (e: MouseEvent) => {
    const box = (e.target as Element | null)?.closest('[data-print-again]')?.closest('[data-how]');
    if (!box) return;
    box.querySelectorAll<HTMLElement>(HED_SEL).forEach(stampHeadline3Pass);
    box.querySelectorAll<HTMLElement>('[data-stamp-demo]').forEach((p) => {
      if (!p.hasAttribute('data-inking')) {
        reveal(p);
        stampParagraph(p);
      }
    });
  };
  sheet.addEventListener('click', onReplayClick);

  // Scroll velocity CMYK slip tracking
  const slipEls = [...scope.querySelectorAll<HTMLElement>(SLIP_SEL)];
  const visibleSlip = new Set<HTMLElement>();
  const activeSlip = new Map<HTMLElement, string>();

  const clearSlip = (el: HTMLElement) => {
    if (activeSlip.delete(el)) {
      el.removeAttribute('data-slipping');
      el.style.removeProperty('--slip');
    }
  };

  const ioSlip = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const el = e.target as HTMLElement;
        if (e.isIntersecting) visibleSlip.add(el);
        else {
          visibleSlip.delete(el);
          clearSlip(el);
        }
      }
    },
    { rootMargin: '15% 0px' },
  );
  slipEls.forEach((el) => ioSlip.observe(el));

  const applySlip = (val: number | null) => {
    if (val === null) {
      [...activeSlip.keys()].forEach(clearSlip);
    } else {
      const str = val.toFixed(2);
      for (const el of visibleSlip) {
        if (activeSlip.get(el) !== str) {
          if (!activeSlip.has(el)) el.setAttribute('data-slipping', '');
          activeSlip.set(el, str);
          el.style.setProperty('--slip', str);
        }
      }
    }
    if (hasReels) {
      root.dispatchEvent(new CustomEvent('fold:slip', { detail: val }));
    }
  };

  let raf = 0;
  let lastY = window.scrollY;
  let smoothSlip = 0;
  let slipping = false;
  let motionEnergy = 0;

  const onShift = (e: Event) => {
    lastY += (e as CustomEvent<number>).detail || 0;
  };
  root.addEventListener('fold:shift', onShift);

  const tick = () => {
    raf = 0;
    const vh = window.innerHeight;
    const y = window.scrollY;
    const dy = y - lastY;
    lastY = y;

    const moving = Math.abs(dy) > 0.5;
    motionEnergy += ((moving ? 1 : 0) - motionEnergy) * (moving ? 0.2 : 0.14);
    if (!moving && motionEnergy < 0.01) motionEnergy = 0;

    const nearDocEnd = Math.min(1, Math.max(0, 1 - (root.scrollHeight - vh - y) / (vh * 0.5)));
    const picLine = vh * (0.64 + 0.38 * nearDocEnd);
    const arriveLine = vh * (0.9 + 0.12 * nearDocEnd);
    const folded = sheet.hasAttribute('data-folded');
    const vr = view?.getBoundingClientRect();
    const inRange = !vr || (vr.bottom > -vh && vr.top < vh * 2);

    if (inRange) {
      for (const [el, kind] of pending) {
        const top = el.getBoundingClientRect().top;
        if (top > vh) continue;
        if (kind === 'picture') {
          const frac = (top - picLine) / Math.max(1, vh - picLine);
          if (frac <= 0) {
            reveal(el);
            continue;
          }
          const off = Math.min(1, frac) * motionEnergy;
          if (off > 0.004) {
            el.setAttribute('data-apart', '');
            el.style.setProperty('--off', off.toFixed(3));
          } else {
            clearApart(el);
          }
        } else if (top <= arriveLine && !(folded && isBelowFold(el))) {
          reveal(el);
          if (el.getBoundingClientRect().bottom < 0) continue;
          if (kind === 'rule') {
            el.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], {
              duration: (getCssTime('--t-slide') || 320) * 1.4,
              easing: getCssVar('--ease-slide') || 'ease-out',
            });
          } else if (kind === 'hed') {
            stampHeadline3Pass(el);
          } else if (kind === 'object') {
            playObject(el);
          } else {
            stampParagraph(el);
          }
        }
      }
    }

    const goal = Math.max(-5, Math.min(5, dy * 0.09));
    smoothSlip += (goal - smoothSlip) * 0.22;
    if (Math.abs(smoothSlip) > 0.3) {
      slipping = true;
      applySlip(smoothSlip);
    } else if (slipping) {
      slipping = false;
      applySlip(null);
    }

    if (slipping || moving || motionEnergy > 0) {
      raf = requestAnimationFrame(tick);
    }
  };

  const schedule = () => {
    if (!raf) raf = requestAnimationFrame(tick);
  };

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  schedule();

  return () => {
    cancelAnimationFrame(raf);
    timers.forEach((id) => clearTimeout(id));
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', schedule);
    mo.disconnect();
    sheet.removeEventListener('click', onReplayClick);
    root.removeEventListener('fold:landed', onLanded);
    root.removeEventListener('fold:firstscreen', onFirstScreen);
    root.removeEventListener('fold:shift', onShift);
    [...pending.keys()].forEach(reveal);
    sheet.querySelectorAll<HTMLElement>('[data-arriving]').forEach((el) => el.removeAttribute('data-arriving'));
    sheet.querySelectorAll<HTMLElement>('[data-inking]').forEach(cleanupInking);
    ioSlip.disconnect();
    applySlip(null);
  };
}
