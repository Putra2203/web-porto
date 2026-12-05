import Lenis from 'lenis';
import { isMotionOn } from './motion';

let lenisInstance: Lenis | undefined;

export function getLenis(): Lenis | undefined {
  return lenisInstance;
}

export function syncLenis(): void {
  const on = isMotionOn();
  if (on && !lenisInstance) {
    lenisInstance = new Lenis({
      autoRaf: true,
      anchors: true,
      lerp: 0.14,
    });
  } else if (!on && lenisInstance) {
    lenisInstance.destroy();
    lenisInstance = undefined;
  }
}

export function resizeLenis(): void {
  lenisInstance?.resize();
}

export function scrollToInstant(y: number): void {
  lenisInstance?.resize();
  if (lenisInstance) {
    lenisInstance.scrollTo(y, { immediate: true, force: true });
  }
  if (Math.abs(window.scrollY - y) > 1) {
    window.scrollTo({ top: y, behavior: 'instant' });
  }
}

export function glideScrollTo(y: number, durationMs: number): Promise<void> {
  if (!lenisInstance || !isMotionOn()) {
    scrollToInstant(y);
    return Promise.resolve();
  }
  const inst = lenisInstance;
  inst.resize();
  return new Promise((resolve) => {
    const timer = window.setTimeout(resolve, durationMs + 600);
    inst.scrollTo(y, {
      duration: durationMs / 1000,
      easing: (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
      force: true,
      onComplete: () => {
        clearTimeout(timer);
        resolve();
      },
    });
  });
}
