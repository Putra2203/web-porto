/**
 * Page 2 (Works) — Top & Bottom 10-Strip 3D CSS Rollers + SVG #reel-smear Vertical Motion Blur
 * Plus Hybrid Project Full-Color Inspection Modal (opens crisp full-color preview when clicking any project).
 */
import { PROJECTS } from '../../data/projects';
import { clamp, isMotionOn, smoothstep } from '../core/motion';
import { drawProjectColorArt } from '../halftone/project-art';

const STRIPS = 10;
const CURL_DEG = 86;
const PERSPECTIVE_PX = 760;
const SVG_NS = 'http://www.w3.org/2000/svg';

export function initProjectModal(scope: ParentNode = document): () => void {
  const modal = document.getElementById('project-modal');
  if (!modal) return () => {};

  const titleEl = modal.querySelector<HTMLElement>('[data-pm-title]');
  const metaEl = modal.querySelector<HTMLElement>('[data-pm-meta]');
  const descEl = modal.querySelector<HTMLElement>('[data-pm-desc]');
  const stackEl = modal.querySelector<HTMLElement>('[data-pm-stack]');
  const outEl = modal.querySelector<HTMLElement>('[data-pm-outcomes]');
  const canvas = modal.querySelector<HTMLCanvasElement>('[data-pm-canvas]');
  const closeBtn = modal.querySelector<HTMLButtonElement>('[data-pm-close]');

  const openProject = (id: string) => {
    const p = PROJECTS.find((x) => x.id === id);
    if (!p) return;
    if (titleEl) titleEl.textContent = `${p.number} · ${p.title}`;
    if (metaEl) metaEl.textContent = `${p.org} · ${p.role} · ${p.period}`;
    if (descEl) descEl.textContent = p.description;
    if (stackEl) {
      stackEl.innerHTML = p.stack.map((t) => `<span class="project-tag">${t}</span>`).join('');
    }
    if (outEl) {
      outEl.innerHTML = p.outcomes.map((o) => `<li>${o}</li>`).join('');
    }
    modal.hidden = false;
    if (canvas) {
      const w = Math.max(640, canvas.clientWidth || 840);
      const h = Math.round((w * 9) / 16);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const ctx = canvas.getContext('2d')!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawProjectColorArt(ctx, w, h, p.artKind, p.image, () => {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawProjectColorArt(ctx, w, h, p.artKind, p.image);
      });
    }
    closeBtn?.focus();
  };

  const close = () => {
    modal.hidden = true;
  };

  const onScopeClick = (e: Event) => {
    const trigger = (e.target as Element | null)?.closest<HTMLElement>('[data-open-project]');
    if (!trigger) return;
    const id = trigger.dataset.openProject;
    if (id) openProject(id);
  };

  const onModalClick = (e: MouseEvent) => {
    if (e.target === modal || (e.target as Element).closest('[data-pm-close]')) close();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !modal.hidden) close();
  };

  scope.addEventListener('click', onScopeClick);
  modal.addEventListener('click', onModalClick);
  window.addEventListener('keydown', onKey);

  return () => {
    scope.removeEventListener('click', onScopeClick);
    modal.removeEventListener('click', onModalClick);
    window.removeEventListener('keydown', onKey);
  };
}

