import React, {useMemo, useState} from 'react';
import {ArrowLeft, CheckCircle2, Calculator} from 'lucide-react';
import type {
  Debt,
  DebtType,
  InterestType,
  LateFeeType,
  RatePeriod,
} from '../types/debt';
import {calculateDebtSummary, calculateStandardMonthlyPayment} from '../utils/debtMath';
import {
  DEBT_TYPE_LABELS,
  INTEREST_TYPE_LABELS,
  formatDateID,
  formatRupiah,
  getTodayISO,
  parseNumericInput,
} from '../utils/formatters';

interface DebtFormViewProps {
  initialDebt?: Debt;
  onCancel: () => void;
  onSubmit: (debt: Debt) => void;
}

export const DebtFormView: React.FC<DebtFormViewProps> = ({
  initialDebt,
  onCancel,
  onSubmit,
}) => {
  const today = getTodayISO();
  const isEditing = Boolean(initialDebt);

  const [lenderName, setLenderName] = useState(initialDebt?.lenderName ?? '');
  const [type, setType] = useState<DebtType>(initialDebt?.type ?? 'bank');
  const [initialPrincipal, setInitialPrincipal] = useState(
    initialDebt?.initialPrincipal ?? 0
  );
  const [remainingBalance, setRemainingBalance] = useState(
    initialDebt?.remainingBalance ?? 0
  );
  const [syncRemaining, setSyncRemaining] = useState(!isEditing);
  const [interestType, setInterestType] = useState<InterestType>(
    initialDebt?.interestType ?? 'flat'
  );
  const [interestRate, setInterestRate] = useState(
    initialDebt?.interestRate !== undefined ? String(initialDebt.interestRate) : '1.5'
  );
  const [ratePeriod, setRatePeriod] = useState<RatePeriod>(
    initialDebt?.ratePeriod ?? 'bulan'
  );
  const [tenorMonths, setTenorMonths] = useState(
    initialDebt?.tenorMonths !== undefined ? String(initialDebt.tenorMonths) : '12'
  );
  const [startDate, setStartDate] = useState(initialDebt?.startDate ?? today);
  const [dueDay, setDueDay] = useState(
    initialDebt?.dueDay !== undefined ? String(initialDebt.dueDay) : '15'
  );
  const [minimumPayment, setMinimumPayment] = useState(
    initialDebt?.minimumPayment ?? 0
  );
  const [lateFeeType, setLateFeeType] = useState<LateFeeType>(
    initialDebt?.lateFeeType ?? 'nominal'
  );
  const [lateFeeValue, setLateFeeValue] = useState(
    initialDebt?.lateFeeValue !== undefined ? String(initialDebt.lateFeeValue) : '50000'
  );
  const [notes, setNotes] = useState(initialDebt?.notes ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const draftDebt = useMemo<Debt>(() => {
    const parsedRate = interestType === 'tanpa_bunga' ? 0 : Math.max(0, Number(interestRate.replace(',', '.')) || 0);
    const parsedTenor = Math.max(1, Math.round(Number(tenorMonths) || 12));
    const parsedDue = Math.min(31, Math.max(1, Math.round(Number(dueDay) || 15)));
    const parsedLate = Math.max(0, Number(lateFeeValue.replace(',', '.')) || 0);

    return {
      id: initialDebt?.id ?? `debt-${Date.now()}`,
      lenderName: lenderName.trim() || 'Pratinjau Pinjaman',
      type,
      initialPrincipal: Math.max(0, initialPrincipal),
      remainingBalance: Math.max(0, remainingBalance),
      interestRate: parsedRate,
      ratePeriod,
      interestType,
      tenorMonths: parsedTenor,
      startDate: startDate || today,
      dueDay: parsedDue,
      minimumPayment: Math.max(0, minimumPayment),
      lateFeeType,
      lateFeeValue: parsedLate,
      notes: notes.trim(),
      payments: initialDebt?.payments ?? [],
      createdAt: initialDebt?.createdAt ?? new Date().toISOString(),
    };
  }, [
    initialDebt,
    lenderName,
    type,
    initialPrincipal,
    remainingBalance,
    interestRate,
    ratePeriod,
    interestType,
    tenorMonths,
    startDate,
    dueDay,
    minimumPayment,
    lateFeeType,
    lateFeeValue,
    notes,
    today,
  ]);

  const previewSummary = useMemo(
    () => calculateDebtSummary(draftDebt, today),
    [draftDebt, today]
  );

  const handleApplyAutoInstallment = () => {
    const autoVal = calculateStandardMonthlyPayment({
      ...draftDebt,
      minimumPayment: 0,
    });
    setMinimumPayment(autoVal);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    if (!lenderName.trim()) {
      nextErrors.lenderName = 'Nama pemberi pinjaman wajib diisi.';
    }
    if (initialPrincipal <= 0) {
      nextErrors.initialPrincipal = 'Pokok awal harus lebih besar dari Rp 0.';
    }
    if (remainingBalance < 0) {
      nextErrors.remainingBalance = 'Sisa hutang tidak boleh negatif.';
    }
    if (remainingBalance > initialPrincipal && !isEditing) {
      nextErrors.remainingBalance = 'Sisa hutang tidak boleh melebihi pokok awal.';
    }
    const tenorNum = Number(tenorMonths);
    if (!Number.isFinite(tenorNum) || tenorNum < 1 || tenorNum > 360) {
      nextErrors.tenorMonths = 'Tenor harus antara 1 sampai 360 bulan.';
    }
    const dueNum = Number(dueDay);
    if (!Number.isFinite(dueNum) || dueNum < 1 || dueNum > 31) {
      nextErrors.dueDay = 'Tanggal jatuh tempo harus antara 1 sampai 31.';
    }
    if (!startDate) {
      nextErrors.startDate = 'Tanggal mulai pinjaman wajib diisi.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    onSubmit({
      ...draftDebt,
      lenderName: lenderName.trim(),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onCancel}
          aria-label="Kembali"
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            {isEditing ? 'Ubah Data Hutang' : 'Tambah Hutang Baru'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Isi rincian pinjaman untuk menghitung bunga dan jadwal cicilan otomatis.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-8 dark:border-slate-800 dark:bg-slate-900">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="debt-lender" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Nama Pemberi Pinjaman *
              </label>
              <input
                id="debt-lender"
                type="text"
                value={lenderName}
                onChange={(e) => {
                  setLenderName(e.target.value);
                  setErrors((prev) => ({...prev, lenderName: ''}));
                }}
                placeholder="Contoh: Bank BRI KTA / Shopee PayLater"
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
              {errors.lenderName && (
                <p role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                  {errors.lenderName}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="debt-type" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Jenis Sumber Hutang
              </label>
              <select
                id="debt-type"
                value={type}
                onChange={(e) => setType(e.target.value as DebtType)}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {(Object.keys(DEBT_TYPE_LABELS) as DebtType[]).map((key) => (
                  <option key={key} value={key}>
                    {DEBT_TYPE_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="debt-principal" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Pokok Awal (Rp) *
              </label>
              <input
                id="debt-principal"
                type="text"
                inputMode="numeric"
                value={initialPrincipal > 0 ? initialPrincipal.toLocaleString('id-ID') : ''}
                onChange={(e) => {
                  const val = parseNumericInput(e.target.value);
                  setInitialPrincipal(val);
                  if (syncRemaining) setRemainingBalance(val);
                  setErrors((prev) => ({...prev, initialPrincipal: ''}));
                }}
                placeholder="Contoh: 10.000.000"
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
              {errors.initialPrincipal && (
                <p role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                  {errors.initialPrincipal}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="debt-remaining" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Sisa Hutang Saat Ini (Rp) *
                </label>
                {!isEditing && (
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                    <input
                      type="checkbox"
                      checked={syncRemaining}
                      onChange={(e) => {
                        setSyncRemaining(e.target.checked);
                        if (e.target.checked) setRemainingBalance(initialPrincipal);
                      }}
                      className="rounded border-slate-300 text-sky-700 focus:ring-sky-600 dark:border-slate-600 dark:bg-slate-800"
                    />
                    <span>Sama dengan pokok</span>
                  </label>
                )}
              </div>
              <input
                id="debt-remaining"
                type="text"
                inputMode="numeric"
                value={remainingBalance > 0 ? remainingBalance.toLocaleString('id-ID') : ''}
                onChange={(e) => {
                  setSyncRemaining(false);
                  setRemainingBalance(parseNumericInput(e.target.value));
                  setErrors((prev) => ({...prev, remainingBalance: ''}));
                }}
                placeholder="Contoh: 8.500.000"
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
              {errors.remainingBalance && (
                <p role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                  {errors.remainingBalance}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="debt-interest-type" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Jenis Bunga
              </label>
              <select
                id="debt-interest-type"
                value={interestType}
                onChange={(e) => setInterestType(e.target.value as InterestType)}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {(Object.keys(INTEREST_TYPE_LABELS) as InterestType[]).map((key) => (
                  <option key={key} value={key}>
                    {INTEREST_TYPE_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="debt-rate" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Suku Bunga (%)
              </label>
              <input
                id="debt-rate"
                type="number"
                step="0.01"
                min="0"
                disabled={interestType === 'tanpa_bunga'}
                value={interestType === 'tanpa_bunga' ? '0' : interestRate}
                onChange={(e) => setInterestRate(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:disabled:bg-slate-800/50 dark:disabled:text-slate-600"
              />
            </div>

            <div>
              <label htmlFor="debt-rate-period" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Periode Bunga
              </label>
              <select
                id="debt-rate-period"
                disabled={interestType === 'tanpa_bunga'}
                value={ratePeriod}
                onChange={(e) => setRatePeriod(e.target.value as RatePeriod)}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:disabled:bg-slate-800/50 dark:disabled:text-slate-600"
              >
                <option value="bulan">% per bulan</option>
                <option value="tahun">% per tahun</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="debt-tenor" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Tenor / Jangka Waktu (Bulan)
              </label>
              <input
                id="debt-tenor"
                type="number"
                min="1"
                max="360"
                value={tenorMonths}
                onChange={(e) => {
                  setTenorMonths(e.target.value);
                  setErrors((prev) => ({...prev, tenorMonths: ''}));
                }}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              {errors.tenorMonths && (
                <p role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                  {errors.tenorMonths}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="debt-start-date" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Tanggal Mulai ({formatDateID(startDate)})
              </label>
              <input
                id="debt-start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="debt-due-day" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Jatuh Tempo Tiap Tanggal
              </label>
              <input
                id="debt-due-day"
                type="number"
                min="1"
                max="31"
                value={dueDay}
                onChange={(e) => {
                  setDueDay(e.target.value);
                  setErrors((prev) => ({...prev, dueDay: ''}));
                }}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              {errors.dueDay && (
                <p role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                  {errors.dueDay}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="debt-min-payment" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Cicilan Minimum / Bulan (Rp)
                </label>
                <button
                  type="button"
                  onClick={handleApplyAutoInstallment}
                  className="text-xs font-semibold text-sky-700 hover:text-sky-900 dark:text-sky-400 dark:hover:text-sky-300"
                >
                  Isi Hitungan Otomatis
                </button>
              </div>
              <input
                id="debt-min-payment"
                type="text"
                inputMode="numeric"
                value={minimumPayment > 0 ? minimumPayment.toLocaleString('id-ID') : ''}
                onChange={(e) => setMinimumPayment(parseNumericInput(e.target.value))}
                placeholder="Kosongkan untuk ikuti rumus otomatis"
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>

            <div>
              <label htmlFor="debt-late-fee" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Denda Keterlambatan
              </label>
              <div className="mt-1.5 flex gap-2">
                <select
                  aria-label="Jenis denda telat"
                  value={lateFeeType}
                  onChange={(e) => {
                    const next = e.target.value as LateFeeType;
                    setLateFeeType(next);
                    setLateFeeValue(next === 'persen' ? '5' : '50000');
                  }}
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="nominal">Rp tetap</option>
                  <option value="persen">% cicilan</option>
                </select>
                <input
                  id="debt-late-fee"
                  type="text"
                  inputMode="numeric"
                  value={lateFeeValue}
                  onChange={(e) =>
                    setLateFeeValue(
                      lateFeeType === 'nominal'
                        ? String(parseNumericInput(e.target.value))
                        : e.target.value
                    )
                  }
                  placeholder={lateFeeType === 'nominal' ? '50000' : '5'}
                  className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="debt-notes" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Catatan Tambahan (Opsional)
            </label>
            <textarea
              id="debt-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Nomor kontrak, rekening autodebet, atau pengingat pribadi..."
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>
        </div>

        {/* Live Calculation Preview Panel */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-5 dark:border-sky-800/70 dark:bg-sky-950/35">
            <div className="flex items-center gap-2 text-sky-900 dark:text-sky-300">
              <Calculator className="h-5 w-5" />
              <h2 className="font-display text-base font-bold">
                Pratinjau Perhitungan
              </h2>
            </div>

            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-slate-600 dark:text-slate-400">Bunga Berjalan/Bln</dt>
                <dd className="font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                  {formatRupiah(previewSummary.currentInterest)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-slate-600 dark:text-slate-400">Cicilan per Bulan</dt>
                <dd className="font-mono text-base font-bold text-sky-800 tabular-nums dark:text-sky-400">
                  {formatRupiah(previewSummary.effectiveMonthlyPayment)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-2 border-t border-sky-200/70 pt-3 dark:border-sky-800/60">
                <dt className="text-slate-600 dark:text-slate-400">Total Sisa Bunga</dt>
                <dd className="font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                  {formatRupiah(previewSummary.totalRemainingInterest)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-slate-600 dark:text-slate-400">Total Akan Dibayar</dt>
                <dd className="font-mono font-bold text-slate-900 tabular-nums dark:text-slate-100">
                  {formatRupiah(previewSummary.totalRemainingPayment)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-slate-600 dark:text-slate-400">Estimasi Lunas</dt>
                <dd className="font-mono text-xs font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                  {draftDebt.remainingBalance <= 0
                    ? 'Lunas'
                    : `${formatDateID(previewSummary.estimatedPayoffDate)} (${previewSummary.estimatedMonthsLeft} bln)`}
                </dd>
              </div>
            </dl>

            <div className="mt-4 rounded-xl bg-white p-3.5 text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-300">
              <p className="font-semibold text-slate-800 dark:text-slate-100">{previewSummary.formulaTitle}</p>
              <p className="mt-1">{previewSummary.formulaBreakdown}</p>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row lg:flex-col">
            <button
              type="submit"
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-sky-700 px-5 py-3 text-sm font-semibold text-white hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>{isEditing ? 'Simpan Perubahan' : 'Simpan Hutang'}</span>
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Batal
            </button>
          </div>
        </aside>
      </form>
    </div>
  );
};
