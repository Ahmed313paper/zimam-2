import { createRoot } from 'react-dom/client';
import App from './App';
import { registerRuntimePwaIcons } from './components/BrandIcons';
import './index.css';

// Bind crisp PNG favicon and apple-touch-icon without altering static /manifest.json
registerRuntimePwaIcons();

// Permanent Mobile & Desktop PWA Service Worker Registration
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  let refreshing = false;
  const hadController = !!navigator.serviceWorker.controller;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        reg.update().catch(() => undefined);
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            reg.update().catch(() => undefined);
          }
        });
      })
      .catch(() => undefined);
  });
}

createRoot(document.getElementById('root')!).render(<App />);
