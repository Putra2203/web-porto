/**
 * Back Page — Daily Puzzles (Sudoku 9x9, Tech Crossword 5x5, Spot the Typo)
 * Includes timers, keyboard navigation, cell company/same highlights, PASSED FOR PRESS stamp,
 * and full bridge to the 3D WebGL2 Metal Type Composing Stone ("SET IT IN METAL") + Proof Pull!
 */
import {
  getCrosswordForDay,
  getDailySeed,
  getSudokuForDay,
  getTypoForDay,
  type CrosswordClue,
} from '../../data/puzzles';
import { openMetalStone, type StoneCellState } from '../webgl/stone';

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

function mountGridPuzzle(
  root: HTMLElement,
  cfg: {
    name: 'sudoku' | 'crossword';
    title: string;
    size: number;
    printed: string[];
    solution: string[];
    numbers?: number[];
    clues?: CrosswordClue[];
    keys: string[][];
  },
): () => void {
  const board = root.querySelector<HTMLElement>('[data-puzzle-board]');
  const desk = root.querySelector<HTMLElement>('[data-puzzle-desk]');
  const keysWrap = root.querySelector<HTMLElement>('[data-puzzle-keys]');
  const timeEl = root.querySelector<HTMLElement>('[data-puzzle-time]');
  const clueBar = root.querySelector<HTMLElement>('[data-puzzle-clue]');
  const cluesList = root.querySelector<HTMLElement>('[data-puzzle-clues]');
  const stoneBtn = root.querySelector<HTMLButtonElement>('[data-puzzle-stone]');
  const againBtn = root.querySelector<HTMLButtonElement>('[data-puzzle-again]');
  if (!board || !desk || !keysWrap) return () => {};

  const { size, printed, solution } = cfg;
  const total = size * size;
  const values = printed.map((v) => (v === '#' ? '#' : v));
  let selected = values.findIndex((v) => v === '');
  if (selected < 0) selected = 0;
  let dir: 'across' | 'down' = 'across';
  let started = false;
  let elapsed = 0;
  let solved = false;
  let stoneHandle: ReturnType<typeof openMetalStone> = null;

  const timer = window.setInterval(() => {
    if (started && !solved) {
      elapsed += 1;
      if (timeEl) timeEl.textContent = fmtTime(elapsed);
    }
  }, 1000);

  // Build board cells
  board.replaceChildren();
  const cellBtns: HTMLButtonElement[] = [];
  for (let i = 0; i < total; i += 1) {
    const r = Math.floor(i / size);
    const c = i % size;
    const isBlock = printed[i] === '#';
    const isGiven = Boolean(printed[i] && !isBlock);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `pcell${isBlock ? ' pcell--block' : ''}${isGiven ? ' pcell--given' : ''}`;
    btn.dataset.cell = String(i);
    if (isBlock) {
      btn.disabled = true;
      btn.tabIndex = -1;
      btn.setAttribute('aria-hidden', 'true');
    }
    if (size === 9) {
      if (c === 2 || c === 5) btn.setAttribute('data-box-right', '');
      if (r === 2 || r === 5) btn.setAttribute('data-box-bottom', '');
    }
    const num = cfg.numbers?.[i];
    if (num) {
      const ns = document.createElement('span');
      ns.className = 'pcell__n';
      ns.textContent = String(num);
      btn.append(ns);
    }
    const valSpan = document.createElement('span');
    valSpan.className = 'pcell__v';
    valSpan.textContent = isGiven ? printed[i] : '';
    btn.append(valSpan);
    board.append(btn);
    cellBtns.push(btn);
  }

  // Build on-screen keypad
  keysWrap.replaceChildren();
  for (const row of cfg.keys) {
    const rowEl = document.createElement('div');
    rowEl.className = 'pkeys__row';
    for (const k of row) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pkey';
      b.dataset.key = k;
      b.textContent = k === 'back' ? '⌫' : k;
      b.setAttribute('aria-label', k === 'back' ? 'Rub out' : k);
      rowEl.append(b);
    }
    keysWrap.append(rowEl);
  }

  // Build crossword clues
  const activeClue = (): CrosswordClue | undefined => {
    if (!cfg.clues) return undefined;
    const r = Math.floor(selected / size);
    const c = selected % size;
    return (
      cfg.clues.find(
        (cl) =>
          cl.dir === dir &&
          (dir === 'across' ? cl.row === r && c >= cl.col && c < cl.col + cl.length : cl.col === c && r >= cl.row && r < cl.row + cl.length),
      ) ??
      cfg.clues.find(
        (cl) =>
          cl.dir === 'across'
            ? cl.row === r && c >= cl.col && c < cl.col + cl.length
            : cl.col === c && r >= cl.row && r < cl.row + cl.length,
      )
    );
  };

  if (cluesList && cfg.clues) {
    cluesList.replaceChildren();
    for (const d of ['across', 'down'] as const) {
      const col = document.createElement('div');
      col.innerHTML = `<p class="label" style="border-top:3px solid var(--cyan);padding-top:4px;margin-bottom:4px;">${d}</p>`;
      for (const cl of cfg.clues.filter((x) => x.dir === d)) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'pclue';
        b.dataset.clueKey = `${cl.dir}-${cl.number}`;
        b.innerHTML = `<b>${cl.number}</b> ${cl.clue}`;
        b.addEventListener('click', () => {
          dir = cl.dir;
          selected = cl.row * size + cl.col;
          syncUI();
        });
        col.append(b);
      }
      cluesList.append(col);
    }
  }

  const getStoneCells = (): StoneCellState[] => {
    const sr = Math.floor(selected / size);
    const sc = selected % size;
    const sbR = Math.floor(sr / 3);
    const sbC = Math.floor(sc / 3);
    const cl = activeClue();
    return values.map((v, i) => {
      const r = Math.floor(i / size);
      const c = i % size;
      const isBlock = printed[i] === '#';
      const isGiven = Boolean(printed[i] && !isBlock);
      const company =
        !isBlock &&
        (size === 9
          ? r === sr || c === sc || (Math.floor(r / 3) === sbR && Math.floor(c / 3) === sbC)
          : cl
            ? cl.dir === 'across'
              ? r === cl.row
              : c === cl.col
            : false);
      return {
        value: isBlock ? '' : v,
        given: isGiven,
        block: isBlock,
        selected: i === selected,
        company,
        wrong: Boolean(!isBlock && !isGiven && v && v !== solution[i]),
      };
    });
  };

  const syncUI = () => {
    const states = getStoneCells();
    const selVal = values[selected];
    states.forEach((st, i) => {
      const btn = cellBtns[i];
      if (st.block) return;
      const vs = btn.querySelector<HTMLElement>('.pcell__v');
      if (vs) vs.textContent = st.value;
      btn.toggleAttribute('data-selected', st.selected);
      btn.toggleAttribute('data-company', st.company && !st.selected);
      btn.toggleAttribute('data-same', Boolean(selVal && selVal !== '#' && st.value === selVal && !st.selected));
      btn.toggleAttribute('data-wrong', st.wrong);
      const r = Math.floor(i / size) + 1;
      const c = (i % size) + 1;
      btn.setAttribute(
        'aria-label',
        `Row ${r}, column ${c}: ${st.value ? `${st.value}${st.given ? ', printed' : ''}` : 'empty'}`,
      );
    });

    const cl = activeClue();
    if (clueBar && cl) {
      clueBar.innerHTML = `<b>${cl.number} ${cl.dir.toUpperCase()}</b> ${cl.clue}`;
    }
    if (cluesList) {
      cluesList.querySelectorAll<HTMLElement>('.pclue').forEach((el) => {
        el.dataset.clue = cl && el.dataset.clueKey === `${cl.dir}-${cl.number}` ? 'active' : '';
      });
    }

    if (solved) {
      board.dataset.time = fmtTime(elapsed);
      root.setAttribute('data-done', '');
      if (againBtn) againBtn.hidden = false;
    } else {
      root.removeAttribute('data-done');
      if (againBtn) againBtn.hidden = true;
    }
  };

  const advance = (step: 1 | -1) => {
    if (size === 5) {
      let r = Math.floor(selected / size);
      let c = selected % size;
      for (let k = 0; k < total; k += 1) {
        if (dir === 'across') c += step;
        else r += step;
        if (r < 0 || r >= size || c < 0 || c >= size) break;
        const ni = r * size + c;
        if (printed[ni] !== '#') {
          selected = ni;
          break;
        }
      }
    }
  };

  const applyKey = (k: string) => {
    if (solved) return;
    const isGiven = Boolean(printed[selected]);
    if (k === 'back') {
      if (!isGiven) values[selected] = '';
      else advance(-1);
      syncUI();
      return;
    }
    if (isGiven) return;
    started = true;
    values[selected] = k.toUpperCase();
    stoneHandle?.notifyTileDrop(selected);

    if (values.every((v, i) => printed[i] === '#' || v === solution[i])) {
      solved = true;
      stoneHandle?.triggerProof();
    } else if (size === 5) {
      advance(1);
    }
    syncUI();
  };

  const selectIndex = (idx: number) => {
    if (printed[idx] === '#') return;
    if (idx === selected && size === 5) {
      dir = dir === 'across' ? 'down' : 'across';
    }
    selected = idx;
    syncUI();
  };

  const onBoardClick = (e: MouseEvent) => {
    const btn = (e.target as Element | null)?.closest<HTMLButtonElement>('[data-cell]');
    if (btn) selectIndex(Number(btn.dataset.cell));
  };

  const onKeysClick = (e: MouseEvent) => {
    const btn = (e.target as Element | null)?.closest<HTMLButtonElement>('[data-key]');
    if (btn?.dataset.key) applyKey(btn.dataset.key);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const inStone = stoneHandle !== null;
    const inside = root.contains(document.activeElement);
    if (!inStone && !inside) return;

    if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      applyKey('back');
    } else if (cfg.name === 'sudoku' && /^[1-9]$/.test(e.key)) {
      e.preventDefault();
      applyKey(e.key);
    } else if (cfg.name === 'crossword' && /^[a-zA-Z]$/.test(e.key)) {
      e.preventDefault();
      applyKey(e.key.toUpperCase());
    } else if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      let r = Math.floor(selected / size);
      let c = selected % size;
      if (e.key === 'ArrowRight') c = (c + 1) % size;
      if (e.key === 'ArrowLeft') c = (c - 1 + size) % size;
      if (e.key === 'ArrowDown') r = (r + 1) % size;
      if (e.key === 'ArrowUp') r = (r - 1 + size) % size;
      const ni = r * size + c;
      if (printed[ni] !== '#') {
        selected = ni;
        syncUI();
      }
    }
  };

  const onStone = () => {
    if (stoneHandle) return;
    stoneHandle = openMetalStone({
      title: cfg.title,
      size,
      boardEl: board,
      deskEl: desk,
      getCells: getStoneCells,
      getTime: () => fmtTime(elapsed),
      isSolved: () => solved,
      onSelectCell: selectIndex,
      onClose: () => {
        stoneHandle = null;
      },
    });
  };

  const onAgain = () => {
    for (let i = 0; i < total; i += 1) {
      values[i] = printed[i] === '#' ? '#' : printed[i];
    }
    solved = false;
    started = false;
    elapsed = 0;
    if (timeEl) timeEl.textContent = '0:00';
    syncUI();
  };

  board.addEventListener('click', onBoardClick);
  keysWrap.addEventListener('click', onKeysClick);
  window.addEventListener('keydown', onKeyDown);
  stoneBtn?.addEventListener('click', onStone);
  againBtn?.addEventListener('click', onAgain);
  syncUI();

  return () => {
    clearInterval(timer);
    stoneHandle?.close();
    board.removeEventListener('click', onBoardClick);
    keysWrap.removeEventListener('click', onKeysClick);
    window.removeEventListener('keydown', onKeyDown);
    stoneBtn?.removeEventListener('click', onStone);
    againBtn?.removeEventListener('click', onAgain);
  };
}

