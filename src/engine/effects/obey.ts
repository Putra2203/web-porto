/**
 * Page 3 (Craft) — Scroll-Triggered "Obey the Marks"
 * As each proofreader-marked word crosses 78% viewport height:
 *  - italic: blue pencil draws 1 underline -> word turns italic
 *  - caps:   3 parallel blue underlines -> word switches to CAPITALS
 *  - bold:   wavy blue line -> word turns bold
 *  - caret:  ^ drawn below -> missing letters drop from above (-1.7em rotate -9deg, 42ms stagger)
 *  - stet:   strikethrough drawn -> letters tumble & fall off the line -> dotted line + "stet" -> letters hop home!
 */
import { isMotionOn } from '../core/motion';

const SVG_NS = 'http://www.w3.org/2000/svg';
const TRIGGER_VH = 0.78;
const DRAW_MS = 340;
const WIPE_MS = 260;
const GAP_MS = 200;

const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function initObeyMarks(scope: ParentNode = document): () => void {
  const container = scope.querySelector<HTMLElement>('.page__body .legs');
  const words = container ? [...container.querySelectorAll<HTMLElement>('[data-obey]')] : [];
  if (!container || words.length === 0 || !isMotionOn()) return () => {};

  container.setAttribute('data-obey-live', '');

  // Keep trailing punctuation attached to animated words
  for (const w of words) {
    const next = w.nextSibling;
    const punct = next instanceof Text ? /^[.,;:!?]+/.exec(next.data)?.[0] : undefined;
    if (!punct || !(next instanceof Text)) continue;
    const wrap = document.createElement('span');
    wrap.className = 'obey__keep';
    w.before(wrap);
    next.data = next.data.slice(punct.length);
    wrap.append(w, punct);
  }

  let alive = true;
  let raf = 0;
  let timer = 0;
  let lastTrigger = 0;
  const remaining = new Set(words);
  const runningAnims = new Set<Animation>();

  const measureWidths = () => {
    container.removeAttribute('data-obey-live');
    for (const w of words) {
      w.style.removeProperty('width');
      w.style.removeProperty('--obey-track');
    }
    const finalWidths = words.map((w) => w.getBoundingClientRect().width);
    container.setAttribute('data-obey-live', '');
    words.forEach((w, i) => {
      const base = w.getBoundingClientRect().width;
      const len = Math.max(1, (w.textContent ?? '').length);
      w.style.setProperty('--obey-track', `${Math.max(0, ((finalWidths[i] - base) / len) * 0.5).toFixed(2)}px`);
      w.style.width = `${Math.ceil(finalWidths[i] * 100) / 100}px`;
    });
  };

  const trackAnim = (el: Element, keyframes: Keyframe[], opts: KeyframeAnimationOptions) => {
    const a = el.animate(keyframes, opts);
    runningAnims.add(a);
    return a.finished.catch(() => {}).then(() => void runningAnims.delete(a));
  };

  const makeSvg = (el: HTMLElement) => {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'obey__mark');
    svg.setAttribute('aria-hidden', 'true');
    el.append(svg);
    return svg;
  };

  const drawPath = async (svg: SVGSVGElement, d: string, dur = DRAW_MS, dotted = false) => {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
    if (dotted) {
      path.setAttribute('class', 'obey__dots');
      await trackAnim(
        path,
        [{ clipPath: 'inset(-4px 100% -4px 0)' }, { clipPath: 'inset(-4px 0 -4px 0)' }],
        { duration: dur, easing: 'linear' },
      );
      return;
    }
    const len = path.getTotalLength();
    path.style.strokeDasharray = `${len}`;
    await trackAnim(path, [{ strokeDashoffset: len }, { strokeDashoffset: 0 }], {
      duration: dur,
      easing: 'cubic-bezier(0.3, 0, 0.3, 1)',
      fill: 'both',
    });
  };

  const wipeAway = async (el: Element) => {
    await trackAnim(
      el,
      [{ clipPath: 'inset(-1em 0 -1em 0)' }, { clipPath: 'inset(-1em 0 -1em 100%)' }],
      { duration: WIPE_MS, easing: 'linear', fill: 'forwards' },
    );
    el.remove();
  };

  const splitLetters = (el: HTMLElement) => {
    const text = el.textContent ?? '';
    [...el.childNodes]
      .filter((n) => !(n instanceof SVGElement) && !(n instanceof HTMLElement && n.classList.contains('obey__note')))
      .forEach((n) => n.remove());
    const letters = [...text].map((ch) => {
      const sp = document.createElement('span');
      sp.className = 'obey__letter';
      sp.textContent = ch;
      return sp;
    });
    el.prepend(...letters);
    return {
      letters,
      join() {
        letters.forEach((sp) => sp.remove());
        el.prepend(text);
      },
    };
  };

  const playWord = async (el: HTMLElement) => {
    const kind = el.dataset.obey;
    const { width: w, height: h } = el.getBoundingClientRect();
    const baseY = h * 0.9;
    const midY = h * 0.56;
    const curve = (y: number) =>
      `M-1 ${y.toFixed(1)} C ${(w * 0.3).toFixed(1)} ${(y - 1.4).toFixed(1)}, ${(w * 0.66).toFixed(1)} ${(y + 1.4).toFixed(1)}, ${(w + 1).toFixed(1)} ${(y - 0.4).toFixed(1)}`;
    const svg = makeSvg(el);

    if (kind === 'italic') {
      await drawPath(svg, curve(baseY));
    } else if (kind === 'caps') {
      for (const dy of [0, 3.2, 6.4]) {
        await drawPath(svg, curve(baseY + dy - 1.5), DRAW_MS * 0.6);
      }
    } else if (kind === 'bold') {
      let d = `M-1 ${baseY.toFixed(1)}`;
      for (let x = 0, up = true; x < w + 4; x += 5, up = !up) {
        d += ` Q ${(x + 1.5).toFixed(1)} ${(baseY + (up ? -3 : 3)).toFixed(1)}, ${(x + 4).toFixed(1)} ${baseY.toFixed(1)}`;
      }
      await drawPath(svg, d, DRAW_MS * 1.3);
    } else if (kind === 'caret') {
      const cx = Math.min(w / 2, 10);
      await drawPath(
        svg,
        `M${(cx - 5).toFixed(1)} ${(baseY + 6).toFixed(1)} L ${cx.toFixed(1)} ${(baseY - 3).toFixed(1)} L ${(cx + 5).toFixed(1)} ${(baseY + 6).toFixed(1)}`,
        DRAW_MS * 0.7,
      );
      const { letters, join } = splitLetters(el);
      el.setAttribute('data-obeyed', '');
      await Promise.all(
        letters.map((sp, i) =>
          trackAnim(
            sp,
            [
              { transform: 'translateY(-1.7em) rotate(-9deg)', visibility: 'hidden' },
              { transform: 'translateY(-1.7em) rotate(-9deg)', visibility: 'visible', offset: 0.01 },
              { transform: 'translateY(0.08em) rotate(1deg)', offset: 0.8 },
              { transform: 'none' },
            ],
            { duration: 360, delay: i * 42, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)', fill: 'backwards' },
          ),
        ),
      );
      join();
    } else if (kind === 'stet') {
      await drawPath(svg, curve(midY));
      const { letters, join } = splitLetters(el);
      const scatter = letters.map((_, i) => ({
        far: 2.5 + ((i * 37) % 10) / 9,
        turn: (((i * 53) % 11) - 5) * 9,
        aside: (((i * 29) % 7) - 3) * 0.09,
      }));
      await Promise.all(
        letters.map((sp, i) =>
          trackAnim(
            sp,
            [
              { transform: 'none' },
              { transform: `translate(${scatter[i].aside}em, ${scatter[i].far}em) rotate(${scatter[i].turn}deg)` },
            ],
            { duration: 520, delay: i * 55, easing: 'cubic-bezier(0.55, 0, 1, 0.5)', fill: 'both' },
          ),
        ),
      );
      await pause(260);
      await drawPath(svg, `M0 ${(baseY + 1).toFixed(1)} H ${w.toFixed(1)}`, DRAW_MS * 0.8, true);
      const note = document.createElement('span');
      note.className = 'obey__note';
      note.setAttribute('aria-hidden', 'true');
      note.textContent = 'stet';
      el.append(note);
      await trackAnim(
        note,
        [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }],
        { duration: DRAW_MS, easing: 'linear', fill: 'both' },
      );
      await pause(200);
      runningAnims.forEach((a) => {
        const tgt = a.effect instanceof KeyframeEffect ? a.effect.target : null;
        if (tgt && letters.includes(tgt as HTMLSpanElement)) a.cancel();
      });
      await Promise.all(
        letters.map((sp, i) =>
          trackAnim(
            sp,
            [
              { transform: `translate(${scatter[i].aside}em, ${scatter[i].far}em) rotate(${scatter[i].turn}deg)` },
              { transform: 'translateY(-0.1em)', offset: 0.85 },
              { transform: 'none' },
            ],
            { duration: 430, delay: i * 45, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)', fill: 'backwards' },
          ),
        ),
      );
      join();
      void wipeAway(note);
    }

    el.setAttribute('data-obeyed', '');
    await pause(kind === 'italic' || kind === 'bold' || kind === 'caps' ? 320 : 120);
    if (svg.isConnected) await wipeAway(svg);
  };

  const check = () => {
    raf = 0;
    if (!alive || remaining.size === 0) return;
    const now = performance.now();
    for (const w of remaining) {
      const r = w.getBoundingClientRect();
      if (r.top > window.innerHeight * TRIGGER_VH) continue;
      if (r.bottom < 0) {
        remaining.delete(w);
        w.setAttribute('data-obeyed', '');
        continue;
      }
      if (now - lastTrigger < GAP_MS) {
        clearTimeout(timer);
        timer = window.setTimeout(schedule, GAP_MS - (now - lastTrigger) + 12);
        break;
      }
      lastTrigger = now;
      remaining.delete(w);
      void playWord(w);
    }
  };

  const schedule = () => {
    if (!raf && alive) raf = requestAnimationFrame(check);
  };

  measureWidths();
  let lastW = Math.round(container.getBoundingClientRect().width);
  const ro = new ResizeObserver(() => {
    const w = Math.round(container.getBoundingClientRect().width);
    if (w !== lastW) {
      lastW = w;
      measureWidths();
    }
  });
  ro.observe(container);
  document.fonts.ready.then(() => alive && measureWidths());

  const poll = window.setInterval(schedule, 320);
  window.addEventListener('scroll', schedule, { passive: true });
  schedule();

  return () => {
    alive = false;
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    clearInterval(poll);
    ro.disconnect();
    window.removeEventListener('scroll', schedule);
    runningAnims.forEach((a) => a.cancel());
    container.querySelectorAll('.obey__mark, .obey__note').forEach((el) => el.remove());
    container.removeAttribute('data-obey-live');
    words.forEach((w) => {
      w.style.removeProperty('width');
      w.removeAttribute('data-obeyed');
    });
  };
}
