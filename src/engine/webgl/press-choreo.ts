/**
 * Press Choreographies powered by WebGL2 Engine #1:
 *  1) Opening Press Run (16,200 copies/hr live counter + speed shake + 4-keyframe Catmull-Rom 3D sweep + DoF)
 *  2) Page Turn (Facing the paper vs Along the press line)
 *  3) Scroll-driven Press Transitions:
 *     - Page 3 (Craft) -> Page 4 (Career): Deck Descent down to machine.second
 *     - Page 5 (Contact) -> Page 6 (Colophon): Press Line Travel
 */
import {
  clamp,
  degToRad,
  disposeCanvas,
  getCssTime,
  getCssVar,
  getLargeViewportHeight,
  isMotionOn,
  smoothstep,
  waitFrames,
} from '../core/motion';
import { plateElements } from '../core/plating';
import { sampleCameraPath, smootherstep, type CameraKeyframe } from './math';
import { createPressEngine, type PressEngine } from './press';

const TURN_SHUTTER = 0.034;
const activePressrunDrawers = new Set<() => HTMLCanvasElement | null>();

function captureActivePressrun(): HTMLCanvasElement | null {
  for (const draw of activePressrunDrawers) {
    const canvas = draw();
    if (canvas) return canvas;
  }
  return null;
}

let allowFirstIntro = true;

function clearPressCover() {
  document.documentElement.setAttribute('data-bar', '');
  document.documentElement.removeAttribute('data-press');
  document.documentElement.removeAttribute('data-hold');
}

