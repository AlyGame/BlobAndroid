import { useEffect, useRef } from 'react';

const activeModals = new Set<symbol>();

function notifyModalState() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('blob-modal-overlay-change', {
      detail: { hasOpenModal: activeModals.size > 0 },
    })
  );
}

export function hasActiveModalOverlay(): boolean {
  return activeModals.size > 0;
}

/**
 * Registers an open sheet/dialog/modal globally so the native iOS tab bar
 * and web floating tab bar stay below/hidden while any modal is presented.
 */
export function useModalOverlay(isOpen: boolean) {
  const tokenRef = useRef<symbol | null>(null);
  if (!tokenRef.current) {
    tokenRef.current = Symbol('modal-overlay');
  }

  useEffect(() => {
    const token = tokenRef.current!;
    if (isOpen) {
      activeModals.add(token);
      notifyModalState();
    } else if (activeModals.delete(token)) {
      notifyModalState();
    }

    return () => {
      if (activeModals.delete(token)) {
        notifyModalState();
      }
    };
  }, [isOpen]);
}
