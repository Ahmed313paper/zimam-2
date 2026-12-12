import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Download,
  RefreshCw,
  RotateCw,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { getT } from '../i18n/translations';
import {
  DetectedOS,
  ZIMAM_APK_URL,
  ZIMAM_APP_VERSION,
} from '../hooks/useInstallDetector';
import { Language } from '../types/zimam';
import { ZimamIcon } from './BrandIcons';
import { ModalSheet } from './CustomUI';

interface SmartDownloadModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  detectedOS: DetectedOS;
  canPromptPWA: boolean;
  onPromptPWA: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  onCheckSwUpdate: () => Promise<boolean>;
  onForceRefreshCache: () => Promise<void>;
  onNotify: (msg: string, tone?: 'default' | 'success' | 'warning') => void;
}

export const SmartDownloadModal: React.FC<SmartDownloadModalProps> = ({
  isOpen,
  onClose,
  language,
  detectedOS,
  canPromptPWA,
  onPromptPWA,
  onCheckSwUpdate,
  onForceRefreshCache,
  onNotify,
}) => {
  const t = getT(language);
  const [otherSystemsOpen, setOtherSystemsOpen] = useState(false);
  const [inlineHint, setInlineHint] = useState<string | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  const isAndroidFamily = detectedOS === 'Android' || detectedOS === 'HarmonyOS';
  const isIOS = detectedOS === 'iOS';

  const handlePrimaryAction = async () => {
    if (isAndroidFamily) {
      if (ZIMAM_APK_URL) {
        window.location.href = ZIMAM_APK_URL;
        return;
      }
      setInlineHint(t.downloadModal.apkPendingNote);
      onNotify(t.downloadModal.apkPendingNote, 'warning');
      return;
    }

    const res = await onPromptPWA();
    if (res === 'accepted') {
      onNotify(language === 'ar' ? 'تم تثبيت زِمام بنجاح' : 'Zimam installed!', 'success');
      onClose();
    } else if (res === 'unavailable') {
      const hint = isIOS ? t.downloadModal.iosHint : t.downloadModal.pwaHint;
      setInlineHint(hint);
    }
  };

  const handlePwaInstall = async () => {
    const res = await onPromptPWA();
    if (res === 'accepted') {
      onNotify(language === 'ar' ? 'تم تثبيت التطبيق كتطبيق ويب' : 'PWA installed!', 'success');
      onClose();
      return;
    }
    if (res === 'unavailable') {
      const hint = isIOS ? t.downloadModal.iosHint : t.downloadModal.pwaHint;
      setInlineHint(hint);
    }
  };

  const handleCheckUpdates = async () => {
    setCheckingUpdate(true);
    setInlineHint(t.downloadModal.swChecking);
    try {
      const hasUpdate = await onCheckSwUpdate();
      const msg = hasUpdate
        ? language === 'ar'
          ? 'يوجد تحديث متاح — اضغط "فحص وتحديث التطبيق الآن" للتطبيق الفوري.'
          : 'An update is ready — tap Force Refresh to apply.'
        : t.downloadModal.swUpToDate;
      setInlineHint(msg);
      onNotify(msg, 'success');
    } finally {
      setCheckingUpdate(false);
    }
  };

  return (
    <ModalSheet
      isOpen={isOpen}
      onClose={onClose}
      hideDefaultHeader
      maxWidthClass="max-w-md"
    >
      <div className="p-4 sm:p-5 space-y-4 select-none">
        {/* 1. Top Header matching reference */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <ZimamIcon size={44} roundedClassName="rounded-xl" />
            <div className="min-w-0">
              <h2 className="text-base font-bold leading-snug truncate">
                {t.downloadModal.title}
              </h2>
              <p className="text-xs truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {t.downloadModal.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-opacity hover:opacity-80"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-secondary)',
            }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2. Detected Device Pill Banner */}
        <div
          className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border"
          style={{
            backgroundColor: 'rgba(234, 88, 12, 0.14)',
            borderColor: 'rgba(234, 88, 12, 0.35)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Smartphone className="w-4 h-4 shrink-0" style={{ color: '#EA580C' }} />
            <span className="text-xs sm:text-sm font-semibold truncate">
              {t.downloadModal.currentDevice}: <span style={{ color: '#FB923C' }}>{detectedOS}</span>
            </span>
          </div>
          <span
            className="px-2.5 py-1 rounded-lg text-xs font-bold tabular-nums shrink-0 text-white"
            style={{ backgroundColor: 'rgba(0,0,0,0.45)' }}
          >
            {ZIMAM_APP_VERSION}
          </span>
        </div>

        {/* 3. Active Platform Card (4 stacked full-width buttons) */}
        <div className="space-y-2.5">
          {/* Primary #EA580C filled button */}
          <button
            type="button"
            onClick={handlePrimaryAction}
            className="w-full min-h-[48px] px-4 py-3 rounded-2xl font-bold text-sm text-white flex items-center justify-center gap-2 shadow-lg transition-transform active:scale-[0.98]"
            style={{
              background: 'linear-gradient(135deg, #EA580C 0%, #C2410C 100%)',
              boxShadow: '0 8px 20px rgba(234, 88, 12, 0.28)',
            }}
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>
              {isAndroidFamily
                ? t.downloadModal.androidApkBtn
                : t.downloadModal.iosOrDesktopBtn}
            </span>
          </button>

          {/* Secondary outlined: Instant PWA Install */}
          <button
            type="button"
            onClick={handlePwaInstall}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl font-semibold text-sm border flex items-center justify-center gap-2 transition-colors hover:opacity-90"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <Sparkles className="w-4 h-4 shrink-0" style={{ color: '#EA580C' }} />
            <span>
              {t.downloadModal.pwaInstallBtn}
              {canPromptPWA ? '' : ''}
            </span>
          </button>

          {/* Secondary outlined: Check updates */}
          <button
            type="button"
            onClick={handleCheckUpdates}
            disabled={checkingUpdate}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl font-semibold text-sm border flex items-center justify-center gap-2 transition-colors hover:opacity-90 disabled:opacity-60"
            style={{
              backgroundColor: 'transparent',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <RefreshCw className={`w-4 h-4 shrink-0 ${checkingUpdate ? 'animate-spin' : ''}`} />
            <span>{t.downloadModal.checkUpdatesBtn}</span>
          </button>

          {/* Orange-tinted: Force Refresh App Cache */}
          <button
            type="button"
            onClick={onForceRefreshCache}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl font-semibold text-sm border flex items-center justify-center gap-2 transition-opacity hover:opacity-90"
            style={{
              backgroundColor: 'var(--accent-tint)',
              borderColor: 'var(--accent-tint-border)',
              color: '#FB923C',
            }}
          >
            <RotateCw className="w-4 h-4 shrink-0" />
            <span>{t.downloadModal.forceRefreshBtn}</span>
          </button>
        </div>

        {inlineHint && (
          <div
            className="px-3.5 py-2.5 rounded-xl border text-xs leading-relaxed"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--accent-tint-border)',
              color: 'var(--text-secondary)',
            }}
          >
            {inlineHint}
          </div>
        )}

        {/* 4. What's New Card (4 crisp bullet points for V1.3) */}
        <div
          className="p-4 rounded-2xl border space-y-2.5"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold" style={{ color: '#FB923C' }}>
              {t.downloadModal.whatsNewTitle}
            </h3>
            <span className="text-[11px] font-bold tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {ZIMAM_APP_VERSION}
            </span>
          </div>
          <ul className="space-y-2">
            {t.downloadModal.whatsNewItems.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2 text-xs leading-relaxed">
                <CheckCircle2
                  className="w-3.5 h-3.5 shrink-0 mt-0.5"
                  style={{ color: '#EA580C' }}
                />
                <span style={{ color: 'var(--text-secondary)' }}>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* 5. Collapsible "Download for another system" accordion (collapsed by default) */}
        <div
          className="rounded-2xl border overflow-hidden"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <button
            type="button"
            onClick={() => setOtherSystemsOpen((v) => !v)}
            aria-expanded={otherSystemsOpen}
            className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between text-xs font-semibold"
            style={{ color: 'var(--text-secondary)' }}
          >
            <span>{t.downloadModal.otherSystems}</span>
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-200 ${
                otherSystemsOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <div className="accordion-grid" data-open={otherSystemsOpen ? 'true' : 'false'}>
            <div className="accordion-inner">
              <div
                className="px-4 pb-3.5 pt-1 space-y-2 text-xs border-t"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
              >
                <div>
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Android / HarmonyOS:
                  </span>{' '}
                  {language === 'ar'
                    ? 'ملف APK مباشر أو التثبيت الفوري عبر متصفح Chrome كـ PWA.'
                    : 'Direct APK package or instant Chrome PWA install.'}
                </div>
                <div>
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    iOS / iPadOS:
                  </span>{' '}
                  {t.downloadModal.iosHint}
                </div>
                <div>
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Windows / macOS / Linux:
                  </span>{' '}
                  {t.downloadModal.pwaHint}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </ModalSheet>
  );
};