export function initPressIntro(scope: ParentNode = document): () => void {
  const sheet = scope.querySelector<HTMLElement>('.sheet');
  const hasFold = sheet?.querySelector(':scope > .fold') !== null;
  const isFirst = allowFirstIntro;
  allowFirstIntro = false;

  if (!sheet || !isFirst || scope.querySelector('[data-spike]')) {
    clearPressCover();
    return () => {};
  }

  const params = new URLSearchParams(location.search);
  const freezeAt = params.has('at') ? clamp(Number(params.get('at')) || 0) : null;
  const forceIntro = params.has('intro') || freezeAt !== null;
  const foldedEnd = hasFold && params.get('intro') === 'folded';
  const coverAlreadyExpired =
    document.documentElement.hasAttribute('data-press') &&
    Number(getComputedStyle(document.body, '::before').opacity) < 0.5;

  if (!isMotionOn() || coverAlreadyExpired || (!forceIntro && window.scrollY > 4)) {
    clearPressCover();
    return () => {};
  }

  const press = createPressEngine(true);
  if (!press) {
    clearPressCover();
    return () => {};
  }

  const RUN_MS = 3600;
  const CUT_MS = 280;
  const FOLD_MS = 1050;
  const TOTAL_MS = foldedEnd ? RUN_MS + CUT_MS + FOLD_MS : RUN_MS;
  const CRUISE = 0.3;
  const PEAK_SPEED = 4.5;
  const SHUTTER = 0.027;
  const CAM_END = 0.86;
  const PE = 2.3;
  const MAX_FOLD = Math.PI * 0.985;

  const { width: w, height: h, facing } = press;
  const { unit, deck, far } = press.machine;
  const aspect = Math.min(1, w / h);
  const halfH = h / 2;

  const keys: CameraKeyframe[] = [
    { at: 0, eye: [w * 0.15, deck + unit * 0.12, -far * 0.06], target: [-w * 0.05, deck + unit * 0.05, -far * 0.85], fov: degToRad(56), roll: -0.1 },
    { at: 0.46, eye: [w * (0.55 + 0.35 * aspect), deck + unit * 0.7, unit * (1.9 - 0.3 * aspect)], target: [0, deck * 0.55, -far * 0.25], fov: degToRad(42), roll: 0.045 },
    { at: 0.8, eye: [w * 0.22, foldedEnd ? h * 0.3 : halfH + h * 0.3, facing * (foldedEnd ? PE : 1) * 1.12], target: [0, foldedEnd ? h * 0.04 : halfH + h * 0.04, 0], fov: degToRad(32), roll: 0 },
    { at: 1, eye: [0, foldedEnd ? 0 : halfH, facing * (foldedEnd ? PE : 1)], target: [0, foldedEnd ? 0 : halfH, 0], fov: press.fov, roll: 0 },
  ];

  const mountLivePlate = () => {
    const scale = press.plateScale(1);
    const out = document.createElement('canvas');
    out.width = Math.round(w * scale);
    out.height = Math.round((h * 2 + press.gap) * scale);
    const ctx = out.getContext('2d')!;
    const paper = getCssVar('--paper') || '#eeeae3';
    const ink = getCssVar('--ink') || '#2d2926';
    const host = sheet.closest('[data-taxi]') ?? sheet;
    const p1 = plateElements([host], w, h, 0, scale, 0);
    ctx.drawImage(p1.canvas, 0, 0);
    disposeCanvas(p1.canvas);

    const fold = sheet.querySelector<HTMLElement>(':scope > .fold');
    const foldY = fold ? fold.getBoundingClientRect().bottom : h;
    ctx.fillStyle = paper;
    if (foldY < h) ctx.fillRect(0, foldY * scale, out.width, (h - foldY) * scale);

    if (fold) {
      const below: Element[] = [];
      for (let el = fold.nextElementSibling; el; el = el.nextElementSibling) below.push(el);
      const p2 = plateElements(below, w, h, 0, scale, foldY);
      ctx.drawImage(p2.canvas, 0, Math.round(h * scale));
      disposeCanvas(p2.canvas);
    } else {
      const p2 = plateElements([host], w, h, 0, scale, h);
      ctx.drawImage(p2.canvas, 0, Math.round(h * scale));
      disposeCanvas(p2.canvas);
    }

    ctx.fillRect(0, h * 2 * scale, out.width, press.gap * scale);
    ctx.strokeStyle = ink;
    ctx.lineWidth = scale;
    ctx.setLineDash([6 * scale, 6 * scale]);
    ctx.beginPath();
    ctx.moveTo(0, (h * 2 + press.gap / 2) * scale);
    ctx.lineTo(out.width, (h * 2 + press.gap / 2) * scale);
    ctx.stroke();

    press.mount(out, 1);
    disposeCanvas(out);
  };

  const slugWhere = document.querySelector<HTMLElement>('[data-slug-where]');
  const origWhere = slugWhere?.textContent ?? 'Above the fold';
  const runSec = RUN_MS / 1000;
  const decelDist = PEAK_SPEED * 0.7 * runSec;

  let active = true;
  let raf = 0;
  let started = 0;
  let resetMsgTimer = 0;
  let guardTimer = 0;
  const startWidth = window.innerWidth;

  const blockScroll = (e: Event) => {
    if (e.cancelable) e.preventDefault();
    e.stopImmediatePropagation();
  };
  const scrollKeys = new Set([' ', 'Spacebar', 'PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Home', 'End']);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') finish();
    else if (
      scrollKeys.has(e.key) &&
      !(e.target as Element | null)?.closest?.('input, textarea, select, button, a, [contenteditable]')
    ) {
      e.preventDefault();
    }
  };
  const onResize = () => {
    if (window.innerWidth !== startWidth) finish();
  };

  const renderAt = (elapsed: number, now: number) => {
    if (elapsed < RUN_MS || !foldedEnd) {
      const p = Math.min(1, elapsed / RUN_MS);
      const decel = Math.max(0, (p - CRUISE) / 0.7);
      const offset =
        p < CRUISE
          ? decelDist / 3 + PEAK_SPEED * (CRUISE - p) * runSec
          : (decelDist / 3) * (1 - decel) ** 3;
      const speed = p < CRUISE ? PEAK_SPEED : PEAK_SPEED * (1 - decel) ** 2;
      const camT = 1 - (1 - Math.min(1, p / CAM_END)) ** 1.5;
      const cam = sampleCameraPath(keys, camT);
      const flat = smootherstep((camT - 0.74) / 0.26);
      const shakeAmp = unit * 0.003 * (speed / PEAK_SPEED) * (1 - flat);
      const sx = Math.sin(now * 0.067) * shakeAmp;
      const sy = Math.sin(now * 0.089 + 1.3) * shakeAmp;
      const foc = smootherstep(camT / 0.8);

      press.render({
        eye: [cam.eye[0] + sx, cam.eye[1] + sy, cam.eye[2]],
        target: [cam.target[0] + sx * 0.4, cam.target[1] + sy * 0.4, cam.target[2]],
        roll: cam.roll,
        fov: cam.fov,
        offset,
        speed,
        shutter: SHUTTER,
        ink: 1,
        flat,
        focus: [0, deck * (1 - foc), -far * 0.3 * (1 - foc)],
        aperture: 60,
        time: now,
      });

      if (slugWhere) {
        const cph = Math.round(speed * 36) * 100;
        const msg = cph > 0 ? `Press running, ${cph.toLocaleString('en-GB')} copies an hour` : 'Press slowing';
        if (slugWhere.textContent !== msg) slugWhere.textContent = msg;
      }
      return;
    }

    const tCut = clamp((elapsed - RUN_MS) / CUT_MS);
    const tFold = smootherstep((elapsed - RUN_MS - CUT_MS) / FOLD_MS);
    const tZoom = smootherstep((elapsed - RUN_MS - CUT_MS * 0.5) / 1190);
    const camZ = facing * (PE - 1.3 * tZoom);
    const camY = halfH * tZoom;
    press.render({
      eye: [0, camY, camZ],
      target: [0, camY, 0],
      roll: 0,
      fov: press.fov,
      offset: 0,
      speed: 0,
      shutter: SHUTTER,
      ink: 1,
      flat: 1,
      light: 1 - 0.5 * Math.sin(Math.PI * tZoom),
      cut: 1 - (1 - tCut) ** 3,
      fold: MAX_FOLD * tFold,
      focus: [0, 0, 0],
      aperture: 0,
      time: now,
    });
    if (slugWhere) slugWhere.textContent = tCut < 1 ? 'Press stopped. Cut' : 'Folded';
  };

  const finish = () => {
    if (!active) return;
    active = false;
    cancelAnimationFrame(raf);
    clearTimeout(guardTimer);
    window.removeEventListener('wheel', blockScroll, true);
    window.removeEventListener('touchmove', blockScroll, true);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', onResize);
    clearPressCover();
    if (started > 0) {
      press.canvas
        .animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: getCssTime('--t-snap') || 120,
          easing: 'linear',
          fill: 'forwards',
        })
        .finished.finally(() => press.destroy());
      document.documentElement.dispatchEvent(new CustomEvent('fold:page'));
      if (slugWhere && hasFold) {
        slugWhere.textContent = 'This copy is yours. Unfold to read';
        resetMsgTimer = window.setTimeout(() => {
          if (slugWhere.textContent?.startsWith('This copy')) {
            slugWhere.textContent = origWhere;
          }
        }, 2400);
      }
    } else {
      press.destroy();
    }
  };

  const frame = (now: number) => {
    const elapsed = now - started;
    renderAt(elapsed, now);
    if (elapsed >= TOTAL_MS) finish();
    else raf = requestAnimationFrame(frame);
  };

  if (freezeAt === null) {
    window.addEventListener('wheel', blockScroll, { passive: false, capture: true });
    window.addEventListener('touchmove', blockScroll, { passive: false, capture: true });
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    guardTimer = window.setTimeout(() => {
      if (!started) finish();
    }, 8000);
  }

  document.fonts.ready.then(async () => {
    if (!active) return;
    document.documentElement.dispatchEvent(new CustomEvent('fold:plating'));
    await waitFrames(3);
    if (!active) return;
    if (freezeAt === null && Number(getComputedStyle(document.body, '::before').opacity) < 0.5) {
      finish();
      return;
    }
    mountLivePlate();
    document.body.append(press.canvas);
    document.documentElement.setAttribute('data-press', 'run');
    started = performance.now();
    renderAt(freezeAt === null ? 0 : freezeAt * TOTAL_MS, started);
    if (freezeAt === null) {
      raf = requestAnimationFrame(frame);
    }
  });

  return () => {
    clearTimeout(resetMsgTimer);
    clearTimeout(guardTimer);
    if (active) {
      active = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('wheel', blockScroll, true);
      window.removeEventListener('touchmove', blockScroll, true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
      press.destroy();
      clearPressCover();
    }
    if (slugWhere) slugWhere.textContent = origWhere;
  };
}

