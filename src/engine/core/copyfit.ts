/**
 * Dynamic Headline Copyfitting Engine
 * Measures actual line count and scales --fit-scale down cleanly so headlines never overflow their line budget.
 */

function countLines(el: HTMLElement): number {
  const range = document.createRange();
  range.selectNodeContents(el);
  const rects = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1);
  if (rects.length === 0) return 1;
  const lineH = parseFloat(getComputedStyle(el).lineHeight) || 24;
  const tops: number[] = [];
  for (const r of rects) {
    const mid = (r.top + r.bottom) / 2;
    if (!tops.some((t) => Math.abs(t - mid) < lineH * 0.45)) {
      tops.push(mid);
    }
  }
  return Math.max(1, tops.length);
}

function fitOne(el: HTMLElement): void {
  const maxLines = Math.max(1, Number(el.dataset.fit) || 2);
  let scale = 1;
  el.style.setProperty('--fit-scale', '1');

  const fits = () => countLines(el) <= maxLines;

  for (let i = 0; i < 16 && !fits(); i += 1) {
    scale *= 0.94;
    el.style.setProperty('--fit-scale', scale.toFixed(3));
  }

  el.dataset.fitted = `${maxLines} lines, size ${Math.round(scale * 100)}%`;
  const readout = el.parentElement?.querySelector<HTMLElement>('[data-fit-readout]');
  if (readout) {
    const actual = countLines(el);
    readout.textContent = `${actual} of ${maxLines} ${maxLines === 1 ? 'line' : 'lines'} · size ${Math.round(scale * 100)}%`;
  }
}

export function initCopyfit(scope: ParentNode = document): () => void {
  const targets = [...scope.querySelectorAll<HTMLElement>('[data-fit]')];
  if (targets.length === 0) return () => {};

  let raf = 0;
  let widths = new WeakMap<Element, number>();
  const run = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => targets.forEach(fitOne));
  };

  const ro = new ResizeObserver((entries) => {
    let changed = false;
    for (const entry of entries) {
      const w = Math.round(entry.contentRect.width);
      if (widths.get(entry.target) !== w) {
        widths.set(entry.target, w);
        changed = true;
      }
    }
    if (changed) run();
  });
  targets.forEach((el) => ro.observe(el));

  const onProof = () => {
    widths = new WeakMap();
    document.fonts.ready.then(run);
  };

  document.documentElement.addEventListener('fold:proof', onProof);
  document.fonts.ready.then(run);
  document.fonts.addEventListener('loadingdone', run);

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    document.documentElement.removeEventListener('fold:proof', onProof);
    document.fonts.removeEventListener('loadingdone', run);
  };
}
