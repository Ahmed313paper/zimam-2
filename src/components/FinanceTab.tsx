import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  Coins,
  Copy,
  Edit3,
  FileSpreadsheet,
  Plus,
  Search,
  Send,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useBackGuard } from '../hooks/useBackGuard';
import { FinanceEvent, Language, Student, WalletTransaction } from '../types/zimam';
import { matchesSmartSearch } from '../utils/arabicNormalize';
import {
  calculatePaymentOutcome,
  computeEventStats,
  computeWalletBalance,
  formatCurrencyIQD,
  formatTransparencySummary,
  formatUnpaidListForTelegram,
} from '../utils/financeLogic';
import { ConfirmDialog, ModalSheet } from './CustomUI';
import { NumpadSheet } from './NumpadSheet';

interface FinanceTabProps {
  language: Language;
  activeSectionId: string;
  students: Student[];
  events: FinanceEvent[];
  walletTransactions: WalletTransaction[];
  privacyHidden: boolean;
  onSaveEvent: (event: FinanceEvent) => Promise<void>;
  onDeleteEvent: (eventId: string) => Promise<void>;
  onSaveTransaction: (tx: WalletTransaction) => Promise<void>;
  onDeleteTransaction: (txId: string) => Promise<void>;
  onSweepEventToWallet: (event: FinanceEvent, sweepTx: WalletTransaction) => Promise<void>;
  onNotify: (msg: string, tone?: 'default' | 'success' | 'warning') => void;
  transparencyOpen?: boolean;
  onTransparencyOpenChange?: (open: boolean) => void;
  onOpenOfficialFinanceReport?: () => void;
}

type EventFilter = 'all' | 'unpaid' | 'partialOrChange' | 'paid';

