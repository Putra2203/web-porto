export interface SudokuPuzzle {
  given: number[];
  solution: number[];
}

export interface CrosswordClue {
  number: number;
  dir: 'across' | 'down';
  row: number;
  col: number;
  length: number;
  clue: string;
  answer: string;
}

export interface CrosswordPuzzle {
  size: number;
  letters: string[]; // '#' for black square, A-Z otherwise
  numbers: number[]; // clue number at cell or 0
  clues: CrosswordClue[];
}

export interface TypoPuzzle {
  words: Array<{
    display: string;
    fix?: string; // present when this word is a typo
  }>;
}

// Guaranteed mathematically valid 9x9 Sudoku bank (every row, col, 3x3 box has 1..9 exactly once)
const VALID_SUDOKU_SOLUTIONS: number[][] = [
  [
    5, 3, 4, 6, 7, 8, 9, 1, 2,
    6, 7, 2, 1, 9, 5, 3, 4, 8,
    1, 9, 8, 3, 4, 2, 5, 6, 7,
    8, 5, 9, 7, 6, 1, 4, 2, 3,
    4, 2, 6, 8, 5, 3, 7, 9, 1,
    7, 1, 3, 9, 2, 4, 8, 5, 6,
    9, 6, 1, 5, 3, 7, 2, 8, 4,
    2, 8, 7, 4, 1, 9, 6, 3, 5,
    3, 4, 5, 2, 8, 6, 1, 7, 9,
  ],
  [
    8, 2, 7, 1, 5, 4, 3, 9, 6,
    9, 6, 5, 3, 2, 7, 1, 4, 8,
    3, 4, 1, 6, 8, 9, 7, 5, 2,
    5, 9, 3, 4, 6, 8, 2, 7, 1,
    4, 7, 2, 5, 1, 3, 6, 8, 9,
    6, 1, 8, 9, 7, 2, 4, 3, 5,
    7, 8, 6, 2, 3, 5, 9, 1, 4,
    1, 5, 4, 7, 9, 6, 8, 2, 3,
    2, 3, 9, 8, 4, 1, 5, 6, 7,
  ],
  [
    4, 3, 5, 2, 6, 9, 7, 8, 1,
    6, 8, 2, 5, 7, 1, 4, 9, 3,
    1, 9, 7, 8, 3, 4, 5, 6, 2,
    8, 2, 6, 1, 9, 5, 3, 4, 7,
    3, 7, 4, 6, 8, 2, 9, 1, 5,
    9, 5, 1, 7, 4, 3, 6, 2, 8,
    5, 1, 9, 3, 2, 6, 8, 7, 4,
    2, 4, 8, 9, 5, 7, 1, 3, 6,
    7, 6, 3, 4, 1, 8, 2, 5, 9,
  ],
];

const SUDOKU_MASKS: number[][] = [
  [
    1, 1, 0, 0, 1, 0, 0, 0, 0,
    1, 0, 0, 1, 1, 1, 0, 0, 0,
    0, 1, 1, 0, 0, 0, 0, 1, 0,
    1, 0, 0, 0, 1, 0, 0, 0, 1,
    1, 0, 0, 1, 0, 1, 0, 0, 1,
    1, 0, 0, 0, 1, 0, 0, 0, 1,
    0, 1, 0, 0, 0, 0, 1, 1, 0,
    0, 0, 0, 1, 1, 1, 0, 0, 1,
    0, 0, 0, 0, 1, 0, 0, 1, 1,
  ],
  [
    0, 1, 0, 1, 0, 1, 1, 0, 0,
    1, 0, 1, 0, 1, 0, 0, 1, 0,
    0, 0, 1, 1, 0, 0, 1, 0, 1,
    1, 1, 0, 0, 0, 1, 0, 1, 0,
    0, 0, 1, 0, 1, 0, 1, 0, 0,
    0, 1, 0, 1, 0, 0, 0, 1, 1,
    1, 0, 1, 0, 0, 1, 1, 0, 0,
    0, 1, 0, 0, 1, 0, 1, 0, 1,
    0, 0, 1, 1, 0, 1, 0, 1, 0,
  ],
  [
    0, 0, 0, 1, 1, 0, 1, 0, 1,
    1, 1, 0, 0, 1, 0, 0, 1, 0,
    1, 1, 0, 0, 0, 1, 1, 0, 0,
    1, 1, 0, 1, 0, 0, 0, 1, 0,
    0, 0, 1, 1, 0, 1, 1, 0, 0,
    0, 1, 0, 0, 0, 1, 0, 1, 1,
    0, 0, 1, 1, 0, 0, 0, 1, 1,
    0, 1, 0, 0, 1, 0, 0, 1, 1,
    1, 0, 1, 0, 1, 1, 0, 0, 0,
  ],
];