export function startPageTurn(container: HTMLElement) {
  if (!isMotionOn()) return null;
  const press = createPressEngine(false);
  if (!press) return null;

  const scale = press.plateScale(2);
  const oldPlate = plateElements([container], press.width, press.height, press.gap, scale, 0);
  const rowH = oldPlate.canvas.height;
  const combined = document.createElement('canvas');
  combined.width = oldPlate.canvas.width;
  combined.height = rowH * 2;
  const ctx = combined.getContext('2d')!;
  ctx.fillStyle = getCssVar('--paper') || '#eeeae3';
  ctx.fillRect(0, 0, combined.width, combined.height);
  ctx.drawImage(oldPlate.canvas, 0, rowH);
  const liveRun = captureActivePressrun();
  if (liveRun) {
    ctx.drawImage(liveRun, 0, rowH, combined.width, Math.round(press.height * scale));
  }
  disposeCanvas(oldPlate.canvas);
  press.mount(combined, 2);

  const alongLine = document.documentElement.dataset.turnStyle === 'line';
  const copiesToRun = alongLine ? 8 : 5;
  let forward = true;

  const baseParams = (p: number, speed: number, zoom: number, time: number) => ({
    eye: [0, 0, press.facing * (1 + 0.22 * zoom)] as [number, number, number],
    target: [0, 0, 0] as [number, number, number],
    roll: 0,
    fov: press.fov,
    offset: forward ? copiesToRun * p : copiesToRun * (1 - p),
    old: forward ? 0 : copiesToRun,
    speed,
    shutter: TURN_SHUTTER,
    ink: 1,
    flat: 1,
    focus: [0, 0, 0] as [number, number, number],
    aperture: 0,
    time,
  });

  press.render(baseParams(0, 0, 0, 0));
  document.body.append(press.canvas);

  return {
    async to(isForward: boolean) {
      forward = isForward;
      document.documentElement.dispatchEvent(new CustomEvent('fold:plating'));
      await waitFrames(3);
      const newPlate = plateElements([container], press.width, press.height, press.gap, scale, 0);
      ctx.drawImage(newPlate.canvas, 0, 0);
      disposeCanvas(newPlate.canvas);
      press.mount(combined, 2);
      disposeCanvas(combined);

      const dur = (getCssTime('--t-turn') || 1300) * (alongLine ? 1.75 : 1);
      const { width: w, height: h, facing } = press;
      const { unit, deck, far } = press.machine;
      const aspect = Math.min(1, w / h);
      const rest = { eye: [0, 0, facing] as [number, number, number], target: [0, 0, 0] as [number, number, number], fov: press.fov, roll: 0 };
      const path: CameraKeyframe[] = [
        { at: 0, ...rest },
        { at: 0.3, eye: [w * (0.55 + 0.35 * aspect), deck + unit * 0.7, unit * (1.9 - 0.3 * aspect)], target: [0, deck * 0.55, -far * 0.25], fov: degToRad(42), roll: 0.045 },
        { at: 0.56, eye: [w * (0.8 + 0.3 * aspect), deck + unit * 0.45, -far * 0.12], target: [0, deck * 0.7, -far * 0.62], fov: degToRad(44), roll: 0.02 },
        { at: 0.82, eye: [w * 0.22, h * 0.3, facing * 1.12], target: [0, h * 0.04, 0], fov: degToRad(32), roll: 0 },
        { at: 1, ...rest },
      ];

      await new Promise<void>((resolve) => {
        const t0 = performance.now();
        const step = (now: number) => {
          const a = Math.min(1, (now - t0) / dur);
          const eased = a < 0.5 ? 4 * a * a * a : 1 - (-2 * a + 2) ** 3 / 2;
          const deriv = a < 0.5 ? 12 * a * a : 12 * (1 - a) * (1 - a);
          const speed = (copiesToRun * deriv) / (dur / 1000);
          if (alongLine) {
            const c = sampleCameraPath(path, smoothstep(a));
            const flat = Math.max(smoothstep(1 - a / 0.16), smoothstep((a - 0.78) / 0.22));
            const look = 1 - flat;
            const amp = unit * 0.0025 * look * Math.min(1, speed / 4);
            const sx = Math.sin(now * 0.067) * amp;
            const sy = Math.sin(now * 0.089 + 1.3) * amp;
            press.render({
              ...baseParams(eased, speed, 0, now),
              eye: [c.eye[0] + sx, c.eye[1] + sy, c.eye[2]],
              target: [c.target[0] + sx * 0.4, c.target[1] + sy * 0.4, c.target[2]],
              roll: c.roll,
              fov: c.fov,
              flat,
              focus: [0, deck * 0.6 * look, -far * 0.3 * look],
              aperture: 48 * look,
            });
          } else {
            press.render(baseParams(eased, speed, Math.sin(Math.PI * a), now));
          }
          if (a < 1) requestAnimationFrame(step);
          else resolve();
        };
        requestAnimationFrame(step);
      });

      await press.canvas
        .animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: getCssTime('--t-snap') || 120,
          easing: 'linear',
          fill: 'forwards',
        })
        .finished.catch(() => {});
      press.destroy();
    },
  };
}

