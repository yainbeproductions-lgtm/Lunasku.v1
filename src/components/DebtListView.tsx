import React, {useMemo, useState} from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  Plus,
  Search,
} from 'lucide-react';
import type {Debt} from '../types/debt';
import {
  DEBT_TYPE_LABELS,
  INTEREST_TYPE_LABELS,
  formatDateID,
  formatRupiah,
} from '../utils/formatters';
import {
  filterAndSortDebts,
  type DebtFilterTab,
  type DebtSortField,
  type SortDirection,
} from '../utils/debtListUtils';

interface DebtListViewProps {
  debts: Debt[];
  todayIso: string;
  onOpenDetail: (debtId: string) => void;
  onOpenPay: (debt: Debt) => void;
  onOpenAdd: () => void;
}

const SORT_LABELS: Record<DebtSortField, string> = {
  dueDay: 'Jatuh Tempo & Status',
  remainingBalance: 'Sisa Hutang',
  monthlyPayment: 'Cicilan per Bulan',
  interestRate: 'Bunga per Bulan',
  lenderName: 'Nama Pemberi Pinjaman',
  progress: 'Progres Pelunasan',
};

export const DebtListView: React.FC<DebtListViewProps> = ({
  debts,
  todayIso,
  onOpenDetail,
  onOpenPay,
  onOpenAdd,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<DebtFilterTab>('semua');
  const [sortField, setSortField] = useState<DebtSortField>('dueDay');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');

  const rows = useMemo(
    () =>
      filterAndSortDebts(debts, {
        query,
        filter,
        sortField,
        sortDir,
        todayIso,
      }),
    [debts, query, filter, sortField, sortDir, todayIso]
  );

  const handleHeaderSort = (field: DebtSortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(
        field === 'lenderName' || field === 'dueDay' ? 'asc' : 'desc'
      );
    }
  };

  const renderSortIcon = (field: DebtSortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400" />
    );
  };

  const getAriaSort = (
    field: DebtSortField
  ): 'ascending' | 'descending' | 'none' => {
    if (sortField !== field) return 'none';
    return sortDir === 'asc' ? 'ascending' : 'descending';
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            Daftar Semua Hutang
          </h1>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            Kelola pinjaman bank, kartu kredit, pinjol, paylater, koperasi, dan keluarga.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAdd}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-sky-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-800 whitespace-nowrap shrink-0 dark:bg-sky-600 dark:hover:bg-sky-500"
        >
          <Plus className="h-4 w-4" />
          <span>Tambah Hutang</span>
        </button>
      </div>

      {/* Search, Status Filter, and Sort Controls */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="relative flex-1 xl:max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari pemberi pinjaman atau jenis..."
            aria-label="Cari hutang"
            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between xl:justify-end">
          <div
            role="tablist"
            aria-label="Filter status hutang"
            className="grid shrink-0 grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800"
          >
            {(
              [
                {id: 'semua', label: 'Semua'},
                {id: 'aktif', label: 'Aktif'},
                {id: 'telat', label: 'Telat'},
                {id: 'lunas', label: 'Lunas'},
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className={`min-h-[40px] rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap sm:px-3 ${
                  filter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex min-w-0 items-center gap-1.5">
            <label htmlFor="debt-sort-select" className="sr-only">
              Urutkan daftar hutang
            </label>
            <select
              id="debt-sort-select"
              aria-label="Urutkan daftar hutang"
              value={sortField}
              onChange={(e) => setSortField(e.target.value as DebtSortField)}
              className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-sky-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 sm:flex-none"
            >
              {(Object.keys(SORT_LABELS) as DebtSortField[]).map((key) => (
                <option key={key} value={key}>
                  Urut: {SORT_LABELS[key]}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
              aria-label={`Arah urutan: ${sortDir === 'asc' ? 'Naik' : 'Turun'}. Klik untuk ubah`}
              title={sortDir === 'asc' ? 'Urutan Naik (A-Z / Terkecil)' : 'Urutan Turun (Z-A / Terbesar)'}
              className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {sortDir === 'asc' ? (
                <ArrowUp className="h-4 w-4 text-sky-700 dark:text-sky-400" />
              ) : (
                <ArrowDown className="h-4 w-4 text-sky-700 dark:text-sky-400" />
              )}
            </button>
          </div>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Tidak ada hutang yang cocok
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Ubah kata kunci pencarian, pilih tab lain, atau tambahkan hutang baru.
          </p>
        </div>
      ) : (
        <>
          {/* Mobile View (< 768px): Stacked Cards */}
          <div className="grid grid-cols-1 gap-4 md:hidden">
            {rows.map(({debt, summary, billing, paidPct, isPaidOff, isOverdue}) => (
              <div
                key={debt.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                        {debt.lenderName}
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {DEBT_TYPE_LABELS[debt.type]} · {INTEREST_TYPE_LABELS[debt.interestType]} ·{' '}
                        {debt.interestType === 'tanpa_bunga'
                          ? '0%'
                          : `${debt.interestRate}%/${debt.ratePeriod}`}
                      </p>
                    </div>
                    {isPaidOff ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 whitespace-nowrap dark:text-emerald-400">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Lunas</span>
                      </span>
                    ) : isOverdue ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 whitespace-nowrap dark:text-red-400">
                        <AlertCircle className="h-4 w-4" />
                        <span>{billing.statusLabel}</span>
                      </span>
                    ) : (
                      <span className="text-xs font-medium text-sky-800 whitespace-nowrap dark:text-sky-400">
                        Tgl {debt.dueDay}/bln
                      </span>
                    )}
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/70">
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Sisa Hutang</p>
                      <p className="mt-0.5 font-mono text-base font-bold text-slate-900 tabular-nums dark:text-slate-100">
                        {formatRupiah(debt.remainingBalance)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {isPaidOff ? 'Status' : 'Cicilan / Bulan'}
                      </p>
                      <p className="mt-0.5 font-mono text-base font-semibold text-sky-800 tabular-nums dark:text-sky-400">
                        {isPaidOff
                          ? 'Selesai'
                          : formatRupiah(summary.effectiveMonthlyPayment)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Bunga Berjalan</p>
                      <p className="mt-0.5 font-mono text-xs font-medium text-slate-700 tabular-nums dark:text-slate-300">
                        {formatRupiah(summary.currentInterest)}/bln
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Estimasi Lunas</p>
                      <p className="mt-0.5 font-mono text-xs font-medium text-slate-700 tabular-nums dark:text-slate-300">
                        {isPaidOff ? '-' : formatDateID(summary.estimatedPayoffDate)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3">
                    <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span>Progres Pelunasan</span>
                      <span className="font-mono font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                        {paidPct}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full ${
                          isPaidOff
                            ? 'bg-emerald-600 dark:bg-emerald-500'
                            : 'bg-sky-600 dark:bg-sky-500'
                        }`}
                        style={{width: `${paidPct}%`}}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => onOpenDetail(debt.id)}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <span>Detail & Simulasi</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  {!isPaidOff && (
                    <button
                      type="button"
                      onClick={() => onOpenPay(debt)}
                      className={`min-h-[44px] rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap ${
                        isOverdue
                          ? 'bg-red-600 text-white hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500'
                          : 'bg-sky-700 text-white hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500'
                      }`}
                    >
                      Catat Bayar
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Tablet & Desktop View (>= 768px): Clean Sortable Table */}
          <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-300">
                  <th scope="col" aria-sort={getAriaSort('lenderName')} className="px-2.5 py-3 lg:px-4">
                    <button
                      type="button"
                      onClick={() => handleHeaderSort('lenderName')}
                      className="inline-flex items-center gap-1 rounded-md font-semibold hover:text-slate-900 dark:hover:text-white"
                    >
                      <span>Pemberi Pinjaman</span>
                      {renderSortIcon('lenderName')}
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={getAriaSort('remainingBalance')}
                    className="px-2.5 py-3 text-right lg:px-4"
                  >
                    <button
                      type="button"
                      onClick={() => handleHeaderSort('remainingBalance')}
                      className="inline-flex items-center justify-end gap-1 rounded-md font-semibold hover:text-slate-900 dark:hover:text-white"
                    >
                      <span>Sisa Hutang</span>
                      {renderSortIcon('remainingBalance')}
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={getAriaSort('monthlyPayment')}
                    className="hidden px-4 py-3 text-right lg:table-cell"
                  >
                    <button
                      type="button"
                      onClick={() => handleHeaderSort('monthlyPayment')}
                      className="inline-flex items-center justify-end gap-1.5 rounded-md font-semibold hover:text-slate-900 dark:hover:text-white"
                    >
                      <span>Cicilan / Bln</span>
                      {renderSortIcon('monthlyPayment')}
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={getAriaSort('interestRate')}
                    className="hidden px-4 py-3 text-right lg:table-cell"
                  >
                    <button
                      type="button"
                      onClick={() => handleHeaderSort('interestRate')}
                      className="inline-flex items-center justify-end gap-1.5 rounded-md font-semibold hover:text-slate-900 dark:hover:text-white"
                    >
                      <span>Bunga</span>
                      {renderSortIcon('interestRate')}
                    </button>
                  </th>
                  <th scope="col" aria-sort={getAriaSort('dueDay')} className="px-2.5 py-3 lg:px-4">
                    <button
                      type="button"
                      onClick={() => handleHeaderSort('dueDay')}
                      className="inline-flex items-center gap-1 rounded-md font-semibold hover:text-slate-900 dark:hover:text-white"
                    >
                      <span>Status</span>
                      <span className="hidden lg:inline">&amp; Tempo</span>
                      {renderSortIcon('dueDay')}
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={getAriaSort('progress')}
                    className="hidden px-4 py-3 xl:table-cell"
                  >
                    <button
                      type="button"
                      onClick={() => handleHeaderSort('progress')}
                      className="inline-flex items-center gap-1.5 rounded-md font-semibold hover:text-slate-900 dark:hover:text-white"
                    >
                      <span>Progres</span>
                      {renderSortIcon('progress')}
                    </button>
                  </th>
                  <th scope="col" className="px-2.5 py-3 text-right lg:px-4">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map(({debt, summary, billing, paidPct, isPaidOff, isOverdue}) => (
                  <tr
                    key={debt.id}
                    className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-2.5 py-3.5 align-middle lg:px-4">
                      <button
                        type="button"
                        onClick={() => onOpenDetail(debt.id)}
                        className="rounded-md text-left font-display text-sm font-bold text-slate-900 hover:text-sky-700 dark:text-slate-100 dark:hover:text-sky-400"
                      >
                        {debt.lenderName}
                      </button>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {DEBT_TYPE_LABELS[debt.type]}
                        <span className="hidden lg:inline"> · {INTEREST_TYPE_LABELS[debt.interestType]}</span>
                        <span className="lg:hidden">
                          {' '}
                          ·{' '}
                          {debt.interestType === 'tanpa_bunga'
                            ? '0%'
                            : `${debt.interestRate}%/${debt.ratePeriod}`}
                        </span>
                      </p>
                    </td>

                    <td className="px-2.5 py-3.5 text-right align-middle whitespace-nowrap lg:px-4">
                      <span className="font-mono text-sm font-bold text-slate-900 tabular-nums dark:text-slate-100">
                        {formatRupiah(debt.remainingBalance)}
                      </span>
                      <p className="mt-0.5 hidden font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400 lg:block">
                        Pokok {formatRupiah(debt.initialPrincipal)}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-sky-700 tabular-nums dark:text-sky-400 lg:hidden">
                        {isPaidOff ? 'Lunas' : `${formatRupiah(summary.effectiveMonthlyPayment)}/bln`}
                      </p>
                    </td>

                    <td className="hidden px-4 py-3.5 text-right align-middle whitespace-nowrap lg:table-cell">
                      <span className="font-mono text-sm font-semibold text-sky-800 tabular-nums dark:text-sky-400">
                        {isPaidOff ? 'Rp 0' : formatRupiah(summary.effectiveMonthlyPayment)}
                      </span>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        {isPaidOff
                          ? 'Selesai'
                          : `Bunga ${formatRupiah(summary.currentInterest)}`}
                      </p>
                    </td>

                    <td className="hidden px-4 py-3.5 text-right align-middle whitespace-nowrap font-mono text-xs font-medium text-slate-700 tabular-nums dark:text-slate-300 lg:table-cell">
                      {debt.interestType === 'tanpa_bunga'
                        ? '0%'
                        : `${debt.interestRate}%/${debt.ratePeriod}`}
                    </td>

                    <td className="px-2.5 py-3.5 align-middle lg:whitespace-nowrap lg:px-4">
                      {isPaidOff ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          <span>Lunas</span>
                        </span>
                      ) : isOverdue ? (
                        <div>
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 dark:text-red-400">
                            <AlertCircle className="h-4 w-4 shrink-0" />
                            <span>{billing.statusLabel}</span>
                          </span>
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            Tgl {debt.dueDay}/bln
                          </p>
                        </div>
                      ) : (
                        <div>
                          <span className="text-xs font-semibold text-sky-800 dark:text-sky-400">
                            Tgl {debt.dueDay}/bln
                          </span>
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {billing.paidThisCycle
                              ? 'Sudah bayar bulan ini'
                              : billing.statusLabel}
                          </p>
                        </div>
                      )}
                    </td>

                    <td className="hidden px-4 py-3.5 align-middle xl:table-cell">
                      <div className="w-28">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-500 dark:text-slate-400">Terbayar</span>
                          <span className="font-mono font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                            {paidPct}%
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className={`h-full rounded-full ${
                              isPaidOff
                                ? 'bg-emerald-600 dark:bg-emerald-500'
                                : 'bg-sky-600 dark:bg-sky-500'
                            }`}
                            style={{width: `${paidPct}%`}}
                          />
                        </div>
                      </div>
                    </td>

                    <td className="px-2.5 py-3.5 text-right align-middle whitespace-nowrap lg:px-4">
                      <div className="inline-flex items-center justify-end gap-1 lg:gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenDetail(debt.id)}
                          aria-label={`Detail ${debt.lenderName}`}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 lg:min-h-[40px] lg:px-3"
                        >
                          <span>Detail</span>
                        </button>
                        {!isPaidOff && (
                          <button
                            type="button"
                            onClick={() => onOpenPay(debt)}
                            aria-label={`Bayar ${debt.lenderName}`}
                            className={`min-h-[38px] rounded-xl px-2.5 py-1.5 text-xs font-semibold lg:min-h-[40px] lg:px-3.5 ${
                              isOverdue
                                ? 'bg-red-600 text-white hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500'
                                : 'bg-sky-700 text-white hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500'
                            }`}
                          >
                            Bayar
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