export function getDailySeed(date = new Date()): { number: number; words: string } {
  const y = date.getFullYear();
  const m = date.getMonth();
  const d = date.getDate();
  const number = y * 10000 + (m + 1) * 100 + d;
  const words = date.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return { number, words };
}

export function getSudokuForDay(dayNumber: number): SudokuPuzzle {
  const idx = Math.abs(dayNumber) % VALID_SUDOKU_SOLUTIONS.length;
  const baseSol = VALID_SUDOKU_SOLUTIONS[idx];
  const mask = SUDOKU_MASKS[idx];
  // Deterministic digit permutation so every day looks fresh while remaining 100% mathematically valid
  const shift = (dayNumber % 9) + 1;
  const perm = (n: number) => ((n - 1 + shift) % 9) + 1;
  const solution = baseSol.map(perm);
  const given = solution.map((v, i) => (mask[i] ? v : 0));
  return { given, solution };
}

// 3 mathematically verified 5x5 broadsheet crosswords (black cells at (1,1), (1,3), (3,1), (3,3))
const CROSSWORD_BANK: CrosswordPuzzle[] = [
  {
    size: 5,
    letters: [
      'C', 'H', 'A', 'R', 'T',
      'O', '#', 'S', '#', 'E',
      'R', 'I', 'S', 'K', 'S',
      'E', '#', 'E', '#', 'T',
      'S', 'I', 'T', 'E', 'S',
    ],
    numbers: [
      1, 0, 2, 0, 3,
      0, 0, 0, 0, 0,
      4, 0, 0, 0, 0,
      0, 0, 0, 0, 0,
      5, 0, 0, 0, 0,
    ],
    clues: [
      { number: 1, dir: 'across', row: 0, col: 0, length: 5, clue: 'Visual graph in retail analytics (5)', answer: 'CHART' },
      { number: 4, dir: 'across', row: 2, col: 0, length: 5, clue: 'What code audits help reduce (5)', answer: 'RISKS' },
      { number: 5, dir: 'across', row: 4, col: 0, length: 5, clue: 'Web platforms shipped to production (5)', answer: 'SITES' },
      { number: 1, dir: 'down', row: 0, col: 0, length: 5, clue: 'CPU engines running parallel builds (5)', answer: 'CORES' },
      { number: 2, dir: 'down', row: 0, col: 2, length: 5, clue: 'Font, stylesheet, or script file (5)', answer: 'ASSET' },
      { number: 3, dir: 'down', row: 0, col: 4, length: 5, clue: 'Automated checks run before deploy (5)', answer: 'TESTS' },
    ],
  },
  {
    size: 5,
    letters: [
      'P', 'R', 'O', 'O', 'F',
      'A', '#', 'P', '#', 'A',
      'S', 'H', 'E', 'E', 'T',
      'T', '#', 'R', '#', 'A',
      'E', 'M', 'A', 'I', 'L',
    ],
    numbers: [
      1, 0, 2, 0, 3,
      0, 0, 0, 0, 0,
      4, 0, 0, 0, 0,
      0, 0, 0, 0, 0,
      5, 0, 0, 0, 0,
    ],
    clues: [
      { number: 1, dir: 'across', row: 0, col: 0, length: 5, clue: 'A trial print, read for mistakes (5)', answer: 'PROOF' },
      { number: 4, dir: 'across', row: 2, col: 0, length: 5, clue: 'One piece of paper or grid of data (5)', answer: 'SHEET' },
      { number: 5, dir: 'across', row: 4, col: 0, length: 5, clue: 'It arrives in an inbox (5)', answer: 'EMAIL' },
      { number: 1, dir: 'down', row: 0, col: 0, length: 5, clue: 'Glue for paper, or Ctrl+V (5)', answer: 'PASTE' },
      { number: 2, dir: 'down', row: 0, col: 2, length: 5, clue: 'A play that is sung, or a browser (5)', answer: 'OPERA' },
      { number: 3, dir: 'down', row: 0, col: 4, length: 5, clue: 'Severity of a crash-stopping error (5)', answer: 'FATAL' },
    ],
  },
  {
    size: 5,
    letters: [
      'S', 'T', 'A', 'G', 'E',
      'C', '#', 'W', '#', 'V',
      'E', 'R', 'A', 'S', 'E',
      'N', '#', 'R', '#', 'N',
      'E', 'L', 'E', 'C', 'T',
    ],
    numbers: [
      1, 0, 2, 0, 3,
      0, 0, 0, 0, 0,
      4, 0, 0, 0, 0,
      0, 0, 0, 0, 0,
      5, 0, 0, 0, 0,
    ],
    clues: [
      { number: 1, dir: 'across', row: 0, col: 0, length: 5, clue: 'Pre-production deploy tier (5)', answer: 'STAGE' },
      { number: 4, dir: 'across', row: 2, col: 0, length: 5, clue: 'Rub out a pencil mark (5)', answer: 'ERASE' },
      { number: 5, dir: 'across', row: 4, col: 0, length: 5, clue: 'Pick one option from a list (5)', answer: 'ELECT' },
      { number: 1, dir: 'down', row: 0, col: 0, length: 5, clue: '3D WebGL viewport on screen (5)', answer: 'SCENE' },
      { number: 2, dir: 'down', row: 0, col: 2, length: 5, clue: 'Mindful of UX and speed (5)', answer: 'AWARE' },
      { number: 3, dir: 'down', row: 0, col: 4, length: 5, clue: 'RMO 2024 medical conference (5)', answer: 'EVENT' },
    ],
  },
];

