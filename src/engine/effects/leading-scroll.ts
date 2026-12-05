/**
 * Page 4 (Career) — Scroll-Driven Yellow Lead Strips
 * The Career timeline starts set tighter; as each gap crosses 2/3 down the viewport,
 * a yellow metal lead strip slides in from the left, opens up the gap between roles/rows,
 * and then wipes cleanly out to the right!
 */
import { clamp, isMotionOn } from '../core/motion';

export function initLeadingScroll(scope: ParentNode = document): () => void {
  const sheet = scope.querySelector<HTMLElement>('.sheet[data-leading-scroll]');
  if (!sheet || !isMotionOn()) return () => {};

  const rows = [...sheet.querySelectorAll<HTMLElement>('.role-card')];
  if (rows.length === 0) return () => {};

  const bars: Array<{ row: HTMLElement; strip: HTMLDivElement; inner: HTMLElement }> = [];
  for (const row of rows) {
    row.style.position = 'relative';
    row.style.willChange = 'transform';
    const strip = document.createElement('div');
    strip.className = 'lead__bar';
    strip.setAttribute('aria-hidden', 'true');
    strip.style.cssText = 'left:0;right:0;top:-7px;height:6px;';
    const inner = document.createElement('i');
    strip.append(inner);
    row.append(strip);
    bars.push({ row, strip, inner });
  }

  let raf = 0;
  let alive = true;

  const update = () => {
    raf = 0;
    if (!alive) return;
    const vh = window.innerHeight;
    const triggerY = vh * 0.78;

    for (let i = 0; i < bars.length; i += 1) {
      const item = bars[i];
      const r = item.row.getBoundingClientRect();
      // GPU-composited translate (zero padding reflow / zero ResizeObserver scroll feedback loop)
      const prog = clamp((triggerY - r.top) / (vh * 0.36));
      const slideIn = clamp(prog * 1.85);
      const wipeOut = clamp((prog - 0.5) / 0.5);
      const easeIn = slideIn * slideIn * (3 - 2 * slideIn);
      const shiftY = i === 0 ? 0 : (1 - easeIn) * -12;
      item.row.style.transform = shiftY === 0 ? '' : `translate3d(0, ${shiftY.toFixed(2)}px, 0)`;
      item.inner.style.transform = `translateX(${((easeIn - 1) * 100).toFixed(1)}%)`;
      item.inner.style.clipPath = `inset(0 0 0 ${(wipeOut * 100).toFixed(1)}%)`;
    }
  };

  const schedule = () => {
    if (!raf && alive) raf = requestAnimationFrame(update);
  };

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  update();

  return () => {
    alive = false;
    cancelAnimationFrame(raf);
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', schedule);
    for (const item of bars) {
      item.row.style.removeProperty('transform');
      item.row.style.removeProperty('will-change');
      item.strip.remove();
    }
  };
}
