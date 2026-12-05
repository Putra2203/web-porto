/**
 * Sticky Bottom Slug Bar — active page badge, reading scale ruler (--read), and fold status
 */
let lastView: Element | null = null;

export function syncSlugPage(view: Element | null): void {
  if (!view || view === lastView) return;
  lastView = view;

  const toggle = document.querySelector<HTMLElement>('[data-contents-toggle]');
  const label = toggle?.querySelector<HTMLElement>('[data-slug-page]');
  const patch = toggle?.querySelector<HTMLElement>('[data-slug-patch]');
  const path = view.getAttribute('data-path') || '/';
  const pageTitle = view.getAttribute('data-page') || 'Page 1 · Fold';
  const patchClass = view.getAttribute('data-patch') || 'patch--k';

  if (label) label.textContent = pageTitle;
  if (patch) {
    patch.className = `patch patch--solid ${patchClass}`;
    patch.hidden = false;
  }
  if (toggle) {
    toggle.setAttribute('aria-label', `Contents. Now reading: ${pageTitle}`);
  }

  // Highlight active page inside Contents Drawer
  document.querySelectorAll<HTMLAnchorElement>('.contents__list a').forEach((a) => {
    const href = a.getAttribute('href') || '';
    const norm = href.endsWith('/') ? href : `${href}/`;
    const cur = path.endsWith('/') ? path : `${path}/`;
    if (norm === cur) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

export function initSlugProgress(getCurrentView: () => Element | null): () => void {
  const slug = document.querySelector<HTMLElement>('.slug');
  if (!slug) return () => {};

  const whereEl = slug.querySelector<HTMLElement>('[data-slug-where]');
  const scaleEl = slug.querySelector<HTMLElement>('.slug__scale');
  let lastRead = '';
  let raf = 0;

  const update = () => {
    raf = 0;
    const view = getCurrentView();
    if (!view) return;
    syncSlugPage(view);

    const root = document.documentElement;
    if (root.getAttribute('data-press') === 'run' || root.hasAttribute('data-run')) return;

    const topAnchor = view.querySelector<HTMLElement>(':scope > .press-margin') ?? (view as HTMLElement);
    const top = topAnchor.getBoundingClientRect().top;
    const span = view.getBoundingClientRect().bottom - top - window.innerHeight;
    const ratio = span > 0 ? Math.min(1, Math.max(0, -top / span)) : 0;
    const formatted = ratio.toFixed(3);

    if (formatted !== lastRead) {
      lastRead = formatted;
      scaleEl?.style.setProperty('--read', formatted);
    }

    if (!whereEl) return;
    if (whereEl.textContent?.startsWith('This copy') && window.scrollY <= 4) return;
    const foldEl = view.querySelector<HTMLElement>('.sheet > .fold');
    const text = foldEl
      ? foldEl.getBoundingClientRect().top < window.innerHeight * 0.5
        ? 'Below the fold'
        : 'Above the fold'
      : `${Math.round(ratio * 100)}% read`;
    if (whereEl.textContent !== text) whereEl.textContent = text;
  };

  const schedule = () => {
    if (!raf) raf = requestAnimationFrame(update);
  };

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  document.documentElement.addEventListener('fold:page', schedule);
  update();

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', schedule);
    document.documentElement.removeEventListener('fold:page', schedule);
  };
}