function mountTypoPuzzle(root: HTMLElement, dayNumber: number): () => void {
  const sheet = root.querySelector<HTMLElement>('.markup__sheet');
  const copy = root.querySelector<HTMLElement>('[data-typo-copy]');
  const leftEl = root.querySelector<HTMLElement>('[data-typo-left]');
  const againBtn = root.querySelector<HTMLButtonElement>('[data-puzzle-again]');
  if (!sheet || !copy) return () => {};

  const data = getTypoForDay(dayNumber);
  const totalTypos = data.words.filter((w) => w.fix).length;
  let found = 0;
  let started = false;
  let elapsed = 0;
  let done = false;

  const updateMeta = () => {
    const rem = totalTypos - found;
    if (leftEl) leftEl.textContent = `${rem} to find · ${fmtTime(elapsed)}`;
  };

  const timer = window.setInterval(() => {
    if (started && !done) {
      elapsed += 1;
      updateMeta();
    }
  }, 1000);

  const build = () => {
    found = 0;
    started = false;
    elapsed = 0;
    done = false;
    root.removeAttribute('data-done');
    if (againBtn) againBtn.hidden = true;
    copy.replaceChildren();

    data.words.forEach((w, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'typo__word';
      btn.dataset.idx = String(i);
      btn.textContent = w.display;
      copy.append(btn);
    });
    updateMeta();
  };

  const onClick = (e: MouseEvent) => {
    if (done) return;
    const btn = (e.target as Element | null)?.closest<HTMLButtonElement>('.typo__word');
    if (!btn || btn.hasAttribute('data-found')) return;
    started = true;
    const word = data.words[Number(btn.dataset.idx)];
    if (!word) return;

    if (word.fix) {
      btn.setAttribute('data-found', '');
      const ins = document.createElement('ins');
      ins.textContent = word.fix;
      btn.append(ins);
      found += 1;
      if (found >= totalTypos) {
        done = true;
        sheet.dataset.time = fmtTime(elapsed);
        root.setAttribute('data-done', '');
        if (againBtn) againBtn.hidden = false;
      }
      updateMeta();
    } else {
      // +5s penalty with magenta wavy flash
      elapsed += 5;
      btn.removeAttribute('data-miss');
      void btn.offsetWidth;
      btn.setAttribute('data-miss', '');
      window.setTimeout(() => btn.removeAttribute('data-miss'), 640);
      updateMeta();
    }
  };

  copy.addEventListener('click', onClick);
  againBtn?.addEventListener('click', build);
  build();

  return () => {
    clearInterval(timer);
    copy.removeEventListener('click', onClick);
    againBtn?.removeEventListener('click', build);
  };
}