export function getCrosswordForDay(dayNumber: number): CrosswordPuzzle {
  return CROSSWORD_BANK[Math.abs(dayNumber) % CROSSWORD_BANK.length];
}

const TYPO_BANK: TypoPuzzle[] = [
  {
    words: [
      { display: 'At' },
      { display: 'Bigmove' },
      { display: 'Intelligent,' },
      { display: 'Erdin' },
      { display: 'builds' },
      { display: 'and' },
      { display: 'maintains' },
      { display: 'a' },
      { display: 'multi-storefront' },
      { display: 'marketplce', fix: 'marketplace' },
      { display: 'covering' },
      { display: 'product' },
      { display: 'listing,' },
      { display: 'CRM,' },
      { display: 'and' },
      { display: 'an' },
      { display: 'afiliate', fix: 'affiliate' },
      { display: 'system.' },
      { display: 'Working' },
      { display: 'across' },
      { display: 'Next.js' },
      { display: 'and' },
      { display: 'Larvel,', fix: 'Laravel,' },
      { display: 'he' },
      { display: 'connects' },
      { display: 'customer-facing' },
      { display: 'storefronts' },
      { display: 'with' },
      { display: 'backend' },
      { display: 'logic' },
      { display: 'that' },
      { display: 'handles' },
      { display: 'daily' },
      { display: 'transacton', fix: 'transaction' },
      { display: 'volume' },
      { display: 'while' },
      { display: 'keeping' },
      { display: 'every' },
      { display: 'interfce', fix: 'interface' },
      { display: 'fast.' },
    ],
  },
  {
    words: [
      { display: 'In' },
      { display: 'Semarang,' },
      { display: 'Erdin' },
      { display: 'built' },
      { display: 'WIMAS' },
      { display: 'from' },
      { display: 'scratch' },
      { display: 'for' },
      { display: 'Komdigi' },
      { display: 'to' },
      { display: 'replce', fix: 'replace' },
      { display: 'an' },
      { display: 'outdated' },
      { display: 'manual' },
      { display: 'workflow.' },
      { display: 'Using' },
      { display: 'Next.js,' },
      { display: 'he' },
      { display: 'delivered' },
      { display: 'a' },
      { display: 'dashbord', fix: 'dashboard' },
      { display: 'with' },
      { display: 'unit-based' },
      { display: 'trackng', fix: 'tracking' },
      { display: 'and' },
      { display: 'a' },
      { display: 'clear' },
      { display: 'audit' },
      { display: 'system' },
      { display: 'so' },
      { display: 'internal' },
      { display: 'teams' },
      { display: 'could' },
      { display: 'inspect' },
      { display: 'survey' },
      { display: 'equpment', fix: 'equipment' },
      { display: 'with' },
      { display: 'zero' },
      { display: 'headche.', fix: 'headache.' },
    ],
  },
];

export function getTypoForDay(dayNumber: number): TypoPuzzle {
  return TYPO_BANK[Math.abs(dayNumber) % TYPO_BANK.length];
}
