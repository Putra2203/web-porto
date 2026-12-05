/**
 * Page 5 (Contact / Cut & Paste) — Interactive Brief Builder + 3D Scissors Cursor + Coupon Form
 * - Hovering over clippings spawns 3D WebGL2 metallic scissors tracking pointer angle & snipping on cut
 * - Drag/swipe along a line OR click words to cut them out (leaving jagged polygon shadow holes)
 * - Cut words fly in a parabolic WAAPI arc onto THE NOTE with tilted paper slip styling
 * - "Send the note" stamps SENT, copies note to clipboard, and opens pre-filled mailto:erdin22xii@gmail.com
 */
import { PROFILE } from '../../data/profile';
import { isMotionOn } from '../core/motion';
import { createScissors3D, type ScissorsEngine } from '../webgl/scissors';

export function initCutAndPaste(scope: ParentNode = document): () => void {
  const host = scope.querySelector<HTMLElement>('[data-cut]');
  const sheet = host?.querySelector<HTMLElement>('[data-cut-sheet]');
  const noteWrap = host?.querySelector<HTMLElement>('[data-cut-note]');
  if (!host || !sheet || !noteWrap) return () => {};

  const saidEl = host.querySelector<HTMLElement>('[data-cut-said]');
  const resetBtn = host.querySelector<HTMLButtonElement>('[data-cut-reset]');
  const sendBtn = host.querySelector<HTMLButtonElement>('[data-cut-send]');
  const copyBtn = host.querySelector<HTMLButtonElement>('[data-cut-copy]');
  const stampSlot = host.querySelector<HTMLElement>('[data-cut-stamp]');
  const emptyMsg = noteWrap.querySelector<HTMLElement>('[data-cut-empty]');

  interface WordRef {
    id: number;
    el: HTMLSpanElement;
    text: string;
  }
  const words: WordRef[] = [];

  for (const line of sheet.querySelectorAll<HTMLElement>('[data-cut-line]')) {
    const tokens = (line.textContent ?? '').trim().split(/\s+/);
    line.textContent = '';
    tokens.forEach((tok, i) => {
      const id = words.length;
      const sp = document.createElement('span');
      sp.dataset.cutWord = String(id);
      sp.textContent = tok;
      line.append(sp, i < tokens.length - 1 ? ' ' : '');
      words.push({ id, el: sp, text: tok });
    });
  }

  let selectedIds: number[] = [];
  let scissors: ScissorsEngine | null = null;
  let scissorsFailed = false;
  let pointerDown = false;
  let swiped = false;
  let overSheet = false;
  let px = 0;
  let py = 0;
  let lastPx = 0;
  let lastPy = 0;
  let angle = -0.14;
  let wantAngle = -0.14;
  let snipPhase = 0;
  let raf = 0;

  const ensureScissors = () => {
    if (!isMotionOn() || window.matchMedia('(pointer: coarse)').matches) return null;
    if (!scissors && !scissorsFailed) {
      scissors = createScissors3D(window.innerWidth < 680 ? 110 : 148);
      if (scissors) {
        scissors.canvas.className = 'cut__pair';
        document.body.append(scissors.canvas);
      } else {
        scissorsFailed = true;
      }
    }
    return scissors;
  };

  const renderScissors = () => {
    raf = 0;
    if (!scissors) return;
    if (!overSheet) {
      scissors.canvas.style.display = 'none';
      return;
    }
    scissors.canvas.style.display = 'block';
    angle += (wantAngle - angle) * 0.2;
    const open = snipPhase > 0 ? 0.06 + 0.38 * Math.abs(Math.cos(snipPhase * Math.PI)) : 0.36;
    if (snipPhase > 0) snipPhase = Math.max(0, snipPhase - 0.14);
    scissors.draw(open, angle, 0.22);
    scissors.canvas.style.transform = `translate3d(${(px - scissors.screw.x).toFixed(1)}px, ${(py - scissors.screw.y).toFixed(1)}px, 0)`;
    if (snipPhase > 0 || Math.abs(wantAngle - angle) > 0.01) {
      raf = requestAnimationFrame(renderScissors);
    }
  };

  const scheduleScissors = () => {
    if (!raf && scissors) raf = requestAnimationFrame(renderScissors);
  };

  const tiltFor = (id: number) => (((id * 37) % 9) - 4) * 0.65;
  const noteText = () => selectedIds.map((id) => words[id].text).join(' ');

  const syncButtons = (msg?: string) => {
    const has = selectedIds.length > 0;
    if (resetBtn) resetBtn.disabled = !has;
    if (sendBtn) sendBtn.disabled = !has;
    if (copyBtn) copyBtn.disabled = !has;
    if (emptyMsg) emptyMsg.hidden = has;
    if (saidEl) {
      saidEl.textContent = msg ?? (has ? `The note reads: ${noteText()}` : 'Nothing is cut yet.');
    }
    if (!has && stampSlot) stampSlot.hidden = true;
  };

  const restoreWord = (id: number) => {
    const pos = selectedIds.indexOf(id);
    if (pos < 0) return;
    selectedIds.splice(pos, 1);
    noteWrap.querySelector<HTMLElement>(`[data-slip="${id}"]`)?.remove();
    const ref = words[id];
    ref.el.removeAttribute('data-out');
    if (isMotionOn()) {
      ref.el.animate([{ transform: 'scale(1.18) rotate(-3deg)' }, { transform: 'none' }], {
        duration: 260,
        easing: 'cubic-bezier(0.2, 0.9, 0.25, 1.08)',
      });
    }
    syncButtons(`Put “${ref.text}” back.`);
  };

  const cutWord = (id: number) => {
    const ref = words[id];
    if (!ref) return;
    if (selectedIds.includes(id)) {
      restoreWord(id);
      return;
    }
    const fromRect = ref.el.getBoundingClientRect();
    selectedIds.push(id);
    ref.el.setAttribute('data-out', '');
    snipPhase = 1;
    scheduleScissors();

    const slip = document.createElement('button');
    slip.type = 'button';
    slip.className = 'cut__slip';
    slip.dataset.slip = String(id);
    slip.style.setProperty('--tilt', `${tiltFor(id).toFixed(2)}deg`);
    slip.textContent = ref.text;
    slip.setAttribute('aria-label', `Put “${ref.text}” back`);
    noteWrap.append(slip);

    if (isMotionOn()) {
      const toRect = slip.getBoundingClientRect();
      const dx = fromRect.left - toRect.left;
      const dy = fromRect.top - toRect.top;
      slip.setAttribute('data-flying', '');
      slip
        .animate(
          [
            { transform: `translate(${dx}px, ${dy}px) rotate(0deg) scale(1)`, boxShadow: '0 0 0 rgba(0,0,0,0)' },
            { offset: 0.35, transform: `translate(${dx * 0.6}px, ${dy * 0.6 - 16}px) rotate(-4deg) scale(1.12)`, boxShadow: '0 12px 18px rgba(0,0,0,0.32)' },
            { transform: `translate(0, 0) rotate(${tiltFor(id).toFixed(2)}deg) scale(1)` },
          ],
          { duration: 380, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1.08)' },
        )
        .finished.finally(() => slip.removeAttribute('data-flying'));
    }

    syncButtons(`Cut “${ref.text}”.`);
  };

  const onEnter = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    overSheet = true;
    px = e.clientX;
    py = e.clientY;
    lastPx = px;
    lastPy = py;
    ensureScissors();
    scheduleScissors();
  };

  const onLeave = () => {
    overSheet = false;
    pointerDown = false;
    scheduleScissors();
  };

  const onDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    pointerDown = true;
    swiped = false;
    px = e.clientX;
    py = e.clientY;
  };

  const onMove = (e: PointerEvent) => {
    const dx = e.clientX - lastPx;
    const dy = e.clientY - lastPy;
    px = e.clientX;
    py = e.clientY;
    if (Math.hypot(dx, dy) > 2) {
      wantAngle = Math.max(-0.65, Math.min(0.65, Math.atan2(dy, Math.abs(dx) + 14)));
      lastPx = px;
      lastPy = py;
    }
    scheduleScissors();

    if (!pointerDown) return;
    const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-cut-word]');
    if (hit && sheet.contains(hit)) {
      const id = Number(hit.dataset.cutWord);
      if (!selectedIds.includes(id)) {
        swiped = true;
        cutWord(id);
      }
    }
  };

  const onUp = () => {
    pointerDown = false;
  };

  const onSheetClick = (e: MouseEvent) => {
    if (swiped) {
      swiped = false;
      return;
    }
    const sp = (e.target as Element | null)?.closest<HTMLElement>('[data-cut-word]');
    if (sp) cutWord(Number(sp.dataset.cutWord));
  };

  const onNoteClick = (e: MouseEvent) => {
    const slip = (e.target as Element | null)?.closest<HTMLElement>('[data-slip]');
    if (slip) restoreWord(Number(slip.dataset.slip));
  };

  const onReset = () => {
    [...selectedIds].forEach(restoreWord);
    syncButtons('All words put back on the sheet.');
  };

  const flashStamp = (label: string) => {
    if (!stampSlot) return;
    stampSlot.textContent = label;
    stampSlot.hidden = false;
    if (isMotionOn()) {
      stampSlot.animate([{ scale: '1.7', opacity: 0.4 }, { scale: '1', opacity: 1 }], {
        duration: 240,
        easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)',
      });
    }
  };

  const onCopy = async () => {
    const body = noteText();
    if (!body) return;
    try {
      await navigator.clipboard.writeText(body);
      flashStamp('COPIED TO CLIPBOARD');
      syncButtons('Copied your cut-and-paste brief to clipboard.');
    } catch {
      syncButtons('Copy unavailable — use Send the note to open your mail app.');
    }
  };

  const onSend = () => {
    const body = noteText();
    if (!body) return;
    flashStamp('PASSED FOR PRESS · SENT');
    try {
      void navigator.clipboard.writeText(body);
    } catch {
      // ignore
    }
    const subject = encodeURIComponent('Brief from Erdin Putra — Cut & Paste Note');
    const mailBody = encodeURIComponent(`${body}\n\n— Pasted from erdinpurwaputra portfolio`);
    window.location.href = `mailto:${PROFILE.email}?subject=${subject}&body=${mailBody}`;
    syncButtons(`Opening email client to ${PROFILE.email} (brief also copied).`);
  };

  sheet.addEventListener('pointerenter', onEnter);
  sheet.addEventListener('pointerleave', onLeave);
  sheet.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerup', onUp);
  sheet.addEventListener('click', onSheetClick);
  noteWrap.addEventListener('click', onNoteClick);
  resetBtn?.addEventListener('click', onReset);
  copyBtn?.addEventListener('click', () => void onCopy());
  sendBtn?.addEventListener('click', onSend);
  syncButtons();

  return () => {
    cancelAnimationFrame(raf);
    sheet.removeEventListener('pointerenter', onEnter);
    sheet.removeEventListener('pointerleave', onLeave);
    sheet.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    sheet.removeEventListener('click', onSheetClick);
    noteWrap.removeEventListener('click', onNoteClick);
    resetBtn?.removeEventListener('click', onReset);
    scissors?.destroy();
  };
}

