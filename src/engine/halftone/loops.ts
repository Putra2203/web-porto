/**
 * Animated Halftone Controllers:
 * 1) Hero front paper (scroll rotation + unfold + 3D mouse parallax)
 * 2) Story figures (scroll-driven markup/leading/cut/web pose)
 * 3) Looping section icons (~12.6 FPS = 79.33ms stop-motion newsprint rate, pauses on hover)
 */
import { clamp, isMotionOn, smoothstep } from '../core/motion';
import { DEFAULT_FRONT_POSE } from './drawings';
import { setHalftonePose } from './renderer';

export function initHeroFrontHalftone(scope: ParentNode = document): () => void {
  const canvas = scope.querySelector<HTMLCanvasElement>('canvas[data-halftone="front"]');
  if (!canvas || !isMotionOn()) return () => {};

  const current = { ...DEFAULT_FRONT_POSE };
  const mouse = { x: 0, y: 0 };
  let raf = 0;
  let slow = false;
  let skip = false;

  const targetPose = () => {
    const rect = canvas.getBoundingClientRect();
    const span = Math.max(1, rect.bottom + window.scrollY - window.innerHeight * 0.12);
    const prog = clamp(window.scrollY / span);
    return {
      turn: DEFAULT_FRONT_POSE.turn + 0.86 * smoothstep(prog) + mouse.x * 0.18,
      open: 0.9 * smoothstep(clamp((prog - 0.04) / 0.76)),
      tilt: mouse.y * 0.12,
    };
  };

  const tick = () => {
    raf = 0;
    const rect = canvas.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > window.innerHeight) return;
    const tgt = targetPose();
    const diff =
      Math.abs(tgt.turn - current.turn) +
      Math.abs(tgt.open - current.open) +
      Math.abs(tgt.tilt - current.tilt);
    if (diff < 0.002) return;

    current.turn += (tgt.turn - current.turn) * 0.2;
    current.open += (tgt.open - current.open) * 0.2;
    current.tilt += (tgt.tilt - current.tilt) * 0.2;

    skip = slow && !skip;
    if (!skip) {
      const t0 = performance.now();
      setHalftonePose(canvas, { ...current });
      slow = performance.now() - t0 > 9;
    }
    schedule();
  };

  const schedule = () => {
    if (!raf) raf = requestAnimationFrame(tick);
  };

  const onMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    const rect = canvas.getBoundingClientRect();
    mouse.x = clamp((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = clamp((e.clientY - rect.top) / rect.height) * 2 - 1;
    schedule();
  };

  const onLeave = () => {
    mouse.x = 0;
    mouse.y = 0;
    schedule();
  };

  window.addEventListener('scroll', schedule, { passive: true });
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerleave', onLeave);
  schedule();

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('scroll', schedule);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerleave', onLeave);
  };
}

export function initScrollHalftones(scope: ParentNode = document): () => void {
  if (!isMotionOn()) return () => {};
  const selector =
    'canvas[data-halftone="markup"], canvas[data-halftone="leading"], canvas[data-halftone="cut"], canvas[data-halftone="web"]';
  const items = [...scope.querySelectorAll<HTMLCanvasElement>(selector)].map((canvas) => ({
    canvas,
    at: -1,
  }));
  if (items.length === 0) return () => {};

  let raf = 0;
  let slow = false;
  let skip = false;

  const tick = () => {
    raf = 0;
    const vh = window.innerHeight;
    let more = false;
    skip = slow && !skip;

    for (const item of items) {
      const r = item.canvas.getBoundingClientRect();
      if (r.height === 0 || r.bottom < 0 || r.top > vh) continue;
      const target = clamp((clamp((vh - r.top) / (vh + r.height)) - 0.12) / 0.7);
      if (item.at < 0) item.at = target;
      const delta = target - item.at;
      if (Math.abs(delta) < 0.003 && item.canvas.dataset.posed) continue;
      item.at += delta * 0.25;
      more = true;
      if (skip) continue;
      const t0 = performance.now();
      setHalftonePose(item.canvas, { turn: 0, open: item.at, tilt: 0 });
      item.canvas.dataset.posed = '1';
      slow = performance.now() - t0 > 9;
    }
    if (more) schedule();
  };

  const schedule = () => {
    if (!raf) raf = requestAnimationFrame(tick);
  };

  window.addEventListener('scroll', schedule, { passive: true });
  tick();

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('scroll', schedule);
  };
}

export function initLoopHalftones(scope: ParentNode = document): () => void {
  if (!isMotionOn()) return () => {};
  const items = [...scope.querySelectorAll<HTMLCanvasElement>('canvas[data-loop]')].map((canvas) => ({
    canvas,
    periodMs: (Number(canvas.dataset.loop) || 6) * 1000,
    seen: false,
    held: false,
  }));
  if (items.length === 0) return () => {};

  const FRAME_MS = 1000 / 12.6; // ~79.33ms authentic stop-motion print frame cadence
  let raf = 0;
  let lastDraw = 0;
  let pausedAt = 0;
  let pausedTotal = 0;

  const paint = (item: (typeof items)[number], now: number) => {
    setHalftonePose(item.canvas, { turn: 0, open: (now % item.periodMs) / item.periodMs, tilt: 0 });
  };

  const tick = (now: number) => {
    raf = 0;
    if (document.hidden || !items.some((x) => x.seen)) return;

    if (document.documentElement.hasAttribute('data-turning')) {
      pausedAt ||= now;
    } else {
      if (pausedAt) {
        pausedTotal += now - pausedAt;
        pausedAt = 0;
      }
      if (now - lastDraw >= FRAME_MS) {
        lastDraw = now;
        for (const item of items) {
          if (item.seen && !item.held) paint(item, now - pausedTotal);
        }
      }
    }
    raf = requestAnimationFrame(tick);
  };

  const schedule = () => {
    if (!raf) raf = requestAnimationFrame(tick);
  };

  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const found = items.find((x) => x.canvas === e.target);
      if (found) found.seen = e.isIntersecting;
    }
    schedule();
  });

  const onHover = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    const found = items.find((x) => x.canvas === e.currentTarget);
    if (found) found.held = e.type === 'pointerenter';
  };

  for (const item of items) {
    paint(item, performance.now());
    io.observe(item.canvas);
    item.canvas.addEventListener('pointerenter', onHover);
    item.canvas.addEventListener('pointerleave', onHover);
  }
  document.addEventListener('visibilitychange', schedule);

  return () => {
    cancelAnimationFrame(raf);
    io.disconnect();
    document.removeEventListener('visibilitychange', schedule);
    for (const item of items) {
      item.canvas.removeEventListener('pointerenter', onHover);
      item.canvas.removeEventListener('pointerleave', onHover);
    }
  };
}
