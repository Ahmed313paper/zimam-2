import { useEffect, useRef } from 'react';

interface BackGuardEntry {
  id: number;
  onClose: () => void;
}

const guardStack: BackGuardEntry[] = [];
let nextGuardId = 1;
let sentinelActive = false;
let ignoringSentinelPop = false;
let listenerAttached = false;

function ensureSentinel() {
  if (typeof window === 'undefined' || sentinelActive) return;
  if (!window.history.state?.zimamRoot && !window.history.state?.zimamBackSentinel) {
    window.history.replaceState({ ...(window.history.state || {}), zimamRoot: true }, '');
  }
  window.history.pushState({ zimamBackSentinel: true }, '');
  sentinelActive = true;
}

function releaseSentinelIfIdle() {
  if (typeof window === 'undefined') return;
  if (guardStack.length === 0 && sentinelActive) {
    sentinelActive = false;
    if (window.history.state?.zimamBackSentinel) {
      ignoringSentinelPop = true;
      window.history.back();
    }
  }
}

function handleGlobalPopState() {
  if (ignoringSentinelPop) {
    ignoringSentinelPop = false;
    return;
  }

  // User triggered hardware/browser Back while sentinel was active
  sentinelActive = false;
  const top = guardStack.pop();
  if (top) {
    top.onClose();
  }

  // If parent layers are still active, re-arm the single sentinel for the next Back press
  if (guardStack.length > 0) {
    ensureSentinel();
  }
}

function ensureGlobalListener() {
  if (listenerAttached || typeof window === 'undefined') return;
  window.addEventListener('popstate', handleGlobalPopState);
  listenerAttached = true;
}

/**
 * Multi-Step Android Back Guard (Rule 3):
 * Uses a centralized LIFO stack backed by a single history sentinel entry.
 * Pressing Back closes only the topmost layer and never navigates past zimamRoot.
 */
export function useBackGuard(isOpen: boolean, onClose: () => void): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    ensureGlobalListener();

    const id = nextGuardId++;
    const entry: BackGuardEntry = {
      id,
      onClose: () => onCloseRef.current(),
    };

    guardStack.push(entry);
    ensureSentinel();

    return () => {
      const idx = guardStack.findIndex((item) => item.id === id);
      if (idx !== -1) {
        guardStack.splice(idx, 1);
        releaseSentinelIfIdle();
      }
    };
  }, [isOpen]);
}
