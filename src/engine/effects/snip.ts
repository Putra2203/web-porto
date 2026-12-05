/**
 * Transition Page 4 (Career) -> Page 5 (Cut & Paste)
 * A 3D WebGL2 pair of steel scissors travels left-to-right along the page cutline,
 * opening and closing rhythmically with scroll distance while parting the paper slit behind it.
 */
import { clamp, isMotionOn } from '../core/motion';
import { createScissors3D, type ScissorsEngine } from '../webgl/scissors';

export function initCutlineSnip(scope: ParentNode = document): () => void {
  const view =
    scope instanceof HTMLElement && scope.hasAttribute('data-taxi-view')
      ? scope
      : scope.querySelector<HTMLElement>('[data-taxi-view]');
  const cutline = view?.querySelector<HTMLElement>(':scope > .cutline');
  const rule = cutline?.querySelector<HTMLElement>('.cutline__rule');
  if (!view || !cutline || !rule || !view.dataset.page?.includes('Cut') || !isMotionOn()) {
    return () => {};
  }

  const wrap = document.createElement('div');
  wrap.className = 'snip';
  wrap.setAttribute('aria-hidden', 'true');
  const slit = document.createElement('div');
  slit.className = 'snip__slit';
  wrap.append(slit);
  cutline.append(wrap);
  cutline.setAttribute('data-snip', '');

  let alive = true;
  let scissors: ScissorsEngine | null = null;
  let failed = false;
  let raf = 0;
  let lastP = -1;

  const update = () => {
    raf = 0;
    if (!alive || cutline.offsetHeight === 0) return;
    const rr = rule.getBoundingClientRect();
    const midY = rr.top + rr.height / 2;
    const prog = clamp((window.innerHeight * 0.88 - midY) / (window.innerHeight * 0.54));
    if (prog === lastP) return;
    lastP = prog;

    const wr = wrap.getBoundingClientRect();
    const w = wr.width;
    const localY = midY - wr.top;

    if (prog <= 0 || prog >= 1) {
      scissors?.destroy();
      scissors = null;
      slit.style.width = prog >= 1 ? '100%' : '0';
      slit.style.top = `${localY}px`;
      return;
    }

    if (!scissors && !failed) {
      scissors = createScissors3D(clamp(w * 0.22, 140, 290));
      if (scissors) {
        scissors.canvas.className = 'snip__pair';
        wrap.append(scissors.canvas);
      } else {
        failed = true;
      }
    }

    if (!scissors) {
      slit.style.width = `${prog * 100}%`;
      slit.style.top = `${localY}px`;
      return;
    }

    const len = scissors.long;
    const x = -len * 0.65 + prog * (w + len * 1.3);
    const phase = (x / (len * 0.62)) * Math.PI * 2;
    const spread = 0.07 + 0.44 * (0.5 + 0.5 * Math.cos(phase));
    scissors.draw(spread, 0.035 * Math.sin(phase) - 0.02);
    scissors.canvas.style.transform = `translate3d(${(x - scissors.screw.x).toFixed(1)}px, ${(localY - scissors.screw.y).toFixed(1)}px, 0)`;
    scissors.canvas.style.visibility = 'visible';
    slit.style.width = `${clamp(x + len * 0.16, 0, w)}px`;
    slit.style.top = `${localY}px`;
  };

  const schedule = () => {
    if (!raf && alive) raf = requestAnimationFrame(update);
  };
  const reset = () => {
    lastP = -1;
    schedule();
  };

  const ro = new ResizeObserver(reset);
  ro.observe(cutline);
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', reset);
  schedule();

  return () => {
    alive = false;
    cancelAnimationFrame(raf);
    ro.disconnect();
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', reset);
    scissors?.destroy();
    wrap.remove();
    cutline.removeAttribute('data-snip');
  };
}
