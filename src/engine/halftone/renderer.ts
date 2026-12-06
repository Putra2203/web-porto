/**
 * Halftone 45° / 75° Dot-Screen Renderer + 26% Newsprint Dot Gain + Hybrid Full-Color Loupe
 * Supports 3D ray-plane pointer projection so the loupe works even while the WebGL Fold canvas is active!
 */
import { disposeCanvas } from '../core/motion';
import { HALFTONE_PAINTERS, type HalftonePainter, type HalftonePose } from './drawings';
import { drawProjectColorArt, type ProjectArtKind } from './project-art';

// Authentic 26% newsprint midtone dot gain
const applyDotGain = (v: number) => v + 1.04 * v * (1 - v);

interface PlateSpec {
  plate: 'k' | 'second';
  degrees: number;
  ink: string;
}

interface SampledSource {
  scale: number;
  sources: ImageData[];
}

interface HalftoneState {
  w: number;
  h: number;
  pitch: number;
  ratio: number;
  gain: boolean;
  painter: HalftonePainter;
  plates: PlateSpec[];
  overprint: GlobalCompositeOperation;
  rim: string;
  rest: HTMLCanvasElement;
  pose?: HalftonePose;
  scratch?: HTMLCanvasElement[];
  coarse?: SampledSource;
  fine?: SampledSource;
  colorCanvas?: HTMLCanvasElement;
  hybridKind?: ProjectArtKind;
  imageSrc?: string;
  posedAt?: number;
  sharpen?: number;
  frameCache?: Map<number, HTMLCanvasElement>;
}

interface LoupeProjection {
  element: HTMLElement;
  onPage: (clientX: number, clientY: number) => { x: number; y: number } | null;
}

const stateMap = new WeakMap<HTMLCanvasElement, HalftoneState>();
const loupePosMap = new WeakMap<HTMLCanvasElement, { x: number; y: number }>();
const poseMap = new WeakMap<HTMLCanvasElement, HalftonePose>();
const versionMap = new WeakMap<HTMLCanvasElement, number>();

export function getHalftoneVersion(canvas: HTMLCanvasElement): number {
  return versionMap.get(canvas) ?? 0;
}

function bumpVersion(canvas: HTMLCanvasElement): void {
  versionMap.set(canvas, (versionMap.get(canvas) ?? 0) + 1);
}

let rawPointer: { x: number; y: number } | null = null;
let hitElement: Element | null = null;
let mappedPointer: { x: number; y: number } | null = null;
let projection: LoupeProjection | null = null;
let pointerBound = false;
const loupeListeners = new Set<() => void>();

export function setLoupeProjection(next: LoupeProjection | null): void {
  projection = next;
  notifyLoupes();
}

export function isHalftoneLouped(canvas: HTMLCanvasElement): boolean {
  return loupePosMap.has(canvas);
}

function updateHit(): void {
  hitElement = rawPointer ? document.elementFromPoint(rawPointer.x, rawPointer.y) : null;
  mappedPointer = rawPointer
    ? projection && hitElement === projection.element
      ? projection.onPage(rawPointer.x, rawPointer.y)
      : rawPointer
    : null;
}

let loupeRaf = 0;

export function notifyLoupes(): void {
  if (!rawPointer && loupeListeners.size === 0) return;
  updateHit();
  loupeListeners.forEach((fn) => fn());
}

function scheduleLoupes(): void {
  if (!rawPointer || loupeListeners.size === 0 || loupeRaf) return;
  loupeRaf = requestAnimationFrame(() => {
    loupeRaf = 0;
    notifyLoupes();
  });
}

function ensurePointerBound(): void {
  if (pointerBound) return;
  pointerBound = true;
  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'touch') {
        rawPointer = { x: e.clientX, y: e.clientY };
        scheduleLoupes();
      }
    },
    { passive: true },
  );
  document.documentElement.addEventListener('pointerleave', () => {
    rawPointer = null;
    if (loupeRaf) {
      cancelAnimationFrame(loupeRaf);
      loupeRaf = 0;
    }
    notifyLoupes();
  });
  window.addEventListener('scroll', scheduleLoupes, { passive: true });
}

