/**
 * Page 3 (Craft) — Interactive Blue Pencil Desk
 * Click or use arrow keys + Enter (keys 1-4 choose tool) to mark words with animated SVG pencil strokes
 * and watch semantic HTML (<del>, <em>, <strong>, <ins>) update live below.
 */
const SVG_NS = 'http://www.w3.org/2000/svg';
type MarkKind = 'strike' | 'italic' | 'bold' | 'insert';

const TAG_MAP: Record<MarkKind, string> = {
  strike: 'del',
  italic: 'em',
  bold: 'strong',
  insert: 'ins',
};

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function seedRand(seed: number) {
  let s = seed * 9301 + 49297;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

export function initMarkupDesk(scope: ParentNode = document): () => void {
  const desk = scope.querySelector<HTMLElement>('[data-markup]');
  const copy = desk?.querySelector<HTMLElement>('[data-markup-copy]');
  if (!desk || !copy) return () => {};

  const sourceEl = desk.querySelector<HTMLElement>('[data-markup-source]');
  const saidEl = desk.querySelector<HTMLElement>('[data-markup-said]');
  const toolBtns = [...desk.querySelectorAll<HTMLButtonElement>('[data-mark]')];
  const resetBtn = desk.querySelector<HTMLButtonElement>('[data-markup-reset]');

  const words = (copy.textContent ?? '')
    .trim()
    .split(/\s+/)
    .map((text) => ({ text, mark: undefined as MarkKind | undefined, isNew: false }));

  let tool: MarkKind = 'strike';
  let cursor = 0;

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'pencil');
  svg.setAttribute('aria-hidden', 'true');

  const buildHtml = (forDisplay: boolean) => {
    let out = '';
    let i = 0;
    while (i < words.length) {
      const m = words[i].mark;
      let j = i;
      while (j + 1 < words.length && words[j + 1].mark === m) j += 1;
      const chunk = words
        .slice(i, j + 1)
        .map((w, k) => {
          const idx = i + k;
          if (!forDisplay) return esc(w.text);
          const pt = idx === cursor ? ' data-point=""' : '';
          const mk = w.mark ? ` data-marked="${w.mark}"` : '';
          return `<span data-word="${idx}"${mk}${pt}>${esc(w.text)}</span>`;
        })
        .join(' ');
      out += (out ? ' ' : '') + (m ? `<${TAG_MAP[m]}>${chunk}</${TAG_MAP[m]}>` : chunk);
      i = j + 1;
    }
    return out;
  };

  const paintStrokes = () => {
    const base = copy.getBoundingClientRect();
    svg.setAttribute('viewBox', `0 0 ${Math.max(1, base.width)} ${Math.max(1, base.height)}`);
    svg.replaceChildren();

    words.forEach((w, i) => {
      if (!w.mark) return;
      const span = copy.querySelector<HTMLElement>(`[data-word="${i}"]`);
      if (!span) return;
      const rand = seedRand(i + 1);
      for (const r of span.getClientRects()) {
        const x0 = r.left - base.left;
        const x1 = r.right - base.left;
        const y0 = r.top - base.top;
        const path = document.createElementNS(SVG_NS, 'path');
        let d = '';
        if (w.mark === 'strike') {
          const my = y0 + r.height * 0.54;
          d = `M${x0 - 2} ${my + (rand() - 0.5) * 3} Q ${(x0 + x1) / 2} ${my + (rand() - 0.5) * 4} ${x1 + 2} ${my + (rand() - 0.5) * 3}`;
        } else if (w.mark === 'italic') {
          const by = y0 + r.height * 0.92;
          d = `M${x0 - 1} ${by} Q ${(x0 + x1) / 2} ${by + (rand() - 0.5) * 2.5} ${x1 + 1} ${by}`;
        } else if (w.mark === 'bold') {
          const by = y0 + r.height * 0.94;
          d = `M${x0 - 1} ${by}`;
          for (let x = x0, up = true; x < x1 + 2; x += 6, up = !up) {
            d += ` Q ${x + 3} ${by + (up ? -3.2 : 3.2)} ${Math.min(x1 + 2, x + 6)} ${by}`;
          }
        } else if (w.mark === 'insert') {
          const by = y0 + r.height * 0.96;
          d = `M${x0 - 5} ${by + 5} L ${x0} ${by - 4} L ${x0 + 5} ${by + 5}`;
        }
        path.setAttribute('d', d);
        path.setAttribute('pathLength', '1');
        if (w.isNew) path.setAttribute('class', 'pencil__new');
        svg.append(path);
      }
      w.isNew = false;
    });
  };

  const render = () => {
    copy.innerHTML = buildHtml(true);
    copy.append(svg);
    if (sourceEl) sourceEl.textContent = buildHtml(false);
    const markedCount = words.filter((w) => w.mark).length;
    if (saidEl) {
      saidEl.textContent =
        markedCount === 0
          ? 'Clean copy. Click any word to mark it with the blue pencil.'
          : `${markedCount} ${markedCount === 1 ? 'word' : 'words'} marked.`;
    }
    requestAnimationFrame(paintStrokes);
  };

  const setTool = (next: MarkKind) => {
    tool = next;
    toolBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mark === next)));
  };

  const toggleWord = (idx: number) => {
    const w = words[idx];
    if (!w) return;
    cursor = idx;
    if (w.mark === tool) {
      w.mark = undefined;
      w.isNew = false;
    } else {
      w.mark = tool;
      w.isNew = true;
    }
    render();
  };

  const onToolClick = (e: MouseEvent) => {
    const btn = (e.target as Element | null)?.closest<HTMLButtonElement>('[data-mark]');
    if (btn?.dataset.mark) setTool(btn.dataset.mark as MarkKind);
  };

  const onCopyClick = (e: MouseEvent) => {
    const sp = (e.target as Element | null)?.closest<HTMLElement>('[data-word]');
    if (sp) toggleWord(Number(sp.dataset.word));
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      cursor = (cursor + 1) % words.length;
      render();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      cursor = (cursor - 1 + words.length) % words.length;
      render();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggleWord(cursor);
    } else if (e.key === '1') setTool('strike');
    else if (e.key === '2') setTool('italic');
    else if (e.key === '3') setTool('bold');
    else if (e.key === '4') setTool('insert');
  };

  const onReset = () => {
    words.forEach((w) => {
      w.mark = undefined;
      w.isNew = false;
    });
    render();
  };

  const ro = new ResizeObserver(paintStrokes);
  ro.observe(copy);
  desk.addEventListener('click', onToolClick);
  copy.addEventListener('click', onCopyClick);
  copy.addEventListener('keydown', onKey);
  resetBtn?.addEventListener('click', onReset);

  render();

  return () => {
    ro.disconnect();
    desk.removeEventListener('click', onToolClick);
    copy.removeEventListener('click', onCopyClick);
    copy.removeEventListener('keydown', onKey);
    resetBtn?.removeEventListener('click', onReset);
  };
}
