import {
  dispatchProofChange,
  getCssTime,
  getProofPrefs,
  isMotionOn,
  isNightEdition,
  saveProofPrefs,
} from './motion';

const svg = (inner: string) =>
  `<svg class="slug__icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false">${inner}</svg>`;

const ICONS = {
  day: svg(
    '<circle cx="8" cy="8" r="2.9"/><path d="M8 1.25v1.6M8 13.15v1.6M1.25 8h1.6M13.15 8h1.6M3.23 3.23l1.13 1.13M11.64 11.64l1.13 1.13M3.23 12.77l1.13-1.13M11.64 4.36l1.13-1.13"/>',
  ),
  night: svg('<path d="M13.6 9.7A5.9 5.9 0 0 1 6.3 2.4a5.9 5.9 0 1 0 7.3 7.3Z"/>'),
  motion: svg('<path d="M1.25 5h5.5M3.25 8h3.5M1.25 11h5.5"/><circle cx="11.5" cy="8" r="3"/>'),
};

export function syncSwitchButtons(): void {
  const night = isNightEdition();
  document.querySelectorAll<HTMLButtonElement>('[data-switch="edition"]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(night));
    btn.setAttribute('aria-label', `${night ? 'Night' : 'Day'} edition`);
    btn.innerHTML = `${night ? ICONS.night : ICONS.day}<span class="slug__label"><b>${night ? 'Night' : 'Day'}</b><span class="slug__more"> edition</span></span>`;
  });

  const motion = isMotionOn();
  document.querySelectorAll<HTMLButtonElement>('[data-switch="motion"]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(motion));
    btn.innerHTML = `${ICONS.motion}<span class="slug__label">Motion <b>${motion ? 'on' : 'off'}</b></span>`;
  });
}

function hydrateProoferInputs(panel: Element): void {
  const root = document.documentElement;
  const ed = panel.querySelector<HTMLSelectElement>('[data-proof="edition"]');
  if (ed) ed.value = root.dataset.edition ?? '';

  const lat = panel.querySelector<HTMLInputElement>('[data-proof="lattice"]');
  if (lat) lat.checked = root.hasAttribute('data-lattice');

  const pitch = panel.querySelector<HTMLInputElement>('[data-proof="pitch"]');
  const pitchOut = panel.querySelector<HTMLElement>('[data-proof-out="pitch"]');
  const curPitch = getComputedStyle(root).getPropertyValue('--dot-pitch').trim() || '6';
  if (pitch) pitch.value = curPitch;
  if (pitchOut) pitchOut.textContent = `${curPitch}px`;

  const ts = panel.querySelector<HTMLSelectElement>('[data-proof="turnstyle"]');
  if (ts) ts.value = root.dataset.turnStyle ?? '';

  const turn = panel.querySelector<HTMLInputElement>('[data-proof="turn"]');
  const turnOut = panel.querySelector<HTMLElement>('[data-proof-out="turn"]');
  const curTurn = String(Math.round(getCssTime('--t-turn') || 1300));
  if (turn) turn.value = curTurn;
  if (turnOut) turnOut.textContent = `${curTurn}ms`;
}

export function initProofer(): () => void {
  const root = document.documentElement;

  // Apply persisted preferences (query params take precedence)
  const prefs = getProofPrefs();
  const params = new URLSearchParams(location.search);
  const edition = params.get('edition') || prefs.edition;
  if (edition === 'day' || edition === 'night') root.dataset.edition = edition;
  const motion = params.get('motion') || prefs.motion;
  if (motion === 'off') root.dataset.motion = 'off';
  else if (motion === 'on') delete root.dataset.motion;
  if (prefs.lattice) root.setAttribute('data-lattice', '');
  if (prefs.pitch) root.style.setProperty('--dot-pitch', prefs.pitch);
  if (prefs.turnStyle) root.dataset.turnStyle = prefs.turnStyle;
  if (prefs.turn) root.style.setProperty('--t-turn', `${prefs.turn}ms`);

  syncSwitchButtons();

  const onClick = (e: MouseEvent) => {
    const btn = (e.target as Element | null)?.closest<HTMLButtonElement>('[data-switch]');
    if (!btn) return;
    if (btn.dataset.switch === 'edition') {
      const next: 'day' | 'night' = isNightEdition() ? 'day' : 'night';
      root.dataset.edition = next;
      saveProofPrefs({ edition: next });
      syncSwitchButtons();
      document.querySelectorAll('[data-proofer]').forEach(hydrateProoferInputs);
      dispatchProofChange();
    } else if (btn.dataset.switch === 'motion') {
      const next: 'on' | 'off' = isMotionOn() ? 'off' : 'on';
      if (next === 'off') root.dataset.motion = 'off';
      else delete root.dataset.motion;
      saveProofPrefs({ motion: next });
      syncSwitchButtons();
      dispatchProofChange();
    }
  };

  const onInput = (e: Event) => {
    const target = e.target as HTMLInputElement | HTMLSelectElement | null;
    if (!target || !target.dataset.proof) return;
    const panel = target.closest('[data-proofer]');

    switch (target.dataset.proof) {
      case 'edition': {
        const val = target.value as '' | 'day' | 'night';
        if (val) root.dataset.edition = val;
        else delete root.dataset.edition;
        saveProofPrefs({ edition: val });
        syncSwitchButtons();
        dispatchProofChange();
        break;
      }
      case 'lattice': {
        const checked = (target as HTMLInputElement).checked;
        root.toggleAttribute('data-lattice', checked);
        saveProofPrefs({ lattice: checked });
        break;
      }
      case 'pitch': {
        root.style.setProperty('--dot-pitch', target.value);
        const out = panel?.querySelector<HTMLElement>('[data-proof-out="pitch"]');
        if (out) out.textContent = `${target.value}px`;
        saveProofPrefs({ pitch: target.value });
        dispatchProofChange();
        break;
      }
      case 'turnstyle': {
        const val = target.value as '' | 'line';
        if (val) root.dataset.turnStyle = val;
        else delete root.dataset.turnStyle;
        saveProofPrefs({ turnStyle: val });
        break;
      }
      case 'turn': {
        root.style.setProperty('--t-turn', `${target.value}ms`);
        const out = panel?.querySelector<HTMLElement>('[data-proof-out="turn"]');
        if (out) out.textContent = `${target.value}ms`;
        saveProofPrefs({ turn: target.value });
        break;
      }
    }
  };

  const bindPanels = () => {
    document.querySelectorAll('[data-proofer]').forEach(hydrateProoferInputs);
  };
  bindPanels();

  const mqDark = window.matchMedia('(prefers-color-scheme: dark)');
  const mqMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const onMq = () => {
    syncSwitchButtons();
    dispatchProofChange();
  };

  document.addEventListener('click', onClick);
  document.addEventListener('input', onInput);
  root.addEventListener('fold:page', bindPanels);
  mqDark.addEventListener('change', onMq);
  mqMotion.addEventListener('change', onMq);

  return () => {
    document.removeEventListener('click', onClick);
    document.removeEventListener('input', onInput);
    root.removeEventListener('fold:page', bindPanels);
    mqDark.removeEventListener('change', onMq);
    mqMotion.removeEventListener('change', onMq);
  };
}