export function initPuzzles(scope: ParentNode = document): () => void {
  const seed = getDailySeed();
  scope.querySelectorAll<HTMLElement>('[data-puzzle-day]').forEach((el) => {
    el.textContent = seed.words;
  });

  const cleanups: Array<() => void> = [];

  const sudEl = scope.querySelector<HTMLElement>('[data-puzzle="sudoku"]');
  if (sudEl) {
    const s = getSudokuForDay(seed.number);
    cleanups.push(
      mountGridPuzzle(sudEl, {
        name: 'sudoku',
        title: 'Sudoku',
        size: 9,
        printed: s.given.map((n) => (n ? String(n) : '')),
        solution: s.solution.map(String),
        keys: [
          ['1', '2', '3', '4', '5'],
          ['6', '7', '8', '9', 'back'],
        ],
      }),
    );
  }

  const cwEl = scope.querySelector<HTMLElement>('[data-puzzle="crossword"]');
  if (cwEl) {
    const c = getCrosswordForDay(seed.number);
    cleanups.push(
      mountGridPuzzle(cwEl, {
        name: 'crossword',
        title: 'Crossword',
        size: c.size,
        printed: c.letters.map((ch) => (ch === '#' ? '#' : '')),
        solution: c.letters,
        numbers: c.numbers,
        clues: c.clues,
        keys: [
          'QWERTYUIOP'.split(''),
          'ASDFGHJKL'.split(''),
          [...'ZXCVBNM'.split(''), 'back'],
        ],
      }),
    );
  }

  const typoEl = scope.querySelector<HTMLElement>('[data-puzzle="typo"]');
  if (typoEl) {
    cleanups.push(mountTypoPuzzle(typoEl, seed.number));
  }

  return () => cleanups.forEach((fn) => fn());
}
