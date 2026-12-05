/**
 * Page 4 (Career) — Interactive Leading Desk ("Pull the Leads")
 * Lets visitors insert or remove 2-point silver metal lead strips between actual wrapped lines
 * of text, updating the live CSS `p { line-height: ...; }` readout.
 */
const MAX_LEADS = 4;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const countWord = (n: number) => ['no', 'one', 'two', 'three', 'four'][n] ?? String(n);

export function initLeadingDesk(scope: ParentNode = document): () => void {
  const desk = scope.querySelector<HTMLElement>('[data-leading]');
  const forme = desk?.querySelector<HTMLElement>('[data-leading-forme]');
  const copyEl = forme?.querySelector<HTMLElement>('[data-leading-copy]');
  if (!desk || !forme || !copyEl) return () => {};

  const saidEl = desk.querySelector<HTMLElement>('[data-leading-said]');
  const sourceEl = desk.querySelector<HTMLElement>('[data-leading-source]');
  const modeBtns = [...desk.querySelectorAll<HTMLButtonElement>('[data-lead]')];
  const allBtns = [...desk.querySelectorAll<HTMLButtonElement>('[data-lead-all]')];
  const rawWords = (copyEl.textContent ?? '').trim().split(/\s+/);

  let mode: 'in' | 'out' = 'in';
  let lines: string[] = [];
  let gaps: number[] = [];

  const measureLines = (): string[] => {
    const probe = document.createElement('p');
    probe.className = 'leading__line';
    probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;width:100%';
    probe.innerHTML = rawWords.map((w) => `<span>${esc(w)}</span>`).join(' ');
    forme.append(probe);
    const out: string[][] = [];
    let lastTop = -1;
    for (const sp of probe.querySelectorAll('span')) {
      const t = Math.round(sp.getBoundingClientRect().top);
      if (t !== lastTop) {
        out.push([]);
        lastTop = t;
      }
      out[out.length - 1].push(sp.textContent ?? '');
    }
    probe.remove();
    return out.length > 0 ? out.map((l) => l.join(' ')) : [rawWords.join(' ')];
  };

  const updateReadout = () => {
    const uniform = gaps.every((g) => g === gaps[0]);
    const g0 = gaps[0] ?? 0;
    if (uniform && g0 === 0) {
      if (saidEl) saidEl.textContent = 'Set solid: twelve-point type with no lead.';
      if (sourceEl) sourceEl.textContent = 'p { line-height: 1; }';
    } else if (uniform) {
      const pts = g0 * 2;
      if (saidEl) saidEl.textContent = `Twelve-point type with ${pts} points of lead: ${12 + pts} points from line to line.`;
      if (sourceEl) sourceEl.textContent = `p { line-height: ${Number(((12 + pts) / 12).toFixed(3))}; }`;
    } else {
      const avg = gaps.reduce((a, b) => a + b, 0) / Math.max(1, gaps.length);
      if (saidEl) saidEl.textContent = `Leads between lines (top to bottom): ${gaps.map((g) => `${g * 2}pt`).join(', ')}.`;
      if (sourceEl) sourceEl.textContent = `p { line-height: ${Number(((12 + avg * 2) / 12).toFixed(3))}; /* uneven hand-leading */ }`;
    }
  };

  const render = () => {
    forme.replaceChildren();
    lines.forEach((line, i) => {
      const p = document.createElement('p');
      p.className = 'leading__line';
      p.textContent = line;
      forme.append(p);
      if (i < lines.length - 1) {
        const count = gaps[i] ?? 0;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'leading__gap';
        btn.dataset.gap = String(i);
        btn.setAttribute('aria-label', `Between lines ${i + 1} and ${i + 2}: ${countWord(count)} ${count === 1 ? 'lead' : 'leads'}`);
        for (let k = 0; k < count; k += 1) {
          const strip = document.createElement('span');
          strip.className = 'leading__lead';
          btn.append(strip);
        }
        forme.append(btn);
      }
    });
    updateReadout();
  };

  const rebuild = () => {
    lines = measureLines();
    const prev = gaps[0] ?? 0;
    gaps = Array.from({ length: Math.max(0, lines.length - 1) }, (_, i) => gaps[i] ?? prev);
    render();
  };

  const onMode = (e: MouseEvent) => {
    const btn = (e.target as Element | null)?.closest<HTMLButtonElement>('[data-lead]');
    if (!btn) return;
    mode = btn.dataset.lead === 'out' ? 'out' : 'in';
    modeBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lead === mode)));
  };

  const onAll = (e: MouseEvent) => {
    const btn = (e.target as Element | null)?.closest<HTMLButtonElement>('[data-lead-all]');
    if (!btn) return;
    const action = btn.dataset.leadAll;
    gaps = gaps.map((g) => (action === 'solid' ? 0 : Math.min(MAX_LEADS, g + 1)));
    render();
  };

  const onGapClick = (e: MouseEvent) => {
    const btn = (e.target as Element | null)?.closest<HTMLButtonElement>('[data-gap]');
    if (!btn) return;
    const i = Number(btn.dataset.gap);
    gaps[i] = mode === 'in' ? Math.min(MAX_LEADS, gaps[i] + 1) : Math.max(0, gaps[i] - 1);
    render();
  };

  let lastW = 0;
  const ro = new ResizeObserver(() => {
    const w = Math.round(forme.clientWidth);
    if (w !== lastW && w > 0) {
      lastW = w;
      rebuild();
    }
  });
  ro.observe(forme);

  modeBtns.forEach((b) => b.addEventListener('click', onMode));
  allBtns.forEach((b) => b.addEventListener('click', onAll));
  forme.addEventListener('click', onGapClick);
  document.fonts.ready.then(rebuild);
  rebuild();

  return () => {
    ro.disconnect();
    modeBtns.forEach((b) => b.removeEventListener('click', onMode));
    allBtns.forEach((b) => b.removeEventListener('click', onAll));
    forme.removeEventListener('click', onGapClick);
  };
}
