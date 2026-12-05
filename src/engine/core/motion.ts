const PROOF_KEY = 'erdin-fold-proof';
const root = typeof document !== 'undefined' ? document.documentElement : null;

export interface ProofPrefs {
  edition?: '' | 'day' | 'night';
  motion?: 'on' | 'off';
  lattice?: boolean;
  pitch?: string;
  turnStyle?: '' | 'line';
  turn?: string;
}

export function getCssVar(name: string): string {
  if (!root) return '';
  return getComputedStyle(root).getPropertyValue(name).trim();
}

export function getCssTime(name: string): number {
  const raw = getCssVar(name);
  const val = parseFloat(raw) || 0;
  if (/\d\s*ms$/.test(raw)) return val;
  if (/\d\s*s$/.test(raw)) return val * 1000;
  return val;
}

export function getProofPrefs(): ProofPrefs {
  try {
    return JSON.parse(localStorage.getItem(PROOF_KEY) || '{}') as ProofPrefs;
  } catch {
    return {};
  }
}

export function saveProofPrefs(patch: Partial<ProofPrefs>): void {
  try {
    localStorage.setItem(PROOF_KEY, JSON.stringify({ ...getProofPrefs(), ...patch }));
  } catch {
    // ignore storage errors
  }
}

export function dispatchProofChange(): void {
  root?.dispatchEvent(new CustomEvent('fold:proof'));
}

export function isNightEdition(): boolean {
  if (!root) return false;
  const explicit = root.dataset.edition;
  if (explicit) return explicit === 'night';
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function isMotionOn(): boolean {
  if (!root) return true;
  if (root.dataset.motion === 'off') return false;
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function clamp(v: number, lo = 0, hi = 1): number {
  return Math.min(hi, Math.max(lo, v));
}

export function smoothstep(v: number): number {
  const t = clamp(v, 0, 1);
  return t * t * (3 - 2 * t);
}

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function getLargeViewportHeight(): number {
  const probe = document.createElement('div');
  probe.style.cssText =
    'position:fixed;top:0;left:0;width:0;height:100lvh;visibility:hidden;pointer-events:none';
  document.body.append(probe);
  const h = probe.offsetHeight;
  probe.remove();
  return Math.max(h, window.innerHeight);
}

export function formatToday(date = new Date()): string {
  return date.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function colorToRgb01(cssColor: string): [number, number, number] {
  const c = document.createElement('canvas');
  c.width = 1;
  c.height = 1;
  const ctx = c.getContext('2d');
  if (!ctx) return [0.93, 0.92, 0.89];
  ctx.fillStyle = cssColor || '#eeeae3';
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return [r / 255, g / 255, b / 255];
}

export function disposeCanvas(...canvases: Array<HTMLCanvasElement | null | undefined>): void {
  for (const c of canvases) {
    if (!c) continue;
    c.width = 0;
    c.height = 0;
  }
}

export function waitFrames(count = 2): Promise<void> {
  return new Promise((resolve) => {
    const step = (n: number) =>
      requestAnimationFrame(() => (n > 1 ? step(n - 1) : resolve()));
    step(count);
  });
}