function screenDots(
  ctx: CanvasRenderingContext2D,
  source: ImageData,
  scale: number,
  w: number,
  h: number,
  pitch: number,
  degrees: number,
  ink: string,
  gain: boolean,
  lens?: { x: number; y: number; r: number },
): void {
  const rad = (degrees * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const wHalf = w * 0.5;
  const hHalf = h * 0.5;
  const pCos = cos * pitch;
  const pSin = sin * pitch;
  const span = Math.ceil(Math.hypot(w, h) / pitch / 2) + 1;
  const { data, width: sw, height: sh } = source;
  const maxR2 = lens ? (lens.r + pitch) ** 2 : 0;

  let gxMin = -span;
  let gxMax = span;
  let gyMin = -span;
  let gyMax = span;
  if (lens) {
    const dx = lens.x - wHalf;
    const dy = lens.y - hHalf;
    const cx = (dx * cos + dy * sin) / pitch;
    const cy = (-dx * sin + dy * cos) / pitch;
    const gr = Math.ceil((lens.r + pitch) / pitch) + 1;
    gxMin = Math.max(-span, Math.floor(cx - gr));
    gxMax = Math.min(span, Math.ceil(cx + gr));
    gyMin = Math.max(-span, Math.floor(cy - gr));
    gyMax = Math.min(span, Math.ceil(cy + gr));
  }

  ctx.fillStyle = ink;
  ctx.beginPath();
  for (let gx = gxMin; gx <= gxMax; gx += 1) {
    const baseX = wHalf + gx * pCos;
    const baseY = hHalf + gx * pSin;
    for (let gy = gyMin; gy <= gyMax; gy += 1) {
      const sx = baseX - gy * pSin;
      const sy = baseY + gy * pCos;
      if (sx < -pitch || sy < -pitch || sx > w + pitch || sy > h + pitch) continue;
      if (lens && (sx - lens.x) ** 2 + (sy - lens.y) ** 2 > maxR2) continue;
      const ix = Math.min(sw - 1, Math.max(0, (sx * scale + 0.5) | 0));
      const iy = Math.min(sh - 1, Math.max(0, (sy * scale + 0.5) | 0));
      let v = 1 - data[(iy * sw + ix) * 4] / 255;
      if (gain) v = applyDotGain(v);
      if (v < 0.025) continue;
      const r = Math.min(pitch * 0.72, pitch * Math.sqrt(v / Math.PI));
      ctx.moveTo(sx + r, sy);
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
    }
  }
  ctx.fill();
}

function sampleState(st: HalftoneState, pitch: number, onReady?: () => void): SampledSource {
  const scale = Math.min(1, 3 / pitch);
  const sw = Math.max(1, Math.round(st.w * scale));
  const sh = Math.max(1, Math.round(st.h * scale));
  const sources = st.plates.map(({ plate }, i) => {
    const off = st.scratch?.[i] ?? document.createElement('canvas');
    if (st.scratch) st.scratch[i] = off;
    if (off.width !== sw) off.width = sw;
    if (off.height !== sh) off.height = sh;
    const octx = off.getContext('2d', { willReadFrequently: true })!;
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.fillStyle = '#fff';
    octx.fillRect(0, 0, sw, sh);
    octx.scale(scale, scale);
    st.painter(octx, st.w, st.h, plate, st.pose, { image: st.imageSrc, onReady });
    const img = octx.getImageData(0, 0, sw, sh);
    if (!st.scratch) disposeCanvas(off);
    return img;
  });
  return { scale, sources };
}

function paintHalftone(
  ctx: CanvasRenderingContext2D,
  st: HalftoneState,
  sampled: SampledSource,
  pitch: number,
  lens?: { x: number; y: number; r: number },
): void {
  st.plates.forEach(({ plate, degrees, ink }, i) => {
    ctx.globalCompositeOperation =
      plate === 'k' && st.plates.length > 1 ? st.overprint : 'source-over';
    screenDots(ctx, sampled.sources[i], sampled.scale, st.w, st.h, pitch, degrees, ink, st.gain, lens);
  });
  ctx.globalCompositeOperation = 'source-over';
}

function clearState(st: HalftoneState | undefined): void {
  if (!st) return;
  clearTimeout(st.sharpen);
  if (st.frameCache) {
    disposeCanvas(...st.frameCache.values());
    st.frameCache.clear();
  }
  disposeCanvas(st.rest, st.colorCanvas, ...(st.scratch ?? []));
  st.fine = undefined;
  st.coarse = undefined;
}

function drawRest(canvas: HTMLCanvasElement): HalftoneState | undefined {
  const st = stateMap.get(canvas);
  if (!st) return undefined;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(st.rest, 0, 0);
  return st;
}

function composite(canvas: HTMLCanvasElement): void {
  bumpVersion(canvas);
  const pos = loupePosMap.get(canvas);
  if (!pos) {
    drawRest(canvas);
    return;
  }
  const st = drawRest(canvas);
  if (!st) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const r = st.hybridKind
    ? Math.min(108, Math.max(58, Math.min(st.w, st.h) * 0.42))
    : Math.min(72, Math.max(40, Math.min(st.w, st.h) * 0.34));

  ctx.setTransform(st.ratio, 0, 0, st.ratio, 0, 0);
  ctx.save();
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.clearRect(pos.x - r, pos.y - r, r * 2, r * 2);

  // HYBRID MODE: Full-color sharp artwork revealed inside the printer's loupe!
  if (st.hybridKind) {
    if (!st.colorCanvas) {
      const cc = document.createElement('canvas');
      cc.width = Math.round(st.w * st.ratio);
      cc.height = Math.round(st.h * st.ratio);
      const cctx = cc.getContext('2d')!;
      cctx.setTransform(st.ratio, 0, 0, st.ratio, 0, 0);
      drawProjectColorArt(cctx, st.w, st.h, st.hybridKind, st.imageSrc, () => {
        st.colorCanvas = undefined;
        renderHalftoneCanvas(canvas);
      });
      st.colorCanvas = cc;
    }
    ctx.drawImage(st.colorCanvas, 0, 0, st.w, st.h);
  } else {
    // Editorial illustrations: 2x finer halftone screen inside the loupe
    const finePitch = Math.max(2, st.pitch / 2);
    const recentlyPosed = st.coarse !== undefined && performance.now() - (st.posedAt ?? -Infinity) < 160;
    clearTimeout(st.sharpen);
    if (recentlyPosed) {
      st.sharpen = window.setTimeout(() => composite(canvas), 180);
    } else if (!st.fine) {
      st.fine = sampleState(st, finePitch);
    }
    const src = st.fine ?? st.coarse;
    if (src) {
      paintHalftone(ctx, st, src, finePitch, { x: pos.x, y: pos.y, r });
    }
  }
  ctx.restore();

  // Loupe rim + hairline crosshair
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, r - 0.75, 0, Math.PI * 2);
  ctx.lineWidth = st.hybridKind ? 1.5 : 1;
  ctx.strokeStyle = st.rim;
  ctx.stroke();
}

