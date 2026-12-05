/**
 * Floating Cyan Registration Crosshair following :focus-visible keyboard navigation
 */
export function initFocusMark(): () => void {
  const mark = document.querySelector<HTMLElement>('.focus-mark');
  if (!mark) return () => {};

  let active: Element | null = null;

  const update = () => {
    if (!active || !active.isConnected) {
      mark.removeAttribute('data-on');
      return;
    }
    const rect = active.getBoundingClientRect();
    mark.style.translate = `${Math.round(rect.left - 12)}px ${Math.round(rect.top - 12)}px`;
    mark.setAttribute('data-on', '');
  };

  const onFocusIn = (e: FocusEvent) => {
    const target = e.target as Element | null;
    active = target && target.matches(':focus-visible') ? target : null;
    update();
  };

  const onFocusOut = () => {
    active = null;
    update();
  };

  document.addEventListener('focusin', onFocusIn);
  document.addEventListener('focusout', onFocusOut);
  window.addEventListener('scroll', update, { passive: true, capture: true });
  window.addEventListener('resize', update);

  return () => {
    document.removeEventListener('focusin', onFocusIn);
    document.removeEventListener('focusout', onFocusOut);
    window.removeEventListener('scroll', update, { capture: true });
    window.removeEventListener('resize', update);
  };
}
