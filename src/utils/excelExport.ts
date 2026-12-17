import * as XLSX from 'xlsx';
import type {Debt} from '../types/debt';
import type {SavingsEntry, SavingsTarget} from '../types/savings';
import {calculateDebtSummary, getBillingStatus} from './debtMath';
import {
  computeSavingsStreak,
  computeSavingsSummary,
} from './savingsMath';
import {
  DEBT_TYPE_LABELS,
  INTEREST_TYPE_LABELS,
  formatDateID,
  getTodayISO,
} from './formatters';

function buildSavingsRows(entries: SavingsEntry[]) {
  const sorted = [...entries].sort((a, b) => {
    const cmp = b.date.localeCompare(a.date);
    if (cmp !== 0) return cmp;
    return b.createdAt.localeCompare(a.createdAt);
  });

  return sorted.map((e) => ({
    Tanggal: formatDateID(e.date),
    Jenis: e.kind === 'deposit' ? 'Setoran (+)' : 'Penarikan (-)',
    'Jumlah (Rp)': e.amount,
    Label: e.label || '-',
    Catatan: e.notes || '-',
  }));
}

export function exportDebtsToExcel(
  debts: Debt[],
  savings: SavingsEntry[] = []
): string {
  const today = getTodayISO();
  const wb = XLSX.utils.book_new();

  // Sheet 1: Ringkasan Daftar Hutang
  const debtRows = debts.map((d) => {
    const summary = calculateDebtSummary(d, today);
    const billing = getBillingStatus(d, today);
    const paidPrincipal = Math.max(0, d.initialPrincipal - d.remainingBalance);
    const progressPct =
      d.initialPrincipal > 0
        ? Math.round((paidPrincipal / d.initialPrincipal) * 100)
        : 100;

    return {
      'Pemberi Pinjaman': d.lenderName,
      Jenis: DEBT_TYPE_LABELS[d.type],
      'Pokok Awal (Rp)': d.initialPrincipal,
      'Sisa Hutang (Rp)': d.remainingBalance,
      'Progres (%)': `${progressPct}%`,
      'Jenis Bunga': INTEREST_TYPE_LABELS[d.interestType],
      'Suku Bunga': `${d.interestRate}% / ${d.ratePeriod}`,
      'Bunga Berjalan/Bln (Rp)': summary.currentInterest,
      'Cicilan Minimum (Rp)': d.minimumPayment,
      'Estimasi Cicilan/Bln (Rp)': summary.effectiveMonthlyPayment,
      'Total Akan Dibayar (Rp)': summary.totalRemainingPayment,
      'Total Sisa Bunga (Rp)': summary.totalRemainingInterest,
      'Tanggal Mulai': formatDateID(d.startDate),
      'Jatuh Tempo Tgl': d.dueDay,
      'Status Tagihan': billing.statusLabel,
      'Denda Telat Saat Ini (Rp)': billing.lateFee,
      'Estimasi Lunas': d.remainingBalance <= 0 ? 'Sudah Lunas' : formatDateID(summary.estimatedPayoffDate),
      Catatan: d.notes || '-',
    };
  });

  const wsDebts = XLSX.utils.json_to_sheet(
    debtRows.length > 0
      ? debtRows
      : [{'Pemberi Pinjaman': 'Belum ada data hutang'}]
  );
  wsDebts['!cols'] = [
    {wch: 24}, {wch: 18}, {wch: 18}, {wch: 18}, {wch: 12}, {wch: 22},
    {wch: 16}, {wch: 20}, {wch: 18}, {wch: 22}, {wch: 22}, {wch: 20},
    {wch: 14}, {wch: 14}, {wch: 24}, {wch: 20}, {wch: 16}, {wch: 30},
  ];
  XLSX.utils.book_append_sheet(wb, wsDebts, 'Daftar Hutang');

  // Sheet 2: Riwayat Pembayaran
  const paymentRows: Record<string, string | number>[] = [];
  for (const d of debts) {
    for (const p of d.payments) {
      paymentRows.push({
        Tanggal: formatDateID(p.date),
        'Pemberi Pinjaman': d.lenderName,
        'Total Bayar (Rp)': p.amount,
        'Pokok Terbayar (Rp)': p.principalPaid,
        'Bunga Terbayar (Rp)': p.interestPaid,
        'Denda Terbayar (Rp)': p.lateFeePaid,
        Catatan: p.notes || '-',
      });
    }
  }
  paymentRows.sort((a, b) => String(b.Tanggal).localeCompare(String(a.Tanggal)));

  const wsPayments = XLSX.utils.json_to_sheet(
    paymentRows.length > 0
      ? paymentRows
      : [{Tanggal: '-', 'Pemberi Pinjaman': 'Belum ada riwayat pembayaran'}]
  );
  wsPayments['!cols'] = [
    {wch: 14}, {wch: 24}, {wch: 18}, {wch: 18}, {wch: 18}, {wch: 18}, {wch: 30},
  ];
  XLSX.utils.book_append_sheet(wb, wsPayments, 'Riwayat Pembayaran');

  // Sheet 3: Catatan Tabungan Harian (terpisah dari hutang)
  const savingsRows = buildSavingsRows(savings);
  const wsSavings = XLSX.utils.json_to_sheet(
    savingsRows.length > 0
      ? savingsRows
      : [{Tanggal: '-', Jenis: 'Belum ada catatan tabungan'}]
  );
  wsSavings['!cols'] = [
    {wch: 14}, {wch: 16}, {wch: 18}, {wch: 24}, {wch: 32},
  ];
  XLSX.utils.book_append_sheet(wb, wsSavings, 'Catatan Tabungan');

  const filename = `LunasKu-Laporan-Hutang-${formatDateID(today).replace(/\//g, '-')}.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}

export function exportSavingsToExcel(
  entries: SavingsEntry[],
  target: SavingsTarget,
  todayIso: string = getTodayISO()
): string {
  const wb = XLSX.utils.book_new();
  const summary = computeSavingsSummary(entries, todayIso);
  const streak = computeSavingsStreak(entries, todayIso);

  const summaryRows = [
    {Metrik: 'Saldo Terkumpul Saat Ini (Rp)', Nilai: summary.balance},
    {Metrik: 'Total Masuk Bulan Ini (Rp)', Nilai: summary.monthDeposits},
    {Metrik: 'Total Penarikan Bulan Ini (Rp)', Nilai: summary.monthWithdrawals},
    {Metrik: 'Total Setoran Hari Ini (Rp)', Nilai: summary.todayDeposits},
    {Metrik: 'Rata-rata Setoran per Hari (Rp)', Nilai: summary.averagePerDay},
    {Metrik: 'Streak Hari Berturut-turut', Nilai: `${streak.currentStreak} hari`},
    {
      Metrik: 'Target Tabungan (Rp)',
      Nilai: target.amount > 0 ? target.amount : 'Tidak dipasang',
    },
    {
      Metrik: 'Tanggal Target',
      Nilai: target.targetDate ? formatDateID(target.targetDate) : '-',
    },
  ];

  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary['!cols'] = [{wch: 34}, {wch: 24}];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan Tabungan');

  const rows = buildSavingsRows(entries);
  const wsHistory = XLSX.utils.json_to_sheet(
    rows.length > 0 ? rows : [{Tanggal: '-', Jenis: 'Belum ada catatan tabungan'}]
  );
  wsHistory['!cols'] = [
    {wch: 14}, {wch: 16}, {wch: 18}, {wch: 24}, {wch: 32},
  ];
  XLSX.utils.book_append_sheet(wb, wsHistory, 'Riwayat Tabungan');

  const filename = `LunasKu-Catatan-Tabungan-${formatDateID(todayIso).replace(/\//g, '-')}.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}