export function initCouponForms(scope: ParentNode = document): () => void {
  const forms = [...scope.querySelectorAll<HTMLFormElement>('[data-coupon-form]')];
  if (forms.length === 0) return () => {};

  const handlers: Array<[HTMLFormElement, (e: SubmitEvent) => void]> = [];

  for (const form of forms) {
    const onSubmit = (e: SubmitEvent) => {
      e.preventDefault();
      const nameInput = form.querySelector<HTMLInputElement>('[name="name"]');
      const msgInput = form.querySelector<HTMLTextAreaElement>('[name="message"]');
      const errEl = form.querySelector<HTMLElement>('[data-coupon-error]');
      const stampEl = form.querySelector<HTMLElement>('[data-coupon-stamp]');
      const mailtoLink = form.querySelector<HTMLAnchorElement>('[data-coupon-mailto]');

      const name = (nameInput?.value ?? '').trim();
      const msg = (msgInput?.value ?? '').trim();
      if (!msg) {
        if (errEl) {
          errEl.textContent = 'Nothing has been written here yet.';
          errEl.hidden = false;
        }
        msgInput?.focus();
        return;
      }
      if (errEl) errEl.hidden = true;

      const formatted = `${name ? `From: ${name}\n\n` : ''}${msg}`;
      try {
        void navigator.clipboard.writeText(formatted);
      } catch {
        // ignore
      }

      if (mailtoLink) {
        mailtoLink.href = `mailto:${PROFILE.email}?subject=${encodeURIComponent(
          `Message from ${name || 'Portfolio Reader'}`,
        )}&body=${encodeURIComponent(formatted)}`;
        mailtoLink.hidden = false;
      }

      if (stampEl) {
        stampEl.hidden = false;
        if (isMotionOn()) {
          stampEl.animate([{ scale: '1.7', opacity: 0.4 }, { scale: '1', opacity: 1 }], {
            duration: 240,
            easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)',
          });
        }
      }
    };
    form.addEventListener('submit', onSubmit);
    handlers.push([form, onSubmit]);
  }

  return () => {
    handlers.forEach(([f, h]) => f.removeEventListener('submit', h));
  };
}
