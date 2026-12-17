import React, {useMemo, useState} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BellRing,
  Calculator,
  CheckCircle2,
  Edit3,
  FileText,
  History,
  Plus,
  Receipt,
  Trash2,
} from 'lucide-react';
import type {Debt, PaymentRecord} from '../types/debt';
import {
  calculateDebtSummary,
  getBillingStatus,
  simulateCustomPayment,
} from '../utils/debtMath';
import {
  DEBT_TYPE_LABELS,
  INTEREST_TYPE_LABELS,
  formatDateID,
  formatRupiah,
  parseNumericInput,
} from '../utils/formatters';

interface DebtDetailViewProps {
  debt: Debt;
  todayIso: string;
  invoiceCountForDebt?: number;
  onBack: () => void;
  onEdit: (debt: Debt) => void;
  onDeleteRequest: (debt: Debt) => void;
  onOpenPay: (debt: Debt) => void;
  onCreateInvoice: (debt: Debt) => void;
  onCreateReminderDoc: (debt: Debt) => void;
  onOpenInvoiceHistory: (debtId?: string) => void;
  onViewPaymentReceipt: (debt: Debt, payment: PaymentRecord) => void;
}

export const DebtDetailView: React.FC<DebtDetailViewProps> = ({
  debt,
  todayIso,
  invoiceCountForDebt = 0,
  onBack,
  onEdit,
  onDeleteRequest,
  onOpenPay,
  onCreateInvoice,
  onCreateReminderDoc,
  onOpenInvoiceHistory,
  onViewPaymentReceipt,
}) => {
  const summary = useMemo(
    () => calculateDebtSummary(debt, todayIso),
    [debt, todayIso]
  );
  const billing = useMemo(
    () => getBillingStatus(debt, todayIso),
    [debt, todayIso]
  );

  const [simPayment, setSimPayment] = useState<number>(() =>
    Math.round(summary.effectiveMonthlyPayment * 1.5) || 1_500_000
  );
  const [showAllSchedule, setShowAllSchedule] = useState(false);

  const simulation = useMemo(
    () => simulateCustomPayment(debt, simPayment, todayIso),
    [debt, simPayment, todayIso]
  );

  const isPaidOff = debt.remainingBalance <= 0;
  const paidPct =
    debt.initialPrincipal > 0
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round(
              ((debt.initialPrincipal - debt.remainingBalance) /
                debt.initialPrincipal) *
                100
            )
          )
        )
      : 100;

  const displayedSchedule = showAllSchedule
    ? summary.schedule
    : summary.schedule.slice(0, 12);

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Kembali ke daftar"
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
              {debt.lenderName}
            </h1>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              {DEBT_TYPE_LABELS[debt.type]} · {INTEREST_TYPE_LABELS[debt.interestType]} ·{' '}
              {debt.interestType === 'tanpa_bunga'
                ? '0%'
                : `${debt.interestRate}% / ${debt.ratePeriod}`}{' '}
              · Mulai {formatDateID(debt.startDate)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isPaidOff && (
            <button
              type="button"
              onClick={() => onOpenPay(debt)}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-sky-700 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-800 whitespace-nowrap dark:bg-sky-600 dark:hover:bg-sky-500"
            >
              <Plus className="h-4 w-4" />
              <span>Catat Pembayaran</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onCreateInvoice(debt)}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-sm font-semibold text-sky-800 hover:bg-sky-100 whitespace-nowrap dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/60"
          >
            <FileText className="h-4 w-4" />
            <span>Buat Invoice</span>
          </button>
          {!isPaidOff && (
            <button
              type="button"
              onClick={() => onCreateReminderDoc(debt)}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-100 whitespace-nowrap dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-900/60"
            >
              <BellRing className="h-4 w-4" />
              <span>Unduh Pengingat PDF</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenInvoiceHistory(debt.id)}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <History className="h-4 w-4" />
            <span>Riwayat Dokumen{invoiceCountForDebt > 0 ? ` (${invoiceCountForDebt})` : ''}</span>
          </button>
          <button
            type="button"
            onClick={() => onEdit(debt)}
            aria-label={`Ubah data ${debt.lenderName}`}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Edit3 className="h-4 w-4" />
            <span>Ubah</span>
          </button>
          <button
            type="button"
            onClick={() => onDeleteRequest(debt)}
            aria-label={`Hapus ${debt.lenderName}`}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-sm font-medium text-red-600 hover:bg-red-50 whitespace-nowrap dark:border-red-900/70 dark:bg-slate-900 dark:text-red-400 dark:hover:bg-red-950/50"
          >
            <Trash2 className="h-4 w-4" />
            <span>Hapus</span>
          </button>
        </div>
      </div>

      {/* Status Alert (Overdue / Paid Off) */}
      {isPaidOff ? (
        <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/45 dark:text-emerald-200">
          <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-700 dark:text-emerald-400" />
          <div>
            <p className="font-display text-sm font-bold">
              Hutang Ini Sudah Lunas
            </p>
            <p className="text-xs text-emerald-800 dark:text-emerald-300">
              Seluruh pokok pinjaman telah dilunasi. Anda tetap dapat melihat riwayat pembayaran atau mengunduh kuitansi di bawah.
            </p>
          </div>
        </div>
      ) : billing.status === 'telat' ? (
        <div className="flex flex-col gap-2 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-900 sm:flex-row sm:items-center sm:justify-between dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-200">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
            <div>
              <p className="font-display text-sm font-bold">
                Tagihan Terlambat {billing.daysOverdue} Hari (Jatuh Tempo{' '}
                {formatDateID(billing.currentDueDate)})
              </p>
              <p className="mt-0.5 text-xs text-red-800 dark:text-red-300">
                Denda otomatis terhitung:{' '}
                <strong className="font-mono tabular-nums">
                  {formatRupiah(billing.lateFee)}
                </strong>{' '}
                (
                {debt.lateFeeType === 'persen'
                  ? `${debt.lateFeeValue}% dari cicilan`
                  : 'denda nominal tetap'}
                ).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenPay(debt)}
            className="min-h-[44px] rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap shrink-0 dark:bg-red-600 dark:hover:bg-red-500"
          >
            Bayar Sekarang
          </button>
        </div>
      ) : null}

      {/* Main Financial Summary Grid */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Sisa Hutang / Pokok Awal</p>
          <p className="mt-1.5 font-mono text-lg font-bold text-slate-900 tabular-nums sm:text-xl dark:text-slate-100">
            {formatRupiah(debt.remainingBalance)}
          </p>
          <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
            dari {formatRupiah(debt.initialPrincipal)} ({paidPct}% lunas)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Bunga Berjalan / Bulan</p>
          <p className="mt-1.5 font-mono text-lg font-bold text-sky-800 tabular-nums sm:text-xl dark:text-sky-400">
            {formatRupiah(summary.currentInterest)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Jatuh tempo tgl {debt.dueDay} tiap bulan
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Cicilan per Bulan</p>
          <p className="mt-1.5 font-mono text-lg font-bold text-slate-900 tabular-nums sm:text-xl dark:text-slate-100">
            {isPaidOff ? 'Rp 0' : formatRupiah(summary.effectiveMonthlyPayment)}
          </p>
          <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
            Minimum: {formatRupiah(debt.minimumPayment)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total Akan Dibayar</p>
          <p className="mt-1.5 font-mono text-lg font-bold text-slate-900 tabular-nums sm:text-xl dark:text-slate-100">
            {formatRupiah(summary.totalRemainingPayment)}
          </p>
          <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
            Sisa bunga: {formatRupiah(summary.totalRemainingInterest)}
          </p>
        </div>
      </div>

      {/* Formula Card + Simulator Side by Side on Desktop */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Rumus Perhitungan */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
            Cara Menghitung & Rumus Bunga
          </h2>
          <div className="mt-3 rounded-xl bg-slate-50 p-4 text-sm dark:bg-slate-800/70">
            <p className="font-semibold text-sky-900 dark:text-sky-300">{summary.formulaTitle}</p>
            <p className="mt-2 font-mono text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              {summary.formulaExpression}
            </p>
            <p className="mt-3 border-t border-slate-200 pt-3 text-xs leading-relaxed text-slate-700 dark:border-slate-700 dark:text-slate-300">
              {summary.formulaBreakdown}
            </p>
          </div>
          {debt.notes && (
            <div className="mt-4 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-semibold text-slate-800 dark:text-slate-200">Catatan: </span>
              {debt.notes}
            </div>
          )}
        </section>

        {/* Kalkulator Simulasi */}
        <section className="rounded-2xl border border-sky-200 bg-sky-50/50 p-5 lg:col-span-7 dark:border-sky-800/70 dark:bg-sky-950/35">
          <div className="flex items-center gap-2 text-sky-900 dark:text-sky-300">
            <Calculator className="h-5 w-5" />
            <h2 className="font-display text-base font-bold">
              Kalkulator Simulasi Pelunasan Cepat
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            &ldquo;Kalau saya bayar Rp X per bulan, kapan lunas dan berapa bunga yang dibayar?&rdquo;
          </p>

          {isPaidOff ? (
            <p className="mt-4 text-sm font-medium text-emerald-700 dark:text-emerald-400">
              Hutang ini sudah lunas sehingga tidak memerlukan simulasi tambahan.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label
                    htmlFor="sim-monthly-input"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Simulasi Bayar per Bulan (Rp)
                  </label>
                  <input
                    id="sim-monthly-input"
                    type="text"
                    inputMode="numeric"
                    value={simPayment > 0 ? simPayment.toLocaleString('id-ID') : ''}
                    onChange={(e) => setSimPayment(parseNumericInput(e.target.value))}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono text-base font-bold text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  {[
                    {label: '+25%', mult: 1.25},
                    {label: '+50%', mult: 1.5},
                    {label: '2× Lipat', mult: 2},
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        setSimPayment(
                          Math.round(summary.effectiveMonthlyPayment * preset.mult)
                        )
                      }
                      className="min-h-[44px] rounded-xl border border-sky-200 bg-white px-3.5 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100 whitespace-nowrap dark:border-sky-800 dark:bg-slate-900 dark:text-sky-300 dark:hover:bg-slate-800"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {!simulation.feasible ? (
                <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs font-medium text-red-700 dark:bg-red-950/60 dark:text-red-300">
                  {simulation.reason}
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl bg-white p-3 dark:bg-slate-900">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Perkiraan Lunas</p>
                    <p className="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums dark:text-slate-100">
                      {formatDateID(simulation.payoffDate)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white p-3 dark:bg-slate-900">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Durasi</p>
                    <p className="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums dark:text-slate-100">
                      {simulation.monthsToPayoff} bulan
                    </p>
                  </div>
                  <div className="rounded-xl bg-white p-3 dark:bg-slate-900">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Total Bunga</p>
                    <p className="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums dark:text-slate-100">
                      {formatRupiah(simulation.totalInterest)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-950/50">
                    <p className="text-[11px] text-emerald-800 dark:text-emerald-300">Bunga Dihemat</p>
                    <p className="mt-1 font-mono text-sm font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                      {formatRupiah(simulation.interestSaved)}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Jadwal Cicilan (Amortization Schedule) */}
      {!isPaidOff && summary.schedule.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                Jadwal Cicilan Bulanan
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Estimasi lunas pada {formatDateID(summary.estimatedPayoffDate)} ({summary.estimatedMonthsLeft} bulan tersisa)
              </p>
            </div>
            {summary.schedule.length > 12 && (
              <button
                type="button"
                onClick={() => setShowAllSchedule((v) => !v)}
                className="min-h-[40px] rounded-xl border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-sky-700 hover:bg-slate-50 dark:border-slate-700 dark:text-sky-400 dark:hover:bg-slate-800"
              >
                {showAllSchedule
                  ? 'Tampilkan 12 Bulan Pertama'
                  : `Tampilkan Semua (${summary.schedule.length} Bulan)`}
              </button>
            )}
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2.5 pr-3 font-semibold">Bln</th>
                  <th className="py-2.5 pr-3 font-semibold">Jatuh Tempo</th>
                  <th className="py-2.5 pr-3 text-right font-semibold">Cicilan</th>
                  <th className="py-2.5 pr-3 text-right font-semibold">Pokok</th>
                  <th className="py-2.5 pr-3 text-right font-semibold">Bunga</th>
                  <th className="py-2.5 text-right font-semibold">Sisa Hutang</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums dark:divide-slate-800">
                {displayedSchedule.map((row) => (
                  <tr key={row.monthIndex} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                    <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-400">{row.monthIndex}</td>
                    <td className="py-2.5 pr-3 text-slate-700 dark:text-slate-300">
                      {formatDateID(row.dueDate)}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-semibold text-slate-900 dark:text-slate-100">
                      {formatRupiah(row.payment)}
                    </td>
                    <td className="py-2.5 pr-3 text-right text-sky-700 dark:text-sky-400">
                      {formatRupiah(row.principal)}
                    </td>
                    <td className="py-2.5 pr-3 text-right text-slate-600 dark:text-slate-400">
                      {formatRupiah(row.interest)}
                    </td>
                    <td className="py-2.5 text-right font-semibold text-slate-900 dark:text-slate-100">
                      {formatRupiah(row.remainingBalance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Riwayat Pembayaran */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            Riwayat Pembayaran
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {debt.payments.length} transaksi
          </span>
        </div>

        {debt.payments.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
            Belum ada pembayaran yang dicatat untuk hutang ini.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
            {[...debt.payments]
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((p) => (
                <div
                  key={p.id}
                  className="flex flex-col gap-2.5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {formatDateID(p.date)} · {p.notes || 'Pembayaran cicilan'}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Pokok {formatRupiah(p.principalPaid)} · Bunga{' '}
                      {formatRupiah(p.interestPaid)}
                      {p.lateFeePaid > 0
                        ? ` · Denda ${formatRupiah(p.lateFeePaid)}`
                        : ''}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <p className="font-mono text-sm font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                      {formatRupiah(p.amount)}
                    </p>
                    <button
                      type="button"
                      onClick={() => onViewPaymentReceipt(debt, p)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Receipt className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400" />
                      <span>Unduh Bukti PDF</span>
                    </button>
                  </div>
                </div>
              ))}
          </div>
        )}
      </section>
    </div>
  );
};