export const FinanceTab: React.FC<FinanceTabProps> = ({
  language,
  activeSectionId,
  students,
  events,
  walletTransactions,
  privacyHidden,
  onSaveEvent,
  onDeleteEvent,
  onSaveTransaction,
  onDeleteTransaction,
  onSweepEventToWallet,
  onNotify,
  transparencyOpen: controlledTransparencyOpen,
  onTransparencyOpenChange,
  onOpenOfficialFinanceReport,
}) => {
  const [ledgerOpen, setLedgerOpen] = useState(false);

  // Active Event Workspace (bound to Android Back Guard)
  const [activeEventId, setActiveEventId] = useState<string | null>(null);
  useBackGuard(!!activeEventId, () => setActiveEventId(null));

  const [eventSearch, setEventSearch] = useState('');
  const [eventFilter, setEventFilter] = useState<EventFilter>('all');

  // Create Event modal
  const [newEventOpen, setNewEventOpen] = useState(false);
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventAmount, setNewEventAmount] = useState('3000');

  // Log Expense / Deposit modal
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txType, setTxType] = useState<'expense' | 'income'>('expense');
  const [txTitle, setTxTitle] = useState('');
  const [txAmount, setTxAmount] = useState('');

  // Transparency Preview modal
  const [internalTransparencyOpen, setInternalTransparencyOpen] = useState(false);
  const transparencyOpen = controlledTransparencyOpen ?? internalTransparencyOpen;
  const setTransparencyOpen = (open: boolean) => {
    setInternalTransparencyOpen(open);
    onTransparencyOpenChange?.(open);
  };

  // Numpad targets
  const [numpadStudent, setNumpadStudent] = useState<Student | null>(null);
  const [numpadForNewEventAmount, setNumpadForNewEventAmount] = useState(false);
  const [numpadForTxAmount, setNumpadForTxAmount] = useState(false);

  // Delete confirmations
  const [deleteEventTarget, setDeleteEventTarget] = useState<FinanceEvent | null>(null);

  const activeEvent = useMemo(
    () => events.find((e) => e.id === activeEventId) || null,
    [events, activeEventId]
  );

  const walletBalance = useMemo(
    () => computeWalletBalance(walletTransactions),
    [walletTransactions]
  );

  const totalChangeOwedAllEvents = useMemo(() => {
    let sum = 0;
    for (const ev of events) {
      sum += computeEventStats(ev, students).totalChangeOwed;
    }
    return sum;
  }, [events, students]);

  const filteredEventStudents = useMemo(() => {
    if (!activeEvent) return [];
    const req = activeEvent.amountPerStudent;
    return students.filter((st) => {
      if (!matchesSmartSearch(st, eventSearch)) return false;
      const rec = activeEvent.payments[st.id];
      const paid = rec ? rec.paidAmount : 0;
      const hasChange = !!(rec && rec.changeOwed > 0 && !rec.changeReturned);

      if (eventFilter === 'unpaid') return paid === 0;
      if (eventFilter === 'partialOrChange') return (paid > 0 && paid < req) || hasChange;
      if (eventFilter === 'paid') return paid >= req && !hasChange;
      return true;
    });
  }, [activeEvent, students, eventSearch, eventFilter]);

  const handleCreateEventSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newEventTitle.trim();
    const amount = Math.max(0, parseInt(newEventAmount, 10) || 0);
    if (!title || amount <= 0) return;

    const created: FinanceEvent = {
      id: `fin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sectionId: activeSectionId,
      title,
      amountPerStudent: amount,
      createdAt: Date.now(),
      sweptToWallet: false,
      payments: {},
    };
    await onSaveEvent(created);
    setNewEventTitle('');
    setNewEventAmount('3000');
    setNewEventOpen(false);
    setActiveEventId(created.id);
    onNotify(
      language === 'ar' ? `تم إنشاء حملة "${title}"` : `Created "${title}"`,
      'success'
    );
  };

  const handleCreateTxSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = txTitle.trim();
    const amount = Math.max(0, parseInt(txAmount, 10) || 0);
    if (!title || amount <= 0) return;

    const tx: WalletTransaction = {
      id: `wtx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sectionId: activeSectionId,
      type: txType,
      title,
      amount,
      createdAt: Date.now(),
    };
    await onSaveTransaction(tx);
    setTxTitle('');
    setTxAmount('');
    setTxModalOpen(false);
    onNotify(
      language === 'ar' ? 'تم تسجيل الحركة في الصندوق' : 'Wallet entry recorded',
      'success'
    );
  };

  const handleToggleQuickFullPay = async (student: Student) => {
    if (!activeEvent) return;
    const req = activeEvent.amountPerStudent;
    const existing = activeEvent.payments[student.id];
    const isExactPaid =
      existing && existing.paidAmount >= req && existing.changeOwed === 0;

    const nextPayments = { ...activeEvent.payments };
    if (isExactPaid) {
      delete nextPayments[student.id];
    } else {
      nextPayments[student.id] = {
        paidAmount: req,
        changeOwed: 0,
        changeReturned: false,
        updatedAt: Date.now(),
      };
    }
    await onSaveEvent({ ...activeEvent, payments: nextPayments });
  };

  const handleApplyFlexiblePayment = async (student: Student, amountPaid: number) => {
    if (!activeEvent) return;
    const nextPayments = { ...activeEvent.payments };
    if (amountPaid <= 0) {
      delete nextPayments[student.id];
    } else {
      const outcome = calculatePaymentOutcome(amountPaid, activeEvent.amountPerStudent);
      nextPayments[student.id] = {
        paidAmount: outcome.paidAmount,
        changeOwed: outcome.changeOwed,
        changeReturned: false,
        updatedAt: Date.now(),
      };
    }
    await onSaveEvent({ ...activeEvent, payments: nextPayments });
  };

  const handleReturnChange = async (student: Student) => {
    if (!activeEvent) return;
    const existing = activeEvent.payments[student.id];
    if (!existing) return;

    await onSaveEvent({
      ...activeEvent,
      payments: {
        ...activeEvent.payments,
        [student.id]: {
          ...existing,
          paidAmount: activeEvent.amountPerStudent,
          changeOwed: 0,
          changeReturned: true,
          updatedAt: Date.now(),
        },
      },
    });
    onNotify(
      language === 'ar'
        ? `تم تسليم الباقي لـ ${student.fullName}`
        : `Change returned to ${student.fullName}`,
      'success'
    );
  };

  const handleCopyUnpaidTelegram = async () => {
    if (!activeEvent) return;
    const msg = formatUnpaidListForTelegram(activeEvent, students, language);
    if (!msg) {
      onNotify(
        language === 'ar' ? 'جميع الطلبة دفعوا بالكامل ✓' : 'All students paid in full ✓',
        'success'
      );
      return;
    }
    await navigator.clipboard?.writeText(msg);
    onNotify(
      language === 'ar' ? 'تم نسخ قائمة غير الدافعين لتليغرام' : 'Unpaid list copied for Telegram',
      'success'
    );
  };

  const handleSweepToWallet = async () => {
    if (!activeEvent || activeEvent.sweptToWallet) return;
    const stats = computeEventStats(activeEvent, students);
    if (stats.actualCollectedNet <= 0) {
      onNotify(
        language === 'ar' ? 'لا يوجد مبلغ محصّل للترحيل بعد' : 'No collected funds to sweep yet',
        'warning'
      );
      return;
    }

    const updatedEvent: FinanceEvent = {
      ...activeEvent,
      sweptToWallet: true,
    };

    const sweepTx: WalletTransaction = {
      id: `wtx_sweep_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      sectionId: activeSectionId,
      type: 'sweep',
      title:
        language === 'ar'
          ? `ترحيل حملة: ${activeEvent.title}`
          : `Sweep: ${activeEvent.title}`,
      amount: stats.actualCollectedNet,
      eventId: activeEvent.id,
      createdAt: Date.now(),
    };

    await onSweepEventToWallet(updatedEvent, sweepTx);
    onNotify(
      language === 'ar'
        ? `تم ترحيل ${formatCurrencyIQD(stats.actualCollectedNet, language)} إلى صندوق الدفعة`
        : `Swept ${formatCurrencyIQD(stats.actualCollectedNet, language)} to Class Wallet`,
      'success'
    );
  };

  const transparencyText = useMemo(
    () =>
      formatTransparencySummary(
        walletBalance,
        totalChangeOwedAllEvents,
        walletTransactions,
        events,
        students,
        language
      ),
    [walletBalance, totalChangeOwedAllEvents, walletTransactions, events, students, language]
  );

  // EVENT COLLECTION WORKSPACE VIEW
  if (activeEvent) {
    const stats = computeEventStats(activeEvent, students);

    return (
      <div className="max-w-3xl mx-auto px-4 pt-3 pb-28 space-y-3.5">
        {/* Back Bar + Event Title */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveEventId(null)}
            className="min-h-[40px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <ArrowRight className="w-4 h-4 text-[#EA580C]" />
            <span>{language === 'ar' ? 'العودة للمالية' : 'Back to Finance'}</span>
          </button>

          <button
            type="button"
            onClick={() => setDeleteEventTarget(activeEvent)}
            aria-label="Delete event"
            className="min-h-[40px] px-3 rounded-xl border text-xs font-bold text-red-400 flex items-center gap-1"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{language === 'ar' ? 'حذف الحدث' : 'Delete'}</span>
          </button>
        </div>

        {/* Event Title & Live 4-Metric Summary Strip */}
        <div
          className="p-4 rounded-2xl border space-y-3"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold">{activeEvent.title}</h2>
              <div className="text-xs mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {language === 'ar' ? 'المطلوب للطالب:' : 'Per student:'}{' '}
                <strong style={{ color: '#FB923C' }}>
                  {formatCurrencyIQD(activeEvent.amountPerStudent, language, privacyHidden)}
                </strong>
              </div>
            </div>
            {activeEvent.sweptToWallet && (
              <span className="px-2.5 py-1 rounded-xl bg-emerald-500/15 text-emerald-400 text-[11px] font-bold">
                {language === 'ar' ? 'مرحّل للصندوق ✓' : 'Swept ✓'}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              {
                label: language === 'ar' ? 'المجموع الفعلي' : 'Collected',
                value: formatCurrencyIQD(stats.actualCollectedNet, language, privacyHidden),
                accent: '#22C55E',
              },
              {
                label: language === 'ar' ? 'المتوقع' : 'Expected',
                value: formatCurrencyIQD(stats.expectedTotal, language, privacyHidden),
                accent: 'var(--text-primary)',
              },
              {
                label: language === 'ar' ? 'المتبقي للتحصيل' : 'Remaining',
                value: formatCurrencyIQD(stats.remainingToCollect, language, privacyHidden),
                accent: '#FB923C',
              },
              {
                label: language === 'ar' ? 'بواقي بذمتك' : 'Change Owed',
                value: formatCurrencyIQD(stats.totalChangeOwed, language, privacyHidden),
                accent: '#FBBF24',
              },
            ].map((m, i) => (
              <div
                key={i}
                className="p-2.5 rounded-xl border"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  {m.label}
                </div>
                <div
                  className="text-xs sm:text-sm font-extrabold tabular-nums mt-0.5 truncate"
                  style={{ color: m.accent }}
                >
                  {m.value}
                </div>
              </div>
            ))}
          </div>

          {/* Event Footer Actions */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleCopyUnpaidTelegram}
              className="flex-1 min-h-[40px] px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <Send className="w-3.5 h-3.5 text-[#EA580C]" />
              <span>
                {language === 'ar' ? 'نسخ غير الدافعين لتليغرام' : 'Copy Unpaid for Telegram'}
              </span>
            </button>

            <button
              type="button"
              disabled={activeEvent.sweptToWallet || stats.actualCollectedNet <= 0}
              onClick={handleSweepToWallet}
              className="flex-1 min-h-[40px] px-3 rounded-xl text-xs font-bold text-white flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-45"
              style={{ backgroundColor: '#EA580C' }}
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>
                {activeEvent.sweptToWallet
                  ? language === 'ar'
                    ? 'تم الترحيل للصندوق ✓'
                    : 'Swept to Wallet ✓'
                  : language === 'ar'
                    ? 'ترحيل الفائض إلى الصندوق'
                    : 'Sweep to Class Wallet'}
              </span>
            </button>
          </div>
        </div>

        {/* Search & Filter Strip */}
        <div className="space-y-2">
          <div className="relative">
            <Search
              className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="search"
              autoComplete="off"
              value={eventSearch}
              onChange={(e) => setEventSearch(e.target.value)}
              placeholder={language === 'ar' ? 'ابحث باسم الطالب...' : 'Search student...'}
              className="w-full min-h-[44px] ps-10 pe-3 rounded-2xl border text-sm outline-none focus:ring-2 focus:ring-[#EA580C]"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar select-none">
            {(
              [
                { id: 'all' as const, label: `${language === 'ar' ? 'الكل' : 'All'} (${students.length})` },
                { id: 'unpaid' as const, label: `${language === 'ar' ? 'لم يدفع' : 'Unpaid'} (${stats.unpaidCount})` },
                {
                  id: 'partialOrChange' as const,
                  label: `${language === 'ar' ? 'جزئي / له باقي' : 'Partial / Change'} (${stats.partialCount + stats.changePendingCount})`,
                },
                { id: 'paid' as const, label: `${language === 'ar' ? 'خالص ✓' : 'Paid ✓'} (${stats.paidFullCount})` },
              ] as const
            ).map((pill) => {
              const active = eventFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setEventFilter(pill.id)}
                  className="min-h-[36px] px-3 rounded-xl border text-xs font-bold shrink-0 whitespace-nowrap tabular-nums"
                  style={{
                    backgroundColor: active ? 'var(--accent-tint)' : 'var(--bg-card)',
                    borderColor: active ? 'var(--accent-tint-border)' : 'var(--border-hairline)',
                    color: active ? '#FB923C' : 'var(--text-secondary)',
                  }}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Fast 1-Tap & Flexible Payment Rows */}
        {students.length === 0 ? (
          <div
            className="p-6 rounded-2xl border text-center text-xs"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-muted)',
            }}
          >
            {language === 'ar'
              ? 'أضف طلاباً في تبويب الدفعة أولاً لتسجيل المدفوعات.'
              : 'Add students in the Batch tab first to collect payments.'}
          </div>
        ) : (
          <div className="space-y-2">
            {filteredEventStudents.map((st, idx) => {
              const rec = activeEvent.payments[st.id];
              const paid = rec ? rec.paidAmount : 0;
              const req = activeEvent.amountPerStudent;
              const hasChange = !!(rec && rec.changeOwed > 0 && !rec.changeReturned);
              const isPaidFull = paid >= req;
              const isPartial = paid > 0 && paid < req;

              return (
                <div
                  key={st.id}
                  className="p-3 rounded-2xl border space-y-2"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: hasChange
                      ? 'rgba(245, 158, 11, 0.5)'
                      : isPaidFull
                        ? 'rgba(34, 197, 94, 0.35)'
                        : 'var(--border-hairline)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span
                        className="w-7 h-7 rounded-xl text-xs font-extrabold tabular-nums flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: isPaidFull
                            ? 'rgba(34, 197, 94, 0.16)'
                            : 'var(--bg-elevated)',
                          color: isPaidFull ? '#22C55E' : 'var(--text-secondary)',
                        }}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-bold truncate">{st.fullName}</div>
                        {isPartial && (
                          <div className="text-[11px] font-semibold text-[#FB923C] tabular-nums">
                            {language === 'ar'
                              ? `دفع ${formatCurrencyIQD(paid, language, privacyHidden)} — متبقي ${formatCurrencyIQD(req - paid, language, privacyHidden)}`
                              : `Paid ${formatCurrencyIQD(paid, language, privacyHidden)} — due ${formatCurrencyIQD(req - paid, language, privacyHidden)}`}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {/* Tap Amount / Edit Pill */}
                      <button
                        type="button"
                        onClick={() => setNumpadStudent(st)}
                        className="min-h-[38px] px-2.5 rounded-xl border text-xs font-bold tabular-nums flex items-center gap-1"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border-hairline)',
                          color: paid > 0 ? 'var(--text-primary)' : 'var(--text-muted)',
                        }}
                      >
                        <Edit3 className="w-3 h-3 text-[#EA580C]" />
                        <span>
                          {paid > 0
                            ? formatCurrencyIQD(paid, language, privacyHidden)
                            : language === 'ar'
                              ? 'مبلغ'
                              : 'Edit'}
                        </span>
                      </button>

                      {/* 1-Tap Check Button */}
                      <button
                        type="button"
                        onClick={() => handleToggleQuickFullPay(st)}
                        aria-label={`Mark ${st.fullName} paid`}
                        className="w-10 h-10 rounded-xl flex items-center justify-center transition-colors shrink-0"
                        style={{
                          backgroundColor: isPaidFull
                            ? '#16A34A'
                            : 'rgba(128,128,128,0.14)',
                          color: isPaidFull ? '#FFFFFF' : 'var(--text-secondary)',
                        }}
                      >
                        <Check className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Change Owed Amber Banner + 1-Tap Return Change */}
                  {hasChange && rec && (
                    <div className="px-3 py-2 rounded-xl bg-amber-500/12 border border-amber-500/35 flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-extrabold text-amber-400 tabular-nums">
                        {language === 'ar'
                          ? `باقي له: ${formatCurrencyIQD(rec.changeOwed, language, privacyHidden)}`
                          : `Change Owed: ${formatCurrencyIQD(rec.changeOwed, language, privacyHidden)}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleReturnChange(st)}
                        className="min-h-[32px] px-3 rounded-lg bg-amber-500 text-black text-xs font-extrabold"
                      >
                        {language === 'ar' ? 'تم إرجاع الباقي' : 'Mark Returned'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Flexible Numpad Sheet for Student Payment */}
        <NumpadSheet
          isOpen={!!numpadStudent}
          onClose={() => setNumpadStudent(null)}
          language={language}
          title={numpadStudent?.fullName || ''}
          subtitle={activeEvent.title}
          initialAmount={
            numpadStudent ? activeEvent.payments[numpadStudent.id]?.paidAmount || 0 : 0
          }
          requiredAmount={activeEvent.amountPerStudent}
          onConfirm={(amt) => {
            if (numpadStudent) handleApplyFlexiblePayment(numpadStudent, amt);
          }}
        />

        <ConfirmDialog
          isOpen={!!deleteEventTarget}
          title={language === 'ar' ? 'حذف حملة الجباية' : 'Delete Collection Event'}
          message={
            language === 'ar'
              ? `هل أنت متأكد من حذف "${deleteEventTarget?.title}"؟`
              : `Delete "${deleteEventTarget?.title}"?`
          }
          confirmLabel={language === 'ar' ? 'حذف' : 'Delete'}
          cancelLabel={language === 'ar' ? 'إلغاء' : 'Cancel'}
          onConfirm={async () => {
            if (deleteEventTarget) {
              await onDeleteEvent(deleteEventTarget.id);
              setActiveEventId(null);
            }
            setDeleteEventTarget(null);
          }}
          onCancel={() => setDeleteEventTarget(null)}
        />
      </div>
    );
  }

  // MAIN FINANCE OVERVIEW (Class Wallet + Collection Events)
  return (
    <div className="max-w-3xl mx-auto px-4 pt-3 pb-28 space-y-4">
      {/* 1. Class Wallet Main Card */}
      <div
        className="p-4 sm:p-5 rounded-3xl border space-y-4"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="flex items-start justify-between gap-2.5 flex-wrap">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
              <Wallet className="w-4 h-4 text-[#EA580C]" />
              <span>{language === 'ar' ? 'صندوق الدفعة' : 'Class Wallet'}</span>
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold tabular-nums mt-1 tracking-tight whitespace-nowrap">
              {formatCurrencyIQD(walletBalance, language, privacyHidden)}
            </div>
          </div>

          <div
            className="px-2.5 sm:px-3 py-1.5 rounded-xl border text-[11px] sm:text-xs font-bold tabular-nums whitespace-nowrap"
            style={{
              backgroundColor:
                totalChangeOwedAllEvents > 0
                  ? 'rgba(245, 158, 11, 0.14)'
                  : 'var(--bg-elevated)',
              borderColor:
                totalChangeOwedAllEvents > 0
                  ? 'rgba(245, 158, 11, 0.4)'
                  : 'var(--border-hairline)',
              color: totalChangeOwedAllEvents > 0 ? '#FBBF24' : 'var(--text-muted)',
            }}
          >
            {language === 'ar'
              ? `بواقي بذمتك للطلاب: ${formatCurrencyIQD(totalChangeOwedAllEvents, language, privacyHidden)}`
              : `Change Owed: ${formatCurrencyIQD(totalChangeOwedAllEvents, language, privacyHidden)}`}
          </div>
        </div>

        {/* Primary Side-by-Side Deposit & Expense Actions */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              setTxType('income');
              setTxTitle('');
              setTxAmount('');
              setTxModalOpen(true);
            }}
            className="min-h-[44px] px-3 rounded-2xl text-xs sm:text-sm font-extrabold text-white flex items-center justify-center gap-1.5 shadow-sm transition-transform active:scale-[0.98]"
            style={{ backgroundColor: '#EA580C' }}
          >
            <span>{language === 'ar' ? '+ إيداع مبلغ' : '+ Deposit'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setTxType('expense');
              setTxTitle('');
              setTxAmount('');
              setTxModalOpen(true);
            }}
            className="min-h-[44px] px-3 rounded-2xl border text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition-colors hover:border-[#EA580C] active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <span>{language === 'ar' ? '- صرفية' : '- Expense'}</span>
          </button>
        </div>

        {/* Transparency & Wallet Ledger Access Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTransparencyOpen(true)}
            className="min-h-[44px] px-3.5 rounded-2xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors hover:border-[#EA580C]"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
            }}
          >
            <FileSpreadsheet className="w-4 h-4 text-[#EA580C] shrink-0" />
            <span>{language === 'ar' ? 'كشف شفافية' : 'Transparency'}</span>
          </button>

          {/* Wallet Ledger Trigger (opens clean Bottom Sheet) */}
          <button
            type="button"
            onClick={() => setLedgerOpen(true)}
            className="min-h-[44px] px-3.5 rounded-2xl border flex items-center justify-between text-xs font-bold transition-colors hover:border-[#EA580C]"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-secondary)',
            }}
          >
            <span className="tabular-nums">
              {language === 'ar'
                ? `سجل حركات الصندوق (${walletTransactions.length})`
                : `Wallet Ledger (${walletTransactions.length})`}
            </span>
            {language === 'ar' ? (
              <ArrowLeft className="w-4 h-4 text-[#EA580C]" />
            ) : (
              <ArrowRight className="w-4 h-4 text-[#EA580C]" />
            )}
          </button>
        </div>
      </div>

      {/* 2. Primary Full-Width #EA580C Button: + حدث جباية جديد */}
      <button
        type="button"
        onClick={() => setNewEventOpen(true)}
        className="w-full min-h-[48px] px-4 rounded-2xl font-bold text-sm text-white flex items-center justify-center gap-2 shadow-lg"
        style={{
          background: 'linear-gradient(135deg, #EA580C 0%, #C2410C 100%)',
        }}
      >
        <span>{language === 'ar' ? '+ حدث جباية جديد' : '+ New Collection Event'}</span>
      </button>

      {/* 3. Collection Events List */}
      {events.length === 0 ? (
        <div
          className="p-6 rounded-3xl border text-center space-y-2"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <Coins className="w-8 h-8 mx-auto text-[#EA580C]" />
          <div className="text-sm font-extrabold">
            {language === 'ar' ? 'لا توجد حملات جباية بعد' : 'No Collection Events Yet'}
          </div>
          <p className="text-xs max-w-xs mx-auto" style={{ color: 'var(--text-muted)' }}>
            {language === 'ar'
              ? 'أنشئ حدث جباية (مثال: طباعة ملازم أو حفل تخرج) لتتبع الدفعات والبواقي بلمسة واحدة.'
              : 'Create an event (e.g. Lab manuals or class fund) to track payments and change owed in one tap.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {events.map((ev) => {
            const stats = computeEventStats(ev, students);
            const pct =
              stats.totalStudents > 0
                ? Math.round((stats.paidFullCount / stats.totalStudents) * 100)
                : 0;
            return (
              <button
                key={ev.id}
                type="button"
                onClick={() => setActiveEventId(ev.id)}
                className="w-full p-4 rounded-2xl border text-start space-y-2.5 transition-colors hover:border-[#EA580C]"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold truncate">{ev.title}</div>
                    <div className="text-xs mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      {formatCurrencyIQD(ev.amountPerStudent, language, privacyHidden)}{' '}
                      {language === 'ar' ? 'لكل طالب' : 'per student'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {ev.sweptToWallet && (
                      <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-400 text-[10px] font-bold">
                        {language === 'ar' ? 'مرحّل ✓' : 'Swept ✓'}
                      </span>
                    )}
                    <span className="text-xs font-extrabold tabular-nums text-[#FB923C]">
                      {stats.paidFullCount} / {stats.totalStudents}
                    </span>
                  </div>
                </div>

                {/* Progress Bar */}
                <div
                  className="h-2 rounded-full overflow-hidden"
                  style={{ backgroundColor: 'var(--bg-elevated)' }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${pct}%`, backgroundColor: '#EA580C' }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="text-emerald-400 font-bold">
                    {language === 'ar' ? 'المحصّل:' : 'Collected:'}{' '}
                    {formatCurrencyIQD(stats.actualCollectedNet, language, privacyHidden)}
                  </span>
                  <span style={{ color: 'var(--text-muted)' }}>
                    {language === 'ar' ? 'المتبقي:' : 'Left:'}{' '}
                    {formatCurrencyIQD(stats.remainingToCollect, language, privacyHidden)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Modal: New Collection Event */}
      <ModalSheet
        isOpen={newEventOpen}
        onClose={() => setNewEventOpen(false)}
        title={language === 'ar' ? 'حدث جباية جديد' : 'New Collection Event'}
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleCreateEventSubmit} className="p-5 space-y-3.5">
          <label className="block space-y-1">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {language === 'ar' ? 'عنوان الحدث / الجباية' : 'Event Title'}
            </span>
            <input
              type="text"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={newEventTitle}
              onChange={(e) => setNewEventTitle(e.target.value)}
              placeholder={
                language === 'ar' ? 'مثال: طباعة ملازم الشبكات' : 'e.g. Lab Manual Printing'
              }
              className="w-full min-h-[44px] px-3.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-[#EA580C]"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
          </label>

          <div className="space-y-1">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {language === 'ar' ? 'المبلغ المطلوب لكل طالب (د.ع)' : 'Amount per Student (IQD)'}
            </span>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                autoComplete="off"
                value={newEventAmount}
                onChange={(e) => setNewEventAmount(e.target.value)}
                className="flex-1 min-h-[44px] px-3.5 rounded-xl border text-sm font-bold tabular-nums outline-none focus:ring-2 focus:ring-[#EA580C]"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              />
              <button
                type="button"
                onClick={() => setNumpadForNewEventAmount(true)}
                className="min-h-[44px] px-3 rounded-xl border text-xs font-bold"
                style={{
                  backgroundColor: 'var(--accent-tint)',
                  borderColor: 'var(--accent-tint-border)',
                  color: '#FB923C',
                }}
              >
                000
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={!newEventTitle.trim() || !(parseInt(newEventAmount, 10) > 0)}
            className="w-full min-h-[46px] rounded-2xl text-sm font-bold text-white disabled:opacity-50"
            style={{ backgroundColor: '#EA580C' }}
          >
            {language === 'ar' ? 'إنشاء الحملة' : 'Create Event'}
          </button>
        </form>
      </ModalSheet>

      {/* Modal: Log Expense / Deposit */}
      <ModalSheet
        isOpen={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        title={
          txType === 'income'
            ? language === 'ar'
              ? 'إيداع مبلغ في الصندوق'
              : 'Deposit to Class Wallet'
            : language === 'ar'
              ? 'تسجيل صرفية من الصندوق'
              : 'Log Class Expense'
        }
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleCreateTxSubmit} className="p-5 space-y-3.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setTxType('income')}
              className="min-h-[40px] rounded-xl border text-xs font-bold"
              style={{
                backgroundColor:
                  txType === 'income' ? 'rgba(22,163,74,0.16)' : 'var(--bg-elevated)',
                borderColor:
                  txType === 'income' ? '#22C55E' : 'var(--border-hairline)',
                color: txType === 'income' ? '#22C55E' : 'var(--text-secondary)',
              }}
            >
              {language === 'ar' ? 'إيداع مبلغ (+)' : 'Deposit (+)'}
            </button>
            <button
              type="button"
              onClick={() => setTxType('expense')}
              className="min-h-[40px] rounded-xl border text-xs font-bold"
              style={{
                backgroundColor:
                  txType === 'expense' ? 'rgba(220,38,38,0.16)' : 'var(--bg-elevated)',
                borderColor:
                  txType === 'expense' ? '#EF4444' : 'var(--border-hairline)',
                color: txType === 'expense' ? '#F87171' : 'var(--text-secondary)',
              }}
            >
              {language === 'ar' ? 'صرفية (-)' : 'Expense (-)'}
            </button>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {txType === 'income'
                ? language === 'ar'
                  ? 'مصدر الإيداع / الملاحظة'
                  : 'Deposit Source / Note'
                : language === 'ar'
                  ? 'سبب الصرفية / البيان'
                  : 'Expense Reason / Description'}
            </span>
            <input
              type="text"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={txTitle}
              onChange={(e) => setTxTitle(e.target.value)}
              placeholder={
                txType === 'income'
                  ? language === 'ar'
                    ? 'مثال: رصيد افتتاحي أو دعم للدفعة'
                    : 'e.g. Opening balance or class deposit'
                  : language === 'ar'
                    ? 'مثال: استنساخ أوراق الامتحان'
                    : 'e.g. Exam sheet printing'
              }
              className="w-full min-h-[44px] px-3.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-[#EA580C]"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
          </label>

          <div className="space-y-1">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {language === 'ar' ? 'المبلغ (د.ع)' : 'Amount (IQD)'}
            </span>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                autoComplete="off"
                value={txAmount}
                onChange={(e) => setTxAmount(e.target.value)}
                placeholder="5000"
                className="flex-1 min-h-[44px] px-3.5 rounded-xl border text-sm font-bold tabular-nums outline-none focus:ring-2 focus:ring-[#EA580C]"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              />
              <button
                type="button"
                onClick={() => setNumpadForTxAmount(true)}
                className="min-h-[44px] px-3 rounded-xl border text-xs font-bold"
                style={{
                  backgroundColor: 'var(--accent-tint)',
                  borderColor: 'var(--accent-tint-border)',
                  color: '#FB923C',
                }}
              >
                000
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={!txTitle.trim() || !(parseInt(txAmount, 10) > 0)}
            className="w-full min-h-[46px] rounded-2xl text-sm font-bold text-white disabled:opacity-50"
            style={{ backgroundColor: '#EA580C' }}
          >
            {txType === 'income'
              ? language === 'ar'
                ? 'حفظ الإيداع'
                : 'Save Deposit'
              : language === 'ar'
                ? 'حفظ الصرفية'
                : 'Save Expense'}
          </button>
        </form>
      </ModalSheet>

      {/* Modal: Transparency Summary Sheet */}
      <ModalSheet
        isOpen={transparencyOpen}
        onClose={() => setTransparencyOpen(false)}
        title={language === 'ar' ? 'كشف الشفافية المالية' : 'Transparency Summary'}
        maxWidthClass="max-w-md"
      >
        <div className="p-5 space-y-4">
          <pre
            className="p-3.5 rounded-2xl border text-xs leading-relaxed whitespace-pre-wrap font-sans"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
            }}
          >
            {transparencyText}
          </pre>

          <div className="space-y-2">
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard?.writeText(transparencyText);
                onNotify(
                  language === 'ar' ? 'تم نسخ كشف الشفافية لتليغرام' : 'Transparency report copied',
                  'success'
                );
                setTransparencyOpen(false);
              }}
              className="w-full min-h-[46px] rounded-2xl text-sm font-bold text-white flex items-center justify-center gap-2"
              style={{ backgroundColor: '#EA580C' }}
            >
              <Copy className="w-4 h-4" />
              <span>
                {language === 'ar' ? 'نسخ الكشف لتليغرام' : 'Copy Transparency Summary'}
              </span>
            </button>

            {onOpenOfficialFinanceReport && (
              <button
                type="button"
                onClick={() => {
                  setTransparencyOpen(false);
                  onOpenOfficialFinanceReport();
                }}
                className="w-full min-h-[44px] rounded-2xl border text-xs font-bold flex items-center justify-center gap-2"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <FileSpreadsheet className="w-4 h-4 text-[#EA580C]" />
                <span>
                  {language === 'ar'
                    ? 'توليد بطاقة الشفافية الرسمية (PDF / PNG)'
                    : 'Open Official Financial Card (PDF / PNG)'}
                </span>
              </button>
            )}
          </div>
        </div>
      </ModalSheet>

      {/* Numpad for New Event Amount */}
      <NumpadSheet
        isOpen={numpadForNewEventAmount}
        onClose={() => setNumpadForNewEventAmount(false)}
        language={language}
        title={language === 'ar' ? 'المبلغ المطلوب لكل طالب' : 'Required Amount'}
        initialAmount={parseInt(newEventAmount, 10) || 0}
        onConfirm={(val) => setNewEventAmount(String(val))}
      />

      {/* Bottom Sheet: Wallet Ledger */}
      <ModalSheet
        isOpen={ledgerOpen}
        onClose={() => setLedgerOpen(false)}
        title={
          language === 'ar'
            ? `سجل حركات الصندوق (${walletTransactions.length})`
            : `Wallet Ledger (${walletTransactions.length})`
        }
        maxWidthClass="max-w-md"
      >
        <div className="p-5 space-y-2.5">
          {walletTransactions.length === 0 ? (
            <div className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
              {language === 'ar'
                ? 'لا توجد حركات مسجلة في الصندوق بعد'
                : 'No wallet transactions recorded yet'}
            </div>
          ) : (
            <div className="space-y-2 max-h-[55dvh] overflow-y-auto">
              {[...walletTransactions].reverse().map((tx) => {
                const isExpense = tx.type === 'expense';
                return (
                  <div
                    key={tx.id}
                    className="px-3 py-2.5 rounded-xl border flex items-center justify-between gap-2"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                          isExpense
                            ? 'bg-red-500/15 text-red-400'
                            : 'bg-emerald-500/15 text-emerald-400'
                        }`}
                      >
                        {isExpense ? (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowDownLeft className="w-3.5 h-3.5" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{tx.title}</div>
                        <div className="text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          {new Date(tx.createdAt).toLocaleDateString(
                            language === 'ar' ? 'ar-IQ' : 'en-US'
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-xs font-extrabold tabular-nums ${
                          isExpense ? 'text-red-400' : 'text-emerald-400'
                        }`}
                      >
                        {isExpense ? '-' : '+'}
                        {formatCurrencyIQD(tx.amount, language, privacyHidden)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteTransaction(tx.id)}
                        aria-label="Delete transaction"
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-red-400 hover:bg-red-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </ModalSheet>

      {/* Numpad for Wallet Tx Amount */}
      <NumpadSheet
        isOpen={numpadForTxAmount}
        onClose={() => setNumpadForTxAmount(false)}
        language={language}
        title={language === 'ar' ? 'مبلغ الحركة المالية' : 'Transaction Amount'}
        initialAmount={parseInt(txAmount, 10) || 0}
        onConfirm={(val) => setTxAmount(String(val))}
      />
    </div>
  );
};
