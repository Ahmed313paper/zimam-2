import React, { useEffect, useState } from 'react';
import { CheckCircle2, Delete, Scale, TrendingDown, TrendingUp } from 'lucide-react';
import { FinanceEvent, Language, Student, WalletTransaction } from '../types/zimam';
import { computeCashDrawerExpected, formatCurrencyIQD } from '../utils/financeLogic';
import { ModalSheet } from './CustomUI';

interface CashDrawerModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  walletTransactions: WalletTransaction[];
  financeEvents: FinanceEvent[];
  students: Student[];
}

export const CashDrawerModal: React.FC<CashDrawerModalProps> = ({
  isOpen,
  onClose,
  language,
  walletTransactions,
  financeEvents,
  students,
}) => {
  const [physicalDigits, setPhysicalDigits] = useState('0');

  useEffect(() => {
    if (isOpen) setPhysicalDigits('0');
  }, [isOpen]);

  const breakdown = computeCashDrawerExpected(walletTransactions, financeEvents, students);
  const physicalCash = parseInt(physicalDigits, 10) || 0;
  const diff = physicalCash - breakdown.expectedCashInHand;

  const appendToken = (token: string) => {
    setPhysicalDigits((prev) => {
      if (prev === '0') {
        if (token === '0' || token === '000') return '0';
        return token;
      }
      const next = prev + token;
      return next.length > 10 ? prev : next;
    });
  };

  const backspace = () => {
    setPhysicalDigits((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)));
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        appendToken(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        backspace();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  return (
    <ModalSheet
      isOpen={isOpen}
      onClose={onClose}
      title={language === 'ar' ? 'مطابقة الكاش بيدك' : 'Cash Drawer Check'}
      subtitle={
        language === 'ar'
          ? 'قارن النقود الفعلية في جيبك مع الرصيد المتوقع بالنظام'
          : 'Compare physical cash in hand with system expected total'
      }
      maxWidthClass="max-w-md"
    >
      <div className="p-4 sm:p-5 space-y-4 select-none">
        {/* Expected Breakdown Card */}
        <div
          className="p-3.5 rounded-2xl border space-y-2 text-xs"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="flex items-center justify-between">
            <span style={{ color: 'var(--text-secondary)' }}>
              {language === 'ar' ? 'رصيد صندوق الدفعة' : 'Class Wallet Balance'}
            </span>
            <span className="font-bold tabular-nums">
              {formatCurrencyIQD(breakdown.walletBalance, language)}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span style={{ color: 'var(--text-secondary)' }}>
              {language === 'ar' ? 'جباية الأحداث غير المرحّلة' : 'Unswept Events Collected'}
            </span>
            <span className="font-bold tabular-nums">
              {formatCurrencyIQD(breakdown.unsweptEventsCollected, language)}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-amber-400 font-semibold">
              {language === 'ar' ? 'بواقي بذمتك للطلاب' : 'Unreturned Change Owed'}
            </span>
            <span className="font-bold tabular-nums text-amber-400">
              {formatCurrencyIQD(breakdown.unreturnedChangeOwed, language)}
            </span>
          </div>

          <div
            className="pt-2 border-t flex items-center justify-between text-sm font-extrabold"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <span>{language === 'ar' ? 'المفروض بيدك الآن' : 'Expected Cash in Hand'}</span>
            <span className="tabular-nums text-[#FB923C]">
              {formatCurrencyIQD(breakdown.expectedCashInHand, language)}
            </span>
          </div>
        </div>

        {/* Physical Cash Input + Verdict */}
        <div
          className="p-4 rounded-2xl border text-center space-y-2"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <div className="text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
            {language === 'ar' ? 'النقد الفعلي الذي عددته بيدك' : 'Physical Cash Counted'}
          </div>
          <div className="text-2xl font-extrabold tabular-nums">
            {formatCurrencyIQD(physicalCash, language)}
          </div>

          {/* Verdict Pill */}
          <div className="pt-1 flex justify-center">
            {diff === 0 ? (
              <span className="px-3.5 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-400 text-xs font-extrabold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>{language === 'ar' ? 'مطابق 100% ✓' : '100% Matched ✓'}</span>
              </span>
            ) : diff > 0 ? (
              <span className="px-3.5 py-1.5 rounded-xl bg-amber-500/15 text-amber-400 text-xs font-extrabold flex items-center gap-1.5 tabular-nums">
                <TrendingUp className="w-4 h-4" />
                <span>
                  {language === 'ar'
                    ? `زيادة في الكاش (+${formatCurrencyIQD(diff, language)})`
                    : `Cash Surplus (+${formatCurrencyIQD(diff, language)})`}
                </span>
              </span>
            ) : (
              <span className="px-3.5 py-1.5 rounded-xl bg-red-500/15 text-red-400 text-xs font-extrabold flex items-center gap-1.5 tabular-nums">
                <TrendingDown className="w-4 h-4" />
                <span>
                  {language === 'ar'
                    ? `عجز في الكاش (${formatCurrencyIQD(diff, language)})`
                    : `Cash Shortage (${formatCurrencyIQD(diff, language)})`}
                </span>
              </span>
            )}
          </div>
        </div>

        {/* Touch Numpad */}
        <div dir="ltr" className="grid grid-cols-3 gap-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => appendToken(k)}
              className="min-h-[44px] rounded-xl border text-base font-extrabold tabular-nums active:scale-95"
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
            className="min-h-[44px] rounded-xl border text-sm font-extrabold tabular-nums active:scale-95"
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
            className="min-h-[44px] rounded-xl border text-base font-extrabold tabular-nums active:scale-95"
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
            className="min-h-[44px] rounded-xl border flex items-center justify-center active:scale-95"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-secondary)',
            }}
          >
            <Delete className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setPhysicalDigits(String(Math.max(0, breakdown.expectedCashInHand)))}
          className="w-full min-h-[40px] rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--text-secondary)',
          }}
        >
          <Scale className="w-3.5 h-3.5 text-[#EA580C]" />
          <span>{language === 'ar' ? 'ضبط على المتوقع للمقارنة' : 'Fill Expected Total'}</span>
        </button>
      </div>
    </ModalSheet>
  );
};
