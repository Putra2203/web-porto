/**
 * Interactive PRESS VIEW Mode (3D WebGL2 Press Room Overview)
 * Pulls the camera back to show the entire newspaper rolling over polished steel cylinders.
 * Drag to spin the press with inertia; use prev/next or tap the button to read the front page.
 */
import { ROLL_PAGES } from '../../data/pages';
import { clamp, degToRad, disposeCanvas, getCssVar, isMotionOn, smoothstep } from '../core/motion';
import { plateElements } from '../core/plating';
import { createPressEngine, type PressEngine } from './press';

export function initPressView(onNavigate: (path: string) => void): () => void {
  const root = document.documentElement;
  let state: 'closed' | 'opening' | 'open' | 'closing' = 'closed';
  let press: PressEngine | null = null;
  let overlay: HTMLDivElement | null = null;
  let raf = 0;

  const pageCount = ROLL_PAGES.length;
  let offset = 0;
  let vel = 0;
  let openT = 0;
  let lastNow = 0;

  let dragging = false;
  let dragY = 0;
  let dragMoved = false;

  const normIdx = (o: number) => ((Math.round(o) % pageCount) + pageCount) % pageCount;

  const updateReadLabel = () => {
    if (!overlay) return;
    const meta = ROLL_PAGES[normIdx(offset)];
    const btn = overlay.querySelector<HTMLButtonElement>('.pressview__read');
    if (btn) btn.textContent = `Read ${meta.pageLabel}`;
  };

  const close = async (jumpPath?: string) => {
    if (state === 'closed' || state === 'closing') return;
    state = 'closing';
    overlay?.setAttribute('data-leaving', '');
    if (press) {
      const fade = press.canvas.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 180,
        easing: 'linear',
        fill: 'forwards',
      });
      await fade.finished.catch(() => {});
    }
    cancelAnimationFrame(raf);
    overlay?.remove();
    overlay = null;
    press?.destroy();
    press = null;
    root.removeAttribute('data-pressview');
    state = 'closed';
    if (jumpPath) onNavigate(jumpPath);
  };

  const buildMasterPlate = (eng: PressEngine): HTMLCanvasElement => {
    const scale = eng.plateScale(pageCount, 4096);
    const rowW = Math.round(eng.width * scale);
    const rowH = Math.round((eng.height + eng.gap) * scale);
    const master = document.createElement('canvas');
    master.width = Math.max(1, rowW);
    master.height = Math.max(1, rowH * pageCount);
    const ctx = master.getContext('2d')!;
    const paper = getCssVar('--paper') || '#eeeae3';
    const ink = getCssVar('--ink') || '#2d2926';
    const cyan = getCssVar('--cyan') || '#2295b7';
    const magenta = getCssVar('--magenta') || '#c45f86';
    const yellow = getCssVar('--yellow') || '#d4c14f';

    const loadedViews = new Map<string, HTMLElement>();
    document.querySelectorAll<HTMLElement>('[data-taxi-view]').forEach((v) => {
      const p = v.dataset.path;
      if (p) loadedViews.set(p, v);
    });

    const patchCols = [ink, cyan, magenta, yellow, cyan, cyan, magenta];

    ROLL_PAGES.forEach((meta, i) => {
      const y0 = i * rowH;
      const view = loadedViews.get(meta.path);
      if (view) {
        const anchor = view.querySelector<HTMLElement>(':scope > .press-margin') ?? view;
        const p = plateElements([view], eng.width, eng.height, eng.gap, scale, anchor.getBoundingClientRect().top);
        ctx.drawImage(p.canvas, 0, y0, rowW, rowH);
        disposeCanvas(p.canvas);
      } else {
        // Clean broadsheet fallback tile until page is prefetched on the roll
        ctx.fillStyle = paper;
        ctx.fillRect(0, y0, rowW, rowH);
        ctx.fillStyle = patchCols[i % patchCols.length];
        ctx.fillRect(rowW * 0.06, y0 + rowH * 0.08, rowW * 0.24, rowH * 0.035);
        ctx.fillStyle = ink;
        ctx.font = `700 ${Math.round(rowW * 0.04)}px "Playfair Display", Georgia, serif`;
        ctx.fillText('Erdin Putra', rowW * 0.06, y0 + rowH * 0.19);
        ctx.font = `400 ${Math.round(rowW * 0.075)}px "Instrument Serif", Georgia, serif`;
        ctx.fillText(meta.headline, rowW * 0.06, y0 + rowH * 0.42, rowW * 0.88);
        ctx.font = `700 ${Math.round(rowW * 0.025)}px "Barlow Condensed", sans-serif`;
        ctx.fillText(meta.plateNote, rowW * 0.06, y0 + rowH * 0.56);
        ctx.strokeStyle = ink;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(0, y0 + rowH - 2);
        ctx.lineTo(rowW, y0 + rowH - 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    });

    return master;
  };

  const open = () => {
    if (state !== 'closed' || !isMotionOn()) return;
    const eng = createPressEngine(false);
    if (!eng) return;

    state = 'opening';
    press = eng;
    const curPath = location.pathname.endsWith('/') ? location.pathname : `${location.pathname}/`;
    const curIdx = Math.max(0, ROLL_PAGES.findIndex((p) => p.path === curPath));
    offset = curIdx;
    vel = 0;
    openT = 0;
    lastNow = 0;

    root.dispatchEvent(new CustomEvent('fold:plating'));
    const master = buildMasterPlate(eng);
    eng.mount(master, pageCount);
    disposeCanvas(master);

    document.body.append(eng.canvas);
    eng.canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'linear' });
    root.setAttribute('data-pressview', '');

    const ui = document.createElement('div');
    ui.className = 'pressview';
    ui.setAttribute('role', 'dialog');
    ui.setAttribute('aria-modal', 'true');
    ui.setAttribute('aria-label', 'Press view of the entire portfolio');
    ui.innerHTML = `
      <div class="pressview__head">
        <b>Press View</b>
        <span>Drag up or down to run the press. Tap below to read the page in front.</span>
      </div>
      <button type="button" class="pressview__close">Close ×</button>
      <div class="pressview__foot">
        <button type="button" class="pressview__nav" data-pv="prev" aria-label="Previous page"><span class="manicule">☜</span></button>
        <button type="button" class="pressview__read" data-pv="read">Read page</button>
        <button type="button" class="pressview__nav" data-pv="next" aria-label="Next page"><span class="manicule">☞</span></button>
      </div>
    `;
    document.body.append(ui);
    overlay = ui;
    updateReadLabel();

    ui.querySelector('.pressview__close')?.addEventListener('click', () => void close());
    ui.querySelector('[data-pv="prev"]')?.addEventListener('click', () => {
      vel -= 0.085;
      offset = Math.round(offset) - 1;
      updateReadLabel();
    });
    ui.querySelector('[data-pv="next"]')?.addEventListener('click', () => {
      vel += 0.085;
      offset = Math.round(offset) + 1;
      updateReadLabel();
    });
    ui.querySelector('[data-pv="read"]')?.addEventListener('click', () => {
      const target = ROLL_PAGES[normIdx(offset)].path;
      void close(target);
    });

    ui.addEventListener('pointerdown', (e) => {
      if ((e.target as Element).closest('button')) return;
      dragging = true;
      dragMoved = false;
      dragY = e.clientY;
      vel = 0;
      ui.setPointerCapture(e.pointerId);
    });
    ui.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dy = e.clientY - dragY;
      if (Math.abs(dy) > 3) dragMoved = true;
      dragY = e.clientY;
      const step = -dy / Math.max(240, window.innerHeight * 0.55);
      offset += step;
      vel = step * 34;
      updateReadLabel();
    });
    const endDrag = () => {
      dragging = false;
    };
    ui.addEventListener('pointerup', endDrag);
    ui.addEventListener('pointercancel', endDrag);
    ui.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const step = e.deltaY / 520;
        offset += step;
        vel = clamp(vel + step * 10, -14, 14);
        updateReadLabel();
      },
      { passive: false },
    );

    void dragMoved;
    state = 'open';

    const tick = (now: number) => {
      if (!press || state === 'closed') return;
      const dt = Math.min(0.05, lastNow ? (now - lastNow) / 1000 : 1 / 60);
      lastNow = now;
      openT = Math.min(1, openT + dt * 2.1);

      if (!dragging) {
        offset += vel * dt;
        vel *= Math.pow(0.06, dt);
        if (Math.abs(vel) < 0.04) {
          vel = 0;
          const snap = Math.round(offset);
          offset += (snap - offset) * Math.min(1, dt * 8);
        }
        updateReadLabel();
      }

      const { width: w, height: h, facing } = press;
      const { unit, deck, far } = press.machine;
      const aspect = Math.min(1, w / h);
      const t = smoothstep(openT);
      const sway = Math.sin(now * 0.00045) * w * 0.015 * t;
      const eye: [number, number, number] = [
        (w * (0.28 + 0.14 * aspect) + sway) * t,
        (deck * 0.16 + h * 0.08) * t,
        facing + (unit * 0.72 + facing * 0.25) * t,
      ];
      const target: [number, number, number] = [0, deck * 0.1 * t, -far * 0.08 * t];

      press.render({
        eye,
        target,
        roll: 0.03 * t,
        fov: press.fov + degToRad(11) * t,
        offset: -offset,
        speed: Math.abs(vel) * 1.4,
        shutter: 0.025,
        ink: 1,
        flat: 1 - 0.94 * t,
        focus: [0, 0, 0],
        aperture: 28 * t,
        time: now,
      });

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  };

  const onClick = (e: MouseEvent) => {
    const btn = (e.target as Element | null)?.closest('[data-press-view]');
    if (!btn) return;
    e.preventDefault();
    if (state === 'closed') open();
    else void close();
  };

  const onKey = (e: KeyboardEvent) => {
    if (state !== 'open') return;
    if (e.key === 'Escape') {
      e.preventDefault();
      void close();
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      offset = Math.round(offset) + 1;
      updateReadLabel();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      offset = Math.round(offset) - 1;
      updateReadLabel();
    } else if (e.key === 'Enter') {
      void close(ROLL_PAGES[normIdx(offset)].path);
    }
  };

  document.addEventListener('click', onClick);
  window.addEventListener('keydown', onKey);

  return () => {
    document.removeEventListener('click', onClick);
    window.removeEventListener('keydown', onKey);
    void close();
  };
}
