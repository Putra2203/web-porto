/**
 * /design/ Proof Sheet — Interactive Clickable Motion Studies
 * Covers all 9 studies from The Fold:
 *   settle, slide, lift, ink, run, impression, splice, delivery, inkup
 */
import { getCssTime, getCssVar, isMotionOn } from '../core/motion';

export function initProofStudies(scope: ParentNode = document): () => void {
  const cards = [...scope.querySelectorAll<HTMLElement>('[data-move]')];
  if (cards.length === 0) return () => {};

  const onClick = (e: Event) => {
    const card = e.currentTarget as HTMLElement;
    if (!isMotionOn()) return;
    card.getAnimations({ subtree: true }).forEach((a) => a.cancel());

    const sheet = card.querySelector<HTMLElement>('.move__sheet');
    const all = (sel: string) => [...card.querySelectorAll<HTMLElement>(sel)];
    const tFold = getCssTime('--t-fold') || 700;
    const tSlide = getCssTime('--t-slide') || 320;
    const tInk = getCssTime('--t-ink') || 180;
    const easeSettle = getCssVar('--ease-settle') || 'cubic-bezier(0.2, 0.9, 0.25, 1.08)';
    const easeSlide = getCssVar('--ease-slide') || 'cubic-bezier(0.3, 0, 0.1, 1)';
    const easeLift = getCssVar('--ease-lift') || 'cubic-bezier(0.4, 0, 0.6, 1)';

    switch (card.dataset.move) {
      case 'settle':
        sheet?.animate(
          [
            { translate: '0 -140%', rotate: '-5deg' },
            { translate: '0 0', rotate: '0deg' },
          ],
          { duration: tFold, easing: easeSettle },
        );
        break;
      case 'slide':
        sheet?.animate(
          [
            { translate: '0 0' },
            { translate: '-170% 0' },
            { translate: '170% 0', offset: 0.5001 },
            { translate: '0 0' },
          ],
          { duration: tSlide * 2, easing: easeSlide },
        );
        break;
      case 'lift':
        sheet?.animate(
          [
            { transform: 'perspective(600px) rotateX(0deg)' },
            { transform: 'perspective(600px) rotateX(38deg)' },
            { transform: 'perspective(600px) rotateX(0deg)' },
          ],
          { duration: tSlide * 2, easing: easeLift },
        );
        break;
      case 'ink':
        sheet?.firstElementChild?.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: tInk,
          easing: 'linear',
        });
        break;
      case 'run':
        card.querySelector<HTMLElement>('.move__web')?.animate(
          [{ translate: '0 0' }, { translate: '0 -75%' }],
          { duration: 3600, easing: 'cubic-bezier(0.08, 0.82, 0.17, 1)' },
        );
        break;
      case 'impression': {
        const offsets = [
          ['-7px', '4px'],
          ['6px', '-5px'],
          ['-4px', '-6px'],
          ['5px', '5px'],
        ];
        all('.move__plate').forEach((el, i) => {
          const [dx, dy] = offsets[i % 4];
          el.animate(
            [
              { opacity: 0, translate: `${dx} ${dy}` },
              { opacity: 1, translate: `${dx} ${dy}`, offset: 0.01 },
              { opacity: 1, translate: `${dx} ${dy}`, offset: 0.45 },
              { opacity: 1, translate: '0 0' },
            ],
            { duration: tSlide * 1.6, delay: i * 150, easing: easeSlide, fill: 'backwards' },
          );
        });
        break;
      }
      case 'splice':
        card.querySelector<HTMLElement>('.move__web')?.animate(
          [
            { translate: '0 0' },
            { translate: '0 -50%', offset: 0.55 },
            { translate: '0 -50%' },
          ],
          { duration: tSlide * 4, easing: easeSlide },
        );
        break;
      case 'delivery':
        all('.move__copy').forEach((el, i) => {
          el.animate([{ translate: '420% 0' }, { translate: '0 0' }], {
            duration: tFold * 0.7,
            delay: i * 90,
            easing: easeSettle,
            fill: 'backwards',
          });
        });
        break;
      case 'inkup':
        card.querySelector<HTMLElement>('.move__proof')?.animate(
          [{ opacity: 0.12 }, { opacity: 0.4 }, { opacity: 1 }, { opacity: 1 }],
          { duration: tInk * 5, easing: 'steps(1, end)' },
        );
        break;
    }
  };

  cards.forEach((c) => c.addEventListener('click', onClick));
  return () => cards.forEach((c) => c.removeEventListener('click', onClick));
}
