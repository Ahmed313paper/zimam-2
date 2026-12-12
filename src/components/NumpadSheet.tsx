import React, { useEffect, useState } from 'react';
import { Delete } from 'lucide-react';
import { Language } from '../types/zimam';
import { calculatePaymentOutcome, formatCurrencyIQD } from '../utils/financeLogic';
import { ModalSheet } from './CustomUI';

interface NumpadSheetProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  title: string;
  subtitle?: string;
  initialAmount: number;
  requiredAmount?: number; // When set, displays live change/partial preview
  confirmLabel?: string;
  onConfirm: (amount: number) => void;
}

export const NumpadSheet: React.FC<NumpadSheetProps> = ({
  isOpen,
  onClose,
  language,
  title,
  subtitle,
  initialAmount,
  requiredAmount,
  confirmLabel,
  onConfirm,
}) => {
  const [digits, setDigits] = useState('0');
  const [replaceOnNextInput, setReplaceOnNextInput] = useState(true);

  useEffect(() => {
    if (!isOpen) return;
    setDigits(initialAmount > 0 ? String(Math.round(initialAmount)) : '0');
    setReplaceOnNextInput(true);
  }, [isOpen, initialAmount]);

  const appendToken = (token: string) => {
    setDigits((prev) => {
      if (replaceOnNextInput || prev === '0') {
        if (token === '0' || token === '000') return '0';
        return token;
      }
      const next = prev + token;
      if (next.length > 9) return prev;
      return next;
    });
    setReplaceOnNextInput(false);
  };

  const backspace = () => {
    setReplaceOnNextInput(false);
    setDigits((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)));
  };

  const numericValue = parseInt(digits, 10) || 0;

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        appendToken(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        backspace();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        onConfirm(parseInt(digits, 10) || 0);
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, digits, onConfirm, onClose]);

  const outcome =
    requiredAmount !== undefined
      ? calculatePaymentOutcome(numericValue, requiredAmount)
      : null;

  return (
    <ModalSheet
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      maxWidthClass="max-w-sm"
    >
      <div className="p-4 sm:p-5 space-y-3.5 select-none">
        {/* Display readout */}
        <div
          className="p-4 rounded-2xl border text-center space-y-1.5"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="text-3xl font-extrabold tabular-nums tracking-tight">
            {formatCurrencyIQD(numericValue, language)}
          </div>

          {outcome && requiredAmount !== undefined && (
            <div className="text-xs font-bold">
              {outcome.status === 'overpaid' ? (
                <span className="text-amber-400">
                  {language === 'ar'
                    ? `له باقي بذمة الممثل: ${formatCurrencyIQD(outcome.changeOwed, language)}`
                    : `Change Owed: ${formatCurrencyIQD(outcome.changeOwed, language)}`}
                </span>
              ) : outcome.status === 'partial' ? (
                <span className="text-[#FB923C]">
                  {language === 'ar'
                    ? `دفع جزئي — متبقي عليه: ${formatCurrencyIQD(outcome.remainingDue, language)}`
                    : `Partial — Remaining Due: ${formatCurrencyIQD(outcome.remainingDue, language)}`}
                </span>
              ) : outcome.status === 'paid' ? (
                <span className="text-emerald-400">
                  {language === 'ar' ? 'مدفوع بالكامل ✓' : 'Paid in Full ✓'}
                </span>
              ) : (
                <span style={{ color: 'var(--text-muted)' }}>
                  {language === 'ar'
                    ? `المطلوب: ${formatCurrencyIQD(requiredAmount, language)}`
                    : `Required: ${formatCurrencyIQD(requiredAmount, language)}`}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Quick exact / preset buttons when requiredAmount is known */}
        {requiredAmount !== undefined && requiredAmount > 0 && (
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => setDigits(String(requiredAmount))}
              className="min-h-[34px] rounded-xl border text-[11px] font-bold tabular-nums"
              style={{
                backgroundColor: 'var(--accent-tint)',
                borderColor: 'var(--accent-tint-border)',
                color: '#FB923C',
              }}
            >
              {formatCurrencyIQD(requiredAmount, language)}
            </button>
            <button
              type="button"
              onClick={() => setDigits('5000')}
              className="min-h-[34px] rounded-xl border text-[11px] font-bold tabular-nums"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              5,000
            </button>
            <button
              type="button"
              onClick={() => setDigits('10000')}
              className="min-h-[34px] rounded-xl border text-[11px] font-bold tabular-nums"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              10,000
            </button>
          </div>
        )}

        {/* Touch Numpad Grid with 000 Iraqi Dinar shortcut */}
        <div dir="ltr" className="grid grid-cols-3 gap-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => appendToken(k)}
              className="min-h-[50px] rounded-2xl border text-lg font-extrabold tabular-nums transition-transform active:scale-95"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              {k}
            </button>
          ))}

          <button
            type="button"
            onClick={() => appendToken('000')}
            className="min-h-[50px] rounded-2xl border text-base font-extrabold tabular-nums transition-transform active:scale-95"
            style={{
              backgroundColor: 'var(--accent-tint)',
              borderColor: 'var(--accent-tint-border)',
              color: '#FB923C',
            }}
          >
            000
          </button>

          <button
            type="button"
            onClick={() => appendToken('0')}
            className="min-h-[50px] rounded-2xl border text-lg font-extrabold tabular-nums transition-transform active:scale-95"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            0
          </button>

          <button
            type="button"
            onClick={backspace}
            aria-label="Backspace"
            className="min-h-[50px] rounded-2xl border flex items-center justify-center transition-transform active:scale-95"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-secondary)',
            }}
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setDigits('0')}
            className="min-h-[46px] px-4 rounded-2xl border text-xs font-bold"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-secondary)',
            }}
          >
            {language === 'ar' ? 'تصفير' : 'Clear'}
          </button>

          <button
            type="button"
            onClick={() => {
              onConfirm(numericValue);
              onClose();
            }}
            className="flex-1 min-h-[46px] rounded-2xl text-sm font-bold text-white"
            style={{ backgroundColor: '#EA580C' }}
          >
            {confirmLabel || (language === 'ar' ? 'اعتماد المبلغ' : 'Apply Amount')}
          </button>
        </div>
      </div>
    </ModalSheet>
  );
};