interface PressrunPose {
  moved: number;
  camera: number;
}

function curveLine(prog: number): PressrunPose {
  const t = clamp(prog);
  const s = smoothstep(t);
  return {
    moved: t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2,
    camera: 0.45 * t + 0.55 * s,
  };
}

function curveDeck(prog: number, scrollMatchRatio: number): PressrunPose {
  const t = clamp(prog);
  const s = smoothstep(t);
  const k = clamp(scrollMatchRatio);
  return {
    moved: k * t + (1 - k) * s,
    camera: 0.4 * t + 0.6 * s,
  };
}

function renderDeckDrop(press: PressEngine, copies: number, pose: PressrunPose, now: number, speed: number): void {
  const second = press.machine.second;
  if (!second) return;
  const { height: h, facing } = press;
  const { unit } = press.machine;
  const sz = second.z;
  const sy = second.y;
  const pullZ = sz + facing * 1.3;
  const keys: CameraKeyframe[] = [
    { at: 0, eye: [0, 0, facing], target: [0, 0, 0], fov: press.fov, roll: 0 },
    { at: 0.5, eye: [0, -h * 0.04, pullZ], target: [0, -h * 0.04, 0], fov: press.fov, roll: 0 },
    { at: 0.8, eye: [0, sy + h * 0.34, pullZ + facing * 0.04], target: [0, sy + h * 0.34, sz], fov: press.fov, roll: 0 },
    { at: 1, eye: [0, sy, sz + facing], target: [0, sy, sz], fov: press.fov, roll: 0 },
  ];
  const { moved, camera } = pose;
  const cam = sampleCameraPath(keys, camera);
  const flat = Math.max(smootherstep(1 - camera / 0.16), smootherstep((camera - 0.82) / 0.18));
  const look = 1 - flat;
  const amp = unit * 0.0025 * look * Math.min(1, speed / 4);
  const sx = Math.sin(now * 0.067) * amp;
  const syShake = Math.sin(now * 0.089 + 1.3) * amp;
  press.render({
    eye: [cam.eye[0] + sx, cam.eye[1] + syShake, cam.eye[2]],
    target: [cam.target[0] + sx * 0.4, cam.target[1] + syShake * 0.4, cam.target[2]],
    roll: cam.roll,
    fov: cam.fov,
    offset: copies * moved,
    speed,
    shutter: TURN_SHUTTER,
    ink: 1,
    flat,
    focus: cam.target,
    aperture: 36 * look,
    lamp: (sz + unit * 0.5) * smootherstep(camera / 0.7),
    time: now,
  });
}

