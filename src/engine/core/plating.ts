/**
 * DOM-to-Canvas Plating Engine
 * Reads the live laid-out DOM (backgrounds, borders, rules, text runs, canvases, patches)
 * and stamps it cleanly onto a 2D texture plate for all WebGL2 scenes.
 */
import { getCssVar } from './motion';

export interface PlateResult {
  canvas: HTMLCanvasElement;
  scale: number;
}

function isVisibleColor(color: string): boolean {
  return (
    Boolean(color) &&
    color !== 'transparent' &&
    color !== 'rgba(0, 0, 0, 0)' &&
    !/,\s*0\)$/.test(color)
  );
}

export function plateElements(
  roots: Element[],
  width: number,
  height: number,
  gap = 0,
  scale = 1,
  topOffset = 0,
): PlateResult {
  const docEl = document.documentElement;
  const wasPlating = docEl.hasAttribute('data-plating');
  if (!wasPlating) docEl.setAttribute('data-plating', '');

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round((height + gap) * scale));
  const ctx = canvas.getContext('2d');
  const paper = getCssVar('--paper') || '#eeeae3';
  const ink = getCssVar('--ink') || '#2d2926';

  if (!ctx) {
    if (!wasPlating) docEl.removeAttribute('data-plating');
    return { canvas, scale };
  }

  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, width, height + gap);

  const clipBottom = height;

  const isSkippedEl = (el: Element) =>
    el.hasAttribute('hidden') ||
    el.classList.contains('visually-hidden') ||
    el.classList.contains('slug') ||
    el.classList.contains('proofer') ||
    el.classList.contains('pressview') ||
    el.classList.contains('stone') ||
    el.classList.contains('masthead__half--low');

  const paintNode = (root: Element) => {
    const walker = document.createTreeWalker(
      root,
      NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
      {
        acceptNode(node) {
          if (node.nodeType === Node.ELEMENT_NODE) {
            const el = node as Element;
            if (isSkippedEl(el)) return NodeFilter.FILTER_REJECT;
            const rect = el.getBoundingClientRect();
            const y = rect.top - topOffset;
            if (rect.height > 0 && (y + rect.height < -32 || y > clipBottom + 32)) {
              return NodeFilter.FILTER_REJECT;
            }
          }
          return NodeFilter.FILTER_ACCEPT;
        },
      },
    );

    const processEl = (el: Element) => {
      if (isSkippedEl(el)) {
        return false;
      }
      const rect = el.getBoundingClientRect();
      const y = rect.top - topOffset;
      if (rect.width <= 0 || rect.height <= 0) return true;
      if (y + rect.height < -24 || y > clipBottom + 24) return true;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
        return false;
      }

      // 1. Background fill
      if (el.classList.contains('patch')) {
        const p1 = style.getPropertyValue('--p1').trim();
        const p2 = style.getPropertyValue('--p2').trim();
        const p3 = style.getPropertyValue('--p3').trim();
        ctx.save();
        ctx.globalCompositeOperation =
          (style.getPropertyValue('--overprint').trim() as GlobalCompositeOperation) || 'multiply';
        for (const col of [p1, p2, p3]) {
          if (isVisibleColor(col)) {
            ctx.fillStyle = col;
            ctx.fillRect(rect.left, y, rect.width, rect.height);
          }
        }
        ctx.restore();
      } else if (isVisibleColor(style.backgroundColor)) {
        ctx.fillStyle = style.backgroundColor;
        ctx.fillRect(rect.left, y, rect.width, rect.height);
      }

      // 2. Borders (top, right, bottom, left)
      const borders: Array<[string, string, string, number, number, number, number]> = [
        [style.borderTopWidth, style.borderTopColor, style.borderTopStyle, rect.left, y, rect.width, 0],
        [style.borderBottomWidth, style.borderBottomColor, style.borderBottomStyle, rect.left, y + rect.height, rect.width, 0],
        [style.borderLeftWidth, style.borderLeftColor, style.borderLeftStyle, rect.left, y, 0, rect.height],
        [style.borderRightWidth, style.borderRightColor, style.borderRightStyle, rect.left + rect.width, y, 0, rect.height],
      ];
      for (const [bw, bc, bs, bx, by, bwLen, bhLen] of borders) {
        const w = parseFloat(bw);
        if (w > 0 && bs !== 'none' && isVisibleColor(bc)) {
          ctx.save();
          ctx.strokeStyle = bc;
          ctx.lineWidth = w;
          if (bs === 'dashed') ctx.setLineDash([5, 4]);
          else if (bs === 'dotted') ctx.setLineDash([2, 3]);
          ctx.beginPath();
          if (bwLen > 0) {
            const ly = by === y ? y + w / 2 : by - w / 2;
            ctx.moveTo(bx, ly);
            ctx.lineTo(bx + bwLen, ly);
          } else {
            const lx = bx === rect.left ? bx + w / 2 : bx - w / 2;
            ctx.moveTo(lx, by);
            ctx.lineTo(lx, by + bhLen);
          }
          ctx.stroke();
          ctx.restore();
        }
      }

      // 3. Embedded Canvas (halftone illustrations & artwork)
      if (el instanceof HTMLCanvasElement && el.width > 0 && el.height > 0) {
        try {
          ctx.drawImage(el, rect.left, y, rect.width, rect.height);
        } catch {
          // ignore tainted canvas
        }
      }

      return true;
    };

    const range = document.createRange();
    if (processEl(root)) {
      let node: Node | null;
      while ((node = walker.nextNode())) {
        if (node.nodeType === Node.ELEMENT_NODE) {
          processEl(node as Element);
        } else if (node.nodeType === Node.TEXT_NODE) {
          const text = node.textContent;
          if (!text || !text.trim()) continue;
          const parent = node.parentElement;
          if (!parent) continue;
          if (
            parent.closest(
              '.visually-hidden, .slug, .proofer, .pressview, .stone, [hidden], .masthead__half--low',
            )
          ) {
            continue;
          }
          const style = getComputedStyle(parent);
          if (style.visibility === 'hidden' || style.display === 'none' || style.opacity === '0') {
            continue;
          }

          range.selectNodeContents(node);
          const rects = range.getClientRects();
          if (rects.length === 0) continue;
          const firstTop = rects[0].top - topOffset;
          const lastBottom = rects[rects.length - 1].bottom - topOffset;
          if (lastBottom < -16 || firstTop > clipBottom + 16) continue;

          const fontSize = parseFloat(style.fontSize) || 16;
          const fontStyle = style.fontStyle === 'italic' ? 'italic ' : '';
          const fontWeight = style.fontWeight || '400';
          ctx.font = `${fontStyle}${fontWeight} ${fontSize}px ${style.fontFamily}`;
          if ('letterSpacing' in ctx) {
            (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing =
              style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
          }
          ctx.fillStyle = isVisibleColor(style.color) ? style.color : ink;
          ctx.textBaseline = 'alphabetic';

          const transform = style.textTransform;
          const applyTransform = (s: string) =>
            transform === 'uppercase'
              ? s.toUpperCase()
              : transform === 'lowercase'
                ? s.toLowerCase()
                : s;

          if (rects.length === 1) {
            const r = rects[0];
            const clean = applyTransform(text.replace(/\s+/g, ' ').trim());
            if (!clean) continue;
            ctx.fillText(clean, r.left, r.top - topOffset + fontSize * 0.84, r.width + 2);
          } else {
            // Paint word-by-word using first client rect so inline spans never overlap
            const wordRe = /\S+/g;
            let m: RegExpExecArray | null;
            while ((m = wordRe.exec(text))) {
              range.setStart(node, m.index);
              range.setEnd(node, m.index + m[0].length);
              const wr = range.getClientRects()[0];
              if (!wr) continue;
              const wy = wr.top - topOffset;
              if (wr.width <= 0 || wy + wr.height < -8 || wy > clipBottom + 8) continue;
              ctx.fillText(
                applyTransform(m[0]),
                wr.left,
                wy + fontSize * 0.84,
                wr.width + 2,
              );
            }
          }
        }
      }
    }
  };

  for (const r of roots) {
    paintNode(r);
  }

  // Optional dashed cut line in gap
  if (gap > 0) {
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(0, height + gap / 2);
    ctx.lineTo(width, height + gap / 2);
    ctx.stroke();
    ctx.restore();
  }

  if (!wasPlating) docEl.removeAttribute('data-plating');
  return { canvas, scale };
}
