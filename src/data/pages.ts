export interface RollPageMeta {
  index: number;
  path: string;
  shortName: string;
  label: string;
  pageLabel: string;
  headline: string;
  patchClass: string;
  plateNote: string;
}

export const ROLL_PAGES: RollPageMeta[] = [
  {
    index: 0,
    path: '/',
    shortName: 'FOLD',
    label: 'Front page',
    pageLabel: 'Page 1 · Fold',
    headline: 'Full-stack systems, built to run daily',
    patchClass: 'patch--k',
    plateNote: 'FRONT PAGE · THE BLACK PLATE',
  },
  {
    index: 1,
    path: '/works/',
    shortName: 'WORKS',
    label: 'Works',
    pageLabel: 'Page 2 · Works',
    headline: 'Six platforms shipped across five teams',
    patchClass: 'patch--c',
    plateNote: 'PAGE 2 · THE CYAN PLATE',
  },
  {
    index: 2,
    path: '/craft/',
    shortName: 'CRAFT',
    label: 'Craft',
    pageLabel: 'Page 3 · Craft',
    headline: 'Frontend craft meets resilient backend',
    patchClass: 'patch--m',
    plateNote: 'PAGE 3 · THE MAGENTA PLATE',
  },
  {
    index: 3,
    path: '/career/',
    shortName: 'CAREER',
    label: 'Career',
    pageLabel: 'Page 4 · Career',
    headline: 'Five teams, from Semarang to Jakarta',
    patchClass: 'patch--y',
    plateNote: 'PAGE 4 · THE YELLOW PLATE',
  },
  {
    index: 4,
    path: '/contact/',
    shortName: 'CUT & PASTE',
    label: 'Cut and paste',
    pageLabel: 'Page 5 · Cut & paste',
    headline: 'Cut a project brief out of this paper',
    patchClass: 'patch--cm',
    plateNote: 'PAGE 5 · CYAN OVER MAGENTA',
  },
  {
    index: 5,
    path: '/puzzles/',
    shortName: 'PUZZLES',
    label: 'Puzzles',
    pageLabel: 'Back page · Puzzles',
    headline: 'Sudoku, crossword, and Spot the typo',
    patchClass: 'patch--cy',
    plateNote: 'BACK PAGE · CYAN OVER YELLOW',
  },
  {
    index: 6,
    path: '/colophon/',
    shortName: 'COLOPHON',
    label: 'Colophon',
    pageLabel: 'Last page · Colophon',
    headline: 'How this portfolio is printed in a browser',
    patchClass: 'patch--my',
    plateNote: 'LAST PAGE · MAGENTA OVER YELLOW',
  },
];

export const ROLL_PATHS = ROLL_PAGES.map((p) => p.path);

export const PRESS_PAGES = ROLL_PAGES.slice(0, 5).map((p) => ({
  path: p.path,
  name: p.label,
  page: p.index + 1,
}));
