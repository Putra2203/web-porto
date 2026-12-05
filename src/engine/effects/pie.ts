/**
 * Last Page (Colophon) — "Pied Type" Gravity Letters + Sandpile Automaton
 * The centered colophon paragraph is tapered to a point via CSS shape-outside triangles.
 * Scrolling releases up to 14 characters per frame:
 *   sliding (220ms quadratic to funnel tip)
 *   -> falling (gravity 2300 px/s², random horizontal drift & spin)
 *   -> lying (9px columns, 8px avalanche threshold sandpile automaton forming a natural heap!)
 * Scrolling back up flies every character home smoothly (380ms cubic ease-out).
 */
import { isMotionOn } from '../core/motion';

const COL_W = 9;
const AVALANCHE = 8;
const GRAVITY = 2300;
const SLIDE_MS = 220;
const HOME_MS = 380;

export function initColophonPie(scope: ParentNode = document): () => void {
  const host = scope.querySelector<HTMLElement>('[data-pie]');
  const stage = host?.querySelector<HTMLElement>('[data-pie-stage]');
  const textEl = host?.querySelector<HTMLElement>('[data-pie-text]');
  if (!host || !stage || !textEl) return () => {};

  const rawText = (textEl.textContent ?? '').trim();
  const sides = [...textEl.querySelectorAll<HTMLElement>('.pie__side')];
  const slug = document.querySelector<HTMLElement>('.slug');

  interface Letter {
    el: HTMLSpanElement;
    homeX: number;
    homeY: number;
    size: number;
    state: 'set' | 'sliding' | 'falling' | 'lying' | 'homing';
    x: number;
    y: number;
    turn: number;
    vx: number;
    vy: number;
    spin: number;
    since: number;
    fromX: number;
    fromY: number;
    fromTurn: number;
    slice: number;
    rise: number;
  }

  let alive = true;
  let letters: Letter[] = [];
  let heap: number[] = [];
  let released = 0;
  let floorY = 0;
  let tip = { x: 0, y: 0 };
  let raf = 0;
  let lastT = 0;
  let rebuildTimer = 0;

  let seed = 20261205;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };

  const fitTriangleDepth = () => {
    if (sides.length < 2) return;
    const fits = (d: number) => {
      textEl.style.setProperty('--pie-deep', `${d}px`);
      const last = textEl.lastElementChild?.getBoundingClientRect() ?? textEl.getBoundingClientRect();
      return last.bottom <= sides[0].getBoundingClientRect().bottom + 1;
    };
    let lo = 60;
    let hi = 1200;
    if (fits(hi)) {
      for (let i = 0; i < 12; i += 1) {
        const mid = (lo + hi) / 2;
        if (fits(mid)) hi = mid;
        else lo = mid;
      }
      fits(Math.ceil(hi));
    }
  };

  const applyTransform = (l: Letter) => {
    l.el.style.transform =
      l.state === 'set'
        ? ''
        : `translate3d(${(l.x - l.homeX).toFixed(1)}px, ${(l.y - l.homeY).toFixed(1)}px, 0) rotate(${l.turn.toFixed(3)}rad)`;
  };

  const settleIntoSandpile = (l: Letter) => {
    let col = Math.min(heap.length - 2, Math.max(1, Math.floor(l.x / COL_W)));
    for (let step = 0; step < 30; step += 1) {
      const left = heap[col - 1];
      const right = heap[col + 1];
      const low = Math.min(left, right);
      if (heap[col] - low <= AVALANCHE) break;
      const dir = left === right ? (rand() < 0.5 ? -1 : 1) : left < right ? -1 : 1;
      if (col + dir < 1 || col + dir > heap.length - 2) break;
      col += dir;
    }
    l.slice = col;
    l.rise = l.size * 0.36;
    l.x = (col + 0.2 + rand() * 0.6) * COL_W;
    l.y = floorY - heap[col] - l.size * 0.28;
    heap[col] += l.rise;
    l.turn = (rand() - 0.5) * Math.PI * 1.6;
    l.state = 'lying';
  };

  const wantedCount = () => {
    const past = -host.getBoundingClientRect().top;
    const span = host.offsetHeight - stage.offsetHeight;
    if (span <= 0) return 0;
    const p = Math.min(1, Math.max(0, (past - span * 0.08) / (span * 0.8)));
    return Math.round(p * letters.length);
  };

  const tick = (now: number) => {
    raf = 0;
    if (!alive || letters.length === 0) return;
    const dt = Math.min(0.04, lastT ? (now - lastT) / 1000 : 1 / 60);
    lastT = now;

    const goal = wantedCount();
    let budget = 14;
    while (released < goal && budget > 0) {
      const l = letters[letters.length - 1 - released];
      l.state = 'sliding';
      l.since = now + (14 - budget) * 9;
      l.fromX = l.homeX;
      l.fromY = l.homeY;
      released += 1;
      budget -= 1;
    }
    while (released > goal && budget > 0) {
      released -= 1;
      const l = letters[letters.length - 1 - released];
      if (l.state === 'lying') {
        heap[l.slice] = Math.max(0, heap[l.slice] - l.rise);
      }
      l.state = 'homing';
      l.since = now;
      l.fromX = l.x;
      l.fromY = l.y;
      l.fromTurn = l.turn;
      budget -= 1;
    }

    let moving = released !== goal;
    for (const l of letters) {
      if (l.state === 'set' || l.state === 'lying') continue;
      moving = true;
      if (l.state === 'sliding') {
        const p = (now - l.since) / SLIDE_MS;
        if (p < 0) continue;
        const e = Math.min(1, p) ** 2;
        l.x = l.fromX + (tip.x - l.fromX) * e;
        l.y = l.fromY + (tip.y - l.fromY) * e;
        l.turn = e * 0.5 * (l.homeX < tip.x ? 1 : -1);
        if (p >= 1) {
          l.state = 'falling';
          l.vx = (rand() - 0.5) * 150;
          l.vy = 90 + rand() * 80;
          l.spin = (rand() - 0.5) * 14;
        }
      } else if (l.state === 'falling') {
        l.vy += GRAVITY * dt;
        l.x += l.vx * dt;
        l.y += l.vy * dt;
        l.turn += l.spin * dt;
        const col = Math.min(heap.length - 2, Math.max(1, Math.floor(l.x / COL_W)));
        if (l.y >= floorY - heap[col] - l.size * 0.28) {
          settleIntoSandpile(l);
        }
      } else if (l.state === 'homing') {
        const p = Math.min(1, (now - l.since) / HOME_MS);
        const e = 1 - (1 - p) ** 3;
        l.x = l.fromX + (l.homeX - l.fromX) * e;
        l.y = l.fromY + (l.homeY - l.fromY) * e;
        l.turn = l.fromTurn * (1 - e);
        if (p >= 1) l.state = 'set';
      }
      applyTransform(l);
    }

    if (moving) raf = requestAnimationFrame(tick);
    else lastT = 0;
  };

  const schedule = () => {
    if (!raf && alive && letters.length > 0) raf = requestAnimationFrame(tick);
  };

  const layout = () => {
    if (!alive) return;
    textEl.replaceChildren(...sides);
    letters = [];
    released = 0;

    rawText.split(/\s+/).forEach((word, i) => {
      if (i > 0) textEl.append(' ');
      const ws = document.createElement('span');
      ws.className = 'pie__word';
      ws.setAttribute('aria-hidden', 'true');
      for (const ch of word) {
        const ls = document.createElement('span');
        ls.className = 'pie__letter';
        ls.textContent = ch;
        ws.append(ls);
      }
      textEl.append(ws);
    });
    textEl.setAttribute('aria-label', rawText);
    textEl.style.removeProperty('--pie-size');

    if (sides.length === 2) {
      fitTriangleDepth();
      let scale = 1;
      for (let i = 0; i < 8 && textEl.getBoundingClientRect().height > stage.offsetHeight * 0.56; i += 1) {
        scale *= 0.93;
        textEl.style.setProperty('--pie-size', scale.toFixed(3));
        fitTriangleDepth();
      }
    }

    if (!isMotionOn()) return;
    const sr = stage.getBoundingClientRect();
    const fontSize = parseFloat(getComputedStyle(textEl).fontSize) || 20;
    letters = [...textEl.querySelectorAll<HTMLSpanElement>('.pie__letter')].map((el) => {
      const r = el.getBoundingClientRect();
      const hx = r.left + r.width / 2 - sr.left;
      const hy = r.top + r.height / 2 - sr.top;
      return {
        el,
        homeX: hx,
        homeY: hy,
        size: fontSize,
        state: 'set',
        x: hx,
        y: hy,
        turn: 0,
        vx: 0,
        vy: 0,
        spin: 0,
        since: 0,
        fromX: hx,
        fromY: hy,
        fromTurn: 0,
        slice: 0,
        rise: 0,
      };
    });
    heap = Array(Math.ceil(sr.width / COL_W) + 2).fill(0);
    floorY = stage.offsetHeight - (slug?.offsetHeight ?? 0) * 0.25 - 6;
    const tr = textEl.getBoundingClientRect();
    const bot = sides[0]?.getBoundingClientRect().bottom ?? tr.bottom;
    tip = { x: tr.left + tr.width / 2 - sr.left, y: Math.min(bot, tr.bottom) + fontSize * 0.45 - sr.top };
    schedule();
  };

  const queueLayout = (ms = 180) => {
    clearTimeout(rebuildTimer);
    rebuildTimer = window.setTimeout(layout, ms);
  };

  let lastW = 0;
  const ro = new ResizeObserver(() => {
    const w = Math.round(stage.getBoundingClientRect().width);
    if (w !== lastW) {
      const first = lastW === 0;
      lastW = w;
      if (!first) queueLayout();
    }
  });
  ro.observe(stage);

  const onProof = () => queueLayout(280);
  document.documentElement.addEventListener('fold:proof', onProof);
  window.addEventListener('scroll', schedule, { passive: true });
  layout();
  document.fonts.ready.then(() => queueLayout(80));

  return () => {
    alive = false;
    clearTimeout(rebuildTimer);
    cancelAnimationFrame(raf);
    ro.disconnect();
    document.documentElement.removeEventListener('fold:proof', onProof);
    window.removeEventListener('scroll', schedule);
  };
}
