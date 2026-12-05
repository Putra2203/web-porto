/**
 * Last Page (Colophon) — Last Copy Cut, Fold & Throw into Basket (/404 Handoff)
 * Resting at the very bottom of the Colophon cuts and folds the last copy in 3D WebGL2,
 * gently swaying in the press room with buttons to "Open it out" or "Throw it away".
 * Clicking "Throw it away" transfers the live plated texture seamlessly into /404 as a 3D crumpled ball!
 */
import { disposeCanvas, isMotionOn, smoothstep } from '../core/motion';
import { plateElements } from '../core/plating';
import { createPressEngine, type PressEngine } from '../webgl/press';
import { setPendingThrow } from '../webgl/spike';

export function initEndroll(
  scope: ParentNode = document,
  navigateTo404?: (url: string) => Promise<boolean>,
): () => void {
  const box = scope.querySelector<HTMLElement>('[data-lastcopy]');
  const view = box?.closest<HTMLElement>('[data-taxi-view]');
  if (!box || !view) return () => {};

  const root = document.documentElement;
  const panel = box.querySelector<HTMLElement>('[data-endroll-panel]');
  if (panel) panel.inert = true;

  let alive = true;
  let press: PressEngine | null = null;
  let plate: HTMLCanvasElement | null = null;
  let plateScale = 1;
  let mounted = false;
  let foldedAmt = 0;
  let atBottomSince = 0;
  let openedOut = false;
  let throwing = false;
  let lastT = 0;
  let lastScroll = -1;
  let raf = 0;
  let lastCam: { eye: [number, number, number]; target: [number, number, number] } | null = null;

  const isAtBottom = () => window.scrollY >= root.scrollHeight - window.innerHeight - 6;
  const HOLD_MS = 950;
  const MAX_FOLD = Math.PI * 0.96;

  const setMounted = (on: boolean) => {
    if (!press || on === mounted) return;
    mounted = on;
    if (on) document.body.append(press.canvas);
    else press.canvas.remove();
  };

  const build = () => {
    const h = Math.max(window.innerHeight * 0.78, box.offsetHeight);
    const eng = createPressEngine(false, Math.round(h));
    if (!eng) return null;
    eng.canvas.classList.add('endroll__press');
    plateScale = eng.plateScale(1);
    plate = plateElements([view], eng.width, eng.height, eng.gap, plateScale, box.getBoundingClientRect().top).canvas;
    eng.mount(plate, 1);
    return eng;
  };

  const throwAway = async () => {
    if (!press || !plate || !lastCam || !navigateTo404 || foldedAmt < 0.8) {
      location.href = '/404.html';
      return;
    }
    throwing = true;
    cancelAnimationFrame(raf);
    root.removeAttribute('data-endroll-folded');
    if (panel) panel.inert = true;

    const eng = press;
    const snap = document.createElement('canvas');
    snap.width = plate.width;
    snap.height = Math.max(1, Math.round((eng.height / 2) * plateScale));
    snap.getContext('2d')?.drawImage(plate, 0, 0);

    const cr = eng.canvas.getBoundingClientRect();
    setPendingThrow({
      print: snap,
      box: { left: cr.left, top: cr.top, width: cr.width, height: cr.height / 2 },
    });

    const ok = await navigateTo404('/404.html');
    if (ok) {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      eng.canvas.style.pointerEvents = 'none';
      await eng.canvas
        .animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: 320,
          easing: 'cubic-bezier(0.4, 0, 0.6, 1)',
          fill: 'forwards',
        })
        .finished.catch(() => {});
      eng.destroy();
      disposeCanvas(plate);
      plate = null;
      press = null;
    } else {
      location.href = '/404.html';
    }
  };

  const tick = (now: number) => {
    raf = 0;
    if (!alive || throwing) return;
    const dt = Math.min(0.05, lastT ? (now - lastT) / 1000 : 1 / 60);
    lastT = now;

    const scrolled = window.scrollY !== lastScroll;
    lastScroll = window.scrollY;
    const busy =
      root.hasAttribute('data-turning') ||
      root.hasAttribute('data-press') ||
      root.hasAttribute('data-stone') ||
      document.querySelector('.pressview, canvas.press:not(.endroll__press)') !== null;

    const restingAtBottom = isAtBottom() && !scrolled && !busy && isMotionOn();
    if (restingAtBottom) {
      atBottomSince ||= now;
    } else {
      atBottomSince = 0;
      if (!isAtBottom()) openedOut = false;
    }

    const goal = restingAtBottom && !openedOut && now - atBottomSince > HOLD_MS ? 1 : 0;
    if (goal && !press) press = build();
    if (!press) {
      lastT = 0;
      if (isAtBottom() && !openedOut && isMotionOn()) raf = requestAnimationFrame(tick);
      return;
    }

    foldedAmt += (goal - foldedAmt) * (1 - Math.pow(goal ? 0.06 : 0.004, dt));
    if (Math.abs(goal - foldedAmt) < 0.002) foldedAmt = goal;

    const showPanel = foldedAmt > 0.84;
    root.toggleAttribute('data-endroll-folded', showPanel);
    if (panel) panel.inert = !showPanel;

    if (foldedAmt === 0) {
      setMounted(false);
      press.destroy();
      press = null;
      disposeCanvas(plate);
      plate = null;
      lastT = 0;
      if (isAtBottom() && !openedOut && isMotionOn()) raf = requestAnimationFrame(tick);
      return;
    }

    const { width: w, height: h, facing } = press;
    const tallBonus = 1 - Math.min(1, w / h);
    const cutT = smoothstep(foldedAmt / 0.3);
    const foldT = smoothstep((foldedAmt - 0.24) / 0.76);
    const camZ = facing * (1 + 0.22 * smoothstep(foldedAmt / 0.8) + 0.12 * tallBonus * foldT);
    const camY = (h / 4) * foldT;
    const eye: [number, number, number] = [Math.sin(now * 0.00041) * w * 0.014 * foldT, camY + h * 0.03 * foldT, camZ];
    const target: [number, number, number] = [0, camY, 0];
    lastCam = { eye, target };

    setMounted(true);
    press.canvas.style.top = `${Math.round(box.getBoundingClientRect().top)}px`;
    press.canvas.style.pointerEvents = foldedAmt > 0.02 ? 'auto' : 'none';
    press.render({
      eye,
      target,
      roll: 0,
      fov: press.fov,
      offset: 0,
      speed: 0,
      shutter: 0.02,
      ink: 1,
      flat: 1 - 0.9 * smoothstep(foldedAmt / 0.5),
      light: 1 - 0.55 * foldT,
      cut: 1 - (1 - cutT) ** 3,
      fold: MAX_FOLD * foldT,
      focus: [0, 0, 0],
      aperture: 27 * smoothstep(foldedAmt / 0.5),
      time: now,
    });

    raf = requestAnimationFrame(tick);
  };

  const schedule = () => {
    if (!raf && alive) raf = requestAnimationFrame(tick);
  };

  const onPanelClick = (e: MouseEvent) => {
    const t = e.target as Element | null;
    if (t?.closest('[data-endroll-open]')) {
      openedOut = true;
      schedule();
    } else if (t?.closest('[data-endroll-throw]') && !throwing) {
      void throwAway();
    }
  };

  let lastW = window.innerWidth;
  const onResize = () => {
    if (window.innerWidth === lastW) return;
    lastW = window.innerWidth;
    cancelAnimationFrame(raf);
    raf = 0;
    setMounted(false);
    press?.destroy();
    press = null;
    disposeCanvas(plate);
    plate = null;
    foldedAmt = 0;
    atBottomSince = 0;
    root.removeAttribute('data-endroll-folded');
    if (panel) panel.inert = true;
    schedule();
  };

  // Manual trigger button right on Colophon so users can also throw immediately
  const manualThrow = box.querySelector<HTMLButtonElement>('[data-manual-throw]');
  const onManualThrow = () => {
    if (throwing) return;
    if (!press) {
      press = build();
      foldedAmt = 1;
      if (press) lastCam = { eye: [0, 0, press.facing], target: [0, 0, 0] };
    }
    void throwAway();
  };

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', onResize);
  panel?.addEventListener('click', onPanelClick);
  manualThrow?.addEventListener('click', onManualThrow);
  schedule();

  return () => {
    alive = false;
    cancelAnimationFrame(raf);
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', onResize);
    panel?.removeEventListener('click', onPanelClick);
    manualThrow?.removeEventListener('click', onManualThrow);
    root.removeAttribute('data-endroll-folded');
    if (!throwing) {
      setMounted(false);
      press?.destroy();
      disposeCanvas(plate);
    }
  };
}
