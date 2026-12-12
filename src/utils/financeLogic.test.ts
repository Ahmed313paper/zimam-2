import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePaymentOutcome,
  computeCashDrawerExpected,
  computeEventStats,
  computeWalletBalance,
  formatCurrencyIQD,
  formatUnpaidListForTelegram,
} from './financeLogic';
import { FinanceEvent, Student, WalletTransaction } from '../types/zimam';

const mockStudents: Student[] = [
  {
    id: 's1',
    sectionId: 'sec_main',
    fullName: 'أحمد علي',
    normalizedName: 'احمد علي',
    uniEmail: '',
    personalEmail: '',
    phone: '',
    notes: '',
    orderIndex: 0,
    createdAt: 1,
  },
  {
    id: 's2',
    sectionId: 'sec_main',
    fullName: 'سارة محمد',
    normalizedName: 'سارة محمد',
    uniEmail: '',
    personalEmail: '',
    phone: '',
    notes: '',
    orderIndex: 1,
    createdAt: 2,
  },
  {
    id: 's3',
    sectionId: 'sec_main',
    fullName: 'مصطفى حسن',
    normalizedName: 'مصطفى حسن',
    uniEmail: '',
    personalEmail: '',
    phone: '',
    notes: '',
    orderIndex: 2,
    createdAt: 3,
  },
];

test('calculatePaymentOutcome handles partial, exact, and overpayment', () => {
  assert.deepEqual(calculatePaymentOutcome(0, 3000), {
    status: 'unpaid',
    paidAmount: 0,
    changeOwed: 0,
    remainingDue: 3000,
  });

  assert.deepEqual(calculatePaymentOutcome(1500, 3000), {
    status: 'partial',
    paidAmount: 1500,
    changeOwed: 0,
    remainingDue: 1500,
  });

  assert.deepEqual(calculatePaymentOutcome(3000, 3000), {
    status: 'paid',
    paidAmount: 3000,
    changeOwed: 0,
    remainingDue: 0,
  });

  assert.deepEqual(calculatePaymentOutcome(5000, 3000), {
    status: 'overpaid',
    paidAmount: 5000,
    changeOwed: 2000,
    remainingDue: 0,
  });
});

test('computeEventStats and computeCashDrawerExpected reconcile physical cash accurately', () => {
  const event: FinanceEvent = {
    id: 'ev1',
    sectionId: 'sec_main',
    title: 'طباعة ملازم',
    amountPerStudent: 3000,
    createdAt: 10,
    sweptToWallet: false,
    payments: {
      s1: { paidAmount: 3000, changeOwed: 0, changeReturned: false, updatedAt: 11 }, // +3000
      s2: { paidAmount: 5000, changeOwed: 2000, changeReturned: false, updatedAt: 12 }, // net 3000 + 2000 change owed
      s3: { paidAmount: 1500, changeOwed: 0, changeReturned: false, updatedAt: 13 }, // partial +1500
    },
  };

  const stats = computeEventStats(event, mockStudents);
  assert.equal(stats.expectedTotal, 9000);
  assert.equal(stats.actualCollectedNet, 7500);
  assert.equal(stats.remainingToCollect, 1500);
  assert.equal(stats.totalChangeOwed, 2000);
  assert.equal(stats.paidFullCount, 2);
  assert.equal(stats.partialCount, 1);
  assert.equal(stats.unpaidCount, 0);
  assert.equal(stats.changePendingCount, 1);

  const txs: WalletTransaction[] = [
    { id: 'w1', sectionId: 'sec_main', type: 'income', title: 'رصيد سابق', amount: 10000, createdAt: 1 },
    { id: 'w2', sectionId: 'sec_main', type: 'expense', title: 'ورق', amount: 1000, createdAt: 2 },
  ];

  assert.equal(computeWalletBalance(txs), 9000);

  // Expected cash = 9000 (wallet) + 7500 (unswept net) + 2000 (unreturned change) = 18500
  const drawerBeforeSweep = computeCashDrawerExpected(txs, [event], mockStudents);
  assert.equal(drawerBeforeSweep.expectedCashInHand, 18500);

  // Now sweep the 7500 net into wallet
  const sweptEvent: FinanceEvent = { ...event, sweptToWallet: true };
  const txsAfterSweep: WalletTransaction[] = [
    ...txs,
    { id: 'w3', sectionId: 'sec_main', type: 'sweep', title: 'ترحيل', amount: 7500, eventId: 'ev1', createdAt: 20 },
  ];
  // Expected cash stays 18500 (16500 wallet + 0 unswept + 2000 unreturned change)
  const drawerAfterSweep = computeCashDrawerExpected(txsAfterSweep, [sweptEvent], mockStudents);
  assert.equal(drawerAfterSweep.expectedCashInHand, 18500);
});

test('formatCurrencyIQD masks amounts when privacyHidden is enabled', () => {
  assert.equal(formatCurrencyIQD(5000, 'ar', false), '5,000 د.ع');
  assert.equal(formatCurrencyIQD(5000, 'ar', true), '•••• د.ع');
  assert.equal(formatCurrencyIQD(5000, 'en', true), '•••• IQD');
});

test('formatUnpaidListForTelegram lists unpaid and partial balances', () => {
  const event: FinanceEvent = {
    id: 'ev1',
    sectionId: 'sec_main',
    title: 'تبرع مكتبة',
    amountPerStudent: 3000,
    createdAt: 10,
    sweptToWallet: false,
    payments: {
      s1: { paidAmount: 3000, changeOwed: 0, changeReturned: false, updatedAt: 11 },
      s3: { paidAmount: 1000, changeOwed: 0, changeReturned: false, updatedAt: 12 },
    },
  };

  const msg = formatUnpaidListForTelegram(event, mockStudents, 'ar');
  assert.ok(msg);
  assert.ok(!msg.includes('أحمد علي'));
  assert.ok(msg.includes('سارة محمد'));
  assert.ok(msg.includes('مصطفى حسن (متبقي 2,000 د.ع)'));
});
