import React, {useMemo, useState} from 'react';
import {
  CheckCircle2,
  FileSpreadsheet,
  RotateCcw,
  ShieldCheck,
  Trash2,
  TrendingDown,
} from 'lucide-react';
import type {Debt, StrategyMode} from '../types/debt';
import {calculateStandardMonthlyPayment} from '../utils/debtMath';
import {calculateStrategyPlan} from '../utils/strategyMath';
import {formatDateID, formatRupiah, parseNumericInput} from '../utils/formatters';

interface StrategyExportViewProps {
  debts: Debt[];
  todayIso: string;
  budget: number;
  onBudgetChange: (val: number) => void;
  onExportExcel: () => void;
  onRequestResetSeed: () => void;
  onRequestClearAll: () => void;
}

export const StrategyExportView: React.FC<StrategyExportViewProps> = ({
  debts,
  todayIso,
  budget,
  onBudgetChange,
  onExportExcel,
  onRequestResetSeed,
  onRequestClearAll,
}) => {
  const [selectedMode, setSelectedMode] = useState<StrategyMode>('avalanche');
  const [showAllMonths, setShowAllMonths] = useState(false);

  const activeDebts = useMemo(
    () => debts.filter((d) => d.remainingBalance > 0),
    [debts]
  );

  const totalMinimum = useMemo(
    () =>
      activeDebts.reduce(
        (sum, d) =>
          sum +
          (d.minimumPayment > 0
            ? d.minimumPayment
            : calculateStandardMonthlyPayment(d)),
        0
      ),
    [activeDebts]
  );

  const effectiveBudget = budget > 0 ? budget : totalMinimum + 500_000;

  const avalanche = useMemo(
    () =>
      calculateStrategyPlan(activeDebts, effectiveBudget, 'avalanche', todayIso),
    [activeDebts, effectiveBudget, todayIso]
  );

  const snowball = useMemo(
    () =>
      calculateStrategyPlan(activeDebts, effectiveBudget, 'snowball', todayIso),
    [activeDebts, effectiveBudget, todayIso]
  );

  const activeResult = selectedMode === 'avalanche' ? avalanche : snowball;
  const interestDiff = snowball.totalInterest - avalanche.totalInterest;

  const displayedMonths = showAllMonths
    ? activeResult.monthlyPlan
    : activeResult.monthlyPlan.slice(0, 6);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
          Strategi Pelunasan & Ekspor Data
        </h1>
        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
          Bandingkan strategi Avalanche (bunga tertinggi dulu) vs Snowball (sisa terkecil dulu), lalu ekspor laporan Excel.
        </p>
      </div>

      {/* Budget Input Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex-1">
            <label
              htmlFor="strategy-budget-input"
              className="block text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              Total Anggaran Pelunasan Hutang per Bulan (Rp)
            </label>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Minimal sebesar total cicilan wajib saat ini:{' '}
              <span className="font-mono font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                {formatRupiah(totalMinimum)}
              </span>
            </p>
            <input
              id="strategy-budget-input"
              type="text"
              inputMode="numeric"
              value={effectiveBudget > 0 ? effectiveBudget.toLocaleString('id-ID') : ''}
              onChange={(e) => onBudgetChange(parseNumericInput(e.target.value))}
              className="mt-2 min-h-[48px] w-full max-w-md rounded-xl border border-slate-300 bg-white px-4 py-2.5 font-mono text-lg font-bold text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              {label: 'Minimum', val: totalMinimum},
              {label: '+Rp 500 Rb', val: totalMinimum + 500_000},
              {label: '+Rp 1 Jt', val: totalMinimum + 1_000_000},
              {label: '+Rp 2 Jt', val: totalMinimum + 2_000_000},
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => onBudgetChange(preset.val)}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {activeDebts.length === 0 ? (
        <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center dark:border-emerald-900 dark:bg-emerald-950/40">
          <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-700 dark:text-emerald-400" />
          <h2 className="mt-2 font-display text-lg font-bold text-emerald-950 dark:text-emerald-100">
            Semua Hutang Sudah Lunas!
          </h2>
          <p className="mt-1 text-sm text-emerald-800 dark:text-emerald-300">
            Tidak ada hutang aktif yang perlu disusun rencananya.
          </p>
        </section>
      ) : (
        <>
          {/* Avalanche vs Snowball Side-by-Side Comparison */}
          <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {(
              [
                {
                  mode: 'avalanche' as const,
                  title: 'Mode Avalanche',
                  subtitle: 'Prioritaskan suku bunga tertinggi lebih dulu',
                  result: avalanche,
                  highlight:
                    avalanche.feasible &&
                    snowball.feasible &&
                    interestDiff > 0
                      ? `Lebih hemat bunga ${formatRupiah(interestDiff)}`
                      : null,
                },
                {
                  mode: 'snowball' as const,
                  title: 'Mode Snowball',
                  subtitle: 'Prioritaskan sisa hutang terkecil lebih dulu',
                  result: snowball,
                  highlight:
                    snowball.feasible && snowball.payoffOrder.length > 0
                      ? `Hutang pertama lunas di bulan ke-${snowball.payoffOrder[0].payoffMonth}`
                      : null,
                },
              ] as const
            ).map((card) => {
              const isSelected = selectedMode === card.mode;
              return (
                <div
                  key={card.mode}
                  className={`flex flex-col justify-between rounded-2xl border p-5 transition-colors ${
                    isSelected
                      ? 'border-sky-700 bg-sky-50/40 dark:border-sky-500 dark:bg-sky-950/35'
                      : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                          {card.title}
                        </h2>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          {card.subtitle}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedMode(card.mode)}
                        className={`min-h-[40px] rounded-xl px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                          isSelected
                            ? 'bg-sky-700 text-white dark:bg-sky-600'
                            : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        {isSelected ? 'Sedang Dipilih' : 'Pilih Rencana'}
                      </button>
                    </div>

                    {!card.result.feasible ? (
                      <p className="mt-4 rounded-xl bg-red-50 p-3 text-xs font-medium text-red-700 dark:bg-red-950/60 dark:text-red-300">
                        {card.result.reason}
                      </p>
                    ) : (
                      <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                        <div className="rounded-xl border border-slate-100 bg-white p-3 dark:border-slate-800 dark:bg-slate-800/80">
                          <dt className="text-slate-500 dark:text-slate-400">Perkiraan Lunas</dt>
                          <dd className="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums dark:text-slate-100">
                            {formatDateID(card.result.payoffDate)}
                          </dd>
                          <dd className="text-[11px] text-slate-500 dark:text-slate-400">
                            {card.result.monthsToPayoff} bulan
                          </dd>
                        </div>
                        <div className="rounded-xl border border-slate-100 bg-white p-3 dark:border-slate-800 dark:bg-slate-800/80">
                          <dt className="text-slate-500 dark:text-slate-400">Total Bunga</dt>
                          <dd className="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums dark:text-slate-100">
                            {formatRupiah(card.result.totalInterest)}
                          </dd>
                          <dd className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                            Hemat {formatRupiah(card.result.interestSavedVsMinimum)}
                          </dd>
                        </div>
                      </dl>
                    )}
                  </div>

                  {card.highlight && (
                    <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      <TrendingDown className="h-4 w-4 shrink-0" />
                      <span>{card.highlight}</span>
                    </p>
                  )}
                </div>
              );
            })}
          </section>

          {/* Selected Strategy Payoff Order & Monthly Allocation Table */}
          {activeResult.feasible && (
            <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  Rencana Pembayaran Bulanan ({selectedMode === 'avalanche' ? 'Avalanche' : 'Snowball'})
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  Urutan target lunas:{' '}
                  {activeResult.payoffOrder
                    .map((item, idx) => `${idx + 1}. ${item.lenderName} (Bln ${item.payoffMonth})`)
                    .join(' → ')}
                </p>
              </div>

              <div className="space-y-3">
                {displayedMonths.map((month) => (
                  <div
                    key={month.monthIndex}
                    className="rounded-xl border border-slate-200 p-4 dark:border-slate-800 dark:bg-slate-900/50"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5 dark:border-slate-800">
                      <div>
                        <span className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                          Bulan ke-{month.monthIndex} ({formatDateID(month.date)})
                        </span>
                      </div>
                      <div className="text-right font-mono text-xs tabular-nums">
                        <span className="font-bold text-sky-800 dark:text-sky-400">
                          Total Bayar: {formatRupiah(month.totalPayment)}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {' '}
                          · Sisa: {formatRupiah(month.totalRemaining)}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {month.allocations.map((alloc) => (
                        <div
                          key={alloc.debtId}
                          className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs ${
                            alloc.paidOffThisMonth
                              ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200'
                              : 'bg-slate-50 text-slate-700 dark:bg-slate-800/80 dark:text-slate-300'
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            <p className="truncate font-semibold text-slate-900 dark:text-slate-100">
                              {alloc.lenderName}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {alloc.paidOffThisMonth
                                ? 'Lunas di bulan ini'
                                : `Sisa ${formatRupiah(alloc.remainingAfter)}`}
                            </p>
                          </div>
                          <span className="font-mono font-bold text-slate-900 tabular-nums shrink-0 dark:text-slate-100">
                            {formatRupiah(alloc.payment)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {activeResult.monthlyPlan.length > 6 && (
                <button
                  type="button"
                  onClick={() => setShowAllMonths((v) => !v)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-sky-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-sky-300 dark:hover:bg-slate-700"
                >
                  {showAllMonths
                    ? 'Ringkas ke 6 Bulan Pertama'
                    : `Lihat Seluruh Rencana (${activeResult.monthlyPlan.length} Bulan)`}
                </button>
              )}
            </section>
          )}
        </>
      )}

      {/* Export Excel & Local Privacy Controls */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Penyimpanan Perangkat & Ekspor Excel
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Seluruh data tersimpan lokal di browser perangkat Anda tanpa perlu login atau server luar. Unduh cadangan laporan dalam format Excel (.xlsx) kapan saja.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onExportExcel}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>Ekspor ke Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={onRequestResetSeed}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Muat Data Contoh</span>
            </button>
            <button
              type="button"
              onClick={onRequestClearAll}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50 whitespace-nowrap dark:border-red-900/70 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950/50"
            >
              <Trash2 className="h-4 w-4" />
              <span>Hapus Semua Data</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