function renderPressLine(press: PressEngine, copies: number, pose: PressrunPose, now: number, speed: number): void {
  const second = press.machine.second;
  if (!second) return;
  const { width: w, height: h, facing } = press;
  const { unit, radius } = press.machine;
  const aspect = Math.min(1, w / h);
  const lipY = -h * 0.7 - radius;
  const sz = second.z;
  const sy = second.y;
  const keys: CameraKeyframe[] = [
    { at: 0, eye: [0, 0, facing], target: [0, 0, 0], fov: press.fov, roll: 0 },
    { at: 0.3, eye: [w * (0.55 + 0.3 * aspect), lipY + h * 0.8, sz + h * 0.6], target: [0, lipY, sz * 0.35], fov: degToRad(44), roll: 0.045 },
    { at: 0.58, eye: [w * (0.75 + 0.25 * aspect), lipY + h * 0.3, sz + h * 1.0], target: [0, lipY - h * 0.3, sz * 0.85], fov: degToRad(42), roll: 0.02 },
    { at: 0.83, eye: [w * 0.22, sy + h * 0.3, sz + facing * 1.12], target: [0, sy + h * 0.04, sz], fov: degToRad(32), roll: 0 },
    { at: 1, eye: [0, sy, sz + facing], target: [0, sy, sz], fov: press.fov, roll: 0 },
  ];
  const { moved, camera } = pose;
  const cam = sampleCameraPath(keys, camera);
  const flat = Math.max(smootherstep(1 - camera / 0.16), smootherstep((camera - 0.78) / 0.22));
  const look = 1 - flat;
  const amp = unit * 0.0025 * look * Math.min(1, speed / 4);
  const sx = Math.sin(now * 0.067) * amp;
  const syShake = Math.sin(now * 0.089 + 1.3) * amp;
  press.render({
    eye: [cam.eye[0] + sx, cam.eye[1] + syShake, cam.eye[2]],
    target: [cam.target[0] + sx * 0.4, cam.target[1] + syShake * 0.4, cam.target[2]],
    roll: cam.roll,
    fov: cam.fov,
    offset: copies * moved,
    speed,
    shutter: TURN_SHUTTER,
    ink: 1,
    flat,
    focus: cam.target,
    aperture: 50 * look,
    lamp: (sz + unit * 0.5) * smootherstep(camera / 0.7),
    time: now,
  });
}

