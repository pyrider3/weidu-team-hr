let announcerEl: HTMLDivElement | null = null;
let announceTimer: number | undefined;
let announcedField: Element | null = null;

function ensureAnnouncer(): HTMLDivElement {
  if (announcerEl && document.body.contains(announcerEl)) return announcerEl;
  announcerEl = document.createElement('div');
  announcerEl.setAttribute('aria-live', 'polite');
  announcerEl.className = 'visually-hidden';
  document.body.appendChild(announcerEl);
  return announcerEl;
}

function linkError(el: Element, shown: boolean): void {
  const errorId = (el as HTMLElement).dataset?.error;
  if (!errorId) return;
  const ids = (el.getAttribute('aria-describedby') || '')
    .split(/\s+/)
    .filter((id) => id && id !== errorId);
  if (shown) ids.push(errorId);
  if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
  else el.removeAttribute('aria-describedby');
}

function announceError(el: HTMLElement): void {
  const errorId = el.dataset.error;
  if (!errorId) return;
  const errNode = document.getElementById(errorId);
  if (!errNode) return;
  const announcer = ensureAnnouncer();
  window.clearTimeout(announceTimer);
  announcer.textContent = '';
  announcedField = el;
  const labelText = (el as HTMLInputElement).labels?.[0]?.textContent?.trim();
  const prefix = labelText ? `${labelText}：` : '';
  const msg = errNode.textContent?.replace(/\s+/g, ' ').trim() || '';
  announceTimer = window.setTimeout(() => {
    announcer.textContent = prefix + msg;
  }, 400);
}

export function bindModernFormValidation(form: HTMLFormElement | null): () => void {
  if (!form) return () => {};
  const supportsUserInvalid = typeof CSS !== 'undefined' && CSS.supports?.('selector(:user-invalid)');
  const dirtyState = new WeakMap<Element, { interacted: boolean; blurred: boolean }>();
  const flagged = new WeakSet<Element>();
  const announced = new WeakSet<Element>();

  const syncField = (target: EventTarget | null, allowAnnounce = false) => {
    if (!(target instanceof HTMLElement)) return;
    if (!target.matches('input, select, textarea')) return;
    const control = target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

    let isInvalid = false;
    if (supportsUserInvalid) {
      isInvalid = control.matches(':user-invalid');
    } else {
      const st = dirtyState.get(control);
      if (st?.blurred && st?.interacted) {
        isInvalid = !control.validity.valid;
        control.classList.toggle('user-invalid-fallback', isInvalid);
      }
    }

    if (isInvalid) {
      if (allowAnnounce && !announced.has(control)) {
        announceError(control);
        announced.add(control);
      }
      control.setAttribute('aria-invalid', 'true');
      linkError(control, true);
      flagged.add(control);
    } else if (flagged.has(control) || control.getAttribute('aria-invalid') !== 'true') {
      control.setAttribute('aria-invalid', 'false');
      linkError(control, false);
      flagged.delete(control);
      announced.delete(control);
      if (announcedField === control) {
        window.clearTimeout(announceTimer);
        if (announcerEl) announcerEl.textContent = '';
      }
    }
  };

  form.querySelectorAll('input, select, textarea').forEach((el) => {
    if (!el.hasAttribute('aria-invalid')) {
      el.setAttribute('aria-invalid', 'false');
    }
  });

  const onBlur = (e: FocusEvent) => {
    if (!supportsUserInvalid && e.target instanceof Element) {
      const st = dirtyState.get(e.target) || { interacted: false, blurred: false };
      st.blurred = true;
      dirtyState.set(e.target, st);
    }
    syncField(e.target, true);
  };

  const onInput = (e: Event) => {
    if (!supportsUserInvalid && e.target instanceof Element) {
      const st = dirtyState.get(e.target) || { interacted: false, blurred: false };
      st.interacted = true;
      dirtyState.set(e.target, st);
    }
    if (e.target instanceof Element && e.target.hasAttribute('aria-invalid')) {
      syncField(e.target, false);
    }
  };

  const onChange = (e: Event) => {
    if (!supportsUserInvalid && e.target instanceof Element) {
      const st = dirtyState.get(e.target) || { interacted: true, blurred: true };
      st.interacted = true;
      dirtyState.set(e.target, st);
    }
    syncField(e.target, true);
  };

  const onInvalid = (e: Event) => {
    if (e.target instanceof Element) {
      if (!supportsUserInvalid) {
        dirtyState.set(e.target, { interacted: true, blurred: true });
      }
      announced.add(e.target);
    }
    syncField(e.target, false);
  };

  form.addEventListener('blur', onBlur, true);
  form.addEventListener('input', onInput);
  form.addEventListener('change', onChange, true);
  form.addEventListener('invalid', onInvalid, true);

  return () => {
    form.removeEventListener('blur', onBlur, true);
    form.removeEventListener('input', onInput);
    form.removeEventListener('change', onChange, true);
    form.removeEventListener('invalid', onInvalid, true);
  };
}
