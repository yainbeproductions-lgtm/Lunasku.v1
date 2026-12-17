import test from 'node:test';
import assert from 'node:assert/strict';
import type {Debt} from '../types/debt';
import {formatDateID, formatRupiah} from './formatters';
import {
  calculateDebtSummary,
  getBillingStatus,
  simulateCustomPayment,
  splitPaymentAmount,
} from './debtMath';
import {calculateStrategyPlan} from './strategyMath';
import {buildActiveReminders} from './reminders';

function makeDebt(overrides: Partial<Debt> = {}): Debt {
  return {
    id: 'd-1',
    lenderName: 'Bank Mandiri KTA',
    type: 'bank',
    initialPrincipal: 12_000_000,
    remainingBalance: 12_000_000,
    interestRate: 1,
    ratePeriod: 'bulan',
    interestType: 'flat',
    tenorMonths: 12,
    startDate: '2026-12-01',
    dueDay: 15,
    minimumPayment: 0,
    lateFeeType: 'nominal',
    lateFeeValue: 50_000,
    notes: '',
    payments: [],
    createdAt: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

test('formatters format Rupiah and DD/MM/YYYY dates accurately', () => {
  assert.equal(formatRupiah(1_500_000), 'Rp 1.500.000');
  assert.equal(formatRupiah(0), 'Rp 0');
  assert.equal(formatRupiah(-250_000), '-Rp 250.000');
  assert.equal(formatDateID('2026-12-14'), '14/12/2026');
});

test('flat interest debt calculates monthly payment, schedule, and formula correctly', () => {
  const debt = makeDebt({
    initialPrincipal: 12_000_000,
    remainingBalance: 12_000_000,
    interestRate: 1,
    ratePeriod: 'bulan',
    interestType: 'flat',
    tenorMonths: 12,
  });

  const summary = calculateDebtSummary(debt, '2026-12-14');
  // 12jt / 12 = 1jt principal + 120rb interest = 1.120.000/month
  assert.equal(summary.currentInterest, 120_000);
  assert.equal(summary.calculatedMonthlyPayment, 1_120_000);
  assert.equal(summary.estimatedMonthsLeft, 12);
  assert.equal(summary.totalRemainingInterest, 1_440_000);
  assert.equal(summary.totalRemainingPayment, 13_440_000);
  assert.equal(summary.schedule[11].remainingBalance, 0);
});

test('effective declining interest reduces interest each month', () => {
  const debt = makeDebt({
    initialPrincipal: 10_000_000,
    remainingBalance: 10_000_000,
    interestRate: 24,
    ratePeriod: 'tahun', // 2% per month
    interestType: 'efektif',
    tenorMonths: 10,
  });

  const summary = calculateDebtSummary(debt, '2026-12-14');
  assert.equal(summary.currentInterest, 200_000);
  assert.ok(summary.schedule.length === 10);
  assert.ok(summary.schedule[1].interest < summary.schedule[0].interest);
  assert.equal(summary.schedule[summary.schedule.length - 1].remainingBalance, 0);
});

test('zero interest debt has zero interest and exact division', () => {
  const debt = makeDebt({
    initialPrincipal: 5_000_000,
    remainingBalance: 5_000_000,
    interestRate: 0,
    interestType: 'tanpa_bunga',
    tenorMonths: 5,
  });
  const summary = calculateDebtSummary(debt, '2026-12-14');
  assert.equal(summary.currentInterest, 0);
  assert.equal(summary.calculatedMonthlyPayment, 1_000_000);
  assert.equal(summary.totalRemainingInterest, 0);
  assert.equal(summary.estimatedMonthsLeft, 5);
});

test('custom payment simulator computes faster payoff and interest saved', () => {
  const debt = makeDebt({
    initialPrincipal: 10_000_000,
    remainingBalance: 10_000_000,
    interestRate: 2,
    ratePeriod: 'bulan',
    interestType: 'efektif',
    tenorMonths: 12,
    minimumPayment: 945_596,
  });

  const sim = simulateCustomPayment(debt, 2_000_000, '2026-12-14');
  assert.equal(sim.feasible, true);
  assert.ok(sim.monthsToPayoff < 12);
  assert.ok(sim.interestSaved > 0);

  const tooLow = simulateCustomPayment(debt, 150_000, '2026-12-14');
  assert.equal(tooLow.feasible, false);
});

test('billing status detects H-7, H-3, H-1, H-0, Telat with late fee, and Paid cycles', () => {
  const today = '2026-12-14';

  const overdueDebt = makeDebt({dueDay: 10, lateFeeType: 'nominal', lateFeeValue: 75_000});
  const overdueStatus = getBillingStatus(overdueDebt, today);
  assert.equal(overdueStatus.status, 'telat');
  assert.equal(overdueStatus.daysOverdue, 4);
  assert.equal(overdueStatus.lateFee, 75_000);

  const h0Debt = makeDebt({dueDay: 14});
  assert.equal(getBillingStatus(h0Debt, today).reminderBucket, 'H-0');

  const h1Debt = makeDebt({dueDay: 15});
  assert.equal(getBillingStatus(h1Debt, today).reminderBucket, 'H-1');

  const h3Debt = makeDebt({dueDay: 17});
  assert.equal(getBillingStatus(h3Debt, today).reminderBucket, 'H-3');

  const h7Debt = makeDebt({dueDay: 21});
  assert.equal(getBillingStatus(h7Debt, today).reminderBucket, 'H-7');

  const paidThisMonthDebt = makeDebt({
    dueDay: 10,
    payments: [
      {
        id: 'p-1',
        date: '2026-12-09',
        amount: 1_120_000,
        principalPaid: 1_000_000,
        interestPaid: 120_000,
        lateFeePaid: 0,
        notes: 'Lunas Desember',
      },
    ],
  });
  const paidStatus = getBillingStatus(paidThisMonthDebt, today);
  assert.equal(paidStatus.paidThisCycle, true);
  assert.equal(paidStatus.status, 'aman');
});

test('splitPaymentAmount reduces remaining balance after late fee and interest', () => {
  const debt = makeDebt({
    initialPrincipal: 10_000_000,
    remainingBalance: 5_000_000,
    interestRate: 2,
    ratePeriod: 'bulan',
    interestType: 'efektif',
  });
  const split = splitPaymentAmount(debt, 1_150_000, 50_000);
  // Late fee: 50.000, Interest (2% of 5jt): 100.000, Principal: 1.000.000
  assert.equal(split.lateFeePaid, 50_000);
  assert.equal(split.interestPaid, 100_000);
  assert.equal(split.principalPaid, 1_000_000);
  assert.equal(split.newRemainingBalance, 4_000_000);
});

test('Avalanche saves at least as much or more interest than Snowball', () => {
  const highRateLarge = makeDebt({
    id: 'high-rate',
    lenderName: 'Pinjol Cepat',
    initialPrincipal: 8_000_000,
    remainingBalance: 8_000_000,
    interestRate: 4,
    ratePeriod: 'bulan',
    interestType: 'efektif',
    tenorMonths: 12,
    minimumPayment: 900_000,
  });

  const lowRateSmall = makeDebt({
    id: 'low-rate',
    lenderName: 'Koperasi Kantor',
    initialPrincipal: 3_000_000,
    remainingBalance: 3_000_000,
    interestRate: 0.8,
    ratePeriod: 'bulan',
    interestType: 'efektif',
    tenorMonths: 12,
    minimumPayment: 300_000,
  });

  const avalanche = calculateStrategyPlan([highRateLarge, lowRateSmall], 2_500_000, 'avalanche', '2026-12-14');
  const snowball = calculateStrategyPlan([highRateLarge, lowRateSmall], 2_500_000, 'snowball', '2026-12-14');

  assert.equal(avalanche.feasible, true);
  assert.equal(snowball.feasible, true);
  assert.ok(avalanche.totalInterest <= snowball.totalInterest);
  assert.equal(snowball.payoffOrder[0].debtId, 'low-rate');
  assert.equal(avalanche.payoffOrder[0].debtId, 'high-rate');
});

test('buildActiveReminders sorts overdue and H-0 before H-1/H-3/H-7', () => {
  const d1 = makeDebt({id: 'd1', lenderName: 'Tagihan H-7', dueDay: 21});
  const d2 = makeDebt({id: 'd2', lenderName: 'Tagihan Telat', dueDay: 10});
  const d3 = makeDebt({id: 'd3', lenderName: 'Tagihan H-1', dueDay: 15});
  const reminders = buildActiveReminders([d1, d2, d3], '2026-12-14');
  assert.equal(reminders.length, 3);
  assert.equal(reminders[0].bucket, 'TELAT');
  assert.equal(reminders[1].bucket, 'H-1');
  assert.equal(reminders[2].bucket, 'H-7');
});

test('paid-off debt summary shows clean lunas formula breakdown', () => {
  const paidDebt = makeDebt({remainingBalance: 0});
  const summary = calculateDebtSummary(paidDebt, '2026-12-14');
  assert.equal(summary.currentInterest, 0);
  assert.match(summary.formulaBreakdown, /sudah lunas/i);
});

test('reminder preferences filter H-7, H-3, H-1, and master toggle accurately', () => {
  const d1 = makeDebt({id: 'd1', lenderName: 'Tagihan H-7', dueDay: 21});
  const d2 = makeDebt({id: 'd2', lenderName: 'Tagihan H-3', dueDay: 17});
  const d3 = makeDebt({id: 'd3', lenderName: 'Tagihan H-1', dueDay: 15});

  const onlyH1 = buildActiveReminders([d1, d2, d3], '2026-12-14', {
    enabled: true,
    h7: false,
    h3: false,
    h1: true,
  });
  assert.equal(onlyH1.length, 1);
  assert.equal(onlyH1[0].bucket, 'H-1');

  const disabled = buildActiveReminders([d1, d2, d3], '2026-12-14', {
    enabled: false,
    h7: true,
    h3: true,
    h1: true,
  });
  assert.equal(disabled.length, 0);
});

import {
  buildDocumentFilename,
  buildDocumentPdf,
  createInvoiceFromDebt,
  createMonthlyReminderDoc,
  createReceiptFromPayment,
  createReminderDocFromDebt,
  getNextInvoiceNumber,
} from './invoices';
import {parseBackupJson} from './storage';

test('document numbering increments sequentially and creates Invoice, Bukti (BYR), Pengingat (PNG), and Bulanan (PNB)', () => {
  const debt = makeDebt({
    id: 'inv-d1',
    lenderName: 'Kartu Kredit BCA',
    dueDay: 18,
    tenorMonths: 12,
  });
  const inv1 = createInvoiceFromDebt(debt, [], '2026-12-14', 'Budi Santoso');
  assert.equal(inv1.invoiceNumber, 'INV-2026-001');
  assert.equal(inv1.kind, 'invoice');
  assert.equal(inv1.status, 'Belum Lunas');
  assert.equal(inv1.userName, 'Budi Santoso');
  assert.equal(
    buildDocumentFilename(inv1),
    'Invoice-INV-2026-001-KartuKreditBCA.pdf'
  );

  const nextNum = getNextInvoiceNumber([inv1], 'invoice', '2026');
  assert.equal(nextNum, 'INV-2026-002');

  const receipt = createReceiptFromPayment(
    {
      ...debt,
      remainingBalance: 0,
      payments: [
        {
          id: 'p-1',
          date: '2026-12-14',
          time: '14:30',
          amount: 12_120_000,
          principalPaid: 12_000_000,
          interestPaid: 120_000,
          lateFeePaid: 0,
          paymentMethod: 'Transfer Bank',
          installmentNumber: 1,
          remainingBefore: 12_000_000,
          remainingAfter: 0,
          notes: 'Pelunasan penuh',
        },
      ],
    },
    {
      id: 'p-1',
      date: '2026-12-14',
      time: '14:30',
      amount: 12_120_000,
      principalPaid: 12_000_000,
      interestPaid: 120_000,
      lateFeePaid: 0,
      paymentMethod: 'Transfer Bank',
      installmentNumber: 1,
      remainingBefore: 12_000_000,
      remainingAfter: 0,
      notes: 'Pelunasan penuh',
    },
    [inv1],
    '2026-12-14',
    'Budi Santoso'
  );
  assert.equal(receipt.invoiceNumber, 'BYR-2026-001');
  assert.equal(receipt.kind, 'kuitansi');
  assert.equal(receipt.status, 'Lunas');
  assert.equal(receipt.stampLabel, 'Hutang Lunas');
  assert.equal(receipt.remainingBefore, 12_000_000);
  assert.equal(
    buildDocumentFilename(receipt),
    'Bukti-BYR-2026-001-KartuKreditBCA.pdf'
  );

  const png = createReminderDocFromDebt(
    makeDebt({id: 'd-late', lenderName: 'Shopee PayLater', dueDay: 10}),
    [inv1, receipt],
    '2026-12-14',
    'Budi Santoso'
  );
  assert.equal(png.invoiceNumber, 'PNG-2026-001');
  assert.equal(png.kind, 'pengingat');
  assert.equal(png.countdownLabel, 'Telat 4 hari');
  assert.equal(png.status, 'Telat');

  const pnb = createMonthlyReminderDoc(
    [
      makeDebt({id: 'd-20', lenderName: 'Hutang B', dueDay: 20}),
      makeDebt({id: 'd-05', lenderName: 'Hutang A', dueDay: 5}),
    ],
    2026,
    12,
    [inv1, receipt, png],
    '2026-12-14',
    'Budi Santoso'
  );
  assert.equal(pnb.invoiceNumber, 'PNB-2026-001');
  assert.equal(pnb.monthlyBills?.length, 2);
  assert.equal(pnb.monthlyBills?.[0].lenderName, 'Hutang A');
  assert.equal(pnb.monthlyBills?.[1].lenderName, 'Hutang B');
});

test('all 4 PDF document types fit strictly on 1 A4 page even with many rows', () => {
  const manyPayments = Array.from({length: 30}, (_, idx) => ({
    id: `pay-${idx}`,
    date: `2026-${String((idx % 12) + 1).padStart(2, '0')}-10`,
    amount: 1_120_000,
    principalPaid: 1_000_000,
    interestPaid: 120_000,
    lateFeePaid: 0,
    paymentMethod: 'Transfer Bank',
    notes: `Cicilan ke-${idx + 1} catatan cukup panjang untuk memastikan auto-fit berfungsi baik`,
  }));

  const heavyDebt = makeDebt({
    id: 'heavy',
    lenderName: 'Bank Mandiri KTA Panjang Sekali',
    payments: manyPayments,
    notes: 'Catatan pinjaman yang cukup panjang untuk menguji pembungkusan teks agar tidak melampaui satu halaman A4.',
  });

  const inv = createInvoiceFromDebt(heavyDebt, [], '2026-12-14', 'Budi Santoso');
  assert.equal(buildDocumentPdf(inv).doc.getNumberOfPages(), 1);

  const byr = createReceiptFromPayment(
    heavyDebt,
    manyPayments[0],
    [inv],
    '2026-12-14',
    'Budi Santoso'
  );
  assert.equal(byr.stampLabel, 'Cicilan Lunas');
  assert.equal(buildDocumentPdf(byr).doc.getNumberOfPages(), 1);

  const png = createReminderDocFromDebt(heavyDebt, [inv, byr], '2026-12-14', 'Budi Santoso');
  assert.equal(buildDocumentPdf(png).doc.getNumberOfPages(), 1);

  const manyDebts = Array.from({length: 25}, (_, i) =>
    makeDebt({id: `md-${i}`, lenderName: `Pinjaman Aktif ${i + 1}`, dueDay: (i % 28) + 1})
  );
  const pnb = createMonthlyReminderDoc(manyDebts, 2026, 12, [], '2026-12-14', 'Budi Santoso');
  assert.equal(buildDocumentPdf(pnb).doc.getNumberOfPages(), 1);
});

import {mapFirebaseAuthError} from '../firebase/authErrors';
import {sanitizeFirestoreId} from '../firebase/idUtils';

test('parseBackupJson validates backup JSON structure safely', () => {
  const bad = parseBackupJson('not json');
  assert.equal(bad.valid, false);

  const missingDebts = parseBackupJson(JSON.stringify({app: 'LunasKu'}));
  assert.equal(missingDebts.valid, false);

  const good = parseBackupJson(
    JSON.stringify({
      app: 'LunasKu',
      version: '1.2.0',
      debts: [makeDebt()],
      invoices: [],
      userDisplayName: 'Budi',
    })
  );
  assert.equal(good.valid, true);
  assert.equal(good.data?.debts.length, 1);
  assert.equal(good.data?.userDisplayName, 'Budi');
});

test('mapFirebaseAuthError returns clear Indonesian messages for common auth errors', () => {
  assert.match(
    mapFirebaseAuthError({code: 'auth/wrong-password'}),
    /Email atau password salah/i
  );
  assert.match(
    mapFirebaseAuthError({code: 'auth/email-already-in-use'}),
    /Email sudah terdaftar/i
  );
  assert.match(
    mapFirebaseAuthError({code: 'auth/network-request-failed'}),
    /Tidak ada koneksi internet/i
  );
  assert.match(
    mapFirebaseAuthError({code: 'auth/requires-recent-login'}),
    /keluar lalu masuk kembali/i
  );
});

test('sanitizeFirestoreId normalizes invalid characters and enforces 128-char limit', () => {
  assert.equal(sanitizeFirestoreId('debt:bca/123'), 'debt-bca-123');
  const longId = 'a'.repeat(200);
  const sanitized = sanitizeFirestoreId(longId);
  assert.equal(sanitized.length, 128);
  assert.match(sanitized, /^[a-zA-Z0-9_-]+$/);
  assert.match(sanitizeFirestoreId(''), /^id-\d+$/);
});

import type {SavingsEntry} from '../types/savings';
import {
  buildSavingsBalanceTimeline,
  buildSavingsBarSeries,
  computeSavingsStreak,
  computeSavingsSummary,
  computeSavingsTargetProgress,
  validateSavingsInput,
} from './savingsMath';
import {buildSavingsSummaryPdf} from './savingsPdf';

function makeSaving(overrides: Partial<SavingsEntry> = {}): SavingsEntry {
  return {
    id: 'sav-1',
    date: '2026-12-14',
    kind: 'deposit',
    amount: 20_000,
    label: 'Untuk cicilan BCA',
    notes: 'sisa uang makan',
    createdAt: '2026-12-14T10:00:00Z',
    ...overrides,
  };
}

test('validateSavingsInput rejects non-positive amounts and invalid dates in Indonesian', () => {
  const zeroDep = validateSavingsInput({
    date: '2026-12-14',
    amount: 0,
    kind: 'deposit',
  });
  assert.equal(zeroDep.valid, false);
  assert.match(zeroDep.error || '', /lebih dari Rp 0/i);

  const zeroWit = validateSavingsInput({
    date: '2026-12-14',
    amount: -5000,
    kind: 'withdrawal',
  });
  assert.equal(zeroWit.valid, false);
  assert.match(zeroWit.error || '', /penarikan/i);

  const badDate = validateSavingsInput({
    date: 'invalid',
    amount: 10_000,
    kind: 'deposit',
  });
  assert.equal(badDate.valid, false);

  assert.equal(
    validateSavingsInput({date: '2026-12-14', amount: 10_000, kind: 'deposit'}).valid,
    true
  );
});

test('computeSavingsSummary calculates net balance, month deposits, today deposits, and daily average', () => {
  const entries: SavingsEntry[] = [
    makeSaving({id: 's1', date: '2026-11-30', kind: 'deposit', amount: 50_000}),
    makeSaving({id: 's2', date: '2026-12-12', kind: 'deposit', amount: 30_000}),
    makeSaving({id: 's3', date: '2026-12-14', kind: 'deposit', amount: 20_000}),
    makeSaving({id: 's4', date: '2026-12-14', kind: 'withdrawal', amount: 5_000}),
  ];

  const summary = computeSavingsSummary(entries, '2026-12-14');
  assert.equal(summary.totalDeposits, 100_000);
  assert.equal(summary.totalWithdrawals, 5_000);
  assert.equal(summary.balance, 95_000);
  assert.equal(summary.monthDeposits, 50_000);
  assert.equal(summary.monthWithdrawals, 5_000);
  assert.equal(summary.todayDeposits, 20_000);
  assert.equal(summary.todayWithdrawals, 5_000);
  assert.equal(summary.hasDepositToday, true);
  // 2026-11-30 to 2026-12-14 inclusive = 15 days -> 100.000 / 15 = 6667
  assert.equal(summary.averagePerDay, 6_667);
});

test('computeSavingsStreak handles consecutive days, yesterday grace, broken streaks, and longest streak', () => {
  const streakWithToday = computeSavingsStreak(
    [
      makeSaving({id: 'a', date: '2026-12-12'}),
      makeSaving({id: 'b', date: '2026-12-13'}),
      makeSaving({id: 'c', date: '2026-12-14'}),
    ],
    '2026-12-14'
  );
  assert.equal(streakWithToday.currentStreak, 3);
  assert.equal(streakWithToday.longestStreak, 3);
  assert.equal(streakWithToday.hasDepositToday, true);

  // Grace period if yesterday was saved and today hasn't been logged yet
  const streakYesterdayGrace = computeSavingsStreak(
    [
      makeSaving({id: 'a', date: '2026-12-12'}),
      makeSaving({id: 'b', date: '2026-12-13'}),
    ],
    '2026-12-14'
  );
  assert.equal(streakYesterdayGrace.currentStreak, 2);
  assert.equal(streakYesterdayGrace.hasDepositToday, false);

  // Broken streak if last deposit was 2 days ago, while preserving longestStreak
  const brokenStreak = computeSavingsStreak(
    [
      makeSaving({id: 'x1', date: '2026-12-01'}),
      makeSaving({id: 'x2', date: '2026-12-02'}),
      makeSaving({id: 'x3', date: '2026-12-03'}),
      makeSaving({id: 'x4', date: '2026-12-04'}),
      makeSaving({id: 'y1', date: '2026-12-11'}),
    ],
    '2026-12-14'
  );
  assert.equal(brokenStreak.currentStreak, 0);
  assert.equal(brokenStreak.longestStreak, 4);
});

test('computeSavingsTargetProgress computes empty target, daily requirement, and achieved state', () => {
  const noTarget = computeSavingsTargetProgress(
    50_000,
    {amount: 0, targetDate: ''},
    '2026-12-14'
  );
  assert.equal(noTarget.hasTarget, false);

  const noDate = computeSavingsTargetProgress(
    50_000,
    {amount: 200_000, targetDate: ''},
    '2026-12-14'
  );
  assert.equal(noDate.hasTarget, true);
  assert.equal(noDate.progressPct, 25);
  assert.equal(noDate.neededPerDay, null);

  const withDate = computeSavingsTargetProgress(
    20_000,
    {amount: 120_000, targetDate: '2026-12-24'},
    '2026-12-14'
  );
  assert.equal(withDate.remainingAmount, 100_000);
  assert.equal(withDate.daysLeft, 10);
  assert.equal(withDate.neededPerDay, 10_000);
  assert.equal(withDate.isAchieved, false);

  const achieved = computeSavingsTargetProgress(
    150_000,
    {amount: 100_000, targetDate: '2026-12-24'},
    '2026-12-14'
  );
  assert.equal(achieved.isAchieved, true);
  assert.equal(achieved.progressPct, 100);
  assert.equal(achieved.neededPerDay, 0);
});

test('buildSavingsBarSeries and buildSavingsBalanceTimeline generate accurate series', () => {
  const entries: SavingsEntry[] = [
    makeSaving({id: '1', date: '2026-12-10', kind: 'deposit', amount: 20_000}),
    makeSaving({id: '2', date: '2026-12-14', kind: 'deposit', amount: 30_000}),
    makeSaving({id: '3', date: '2026-12-14', kind: 'withdrawal', amount: 5_000}),
  ];

  const dailyBars = buildSavingsBarSeries(entries, '2026-12-14', 'daily');
  assert.equal(dailyBars.length, 14);
  assert.equal(dailyBars[dailyBars.length - 1].depositAmount, 30_000);
  assert.equal(dailyBars[dailyBars.length - 1].withdrawalAmount, 5_000);

  const weeklyBars = buildSavingsBarSeries(entries, '2026-12-14', 'weekly');
  assert.equal(weeklyBars.length, 8);
  assert.equal(weeklyBars[weeklyBars.length - 1].depositAmount, 50_000);
  assert.equal(weeklyBars[weeklyBars.length - 1].withdrawalAmount, 5_000);

  const timeline = buildSavingsBalanceTimeline(entries);
  assert.equal(timeline.length, 2);
  assert.equal(timeline[0].balance, 20_000);
  assert.equal(timeline[1].balance, 45_000);
});

test('buildSavingsSummaryPdf stays strictly on 1 A4 page even with 35 entries', () => {
  const manyEntries: SavingsEntry[] = Array.from({length: 35}, (_, i) =>
    makeSaving({
      id: `sav-${i}`,
      date: `2026-12-${String((i % 28) + 1).padStart(2, '0')}`,
      kind: i % 6 === 0 ? 'withdrawal' : 'deposit',
      amount: 15_000 + i * 1_000,
      label: `Label Tabungan ${i + 1}`,
      notes: `Catatan panjang untuk transaksi ke-${i + 1} agar ringkas`,
    })
  );

  const {doc, filename} = buildSavingsSummaryPdf({
    entries: manyEntries,
    monthKey: '2026-12',
    target: {amount: 1_000_000, targetDate: '2026-12-31'},
    todayIso: '2026-12-14',
    userName: 'Budi Santoso',
  });

  assert.equal(filename, 'Tabungan-12-2026.pdf');
  assert.equal(doc.getNumberOfPages(), 1);
});

test('parseBackupJson preserves savings, savingsTarget, and savingsReminder', () => {
  const parsed = parseBackupJson(
    JSON.stringify({
      app: 'LunasKu',
      version: '1.2.0',
      debts: [makeDebt()],
      invoices: [],
      savings: [makeSaving()],
      savingsTarget: {amount: 500_000, targetDate: '2026-12-31'},
      savingsReminder: {enabled: false, time: '20:30'},
    })
  );

  assert.equal(parsed.valid, true);
  assert.equal(parsed.data?.savings?.length, 1);
  assert.equal(parsed.data?.savings?.[0].label, 'Untuk cicilan BCA');
  assert.equal(parsed.data?.savingsTarget?.amount, 500_000);
  assert.equal(parsed.data?.savingsReminder?.enabled, false);
  assert.equal(parsed.data?.savingsReminder?.time, '20:30');
});

import {filterAndSortDebts} from './debtListUtils';

test('filterAndSortDebts filters by search query and status tab accurately', () => {
  const debts: Debt[] = [
    makeDebt({
      id: 'd-bank',
      lenderName: 'BCA Kartu Kredit',
      type: 'kartu_kredit',
      remainingBalance: 4_000_000,
      dueDay: 10, // telat on 2026-12-14
    }),
    makeDebt({
      id: 'd-pinjol',
      lenderName: 'Kredivo PayLater',
      type: 'paylater',
      remainingBalance: 2_000_000,
      dueDay: 20, // aktif
    }),
    makeDebt({
      id: 'd-lunas',
      lenderName: 'Koperasi Kantor',
      type: 'koperasi',
      remainingBalance: 0,
      dueDay: 5,
    }),
  ];

  assert.equal(
    filterAndSortDebts(debts, {
      query: 'kartu kredit',
      filter: 'semua',
      sortField: 'dueDay',
      sortDir: 'asc',
      todayIso: '2026-12-14',
    }).length,
    1
  );

  assert.equal(
    filterAndSortDebts(debts, {
      query: '',
      filter: 'telat',
      sortField: 'dueDay',
      sortDir: 'asc',
      todayIso: '2026-12-14',
    }).map((r) => r.debt.id)[0],
    'd-bank'
  );

  assert.equal(
    filterAndSortDebts(debts, {
      query: '',
      filter: 'lunas',
      sortField: 'dueDay',
      sortDir: 'asc',
      todayIso: '2026-12-14',
    }).map((r) => r.debt.id)[0],
    'd-lunas'
  );

  assert.equal(
    filterAndSortDebts(debts, {
      query: '',
      filter: 'aktif',
      sortField: 'dueDay',
      sortDir: 'asc',
      todayIso: '2026-12-14',
    }).length,
    2
  );
});

test('filterAndSortDebts sorts by remainingBalance, lenderName, interestRate, and dueDay priority', () => {
  const debts: Debt[] = [
    makeDebt({
      id: 'd-mid',
      lenderName: 'Mandiri KTA',
      remainingBalance: 6_000_000,
      initialPrincipal: 12_000_000, // 50%
      interestRate: 12,
      ratePeriod: 'tahun', // 1%/bln
      dueDay: 22,
    }),
    makeDebt({
      id: 'd-high',
      lenderName: 'AdaKami Pinjol',
      remainingBalance: 9_000_000,
      initialPrincipal: 10_000_000, // 10%
      interestRate: 3,
      ratePeriod: 'bulan', // 3%/bln
      dueDay: 10, // overdue on 2026-12-14
    }),
    makeDebt({
      id: 'd-zero',
      lenderName: 'Pinjaman Kakak',
      remainingBalance: 1_500_000,
      initialPrincipal: 6_000_000, // 75%
      interestType: 'tanpa_bunga',
      interestRate: 0,
      dueDay: 25,
    }),
  ];

  const byBalanceDesc = filterAndSortDebts(debts, {
    query: '',
    filter: 'semua',
    sortField: 'remainingBalance',
    sortDir: 'desc',
    todayIso: '2026-12-14',
  });
  assert.deepEqual(
    byBalanceDesc.map((r) => r.debt.id),
    ['d-high', 'd-mid', 'd-zero']
  );

  const byNameAsc = filterAndSortDebts(debts, {
    query: '',
    filter: 'semua',
    sortField: 'lenderName',
    sortDir: 'asc',
    todayIso: '2026-12-14',
  });
  assert.deepEqual(
    byNameAsc.map((r) => r.debt.id),
    ['d-high', 'd-mid', 'd-zero']
  );

  const byRateDesc = filterAndSortDebts(debts, {
    query: '',
    filter: 'semua',
    sortField: 'interestRate',
    sortDir: 'desc',
    todayIso: '2026-12-14',
  });
  assert.deepEqual(
    byRateDesc.map((r) => r.debt.id),
    ['d-high', 'd-mid', 'd-zero']
  );

  const byProgressDesc = filterAndSortDebts(debts, {
    query: '',
    filter: 'semua',
    sortField: 'progress',
    sortDir: 'desc',
    todayIso: '2026-12-14',
  });
  assert.deepEqual(
    byProgressDesc.map((r) => r.debt.id),
    ['d-zero', 'd-mid', 'd-high']
  );
});



