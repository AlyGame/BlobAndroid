import React from 'react';
import { setWorkerUrl } from 'maplibre-gl';
import mapLibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

setWorkerUrl(mapLibreWorkerUrl);
import { createRoot } from 'react-dom/client';
import 'glisse/styles.css';
import App from './App';
import './index.css';

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const rootEl = document.documentElement;
  const NAV_KEYS = new Set([
    'Tab',
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'Home',
    'End',
  ]);

  const enableKeyboardNav = (e: KeyboardEvent) => {
    if (NAV_KEYS.has(e.key)) {
      rootEl.dataset.keyboardNav = 'true';
    }
  };

  const clearKeyboardNav = () => {
    delete rootEl.dataset.keyboardNav;
  };

  window.addEventListener('keydown', enableKeyboardNav, true);
  window.addEventListener('pointerdown', clearKeyboardNav, { capture: true, passive: true });
  window.addEventListener('mousedown', clearKeyboardNav, { capture: true, passive: true });
  window.addEventListener('touchstart', clearKeyboardNav, { capture: true, passive: true });

  const isTextEntryElement = (el: Element | null): boolean => {
    if (!el) return false;
    if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true;
    if (el instanceof HTMLInputElement) {
      const t = el.type.toLowerCase();
      return t !== 'checkbox' && t !== 'radio' && t !== 'button' && t !== 'submit' && t !== 'reset';
    }
    return (el as HTMLElement).isContentEditable;
  };

  const neutralizeDialogAutoFocus = (dialog: HTMLDialogElement) => {
    if (rootEl.dataset.keyboardNav === 'true' || !dialog.open) return;
    requestAnimationFrame(() => {
      if (rootEl.dataset.keyboardNav === 'true' || !dialog.open) return;
      const active = document.activeElement;
      if (active && dialog.contains(active) && !isTextEntryElement(active)) {
        if (!dialog.hasAttribute('tabindex')) {
          dialog.setAttribute('tabindex', '-1');
        }
        dialog.focus({ preventScroll: true });
      }
    });
  };

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (
        m.type === 'attributes' &&
        m.attributeName === 'open' &&
        m.target instanceof HTMLDialogElement &&
        m.target.open
      ) {
        neutralizeDialogAutoFocus(m.target);
      }
    }
  });

  if (document.body) {
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['open'],
      subtree: true,
    });
  }
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