export function setHalftonePose(canvas: HTMLCanvasElement, pose: HalftonePose): void {
  poseMap.set(canvas, pose);
  const st = stateMap.get(canvas);
  if (!st) return;
  st.pose = pose;
  st.scratch ??= [];
  st.fine = undefined;
  st.coarse = sampleState(st, st.pitch);
  st.posedAt = performance.now();
  const rctx = st.rest.getContext('2d');
  if (rctx) {
    rctx.setTransform(1, 0, 0, 1, 0, 0);
    rctx.clearRect(0, 0, st.rest.width, st.rest.height);
    rctx.setTransform(st.ratio, 0, 0, st.ratio, 0, 0);
    paintHalftone(rctx, st, st.coarse, st.pitch);
  }
  composite(canvas);
}

/**
 * Lazy Frame-Cached Loop Renderer:
 * Returns true if a cold frame was freshly baked (so callers can stagger 1 bake/tick),
 * or false on an instant cached blit (<0.05ms, zero getImageData / zero screenDots).
 */
export function setHalftoneLoopFrame(
  canvas: HTMLCanvasElement,
  frameIdx: number,
  pose: HalftonePose,
): boolean {
  poseMap.set(canvas, pose);
  const st = stateMap.get(canvas);
  if (!st) return false;

  st.frameCache ??= new Map();
  const cached = st.frameCache.get(frameIdx);
  if (cached) {
    st.pose = pose;
    st.fine = undefined;
    const rctx = st.rest.getContext('2d');
    if (rctx) {
      rctx.setTransform(1, 0, 0, 1, 0, 0);
      rctx.clearRect(0, 0, st.rest.width, st.rest.height);
      rctx.drawImage(cached, 0, 0);
    }
    composite(canvas);
    return false;
  }

  setHalftonePose(canvas, pose);
  if (st.rest.width > 0 && st.rest.height > 0) {
    const snap = document.createElement('canvas');
    snap.width = st.rest.width;
    snap.height = st.rest.height;
    snap.getContext('2d')?.drawImage(st.rest, 0, 0);
    st.frameCache.set(frameIdx, snap);
  }
  return true;
}