/**
 * Scroll-driven inter-page 3D press transitions (1:1 match with thefold.news):
 *  - data-pressrun="over": Craft -> Career (camera pulls back straight, descends over deck lip)
 *  - data-pressrun="line": Contact -> Colophon (camera rides sideways along the full press line)
 * Pre-plates 1 prior page per frame starting at 300% viewport margin, mounts the instant spacer.top < press.height
 * (zero blank gray gap before or after), and dispatches fold:firstscreen so incoming DOM never flashes unprinted.
 */
export function initPressrunTransition(scope: ParentNode = document): () => void {
  const spacer = scope.querySelector<HTMLElement>('[data-pressrun]');
  const view = spacer?.closest<HTMLElement>('[data-taxi-view]');
  if (!spacer || !view) return () => {};

  const MAX_SPEED = 9;
  const STALE_MS = 500;
  const root = document.documentElement;
  const slugWhere = document.querySelector<HTMLElement>('[data-slug-where]');
  const isDeckDrop = spacer.dataset.pressrun === 'over';
  const drawPose = isDeckDrop ? renderDeckDrop : renderPressLine;

  interface RunState {
    press: PressEngine;
    sheet: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    pages: HTMLElement[];
    count: number;
    first: number;
    last: number;
    scale: number;
    slot: number;
    copies: number;
    at: (prog: number) => PressrunPose;
    steps: Array<() => void>;
  }

  let alive = true;
  let state: RunState | null = null;
  let failed = false;
  let near = false;
  let mounted = false;
  let raf = 0;
  let lastT = 0;
  let lastMoved = 0;
  let smoothSpeed = 0;
  const stampedAt = { first: 0, last: 0 };
  let lastFrame: { pose: PressrunPose; now: number; speed: number } | null = null;

  const snapshotDrawer = () => {
    if (!state || !mounted || !lastFrame) return null;
    drawPose(state.press, state.copies, lastFrame.pose, lastFrame.now, lastFrame.speed);
    return state.press.canvas;
  };
  activePressrunDrawers.add(snapshotDrawer);

  const getAnchor = (el: HTMLElement) => el.querySelector<HTMLElement>(':scope > .press-margin') ?? el;
  const getPriorViews = (): HTMLElement[] => {
    const siblings = [...(view.parentElement?.children ?? [])].filter(
      (el): el is HTMLElement => el instanceof HTMLElement && el.hasAttribute('data-taxi-view'),
    );
    const idx = siblings.indexOf(view);
    return idx > 0 ? siblings.slice(0, idx) : [];
  };
  const isBusy = () =>
    root.hasAttribute('data-turning') ||
    root.hasAttribute('data-press') ||
    document.querySelector('.pressview, canvas.press:not(.pressrun__press)') !== null;

  const syncVisibility = () => {
    const shouldHide = failed || !isMotionOn();
    if (spacer.hidden === shouldHide) return;
    const pastTop = view.previousElementSibling !== null && getAnchor(view).getBoundingClientRect().top <= 1;
    const prevH = spacer.offsetHeight;
    spacer.hidden = shouldHide;
    const delta = spacer.offsetHeight - prevH;
    if (delta !== 0 && pastTop) {
      requestAnimationFrame(() => window.scrollTo({ top: window.scrollY + delta, behavior: 'instant' }));
    }
  };
  syncVisibility();

  const paintSlot = (st: RunState, destY: number, pageEl: HTMLElement, topOffset: number) => {
    root.dispatchEvent(new CustomEvent('fold:plating', { detail: pageEl }));
    const plated = plateElements([pageEl], st.press.width, st.press.height, st.press.gap, st.scale, topOffset).canvas;
    st.ctx.drawImage(plated, 0, destY);
    disposeCanvas(plated);
  };

  const refreshFirst = (st: RunState, now: number) => {
    const prev = st.pages[st.pages.length - 1];
    paintSlot(st, st.first, prev, spacer.getBoundingClientRect().top - st.press.height);
    stampedAt.first = now;
  };

  const refreshLast = (st: RunState, now: number) => {
    root.dispatchEvent(new CustomEvent('fold:firstscreen', { detail: view }));
    paintSlot(st, st.last, view, spacer.getBoundingClientRect().bottom);
    stampedAt.last = now;
  };

  const build = () => {
    const pages = getPriorViews();
    if (pages.length === 0) return;
    const eng = createPressEngine(false, getLargeViewportHeight(), 3);
    const second = eng?.machine.second;
    if (!eng || !second) {
      eng?.destroy();
      failed = true;
      syncVisibility();
      return;
    }
    eng.canvas.classList.add('pressrun__press');

    const count = pages.length + 2;
    const scale = eng.plateScale(count, 8192);
    const sheet = document.createElement('canvas');
    sheet.width = Math.round(eng.width * scale);
    const slot = Math.round((eng.height + eng.gap) * scale);
    sheet.height = slot * count;
    const ctx = sheet.getContext('2d')!;
    ctx.fillStyle = getCssVar('--paper') || '#eeeae3';
    ctx.fillRect(0, 0, sheet.width, sheet.height);

    const slotY = (k: number) => (((-k) % count) + count) % count * slot;
    const targetSlot = isDeckDrop ? 1 : count - 1;
    let copies = (((targetSlot - second.copies) % count) + count) % count;
    while (copies < 2) copies += count;

    const st: RunState = {
      press: eng,
      sheet,
      ctx,
      pages,
      count,
      first: slotY(0),
      last: slotY(targetSlot),
      scale,
      slot,
      copies,
      at: isDeckDrop
        ? (p) => curveDeck(p, (spacer.offsetHeight + eng.height) / (copies * (eng.height + eng.gap)))
        : curveLine,
      steps: [],
    };

    const finalize = () => {
      const now = performance.now();
      refreshFirst(st, now);
      refreshLast(st, now);
      eng.mount(sheet, count);
    };
    st.steps = [
      ...pages.map((pg, idx) => () => paintSlot(st, slotY(idx + (isDeckDrop ? 2 : 1)), pg, getAnchor(pg).getBoundingClientRect().top)),
      finalize,
    ];
    state = st;
  };

  const setMounted = (on: boolean) => {
    if (!state || on === mounted) return;
    mounted = on;
    if (on) {
      document.body.append(state.press.canvas);
      root.setAttribute('data-run', '');
    } else {
      state.press.canvas.remove();
      root.removeAttribute('data-run');
    }
  };

  const teardown = () => {
    setMounted(false);
    state?.press.destroy();
    disposeCanvas(state?.sheet);
    state = null;
    lastFrame = null;
  };

  const tick = (now: number) => {
    raf = 0;
    if (!alive || !near) return;
    raf = requestAnimationFrame(tick);

    const rect = spacer.getBoundingClientRect();
    const farPad = window.innerHeight * 3.2;
    if (rect.top > farPad || rect.bottom < -farPad) {
      near = false;
      cancelAnimationFrame(raf);
      raf = 0;
      teardown();
      return;
    }
    if (rect.height < 1 || isBusy()) {
      setMounted(false);
      return;
    }

    if (state && (state.pages.length !== getPriorViews().length || state.press.width !== window.innerWidth)) {
      teardown();
    }
    if (!state) {
      if (!failed && document.fonts.status === 'loaded') build();
      if (!state) return;
    }

    const st = state;
    const g = st.press.height;
    const prog = (g - rect.top) / (rect.height + g);
    const inView = g - rect.top > 0.5 && rect.bottom > 2;

    if (inView) {
      while (st.steps.length) st.steps.shift()!();
    } else {
      if (st.steps.length > 0) {
        st.steps.shift()?.();
      } else {
        // Pre-plating finished & spacer not in view — sleep rAF until next scroll (0% idle CPU)
        cancelAnimationFrame(raf);
        raf = 0;
      }
      setMounted(false);
      return;
    }

    if (!mounted) {
      if (now - Math.min(stampedAt.first, stampedAt.last) > STALE_MS) {
        refreshFirst(st, now);
        refreshLast(st, now);
        st.press.mount(st.sheet, st.count);
      }
      lastMoved = st.at(prog).moved;
      smoothSpeed = 0;
      lastT = now;
    }

    const dt = Math.min(0.1, Math.max(0.004, (now - lastT) / 1000));
    lastT = now;
    const pose = st.at(prog);
    const instSpeed = Math.min(MAX_SPEED, (Math.abs(pose.moved - lastMoved) * st.copies) / dt);
    lastMoved = pose.moved;
    smoothSpeed += (instSpeed - smoothSpeed) * (1 - 0.0005 ** dt);
    if (smoothSpeed < 0.01) smoothSpeed = 0;

    drawPose(st.press, st.copies, pose, now, smoothSpeed);
    lastFrame = { pose, now, speed: smoothSpeed };
    setMounted(true);

    if (slugWhere) {
      const msg =
        pose.moved > 0.02 && pose.moved < 0.98
          ? 'On the press'
          : prog < 0.5
            ? 'Leaving the page'
            : isDeckDrop
              ? 'The next page'
              : 'The last page';
      if (slugWhere.textContent !== msg) slugWhere.textContent = msg;
    }
  };

  const io = new IntersectionObserver(
    (entries) => {
      near = entries.some((e) => e.isIntersecting);
      if (near && !raf) raf = requestAnimationFrame(tick);
      if (!near) teardown();
    },
    { rootMargin: '300% 0px 300% 0px' },
  );
  io.observe(spacer);

  const onProof = () => {
    teardown();
    failed = false;
    syncVisibility();
  };
  const onResize = () => {
    if (state && (state.press.width !== window.innerWidth || state.press.height !== getLargeViewportHeight())) {
      teardown();
    }
  };
  const onScrollWake = () => {
    if (!alive) return;
    if (near) {
      if (!raf) raf = requestAnimationFrame(tick);
      return;
    }
    const r = spacer.getBoundingClientRect();
    const pad = window.innerHeight * 3;
    if (r.top < pad && r.bottom > -pad) {
      near = true;
      if (!raf) raf = requestAnimationFrame(tick);
    }
  };
  const reducedMq = window.matchMedia('(prefers-reduced-motion: reduce)');
  root.addEventListener('fold:proof', onProof);
  window.addEventListener('scroll', onScrollWake, { passive: true });
  window.addEventListener('resize', onResize);
  reducedMq.addEventListener('change', onProof);

  return () => {
    alive = false;
    activePressrunDrawers.delete(snapshotDrawer);
    cancelAnimationFrame(raf);
    io.disconnect();
    root.removeEventListener('fold:proof', onProof);
    window.removeEventListener('scroll', onScrollWake);
    window.removeEventListener('resize', onResize);
    reducedMq.removeEventListener('change', onProof);
    teardown();
  };
}
