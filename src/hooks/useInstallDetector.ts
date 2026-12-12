import { useCallback, useEffect, useState } from 'react';

export const ZIMAM_APP_VERSION = 'V1.3';
export const ZIMAM_APK_URL = 'https://github.com/Ahmed313paper/project/releases/download/v1.4/zimam.apk';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type DetectedOS = 'Android' | 'iOS' | 'HarmonyOS' | 'Windows' | 'macOS' | 'Linux';

function detectDeviceOS(): DetectedOS {
  if (typeof navigator === 'undefined') return 'Android';
  const ua = navigator.userAgent || '';
  if (/harmonyos|hms/i.test(ua)) return 'HarmonyOS';
  if (/android/i.test(ua)) return 'Android';
  if (/iphone|ipad|ipod/i.test(ua)) return 'iOS';
  if (/windows/i.test(ua)) return 'Windows';
  if (/macintosh|mac os x/i.test(ua)) return 'macOS';
  return 'Linux';
}

function checkLiveStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const standaloneMedia =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches;
  const iosStandalone =
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  const androidAppReferrer = document.referrer.startsWith('android-app://');
  return standaloneMedia || iosStandalone || androidAppReferrer;
}

export function useInstallDetector() {
  const [isInstalledApp, setIsInstalledApp] = useState<boolean>(() => checkLiveStandalone());
  const [detectedOS] = useState<DetectedOS>(() => detectDeviceOS());
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const syncStandalone = () => {
      setIsInstalledApp(checkLiveStandalone());
    };

    const standaloneQuery = window.matchMedia('(display-mode: standalone)');
    const fullscreenQuery = window.matchMedia('(display-mode: fullscreen)');

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      syncStandalone();
    };

    standaloneQuery.addEventListener?.('change', syncStandalone);
    fullscreenQuery.addEventListener?.('change', syncStandalone);
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      standaloneQuery.removeEventListener?.('change', syncStandalone);
      fullscreenQuery.removeEventListener?.('change', syncStandalone);
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const promptPWAInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
      setIsInstalledApp(checkLiveStandalone());
      return 'accepted';
    }
    return 'dismissed';
  }, [deferredPrompt]);

  const checkSwUpdate = useCallback(async (): Promise<boolean> => {
    if (!('serviceWorker' in navigator)) return false;
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return false;
    await reg.update();
    return !!(reg.waiting || reg.installing);
  }, []);

  /**
   * Unregisters Service Workers and clears Cache Storage WITHOUT touching IndexedDB,
   * then forces a cache-busted reload.
   */
  const forceRefreshAppCache = useCallback(async () => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } finally {
      const url = new URL(window.location.href);
      url.searchParams.set('v', String(Date.now()));
      window.location.replace(url.toString());
    }
  }, []);

  return {
    isInstalledApp,
    detectedOS,
    canPromptPWA: !!deferredPrompt,
    promptPWAInstall,
    checkSwUpdate,
    forceRefreshAppCache,
  };
}