export function renderHalftoneCanvas(canvas: HTMLCanvasElement): void {
  const key = canvas.dataset.halftone ?? '';
  const painter = HALFTONE_PAINTERS[key];
  const rect = canvas.getBoundingClientRect();
  const w = Math.round(rect.width);
  const h = Math.round(rect.height);
  if (!painter || w === 0 || h === 0) return;

  const style = getComputedStyle(canvas);
  const pitch = Number(canvas.dataset.pitch) || Number(style.getPropertyValue('--dot-pitch')) || 6;
  const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
  const plates: PlateSpec[] = [
    { plate: 'k', degrees: 45, ink: style.getPropertyValue('--ink-soft').trim() || '#58544e' },
  ];
  const duo = canvas.dataset.duo;
  if (duo) {
    plates.unshift({
      plate: 'second',
      degrees: 75,
      ink: style.getPropertyValue(`--${duo}`).trim() || '#2295b7',
    });
  }

  const rest = document.createElement('canvas');
  rest.width = Math.round(w * ratio);
  rest.height = Math.round(h * ratio);

  const hybridKind = canvas.dataset.hybrid as ProjectArtKind | undefined;
  const imageSrc = canvas.dataset.image || undefined;

  const st: HalftoneState = {
    w,
    h,
    pitch,
    ratio,
    gain: canvas.dataset.gain !== 'off',
    painter,
    plates,
    overprint: (style.getPropertyValue('--overprint').trim() as GlobalCompositeOperation) || 'multiply',
    rim: style.getPropertyValue('--ink').trim() || '#2d2926',
    rest,
    pose: poseMap.get(canvas),
    scratch: poseMap.has(canvas) ? [] : undefined,
    hybridKind,
    imageSrc,
  };

  const sampled = sampleState(st, pitch, () => renderHalftoneCanvas(canvas));
  const rctx = rest.getContext('2d')!;
  rctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  paintHalftone(rctx, st, sampled, pitch);

  clearState(stateMap.get(canvas));
  stateMap.set(canvas, st);
  canvas.width = rest.width;
  canvas.height = rest.height;
  composite(canvas);
}

