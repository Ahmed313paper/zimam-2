import { FinanceEvent, Language, Student, WalletTransaction } from '../types/zimam';

export interface PaymentOutcome {
  status: 'unpaid' | 'partial' | 'paid' | 'overpaid';
  paidAmount: number;
  changeOwed: number;
  remainingDue: number;
}

export function calculatePaymentOutcome(
  amountPaid: number,
  requiredAmount: number
): PaymentOutcome {
  const paid = Math.max(0, Math.round(amountPaid));
  const req = Math.max(0, Math.round(requiredAmount));

  if (paid === 0) {
    return { status: 'unpaid', paidAmount: 0, changeOwed: 0, remainingDue: req };
  }
  if (paid < req) {
    return {
      status: 'partial',
      paidAmount: paid,
      changeOwed: 0,
      remainingDue: req - paid,
    };
  }
  if (paid === req) {
    return { status: 'paid', paidAmount: paid, changeOwed: 0, remainingDue: 0 };
  }
  return {
    status: 'overpaid',
    paidAmount: paid,
    changeOwed: paid - req,
    remainingDue: 0,
  };
}

export interface EventStats {
  totalStudents: number;
  expectedTotal: number;
  actualCollectedNet: number;
  remainingToCollect: number;
  totalChangeOwed: number;
  unpaidCount: number;
  partialCount: number;
  changePendingCount: number;
  paidFullCount: number;
}

export function computeEventStats(
  event: FinanceEvent,
  students: Student[]
): EventStats {
  const totalStudents = students.length;
  const req = Math.max(0, event.amountPerStudent);
  const expectedTotal = totalStudents * req;

  let actualCollectedNet = 0;
  let totalChangeOwed = 0;
  let unpaidCount = 0;
  let partialCount = 0;
  let changePendingCount = 0;
  let paidFullCount = 0;

  for (const st of students) {
    const rec = event.payments[st.id];
    const paid = rec ? Math.max(0, rec.paidAmount) : 0;
    const netContribution = Math.min(paid, req);
    actualCollectedNet += netContribution;

    if (paid === 0) {
      unpaidCount += 1;
    } else if (paid < req) {
      partialCount += 1;
    } else {
      paidFullCount += 1;
    }

    if (rec && rec.changeOwed > 0 && !rec.changeReturned) {
      totalChangeOwed += rec.changeOwed;
      changePendingCount += 1;
    }
  }

  return {
    totalStudents,
    expectedTotal,
    actualCollectedNet,
    remainingToCollect: Math.max(0, expectedTotal - actualCollectedNet),
    totalChangeOwed,
    unpaidCount,
    partialCount,
    changePendingCount,
    paidFullCount,
  };
}

export function computeWalletBalance(txs: WalletTransaction[]): number {
  let balance = 0;
  for (const tx of txs) {
    if (tx.type === 'expense') {
      balance -= tx.amount;
    } else {
      balance += tx.amount;
    }
  }
  return balance;
}

export interface CashDrawerBreakdown {
  walletBalance: number;
  unsweptEventsCollected: number;
  unreturnedChangeOwed: number;
  expectedCashInHand: number;
}

export function computeCashDrawerExpected(
  txs: WalletTransaction[],
  events: FinanceEvent[],
  students: Student[]
): CashDrawerBreakdown {
  const walletBalance = computeWalletBalance(txs);
  let unsweptEventsCollected = 0;
  let unreturnedChangeOwed = 0;

  for (const ev of events) {
    const stats = computeEventStats(ev, students);
    if (!ev.sweptToWallet) {
      unsweptEventsCollected += stats.actualCollectedNet;
    }
    unreturnedChangeOwed += stats.totalChangeOwed;
  }

  return {
    walletBalance,
    unsweptEventsCollected,
    unreturnedChangeOwed,
    expectedCashInHand: walletBalance + unsweptEventsCollected + unreturnedChangeOwed,
  };
}

export function formatCurrencyIQD(
  amount: number,
  language: Language,
  privacyHidden?: boolean
): string {
  if (privacyHidden) {
    return language === 'ar' ? '•••• د.ع' : '•••• IQD';
  }
  const formatted = Math.round(amount).toLocaleString('en-US');
  return language === 'ar' ? `${formatted} د.ع` : `${formatted} IQD`;
}

