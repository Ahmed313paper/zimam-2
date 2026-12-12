import React, { useEffect, useState } from 'react';
import { Language } from '../types/zimam';
import { SPLASH_DURATION_MS, SPLASH_STAGES } from '../utils/splashTimeline';
import { MirvaOrangeLogo, ZimamIcon } from './BrandIcons';

interface SplashScreenProps {
  language: Language;
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ language, onFinish }) => {
  const [nonBlocking, setNonBlocking] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      onFinish();
      return;
    }

    const exitTimer = window.setTimeout(
      () => setNonBlocking(true),
      SPLASH_STAGES.exitFadeStartMs
    );
    const doneTimer = window.setTimeout(() => onFinish(), SPLASH_DURATION_MS);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onFinish]);

  return (
    <div
      data-testid="zimam-splash-screen"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center select-none overflow-hidden zimam-splash-overlay ${
        nonBlocking ? 'pointer-events-none' : ''
      }`}
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      <div className="relative flex flex-col items-center gap-5">
        {/* Stage 1 (0-250ms): Subtle radial #EA580C ambient glow behind icon container */}
        <div
          aria-hidden="true"
          className="absolute -top-10 w-56 h-56 rounded-full pointer-events-none zimam-splash-halo"
          style={{
            background:
              'radial-gradient(circle, #EA580C 0%, rgba(234, 88, 12, 0.45) 42%, rgba(234, 88, 12, 0) 72%)',
          }}
        />

        {/* Stage 1-4: Framed #EA580C icon container + 5-stage SVG choreography */}
        <div
          className="relative p-2.5 rounded-[28px] border zimam-splash-frame"
          style={{
            background: 'rgba(234, 88, 12, 0.14)',
            borderColor: 'rgba(234, 88, 12, 0.36)',
            boxShadow: '0 20px 52px rgba(234, 88, 12, 0.28)',
          }}
        >
          <ZimamIcon size={92} roundedClassName="rounded-[22px]" animatedSplash />
        </div>

        {/* Stage 5 (1100-1350ms): Wordmark fade & slide-up */}
        <div className="relative text-center zimam-splash-wordmark">
          <h1
            className="text-3xl font-extrabold tracking-tight leading-none"
            style={{ color: 'var(--text-primary)' }}
          >
            {language === 'ar' ? 'زِمام' : 'ZIMAM'}
          </h1>
          <p className="mt-1.5 text-xs font-bold tracking-wider" style={{ color: '#EA580C' }}>
            MIRVA • V1.3
          </p>
        </div>
      </div>

      {/* Bottom MIRVA Signature Mark */}
      <div className="absolute bottom-10 flex items-center gap-2 zimam-splash-wordmark">
        <MirvaOrangeLogo size={20} />
        <span
          className="text-xs font-semibold tracking-wider"
          style={{ color: 'var(--text-muted)' }}
        >
          MIRVA
        </span>
      </div>
    </div>
  );
};