function attachLoupe(canvas: HTMLCanvasElement): () => void {
  ensurePointerBound();
  let raf = 0;
  let retry = 0;
  let smooth: { x: number; y: number } | null = null;

  const inside = (r: DOMRect, p: { x: number; y: number } | null) =>
    p !== null && p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom;

  const tick = () => {
    raf = 0;
    clearTimeout(retry);
    updateHit();
    const rect = canvas.getBoundingClientRect();
    const isIn = inside(rect, mappedPointer);
    const occluded = isIn && hitElement !== canvas && hitElement !== projection?.element;
    if (!isIn || occluded || !mappedPointer) {
      smooth = null;
      if (loupePosMap.delete(canvas)) composite(canvas);
      if (occluded) retry = window.setTimeout(schedule, 200);
      return;
    }
    const target = { x: mappedPointer.x - rect.left, y: mappedPointer.y - rect.top };
    smooth ??= { ...target };
    smooth.x += (target.x - smooth.x) * 0.3;
    smooth.y += (target.y - smooth.y) * 0.3;
    loupePosMap.set(canvas, smooth);
    composite(canvas);
    if (Math.abs(target.x - smooth.x) + Math.abs(target.y - smooth.y) > 0.4) {
      raf = requestAnimationFrame(tick);
    }
  };

  const schedule = () => {
    if (!raf) raf = requestAnimationFrame(tick);
  };

  const onCheck = () => {
    if (loupePosMap.has(canvas) || inside(canvas.getBoundingClientRect(), mappedPointer)) {
      schedule();
    }
  };

  loupeListeners.add(onCheck);
  return () => {
    cancelAnimationFrame(raf);
    clearTimeout(retry);
    loupePosMap.delete(canvas);
    loupeListeners.delete(onCheck);
  };
}

export function initHalftones(scope: ParentNode = document, lazy = true): () => void {
  const canvases = [...scope.querySelectorAll<HTMLCanvasElement>('canvas[data-halftone]')];
  if (canvases.length === 0) return () => {};

  const useLazy = lazy && 'IntersectionObserver' in window;
  const active = new Set<HTMLCanvasElement>(useLazy ? [] : canvases);

  const wake = (c: HTMLCanvasElement) => {
    if (!active.has(c)) {
      active.add(c);
      renderHalftoneCanvas(c);
    }
  };
  const sleep = (c: HTMLCanvasElement) => {
    if (active.delete(c)) {
      clearState(stateMap.get(c));
      stateMap.delete(c);
      c.width = 0;
      c.height = 0;
    }
  };

  const io = useLazy
    ? new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            const c = e.target as HTMLCanvasElement;
            if (e.isIntersecting) wake(c);
            else sleep(c);
          }
        },
        { rootMargin: '150% 0px' },
      )
    : null;
  canvases.forEach((c) => io?.observe(c));

  const onPlating = (e: Event) => {
    const detail = (e as CustomEvent<Element | undefined>).detail;
    if (!io) return;
    if (detail && scope instanceof Node && !(detail === scope || detail.contains(scope))) return;
    const cold = canvases.filter((c) => !active.has(c));
    cold.forEach(wake);
    setTimeout(() => {
      cold.forEach((c) => {
        io.unobserve(c);
        io.observe(c);
      });
    }, 0);
  };

  let raf = 0;
  const rerenderAll = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => canvases.forEach((c) => active.has(c) && renderHalftoneCanvas(c)));
  };

  const ro = new ResizeObserver(rerenderAll);
  canvases.forEach((c) => ro.observe(c));
  const cleanLoupes = canvases.map(attachLoupe);

  document.documentElement.addEventListener('fold:plating', onPlating);
  document.documentElement.addEventListener('fold:proof', rerenderAll);
  rerenderAll();

  let alive = true;
  document.fonts.ready.then(() => alive && rerenderAll());

  return () => {
    alive = false;
    cancelAnimationFrame(raf);
    ro.disconnect();
    io?.disconnect();
    document.documentElement.removeEventListener('fold:plating', onPlating);
    document.documentElement.removeEventListener('fold:proof', rerenderAll);
    cleanLoupes.forEach((fn) => fn());
    canvases.forEach((c) => {
      clearState(stateMap.get(c));
      stateMap.delete(c);
    });
  };
}
