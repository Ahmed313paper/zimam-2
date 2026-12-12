import React, { useEffect } from 'react';
import { Check, X } from 'lucide-react';
import { useBackGuard } from '../hooks/useBackGuard';
import { ToastItem } from '../hooks/useToast';

interface ModalSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  maxWidthClass?: string;
  hideDefaultHeader?: boolean;
  children: React.ReactNode;
}

export const ModalSheet: React.FC<ModalSheetProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-lg',
  hideDefaultHeader = false,
  children,
}) => {
  useBackGuard(isOpen, onClose);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4 zimam-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Modal'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidthClass} max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border overflow-hidden shadow-2xl zimam-sheet-enter`}
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-primary)',
        }}
      >
        {/* Mobile drag handle indicator */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <div
            className="w-10 h-1 rounded-full"
            style={{ backgroundColor: 'var(--border-strong)' }}
          />
        </div>

        {!hideDefaultHeader && title && (
          <div
            className="flex items-center justify-between gap-3 px-5 py-3.5 border-b shrink-0"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div className="min-w-0">
              <h2 className="text-base font-bold truncate">{title}</h2>
              {subtitle && (
                <p className="text-xs mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                  {subtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors hover:opacity-80"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-secondary)',
              }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
};

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger = true,
  onConfirm,
  onCancel,
}) => {
  return (
    <ModalSheet isOpen={isOpen} onClose={onCancel} title={title} maxWidthClass="max-w-sm">
      <div className="p-5 space-y-5">
        <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {message}
        </p>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onConfirm}
            className="flex-1 min-h-[44px] rounded-xl font-semibold text-sm text-white transition-opacity hover:opacity-90"
            style={{ backgroundColor: danger ? '#DC2626' : '#EA580C' }}
          >
            {confirmLabel}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 min-h-[44px] rounded-xl font-semibold text-sm border transition-opacity hover:opacity-85"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
            }}
          >
            {cancelLabel}
          </button>
        </div>
      </div>
    </ModalSheet>
  );
};

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-20 inset-x-4 z-[90] flex flex-col items-center gap-2 pointer-events-none">
      {toasts.map((toast) => {
        const accent =
          toast.tone === 'error'
            ? '#DC2626'
            : toast.tone === 'warning'
              ? '#D97706'
              : toast.tone === 'success'
                ? '#16A34A'
                : '#EA580C';
        return (
          <button
            key={toast.id}
            type="button"
            onClick={() => onDismiss(toast.id)}
            className="pointer-events-auto max-w-md w-full sm:w-auto px-4 py-2.5 rounded-2xl border shadow-xl flex items-center gap-2.5 text-sm font-medium text-start"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: accent,
              color: 'var(--text-primary)',
            }}
          >
            <span
              className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 text-white"
              style={{ backgroundColor: accent }}
            >
              <Check className="w-3.5 h-3.5" />
            </span>
            <span className="flex-1">{toast.message}</span>
          </button>
        );
      })}
    </div>
  );
};
