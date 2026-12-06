/**
 * Animated Halftone Controllers (Performance-Optimized):
 * 1) Hero front paper (scroll rotation + unfold + 3D mouse parallax, capped ~24 FPS, paused during press intro)
 * 2) Story figures (scroll-driven markup/leading/cut/web pose, capped ~24 FPS)
 * 3) Looping section icons (~9 FPS stop-motion newsprint cadence with Lazy Frame Cache,
 *    staggered cold baking of max 1 canvas/tick, and auto-pause during scroll/WebGL press)
 */
import { clamp, isMotionOn, smoothstep } from '../core/motion';
import { DEFAULT_FRONT_POSE } from './drawings';
import { setHalftoneLoopFrame, setHalftonePose } from './renderer';

const POSE_STEP_MS = 42; // ~24 FPS ceiling for large hero/scroll halftone redraws

export function initHeroFrontHalftone(scope: ParentNode = document): () => void {
  const canvas = scope.querySelector<HTMLCanvasElement>('canvas[data-halftone="front"]');
  if (!canvas || !isMotionOn()) return () => {};

  const root = document.documentElement;
  const current = { ...DEFAULT_FRONT_POSE };
  const mouse = { x: 0, y: 0 };
  let raf = 0;
  let lastPaint = 0;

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

  const tick = (now: number) => {
    raf = 0;
    if (root.hasAttribute('data-press') || root.hasAttribute('data-turning')) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > window.innerHeight) return;
    const tgt = targetPose();
    const diff =
      Math.abs(tgt.turn - current.turn) +
      Math.abs(tgt.open - current.open) +
      Math.abs(tgt.tilt - current.tilt);
    if (diff < 0.004) return;

    if (now - lastPaint >= POSE_STEP_MS) {
      lastPaint = now;
      current.turn += (tgt.turn - current.turn) * 0.28;
      current.open += (tgt.open - current.open) * 0.28;
      current.tilt += (tgt.tilt - current.tilt) * 0.28;
      setHalftonePose(canvas, { ...current });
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
  root.addEventListener('fold:page', schedule);
  canvas.addEventListener('pointermove', onMove, { passive: true });
  canvas.addEventListener('pointerleave', onLeave);
  schedule();

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('scroll', schedule);
    root.removeEventListener('fold:page', schedule);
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
    lastPaint: 0,
  }));
  if (items.length === 0) return () => {};

  const root = document.documentElement;
  let raf = 0;

  const tick = (now: number) => {
    raf = 0;
    if (root.hasAttribute('data-press') || root.hasAttribute('data-run') || root.hasAttribute('data-turning')) {
      return;
    }
    const vh = window.innerHeight;
    let more = false;

    for (const item of items) {
      const r = item.canvas.getBoundingClientRect();
      if (r.height === 0 || r.bottom < 0 || r.top > vh) continue;
      const target = clamp((clamp((vh - r.top) / (vh + r.height)) - 0.12) / 0.7);
      if (item.at < 0) item.at = target;
      const delta = target - item.at;
      if (Math.abs(delta) < 0.005 && item.canvas.dataset.posed) continue;
      more = true;
      if (now - item.lastPaint < POSE_STEP_MS) continue;
      item.lastPaint = now;
      item.at += delta * 0.32;
      setHalftonePose(item.canvas, { turn: 0, open: item.at, tilt: 0 });
      item.canvas.dataset.posed = '1';
    }
    if (more) schedule();
  };

  const schedule = () => {
    if (!raf) raf = requestAnimationFrame(tick);
  };

  window.addEventListener('scroll', schedule, { passive: true });
  tick(performance.now());

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('scroll', schedule);
  };
}

export function initLoopHalftones(scope: ParentNode = document): () => void {
  if (!isMotionOn()) return () => {};
  const items = [...scope.querySelectorAll<HTMLCanvasElement>('canvas[data-loop]')].map((canvas) => {
    const periodSec = Number(canvas.dataset.loop) || 6;
    const frames = Math.min(28, Math.max(12, Math.round(periodSec * 6)));
    return {
      canvas,
      periodMs: periodSec * 1000,
      frames,
      lastIdx: -1,
      seen: false,
      held: false,
    };
  });
  if (items.length === 0) return () => {};

  const root = document.documentElement;
  const FRAME_MS = 1000 / 9; // ~111ms authentic stop-motion print cadence
  const SCROLL_PAUSE_MS = 160;
  let raf = 0;
  let lastDraw = 0;
  let lastScrollAt = 0;
  let pausedAt = 0;
  let pausedTotal = 0;
  let rrCursor = 0;

  const isBusy = () =>
    root.hasAttribute('data-press') ||
    root.hasAttribute('data-run') ||
    root.hasAttribute('data-turning') ||
    document.querySelector('.pressview') !== null;

  const tick = (now: number) => {
    raf = 0;
    if (document.hidden || !items.some((x) => x.seen)) return;

    const scrolling = now - lastScrollAt < SCROLL_PAUSE_MS;
    if (isBusy() || scrolling) {
      pausedAt ||= now;
    } else {
      if (pausedAt) {
        pausedTotal += now - pausedAt;
        pausedAt = 0;
      }
      if (now - lastDraw >= FRAME_MS) {
        lastDraw = now;
        const t = now - pausedTotal;
        // Stagger cold frame bakes (max 1 fresh halftone bake per tick; all cached hits blit instantly!)
        let baked = 0;
        const n = items.length;
        for (let step = 0; step < n; step += 1) {
          const item = items[(rrCursor + step) % n];
          if (!item.seen || item.held) continue;
          const idx = Math.floor(((t % item.periodMs) / item.periodMs) * item.frames) % item.frames;
          if (idx === item.lastIdx) continue;
          const didBake = setHalftoneLoopFrame(item.canvas, idx, {
            turn: 0,
            open: idx / item.frames,
            tilt: 0,
          });
          item.lastIdx = idx;
          if (didBake) {
            baked += 1;
            rrCursor = (rrCursor + step + 1) % n;
            if (baked >= 1) break;
          }
        }
      }
    }
    raf = requestAnimationFrame(tick);
  };

  const schedule = () => {
    if (!raf) raf = requestAnimationFrame(tick);
  };

  const onScroll = () => {
    lastScrollAt = performance.now();
  };

  const onProof = () => {
    for (const item of items) item.lastIdx = -1;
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
    io.observe(item.canvas);
    item.canvas.addEventListener('pointerenter', onHover);
    item.canvas.addEventListener('pointerleave', onHover);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  root.addEventListener('fold:proof', onProof);
  document.addEventListener('visibilitychange', schedule);

  return () => {
    cancelAnimationFrame(raf);
    io.disconnect();
    window.removeEventListener('scroll', onScroll);
    root.removeEventListener('fold:proof', onProof);
    document.removeEventListener('visibilitychange', schedule);
    for (const item of items) {
      item.canvas.removeEventListener('pointerenter', onHover);
      item.canvas.removeEventListener('pointerleave', onHover);
    }
  };
}