export function initWebReels(scope: ParentNode = document): () => void {
  const sheet = scope.querySelector<HTMLElement>('.sheet[data-reels]');
  const view = sheet?.closest<HTMLElement>('[data-taxi-view]');
  if (!sheet || !view || !isMotionOn()) return () => {};
  if (window.matchMedia('(pointer: coarse)').matches) return () => {};

  const root = document.documentElement;
  const slug = document.querySelector<HTMLElement>('.slug');

  // Inject dynamic SVG directional motion blur filter (#reel-smear)
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'reel-smear');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML =
    '<filter id="reel-smear" x="0" y="-30%" width="100%" height="160%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="0 0.001"/></filter>';
  document.body.append(svg);
  const blurEl = svg.querySelector('feGaussianBlur')!;

  interface StripItem {
    facet: HTMLDivElement;
    pane: HTMLDivElement;
    shade: HTMLDivElement;
    clone: HTMLElement;
    index: number;
  }

  interface Reel {
    side: 'top' | 'bottom';
    frame: HTMLDivElement;
    strips: StripItem[];
    curled: number;
  }

  const reels: Reel[] = (['top', 'bottom'] as const).map((side) => {
    const frame = document.createElement('div');
    frame.className = `reel reel--${side}`;
    frame.setAttribute('aria-hidden', 'true');
    frame.inert = true;
    document.body.append(frame);
    return { side, frame, strips: [], curled: 0 };
  });

  let stripH = 12;
  let lipH = 68;
  let alive = true;
  let nearView = false;
  let raf = 0;
  let rebuildTimer = 0;
  let lastY = window.scrollY;
  let vel = 0;
  let blurAmt = 0;
  let coolFrames = 0;

  const cloneClean = () => {
    const copy = view.cloneNode(true) as HTMLElement;
    copy.removeAttribute('data-taxi-view');
    copy.style.position = 'absolute';
    copy.style.top = '0';
    copy.style.left = '0';
    copy.style.width = `${view.offsetWidth}px`;
    copy.style.pointerEvents = 'none';
    copy.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
    copy.querySelectorAll('script, [hidden]').forEach((el) => el.remove());
    copy.querySelectorAll('canvas').forEach((el) => {
      el.removeAttribute('data-halftone');
      el.removeAttribute('data-hybrid');
      el.removeAttribute('data-loop');
    });

    // Copy rendered halftone pixels into cloned canvases so rollers display actual artwork!
    const origCanvases = view.querySelectorAll<HTMLCanvasElement>('canvas');
    const copyCanvases = copy.querySelectorAll<HTMLCanvasElement>('canvas');
    origCanvases.forEach((orig, i) => {
      const dst = copyCanvases[i];
      if (!dst || orig.width === 0 || orig.height === 0) return;
      dst.width = orig.width;
      dst.height = orig.height;
      dst.getContext('2d')?.drawImage(orig, 0, 0);
    });
    return copy;
  };

  const applyCurl = (reel: Reel, amt: number) => {
    reel.curled = amt;
    const stepRad = ((CURL_DEG / STRIPS) * Math.PI) / 180 * amt;
    const dir = reel.side === 'top' ? 1 : -1;
    let yAcc = 0;
    let zAcc = 0;
    for (const s of reel.strips) {
      const a = (s.index + 0.5) * stepRad;
      s.facet.style.transform = `perspective(${PERSPECTIVE_PX}px) translate3d(0, ${(-dir * yAcc).toFixed(2)}px, ${(-zAcc).toFixed(2)}px) rotateX(${(dir * a).toFixed(5)}rad)`;
      s.shade.style.opacity = amt.toFixed(3);
      yAcc += stripH * Math.cos(a);
      zAcc += stripH * Math.sin(a);
    }
    reel.frame.toggleAttribute('data-on', amt > 0.01);
  };

  const clearStrips = () => {
    for (const reel of reels) {
      reel.frame.replaceChildren();
      reel.frame.removeAttribute('data-on');
      reel.strips = [];
      reel.curled = 0;
    }
  };

  const buildStrips = () => {
    if (!alive || !nearView) return;
    root.dispatchEvent(new CustomEvent('fold:plating', { detail: view }));
    stripH = Math.max(8, Math.round(window.innerHeight * 0.013));
    lipH = Math.round(stripH * 5.8);
    const maxShade = { top: 0.78, bottom: 0.85 };

    for (const reel of reels) {
      reel.frame.replaceChildren();
      reel.strips = [];
      reel.frame.style.height = `${lipH}px`;
      const isTop = reel.side === 'top';
      for (let i = 0; i < STRIPS; i += 1) {
        const facet = document.createElement('div');
        facet.className = 'reel__strip';
        facet.style.height = `${stripH + 1}px`;
        const pane = document.createElement('div');
        pane.className = 'reel__pane';
        const clone = cloneClean();
        const shade = document.createElement('div');
        shade.className = 'reel__shade';
        const a0 = ((i / STRIPS) ** 1.35) * maxShade[reel.side];
        const a1 = (((i + 1) / STRIPS) ** 1.35) * maxShade[reel.side];
        shade.style.background = isTop
          ? `linear-gradient(to top, rgba(24,20,16,${a0.toFixed(3)}), rgba(24,20,16,${a1.toFixed(3)}))`
          : `linear-gradient(to bottom, rgba(24,20,16,${a0.toFixed(3)}), rgba(24,20,16,${a1.toFixed(3)}))`;
        pane.append(clone, shade);
        facet.append(pane);
        reel.frame.append(facet);
        reel.strips.push({ facet, pane, shade, clone, index: i });
      }
      applyCurl(reel, reel.curled);
    }
    syncPositions();
  };

  const syncPositions = () => {
    if (!alive || !nearView) return;
    if (reels[0].strips.length === 0) return;
    const busy =
      root.hasAttribute('data-press') ||
      root.hasAttribute('data-pressview') ||
      root.hasAttribute('data-run') ||
      root.hasAttribute('data-turning');

    const rect = view.getBoundingClientRect();
    const vh = window.innerHeight - (slug?.offsetHeight ?? 0);

    for (const reel of reels) {
      if (busy || rect.bottom < 0 || rect.top > vh) {
        if (reel.curled !== 0) applyCurl(reel, 0);
        continue;
      }
      const isTop = reel.side === 'top';
      const pastEdge = isTop ? -rect.top : rect.bottom - vh;
      const room = isTop ? rect.bottom - lipH : vh - lipH - rect.top;
      const minIn = STRIPS * stripH - lipH + 20;
      const raw = Math.min(clamp((pastEdge - minIn) / 220), clamp((room - 24) / 220));
      const curled = smoothstep(raw);

      if (curled !== reel.curled) applyCurl(reel, curled);
      if (curled <= 0.01) continue;

      const edgeY = isTop ? lipH : vh - lipH;
      for (const s of reel.strips) {
        const sampleY = isTop ? edgeY - (s.index + 1) * stripH : edgeY + s.index * stripH;
        const offset = rect.top - sampleY;
        s.clone.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
      }
    }
  };

  const tick = () => {
    raf = 0;
    const y = window.scrollY;
    vel += (y - lastY - vel) * 0.5;
    lastY = y;
    syncPositions();

    const nextBlur = Math.abs(vel) > 12 ? Math.min(6, (Math.abs(vel) - 12) * 0.22) : 0;
    if (Math.abs(nextBlur - blurAmt) > 0.2 || (nextBlur === 0 && blurAmt !== 0)) {
      blurAmt = nextBlur;
      blurEl.setAttribute('stdDeviation', `0 ${Math.max(0.001, blurAmt).toFixed(2)}`);
      reels.forEach((r) => r.frame.toggleAttribute('data-fast', blurAmt > 0));
    }

    if (Math.abs(vel) > 0.3) coolFrames = 40;
    else coolFrames -= 1;
    if (coolFrames > 0) raf = requestAnimationFrame(tick);
  };

  const schedule = () => {
    syncPositions();
    coolFrames = 40;
    if (!raf && alive) raf = requestAnimationFrame(tick);
  };

  const queueRebuild = (ms = 240) => {
    clearTimeout(rebuildTimer);
    rebuildTimer = window.setTimeout(buildStrips, ms);
  };

  const onSlip = (e: Event) => {
    const val = (e as CustomEvent<number | null>).detail;
    for (const r of reels) {
      r.frame.toggleAttribute('data-slipping', val !== null);
      if (val === null) r.frame.style.removeProperty('--slip');
      else r.frame.style.setProperty('--slip', val.toFixed(2));
    }
  };

  const onShift = (e: Event) => {
    lastY += (e as CustomEvent<number>).detail || 0;
    syncPositions();
  };

  const onProof = () => queueRebuild(340);

  let lastW = window.innerWidth;
  const onResize = () => {
    syncPositions();
    if (window.innerWidth !== lastW) {
      lastW = window.innerWidth;
      queueRebuild(220);
    }
  };

  const io = new IntersectionObserver(
    (entries) => {
      const nextNear = entries.some((e) => e.isIntersecting);
      if (nextNear === nearView) return;
      nearView = nextNear;
      if (nearView) {
        queueRebuild(60);
      } else {
        clearTimeout(rebuildTimer);
        clearStrips();
      }
    },
    { rootMargin: '85% 0px 85% 0px' },
  );
  io.observe(view);

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', onResize);
  root.addEventListener('fold:slip', onSlip);
  root.addEventListener('fold:shift', onShift);
  root.addEventListener('fold:proof', onProof);
  document.fonts.ready.then(() => {
    if (nearView) queueRebuild(200);
  });

  return () => {
    alive = false;
    io.disconnect();
    clearTimeout(rebuildTimer);
    cancelAnimationFrame(raf);
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', onResize);
    root.removeEventListener('fold:slip', onSlip);
    root.removeEventListener('fold:shift', onShift);
    root.removeEventListener('fold:proof', onProof);
    reels.forEach((r) => r.frame.remove());
    svg.remove();
  };
}