export function formatUnpaidListForTelegram(
  event: FinanceEvent,
  students: Student[],
  language: Language
): string | null {
  const req = event.amountPerStudent;
  const rows: string[] = [];

  for (const st of students) {
    const rec = event.payments[st.id];
    const paid = rec ? rec.paidAmount : 0;
    if (paid < req) {
      const idx = rows.length + 1;
      if (paid > 0) {
        const rem = formatCurrencyIQD(req - paid, language);
        rows.push(
          language === 'ar'
            ? `${idx}. ${st.fullName} (متبقي ${rem})`
            : `${idx}. ${st.fullName} (due ${rem})`
        );
      } else {
        rows.push(`${idx}. ${st.fullName}`);
      }
    }
  }

  if (rows.length === 0) return null;

  const header =
    language === 'ar'
      ? `💰 قائمة المتبقين للدفع — ${event.title} (${formatCurrencyIQD(req, language)})`
      : `💰 Pending Payments — ${event.title} (${formatCurrencyIQD(req, language)})`;

  return [header, '━━━━━━━━━━━━━━', ...rows].join('\n');
}

export function formatTransparencySummary(
  walletBalance: number,
  totalChangeOwed: number,
  txs: WalletTransaction[],
  events: FinanceEvent[],
  students: Student[],
  language: Language
): string {
  const totalExpenses = txs
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);
  const totalInflows = txs
    .filter((t) => t.type !== 'expense')
    .reduce((sum, t) => sum + t.amount, 0);

  const lines: string[] = [];
  if (language === 'ar') {
    lines.push('📊 كشف الشفافية المالية — صندوق الدفعة');
    lines.push('━━━━━━━━━━━━━━━━━━━━');
    lines.push(`• الرصيد الحالي في الصندوق: ${formatCurrencyIQD(walletBalance, 'ar')}`);
    lines.push(`• إجمالي الإيرادات والترحيلات: ${formatCurrencyIQD(totalInflows, 'ar')}`);
    lines.push(`• إجمالي المصروفات: ${formatCurrencyIQD(totalExpenses, 'ar')}`);
    if (totalChangeOwed > 0) {
      lines.push(`• بواقي بذمة الممثل للطلاب: ${formatCurrencyIQD(totalChangeOwed, 'ar')}`);
    }
    if (events.length > 0) {
      lines.push('');
      lines.push('📌 حملات الجباية:');
      for (const ev of events) {
        const st = computeEventStats(ev, students);
        lines.push(
          `- ${ev.title}: ${st.paidFullCount}/${st.totalStudents} دافع (${formatCurrencyIQD(
            st.actualCollectedNet,
            'ar'
          )})`
        );
      }
    }
    if (txs.length > 0) {
      lines.push('');
      lines.push('🧾 آخر الحركات:');
      for (const tx of [...txs].slice(-5).reverse()) {
        const sign = tx.type === 'expense' ? '-' : '+';
        lines.push(`- ${tx.title}: ${sign}${formatCurrencyIQD(tx.amount, 'ar')}`);
      }
    }
  } else {
    lines.push('📊 Financial Transparency Summary — Class Wallet');
    lines.push('━━━━━━━━━━━━━━━━━━━━');
    lines.push(`• Current Wallet Balance: ${formatCurrencyIQD(walletBalance, 'en')}`);
    lines.push(`• Total Inflows & Sweeps: ${formatCurrencyIQD(totalInflows, 'en')}`);
    lines.push(`• Total Expenses: ${formatCurrencyIQD(totalExpenses, 'en')}`);
    if (totalChangeOwed > 0) {
      lines.push(`• Unreturned Change Owed: ${formatCurrencyIQD(totalChangeOwed, 'en')}`);
    }
    if (events.length > 0) {
      lines.push('');
      lines.push('📌 Collection Events:');
      for (const ev of events) {
        const st = computeEventStats(ev, students);
        lines.push(
          `- ${ev.title}: ${st.paidFullCount}/${st.totalStudents} paid (${formatCurrencyIQD(
            st.actualCollectedNet,
            'en'
          )})`
        );
      }
    }
    if (txs.length > 0) {
      lines.push('');
      lines.push('🧾 Recent Entries:');
      for (const tx of [...txs].slice(-5).reverse()) {
        const sign = tx.type === 'expense' ? '-' : '+';
        lines.push(`- ${tx.title}: ${sign}${formatCurrencyIQD(tx.amount, 'en')}`);
      }
    }
  }

  return lines.join('\n');
}
