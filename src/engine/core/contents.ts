/**
 * 5-Layer Staggered Contents Drawer + Mobile Drag-to-Dismiss
 */
export function initContentsDrawer(): () => void {
  const drawer = document.querySelector<HTMLElement>('[data-contents]');
  const sheet = drawer?.querySelector<HTMLElement>('.contents__sheet');
  const toggle = document.querySelector<HTMLButtonElement>('[data-contents-toggle]');
  if (!drawer || !sheet || !toggle) return () => {};

  const root = document.documentElement;
  let open = false;
  let scrollable = false;

  const setOpen = (next: boolean) => {
    if (next === open) return;
    open = next;
    if (open) {
      sheet.scrollTop = 0;
      scrollable = sheet.scrollHeight > sheet.clientHeight + 1;
      sheet.toggleAttribute('data-scrolls', scrollable);
    } else if (drawer.contains(document.activeElement)) {
      toggle.focus({ preventScroll: true });
    }
    drawer.inert = !open;
    drawer.toggleAttribute('data-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    root.toggleAttribute('data-contents-open', open);
  };

  drawer.inert = true;

  const onToggle = () => setOpen(!open);
  const onDocClick = (e: MouseEvent) => {
    const t = e.target as Element | null;
    if (open && t?.closest('a[href], [data-press-view]')) setOpen(false);
  };
  const onPointerDownDoc = (e: PointerEvent) => {
    const t = e.target as Element | null;
    if (open && !t?.closest('.slug')) setOpen(false);
  };
  const onWheel = (e: WheelEvent) => {
    if (!open) return;
    const t = e.target as Node | null;
    if (t && sheet.contains(t)) {
      if (!scrollable) e.preventDefault();
    } else {
      setOpen(false);
    }
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (open && e.key === 'Escape') {
      e.stopImmediatePropagation();
      e.preventDefault();
      setOpen(false);
      toggle.focus({ preventScroll: true });
    }
  };
  const onPop = () => setOpen(false);

  // Touch drag-to-dismiss
  let drag: { id: number; startY: number; dy: number; moved: boolean } | null = null;

  const endDrag = (dismiss: boolean) => {
    if (!drag) return;
    const moved = drag.moved;
    drag = null;
    if (!moved) return;
    sheet.style.transition = '';
    void sheet.offsetHeight;
    sheet.style.transform = '';
    drawer.removeAttribute('data-held');
    if (dismiss) setOpen(false);
  };

  const onSheetDown = (e: PointerEvent) => {
    if (!open || scrollable || e.pointerType === 'mouse') return;
    drag = { id: e.pointerId, startY: e.clientY, dy: 0, moved: false };
    sheet.setPointerCapture(e.pointerId);
  };
  const onSheetMove = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = Math.max(0, e.clientY - drag.startY);
    if (!drag.moved && dy < 8) return;
    drag.moved = true;
    drag.dy = dy;
    drawer.setAttribute('data-held', '');
    sheet.style.transform = `translateY(${dy}px)`;
  };
  const onSheetUp = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dismiss = drag.dy > Math.min(120, sheet.offsetHeight * 0.28);
    endDrag(dismiss);
  };

  toggle.addEventListener('click', onToggle);
  document.addEventListener('click', onDocClick, true);
  document.addEventListener('pointerdown', onPointerDownDoc);
  document.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('popstate', onPop);
  sheet.addEventListener('pointerdown', onSheetDown);
  sheet.addEventListener('pointermove', onSheetMove);
  sheet.addEventListener('pointerup', onSheetUp);
  sheet.addEventListener('pointercancel', onSheetUp);

  return () => {
    toggle.removeEventListener('click', onToggle);
    document.removeEventListener('click', onDocClick, true);
    document.removeEventListener('pointerdown', onPointerDownDoc);
    document.removeEventListener('wheel', onWheel);
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('popstate', onPop);
    sheet.removeEventListener('pointerdown', onSheetDown);
    sheet.removeEventListener('pointermove', onSheetMove);
    sheet.removeEventListener('pointerup', onSheetUp);
    sheet.removeEventListener('pointercancel', onSheetUp);
  };
}
