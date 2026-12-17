import React, {useMemo} from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  PiggyBank,
  Plus,
  TrendingDown,
} from 'lucide-react';
import type {Debt, ReminderPreferences} from '../types/debt';
import type {
  SavingsStreakInfo,
  SavingsSummary,
  SavingsTargetProgress,
} from '../utils/savingsMath';
import {calculateDebtSummary, getBillingStatus} from '../utils/debtMath';
import {
  DEBT_TYPE_LABELS,
  formatDateID,
  formatRupiah,
} from '../utils/formatters';
import {buildActiveReminders, DEFAULT_REMINDER_PREFS} from '../utils/reminders';
import {DebtProjectionChart} from './DebtProjectionChart';

interface DashboardViewProps {
  debts: Debt[];
  todayIso: string;
  reminderPrefs?: ReminderPreferences;
  savingsSummary?: SavingsSummary;
  savingsStreak?: SavingsStreakInfo;
  savingsTargetProgress?: SavingsTargetProgress;
  onOpenSavings?: () => void;
  onOpenDetail: (debtId: string) => void;
  onOpenPay: (debt: Debt) => void;
  onOpenAdd: () => void;
  onNavigateCalendar: () => void;
  onNavigateStrategy: () => void;
  onExportExcel: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  debts,
  todayIso,
  reminderPrefs = DEFAULT_REMINDER_PREFS,
  savingsSummary,
  savingsStreak,
  savingsTargetProgress,
  onOpenSavings,
  onOpenDetail,
  onOpenPay,
  onOpenAdd,
  onNavigateCalendar,
  onNavigateStrategy,
  onExportExcel,
}) => {
  const stats = useMemo(() => {
    const totalInitial = debts.reduce((s, d) => s + d.initialPrincipal, 0);
    const totalRemaining = debts.reduce((s, d) => s + d.remainingBalance, 0);
    const totalPaidPrincipal = Math.max(0, totalInitial - totalRemaining);
    const overallProgress =
      totalInitial > 0
        ? Math.min(100, Math.round((totalPaidPrincipal / totalInitial) * 100))
        : debts.length > 0
          ? 100
          : 0;

    let monthlyBillTotal = 0;
    let totalInterestAlreadyPaid = 0;

    const currentYearMonth = todayIso.slice(0, 7);

    const enriched = debts.map((debt) => {
      const summary = calculateDebtSummary(debt, todayIso);
      const billing = getBillingStatus(debt, todayIso);
      const paidThisMonth = debt.payments.some((p) =>
        p.date.startsWith(currentYearMonth)
      );

      for (const p of debt.payments) {
        totalInterestAlreadyPaid += p.interestPaid;
      }

      if (debt.remainingBalance > 0 && !paidThisMonth) {
        monthlyBillTotal +=
          Math.min(
            debt.remainingBalance + summary.currentInterest,
            summary.effectiveMonthlyPayment
          ) + billing.lateFee;
      }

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

      return {debt, summary, billing, paidThisMonth, paidPct};
    });

    const billsSorted = [...enriched].sort((a, b) => {
      const rank = (item: typeof a) => {
        if (item.debt.remainingBalance <= 0) return 4;
        if (item.billing.status === 'telat') return 0;
        if (item.billing.status === 'jatuh_tempo') return 1;
        if (item.billing.status === 'h_minus') return 2;
        if (item.paidThisMonth) return 3;
        return 2;
      };
      const ra = rank(a);
      const rb = rank(b);
      if (ra !== rb) return ra - rb;
      return a.billing.daysDiff - b.billing.daysDiff;
    });

    const activeCount = debts.filter((d) => d.remainingBalance > 0).length;
    const paidOffCount = debts.filter((d) => d.remainingBalance <= 0).length;

    return {
      totalInitial,
      totalRemaining,
      totalPaidPrincipal,
      overallProgress,
      monthlyBillTotal,
      totalInterestAlreadyPaid,
      billsSorted,
      activeCount,
      paidOffCount,
    };
  }, [debts, todayIso]);

  const reminders = useMemo(
    () => buildActiveReminders(debts, todayIso, reminderPrefs),
    [debts, todayIso, reminderPrefs]
  );

  return (
    <div className="space-y-6">
      {/* Header & Quick Utility Strip */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-3xl">
            Ringkasan Hutang Anda
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            <span>{stats.activeCount} hutang aktif</span>
            <span aria-hidden="true"> · </span>
            <span>{stats.paidOffCount} sudah lunas</span>
            <span aria-hidden="true"> · </span>
            <span>Per {formatDateID(todayIso)}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            <span>Ekspor Excel</span>
          </button>
          <button
            type="button"
            onClick={onOpenAdd}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-sky-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-sky-800 whitespace-nowrap shrink-0 md:hidden dark:bg-sky-600 dark:hover:bg-sky-500"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Hutang</span>
          </button>
        </div>
      </div>

      {/* Active Reminder Banner (H-7, H-3, H-1, H-0, Telat) */}
      {reminders.length > 0 && (
        <section
          aria-label="Pengingat tagihan terdekat"
          className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4 sm:p-5 dark:border-sky-800/70 dark:bg-sky-950/40"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-700 text-white dark:bg-sky-600">
                <Bell className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  {reminders.length} Pengingat Tagihan Perlu Perhatian
                </h2>
                <p className="mt-0.5 text-sm text-slate-700 dark:text-slate-300">
                  {reminders[0].title} — {reminders[0].body}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onNavigateCalendar}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-white px-4 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100/60 whitespace-nowrap shrink-0 dark:border-sky-700 dark:bg-slate-900 dark:text-sky-300 dark:hover:bg-slate-800"
            >
              <span>Lihat Kalender & Pengingat</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>
      )}

      {/* 3 Main KPI Cards */}
      <section aria-label="Metrik utama" className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Sisa Hutang
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums whitespace-nowrap md:text-[21px] lg:text-[25px] dark:text-slate-100">
            {formatRupiah(stats.totalRemaining)}
          </p>
          <div className="mt-3">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>Progres pelunasan keseluruhan</span>
              <span className="font-mono font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                {stats.overallProgress}%
              </span>
            </div>
            <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all duration-300 dark:bg-emerald-500"
                style={{width: `${stats.overallProgress}%`}}
              />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Sisa Tagihan Bulan Ini
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-sky-800 tabular-nums whitespace-nowrap md:text-[21px] lg:text-[25px] dark:text-sky-400">
            {formatRupiah(stats.monthlyBillTotal)}
          </p>
          <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">
            Cicilan belum terbayar pada bulan ini termasuk denda telat aktif.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 md:col-span-2 lg:col-span-1 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Bunga Sudah Dibayar
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums whitespace-nowrap md:text-[21px] lg:text-[25px] dark:text-slate-100">
            {formatRupiah(stats.totalInterestAlreadyPaid)}
          </p>
          <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">
            Pokok terbayar:{' '}
            <span className="font-mono font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
              {formatRupiah(stats.totalPaidPrincipal)}
            </span>
          </p>
        </div>
      </section>

      {/* Compact Uang Terkumpul (Catatan Tabungan Harian, terpisah dari hutang) */}
      {onOpenSavings && (
        <section
          aria-label="Uang Terkumpul"
          className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                <PiggyBank className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <button
                    type="button"
                    onClick={onOpenSavings}
                    className="rounded-md font-display text-sm font-bold text-slate-900 hover:text-emerald-700 dark:text-slate-100 dark:hover:text-emerald-400"
                  >
                    Uang Terkumpul
                  </button>
                  <span className="text-xs text-slate-400" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Catatan Tabungan Harian (terpisah dari hutang)
                  </span>
                </div>

                <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <button
                    type="button"
                    onClick={onOpenSavings}
                    className="rounded-md font-mono text-2xl font-bold text-emerald-700 tabular-nums hover:underline dark:text-emerald-400"
                  >
                    {formatRupiah(savingsSummary?.balance ?? 0)}
                  </button>
                  <span className="text-xs text-slate-600 dark:text-slate-400">
                    Hari ini:{' '}
                    <span className="font-mono font-semibold text-slate-800 tabular-nums dark:text-slate-200">
                      {formatRupiah(savingsSummary?.todayDeposits ?? 0)}
                    </span>
                    <span aria-hidden="true"> · </span>
                    Streak{' '}
                    <span className="font-mono font-semibold text-slate-800 tabular-nums dark:text-slate-200">
                      {savingsStreak?.currentStreak ?? 0} hari
                    </span>
                    {savingsTargetProgress?.hasTarget && (
                      <>
                        <span aria-hidden="true"> · </span>
                        Target{' '}
                        <span className="font-mono font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                          {savingsTargetProgress.progressPct}%
                        </span>
                      </>
                    )}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenSavings}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Catat Hari Ini</span>
            </button>
          </div>
        </section>
      )}

      {debts.length === 0 ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
            Belum Ada Catatan Hutang
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
            Mulai catat pinjaman bank, kartu kredit, paylater, atau keluarga untuk
            memantau bunga, jatuh tempo, dan rencana pelunasan tercepat.
          </p>
          <button
            type="button"
            onClick={onOpenAdd}
            className="mt-5 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-sky-700 px-6 py-3 text-sm font-semibold text-white hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Hutang Pertama</span>
          </button>
        </section>
      ) : (
        <>
          {/* 2-Column Main Desktop Grid: Projection Chart + Upcoming Bills */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  Grafik Sisa Hutang Bulan ke Bulan
                </h2>
                <button
                  type="button"
                  onClick={onNavigateStrategy}
                  className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-semibold text-sky-700 hover:text-sky-900 whitespace-nowrap dark:text-sky-400 dark:hover:text-sky-300"
                >
                  <TrendingDown className="h-4 w-4" />
                  <span>Percepat dengan Strategi</span>
                </button>
              </div>
              <DebtProjectionChart debts={debts} todayIso={todayIso} />
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  Daftar Tagihan Terdekat
                </h2>
                <button
                  type="button"
                  onClick={onNavigateCalendar}
                  className="min-h-[40px] text-xs font-semibold text-sky-700 hover:text-sky-900 whitespace-nowrap dark:text-sky-400 dark:hover:text-sky-300"
                >
                  Kalender
                </button>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {stats.billsSorted.map(({debt, summary, billing, paidThisMonth}) => {
                  const isPaidOff = debt.remainingBalance <= 0;
                  const isOverdue = billing.status === 'telat';
                  const isGreen = isPaidOff || paidThisMonth;

                  const amountToShow = isPaidOff
                    ? 0
                    : Math.min(
                        debt.remainingBalance + summary.currentInterest,
                        summary.effectiveMonthlyPayment
                      ) + billing.lateFee;

                  return (
                    <div
                      key={debt.id}
                      className="flex items-center justify-between gap-3 py-3.5 first:pt-1 last:pb-1"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenDetail(debt.id)}
                        className="min-w-0 flex-1 rounded-md text-left"
                      >
                        <p className="truncate font-display text-sm font-semibold text-slate-900 hover:text-sky-700 dark:text-slate-100 dark:hover:text-sky-400">
                          {debt.lenderName}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                          {isOverdue ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-red-600 dark:text-red-400">
                              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                              <span>
                                {billing.statusLabel}
                                {billing.lateFee > 0
                                  ? ` · Denda ${formatRupiah(billing.lateFee)}`
                                  : ''}
                              </span>
                            </span>
                          ) : isGreen ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              <span>
                                {isPaidOff ? 'Lunas' : 'Sudah bayar bulan ini'}
                              </span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-medium text-sky-800 dark:text-sky-400">
                              <Clock className="h-3.5 w-3.5 shrink-0" />
                              <span>{billing.statusLabel}</span>
                            </span>
                          )}
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-2.5">
                        {!isPaidOff && (
                          <div className="text-right">
                            <p
                              className={`font-mono text-sm font-bold tabular-nums ${
                                isOverdue
                                  ? 'text-red-600 dark:text-red-400'
                                  : isGreen
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {formatRupiah(amountToShow)}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Tgl {debt.dueDay}
                            </p>
                          </div>
                        )}
                        {!isPaidOff && (
                          <button
                            type="button"
                            onClick={() => onOpenPay(debt)}
                            aria-label={`Catat pembayaran ${debt.lenderName}`}
                            className={`min-h-[44px] rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                              isOverdue
                                ? 'bg-red-600 text-white hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500'
                                : isGreen
                                  ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60'
                                  : 'bg-sky-700 text-white hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500'
                            }`}
                          >
                            Bayar
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Progress Per Hutang */}
          <section aria-label="Progres pelunasan per hutang" className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                Progres Pelunasan Per Hutang
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Ketuk kartu untuk rincian bunga & simulasi
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {stats.billsSorted.map(({debt, summary, billing, paidPct}) => {
                const isPaidOff = debt.remainingBalance <= 0;
                const isOverdue = billing.status === 'telat';

                return (
                  <div
                    key={debt.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 transition-colors hover:border-sky-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-sky-700"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenDetail(debt.id)}
                          className="rounded-md text-left"
                        >
                          <h3 className="font-display text-base font-bold text-slate-900 hover:text-sky-700 dark:text-slate-100 dark:hover:text-sky-400">
                            {debt.lenderName}
                          </h3>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {DEBT_TYPE_LABELS[debt.type]} ·{' '}
                            {debt.interestType === 'tanpa_bunga'
                              ? 'Tanpa Bunga'
                              : `${debt.interestRate}%/${debt.ratePeriod}`}
                          </p>
                        </button>

                        {isPaidOff ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-4 w-4" />
                            <span>Lunas</span>
                          </span>
                        ) : isOverdue ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 dark:text-red-400">
                            <AlertCircle className="h-4 w-4" />
                            <span>Telat</span>
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-4 flex items-baseline justify-between gap-2">
                        <div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Sisa Hutang
                          </p>
                          <p className="font-mono text-lg font-bold text-slate-900 tabular-nums dark:text-slate-100">
                            {formatRupiah(debt.remainingBalance)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Dari Pokok Awal
                          </p>
                          <p className="font-mono text-xs font-medium text-slate-600 tabular-nums dark:text-slate-300">
                            {formatRupiah(debt.initialPrincipal)}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-500 dark:text-slate-400">Terbayar</span>
                          <span className="font-mono font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                            {paidPct}%
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              isPaidOff
                                ? 'bg-emerald-600 dark:bg-emerald-500'
                                : 'bg-sky-600 dark:bg-sky-500'
                            }`}
                            style={{width: `${paidPct}%`}}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3.5 dark:border-slate-800">
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {isPaidOff
                          ? 'Selesai dilunasi'
                          : `Cicilan ~${formatRupiah(summary.effectiveMonthlyPayment)}/bln`}
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenDetail(debt.id)}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold text-sky-700 hover:bg-sky-50 whitespace-nowrap dark:text-sky-400 dark:hover:bg-slate-800"
                      >
                        <span>Detail</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
};

