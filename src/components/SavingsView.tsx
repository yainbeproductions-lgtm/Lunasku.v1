import React, {useMemo, useState} from 'react';
import {
  ArrowDownCircle,
  ArrowLeft,
  ArrowUpCircle,
  Bell,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Flame,
  Pencil,
  Plus,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import type {
  SavingsEntry,
  SavingsKind,
  SavingsReminderPrefs,
  SavingsTarget,
} from '../types/savings';
import {
  computeSavingsStreak,
  computeSavingsSummary,
  computeSavingsTargetProgress,
  validateSavingsInput,
} from '../utils/savingsMath';
import {formatDateID, formatRupiah, parseNumericInput} from '../utils/formatters';
import {formatMonthFullID} from '../utils/savingsPdf';
import {SavingsChart} from './SavingsChart';

interface SavingsViewProps {
  entries: SavingsEntry[];
  target: SavingsTarget;
  reminderPrefs: SavingsReminderPrefs;
  todayIso: string;
  initialKind?: SavingsKind;
  onBack: () => void;
  onSaveEntry: (entry: SavingsEntry, isEdit: boolean) => void;
  onRequestDeleteEntry: (entry: SavingsEntry) => void;
  onSaveTarget: (target: SavingsTarget) => void;
  onReminderPrefsChange: (next: SavingsReminderPrefs) => void;
  onExportExcel: () => void;
  onOpenPdfPreview: (monthKey: string) => void;
}

const QUICK_NOMINALS = [5_000, 10_000, 20_000, 50_000] as const;

const WEEKDAYS_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function formatThousandsInput(amount: number): string {
  if (!amount || amount <= 0) return '';
  return Math.round(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export const SavingsView: React.FC<SavingsViewProps> = ({
  entries,
  target,
  reminderPrefs,
  todayIso,
  initialKind = 'deposit',
  onBack,
  onSaveEntry,
  onRequestDeleteEntry,
  onSaveTarget,
  onReminderPrefsChange,
  onExportExcel,
  onOpenPdfPreview,
}) => {
  // Entry Form State
  const [editingEntry, setEditingEntry] = useState<SavingsEntry | null>(null);
  const [kind, setKind] = useState<SavingsKind>(initialKind);
  const [date, setDate] = useState<string>(todayIso);
  const [amountInput, setAmountInput] = useState<string>('');
  const [label, setLabel] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);

  // Target Editor State
  const [showTargetEditor, setShowTargetEditor] = useState<boolean>(false);
  const [targetAmountInput, setTargetAmountInput] = useState<string>(
    formatThousandsInput(target.amount)
  );
  const [targetDateInput, setTargetDateInput] = useState<string>(
    target.targetDate || ''
  );

  // Calendar Month State
  const [calYear, setCalYear] = useState<number>(() => Number(todayIso.slice(0, 4)));
  const [calMonth, setCalMonth] = useState<number>(() => Number(todayIso.slice(5, 7))); // 1..12
  const [selectedDayIso, setSelectedDayIso] = useState<string | null>(todayIso);

  // History Month Filter
  const [historyMonthFilter, setHistoryMonthFilter] = useState<string>('all');

  const summary = useMemo(
    () => computeSavingsSummary(entries, todayIso),
    [entries, todayIso]
  );
  const streak = useMemo(
    () => computeSavingsStreak(entries, todayIso),
    [entries, todayIso]
  );
  const targetProgress = useMemo(
    () => computeSavingsTargetProgress(summary.balance, target, todayIso),
    [summary.balance, target, todayIso]
  );

  const calMonthKey = `${calYear}-${String(calMonth).padStart(2, '0')}`;

  const availableMonths = useMemo(() => {
    const set = new Set<string>([todayIso.slice(0, 7)]);
    for (const e of entries) {
      if (/^\d{4}-\d{2}/.test(e.date)) {
        set.add(e.date.slice(0, 7));
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [entries, todayIso]);

  const dayAggregates = useMemo(() => {
    const map = new Map<
      string,
      {deposits: number; withdrawals: number; count: number}
    >();
    for (const e of entries) {
      const cur = map.get(e.date) || {deposits: 0, withdrawals: 0, count: 0};
      if (e.kind === 'deposit') cur.deposits += e.amount;
      else cur.withdrawals += e.amount;
      cur.count += 1;
      map.set(e.date, cur);
    }
    return map;
  }, [entries]);

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(Date.UTC(calYear, calMonth - 1, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(calYear, calMonth, 0)).getUTCDate();
    const cells: Array<{day: number | null; iso: string | null}> = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push({day: null, iso: null});
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${calYear}-${String(calMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({day: d, iso});
    }
    return cells;
  }, [calYear, calMonth]);

  const filteredHistory = useMemo(() => {
    return [...entries]
      .filter((e) =>
        historyMonthFilter === 'all' ? true : e.date.startsWith(historyMonthFilter)
      )
      .sort((a, b) => {
        const cmp = b.date.localeCompare(a.date);
        if (cmp !== 0) return cmp;
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [entries, historyMonthFilter]);

  const selectedDayEntries = useMemo(() => {
    if (!selectedDayIso) return [];
    return entries.filter((e) => e.date === selectedDayIso);
  }, [entries, selectedDayIso]);

  const parsedAmount = parseNumericInput(amountInput);

  const resetEntryForm = (nextKind: SavingsKind = 'deposit') => {
    setEditingEntry(null);
    setKind(nextKind);
    setDate(todayIso);
    setAmountInput('');
    setLabel('');
    setNotes('');
    setFormError(null);
  };

  const handleStartEdit = (entry: SavingsEntry) => {
    setEditingEntry(entry);
    setKind(entry.kind);
    setDate(entry.date);
    setAmountInput(formatThousandsInput(entry.amount));
    setLabel(entry.label);
    setNotes(entry.notes);
    setFormError(null);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleQuickNominal = (nominal: number) => {
    setAmountInput(formatThousandsInput(nominal));
    setFormError(null);
  };

  const handleEntrySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateSavingsInput({
      date,
      amount: parsedAmount,
      kind,
    });
    if (!check.valid) {
      setFormError(check.error || 'Input tidak valid.');
      return;
    }

    const entry: SavingsEntry = {
      id: editingEntry?.id || `sav-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date,
      kind,
      amount: parsedAmount,
      label: label.trim().slice(0, 80),
      notes: notes.trim().slice(0, 300),
      createdAt: editingEntry?.createdAt || new Date().toISOString(),
    };

    onSaveEntry(entry, Boolean(editingEntry));
    resetEntryForm(kind);
  };

  const handleOpenTargetEditor = () => {
    setTargetAmountInput(formatThousandsInput(target.amount));
    setTargetDateInput(target.targetDate || '');
    setShowTargetEditor(true);
  };

  const handleSaveTargetForm = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseNumericInput(targetAmountInput);
    onSaveTarget({
      amount: amt > 0 ? amt : 0,
      targetDate: amt > 0 ? targetDateInput : '',
    });
    setShowTargetEditor(false);
  };

  const handleClearTarget = () => {
    onSaveTarget({amount: 0, targetDate: ''});
    setTargetAmountInput('');
    setTargetDateInput('');
    setShowTargetEditor(false);
  };

  const shiftCalendarMonth = (delta: number) => {
    const total = calYear * 12 + (calMonth - 1) + delta;
    setCalYear(Math.floor(total / 12));
    setCalMonth((total % 12) + 1);
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Kembali"
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-3xl">
              Catatan Tabungan Harian
            </h1>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 sm:text-sm">
              Catatan uang yang sudah terkumpul · terpisah dari perhitungan &amp; sisa hutang.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            <span>Ekspor Excel</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onOpenPdfPreview(
                historyMonthFilter === 'all' ? calMonthKey : historyMonthFilter
              )
            }
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
          >
            <FileText className="h-4 w-4" />
            <span>Ringkasan PDF</span>
          </button>
        </div>
      </div>

      {/* 4 Summary Cards */}
      <section
        aria-label="Ringkasan tabungan"
        className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4"
      >
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Saldo Terkumpul
          </p>
          <p
            className={`mt-1.5 font-mono text-lg font-bold tabular-nums sm:text-2xl ${
              summary.balance < 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {formatRupiah(summary.balance)}
          </p>
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            {summary.activeDepositDays} hari aktif menabung
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Masuk Bulan Ini
          </p>
          <p className="mt-1.5 font-mono text-lg font-bold text-sky-800 tabular-nums sm:text-2xl dark:text-sky-400">
            {formatRupiah(summary.monthDeposits)}
          </p>
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            {summary.monthWithdrawals > 0
              ? `Penarikan: ${formatRupiah(summary.monthWithdrawals)}`
              : 'Belum ada penarikan bulan ini'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Hari Ini
          </p>
          <p className="mt-1.5 font-mono text-lg font-bold text-slate-900 tabular-nums sm:text-2xl dark:text-slate-100">
            {formatRupiah(summary.todayDeposits)}
          </p>
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            {formatDateID(todayIso)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Rata-rata per Hari
          </p>
          <p className="mt-1.5 font-mono text-lg font-bold text-slate-900 tabular-nums sm:text-2xl dark:text-slate-100">
            {formatRupiah(summary.averagePerDay)}
          </p>
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            Sejak setoran pertama
          </p>
        </div>
      </section>

      {/* Main 2-Column Top Grid: Quick Entry Form + Target & Reminder */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Form Catat Setoran / Penarikan */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              {editingEntry ? 'Ubah Catatan Tabungan' : 'Catat Tabungan Hari Ini'}
            </h2>
            {editingEntry && (
              <button
                type="button"
                onClick={() => resetEntryForm('deposit')}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X className="h-3.5 w-3.5" />
                <span>Batal Ubah</span>
              </button>
            )}
          </div>

          <form onSubmit={handleEntrySubmit} noValidate className="mt-4 space-y-4">
            {/* Kind Switcher */}
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              <button
                type="button"
                aria-pressed={kind === 'deposit'}
                onClick={() => {
                  setKind('deposit');
                  setFormError(null);
                }}
                className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg text-xs font-bold transition-colors sm:text-sm ${
                  kind === 'deposit'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <ArrowDownCircle className="h-4 w-4" />
                <span>Setoran (+)</span>
              </button>

              <button
                type="button"
                aria-pressed={kind === 'withdrawal'}
                onClick={() => {
                  setKind('withdrawal');
                  setFormError(null);
                }}
                className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg text-xs font-bold transition-colors sm:text-sm ${
                  kind === 'withdrawal'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <ArrowUpCircle className="h-4 w-4" />
                <span>Penarikan (-)</span>
              </button>
            </div>

            {/* Quick Nominal Buttons */}
            <div>
              <p className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                Nominal Cepat
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {QUICK_NOMINALS.map((nom) => {
                  const selected = parsedAmount === nom;
                  return (
                    <button
                      key={nom}
                      type="button"
                      onClick={() => handleQuickNominal(nom)}
                      className={`min-h-[44px] rounded-xl border px-3 py-2 font-mono text-xs font-bold tabular-nums transition-colors ${
                        selected
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {formatRupiah(nom)}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Amount + Date */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="savings-amount-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {kind === 'deposit' ? 'Jumlah Setoran (Rp)' : 'Jumlah Penarikan (Rp)'}
                </label>
                <div className="relative mt-1.5">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sm font-semibold text-slate-500 dark:text-slate-400">
                    Rp
                  </span>
                  <input
                    id="savings-amount-input"
                    type="text"
                    inputMode="numeric"
                    value={amountInput}
                    onChange={(e) => {
                      const val = parseNumericInput(e.target.value);
                      setAmountInput(val > 0 ? formatThousandsInput(val) : '');
                      setFormError(null);
                    }}
                    placeholder="0"
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 py-2.5 font-mono text-base font-bold text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="savings-date-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Tanggal ({formatDateID(date)})
                </label>
                <input
                  id="savings-date-input"
                  type="date"
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setFormError(null);
                  }}
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Optional Label & Notes */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="savings-label-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Label (Opsional)
                </label>
                <input
                  id="savings-label-input"
                  type="text"
                  maxLength={80}
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Misal: Untuk cicilan BCA"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="savings-notes-input"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Catatan (Opsional)
                </label>
                <input
                  id="savings-notes-input"
                  type="text"
                  maxLength={300}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Misal: sisa uang makan"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            {formError && (
              <p
                role="alert"
                className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:bg-red-950/60 dark:text-red-300"
              >
                {formError}
              </p>
            )}

            <button
              type="submit"
              className={`inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white transition-colors ${
                kind === 'deposit'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-amber-600 hover:bg-amber-700'
              }`}
            >
              <Plus className="h-4 w-4" />
              <span>
                {editingEntry
                  ? 'Simpan Perubahan'
                  : kind === 'deposit'
                    ? 'Simpan Setoran'
                    : 'Simpan Penarikan'}
              </span>
            </button>
          </form>
        </section>

        {/* Right Column: Target Tabungan (Opsional) + Streak + Pengingat Harian */}
        <div className="space-y-6 lg:col-span-5">
          {/* Streak Banner */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                    streak.currentStreak > 0
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                      : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  <Flame className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Streak Menabung
                  </p>
                  <p className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                    <span className="font-mono tabular-nums">{streak.currentStreak} hari</span>{' '}
                    <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                      berturut-turut
                    </span>
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Rekor Terbaik
                </p>
                <p className="font-mono text-sm font-bold text-slate-800 tabular-nums dark:text-slate-200">
                  {streak.longestStreak} hari
                </p>
              </div>
            </div>
            <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">
              {streak.hasDepositToday
                ? 'Hebat! Anda sudah mencatat setoran hari ini.'
                : 'Belum ada setoran hari ini. Catat setoran untuk menjaga streak Anda.'}
            </p>
          </section>

          {/* Target Tabungan (Opsional) */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Target className="h-5 w-5 text-sky-700 dark:text-sky-400" />
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Target Tabungan (Opsional)
                </h2>
              </div>
              <button
                type="button"
                onClick={handleOpenTargetEditor}
                className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-sky-400 dark:hover:bg-slate-700"
              >
                {targetProgress.hasTarget ? 'Ubah Target' : 'Pasang Target'}
              </button>
            </div>

            {showTargetEditor ? (
              <form onSubmit={handleSaveTargetForm} className="mt-4 space-y-3">
                <div>
                  <label
                    htmlFor="savings-target-amount"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Nominal Target (Rp)
                  </label>
                  <input
                    id="savings-target-amount"
                    type="text"
                    inputMode="numeric"
                    value={targetAmountInput}
                    onChange={(e) => {
                      const val = parseNumericInput(e.target.value);
                      setTargetAmountInput(val > 0 ? formatThousandsInput(val) : '');
                    }}
                    placeholder="Kosongkan jika tanpa target"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="savings-target-date"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Tanggal Target (Opsional)
                  </label>
                  <input
                    id="savings-target-date"
                    type="date"
                    value={targetDateInput}
                    onChange={(e) => setTargetDateInput(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    className="min-h-[44px] flex-1 rounded-xl bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500"
                  >
                    Simpan Target
                  </button>
                  {target.amount > 0 && (
                    <button
                      type="button"
                      onClick={handleClearTarget}
                      className="min-h-[44px] rounded-xl border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/70 dark:text-red-400 dark:hover:bg-red-950/40"
                    >
                      Hapus Target
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowTargetEditor(false)}
                    className="min-h-[44px] rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Batal
                  </button>
                </div>
              </form>
            ) : targetProgress.hasTarget ? (
              <div className="mt-4 space-y-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-base font-bold text-slate-900 tabular-nums dark:text-slate-100">
                    {formatRupiah(summary.balance)}{' '}
                    <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                      / {formatRupiah(targetProgress.targetAmount)}
                    </span>
                  </span>
                  <span className="font-mono text-sm font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                    {targetProgress.progressPct}%
                  </span>
                </div>

                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-emerald-600 transition-all duration-300 dark:bg-emerald-500"
                    style={{width: `${targetProgress.progressPct}%`}}
                  />
                </div>

                {targetProgress.neededPerDay !== null &&
                  targetProgress.neededPerDay > 0 &&
                  !targetProgress.isAchieved && (
                    <p className="rounded-xl bg-sky-50/70 px-3 py-2 text-xs font-semibold text-sky-900 dark:bg-sky-950/40 dark:text-sky-200">
                      Butuh{' '}
                      <span className="font-mono font-bold tabular-nums">
                        {formatRupiah(targetProgress.neededPerDay)}
                      </span>{' '}
                      per hari untuk tercapai
                      {targetProgress.targetDate
                        ? ` (${formatDateID(targetProgress.targetDate)})`
                        : ''}
                      .
                    </p>
                  )}

                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {targetProgress.statusMessage}
                </p>
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                Belum ada target dipasang. Anda dapat menabung bebas atau memasang target nominal &amp; tanggal.
              </p>
            )}
          </section>

          {/* Pengingat Harian Quick Config */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Bell className="mt-0.5 h-5 w-5 shrink-0 text-sky-700 dark:text-sky-400" />
                <div>
                  <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    Pengingat Harian Tabungan
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    &ldquo;Sudah catat tabungan hari ini?&rdquo;
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={reminderPrefs.enabled}
                onClick={() =>
                  onReminderPrefsChange({
                    ...reminderPrefs,
                    enabled: !reminderPrefs.enabled,
                  })
                }
                className={`min-h-[44px] rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                  reminderPrefs.enabled
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'border border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {reminderPrefs.enabled ? 'Aktif' : 'Nonaktif'}
              </button>
            </div>

            <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
              <label
                htmlFor="savings-reminder-time-inline"
                className="text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Jam pengingat harian
              </label>
              <input
                id="savings-reminder-time-inline"
                type="time"
                disabled={!reminderPrefs.enabled}
                value={reminderPrefs.time}
                onChange={(e) =>
                  onReminderPrefsChange({
                    ...reminderPrefs,
                    time: e.target.value || '19:00',
                  })
                }
                className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs font-semibold text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </section>
        </div>
      </div>

      {/* Kalender Bulanan Setoran */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CalendarDays className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                Kalender Tabungan · {formatMonthFullID(calMonthKey)}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Hari bertanda hijau menandakan Anda mencatat setoran pada tanggal tersebut.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => shiftCalendarMonth(-1)}
              aria-label="Bulan sebelumnya"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => shiftCalendarMonth(1)}
              aria-label="Bulan berikutnya"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-7 gap-1.5 text-center">
          {WEEKDAYS_SHORT.map((wd) => (
            <div
              key={wd}
              className="py-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400"
            >
              {wd}
            </div>
          ))}

          {calendarCells.map((cell, idx) => {
            if (!cell.day || !cell.iso) {
              return <div key={`empty-${idx}`} className="h-12 sm:h-14" />;
            }
            const agg = dayAggregates.get(cell.iso);
            const hasDep = Boolean(agg && agg.deposits > 0);
            const hasWit = Boolean(agg && agg.withdrawals > 0);
            const isToday = cell.iso === todayIso;
            const isSelected = cell.iso === selectedDayIso;

            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => setSelectedDayIso(cell.iso)}
                aria-label={`Tanggal ${formatDateID(cell.iso)}${hasDep ? ', ada setoran' : ''}`}
                className={`flex h-12 flex-col items-center justify-center rounded-xl border text-xs transition-colors sm:h-14 ${
                  isSelected
                    ? 'border-sky-600 ring-2 ring-sky-500/25'
                    : hasDep
                      ? 'border-emerald-200 bg-emerald-50/80 dark:border-emerald-800/80 dark:bg-emerald-950/50'
                      : 'border-slate-100 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800'
                }`}
              >
                <span
                  className={`font-mono font-bold ${
                    isToday
                      ? 'text-sky-700 dark:text-sky-400'
                      : hasDep
                        ? 'text-emerald-800 dark:text-emerald-300'
                        : 'text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {cell.day}
                </span>
                <div className="mt-1 flex items-center gap-1">
                  {hasDep && (
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                  )}
                  {hasWit && (
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500 dark:bg-amber-400" />
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {selectedDayIso && (
          <div className="mt-4 rounded-xl bg-slate-50 p-3.5 text-xs dark:bg-slate-800/60">
            <p className="font-semibold text-slate-800 dark:text-slate-200">
              Catatan Tanggal {formatDateID(selectedDayIso)}:
            </p>
            {selectedDayEntries.length === 0 ? (
              <p className="mt-1 text-slate-500 dark:text-slate-400">
                Belum ada setoran atau penarikan pada tanggal ini.
              </p>
            ) : (
              <ul className="mt-1.5 space-y-1">
                {selectedDayEntries.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-300"
                  >
                    <span className="truncate">
                      {item.kind === 'deposit' ? 'Setoran' : 'Penarikan'}
                      {item.label ? ` · ${item.label}` : ''}
                      {item.notes ? ` (${item.notes})` : ''}
                    </span>
                    <span
                      className={`font-mono font-bold tabular-nums shrink-0 ${
                        item.kind === 'deposit'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {item.kind === 'deposit' ? '+' : '-'}
                      {formatRupiah(item.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* Grafik Tabungan */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            Grafik Perkembangan Tabungan
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Pantau konsistensi setoran dan pertumbuhan saldo terkumpul Anda.
          </p>
        </div>
        <SavingsChart entries={entries} todayIso={todayIso} />
      </section>

      {/* Daftar Riwayat */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              Daftar Riwayat Tabungan ({filteredHistory.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Urutan terbaru ke terlama. Anda dapat mengubah atau menghapus catatan kapan saja.
            </p>
          </div>

          <select
            aria-label="Filter riwayat tabungan per bulan"
            value={historyMonthFilter}
            onChange={(e) => setHistoryMonthFilter(e.target.value)}
            className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="all">Semua Bulan</option>
            {availableMonths.map((ym) => (
              <option key={ym} value={ym}>
                {formatMonthFullID(ym)}
              </option>
            ))}
          </select>
        </div>

        {filteredHistory.length === 0 ? (
          <p className="mt-4 rounded-xl bg-slate-50 p-6 text-center text-xs text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
            Belum ada catatan tabungan pada filter bulan ini.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            {filteredHistory.map((entry) => {
              const isDep = entry.kind === 'deposit';
              return (
                <div
                  key={entry.id}
                  className="flex flex-col gap-3 py-3.5 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-xs font-bold ${
                          isDep
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {isDep ? 'Setoran' : 'Penarikan'}
                      </span>
                      <span className="text-xs text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
                        {formatDateID(entry.date)}
                      </span>
                      {entry.label && (
                        <>
                          <span className="text-xs text-slate-400" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-xs font-semibold text-sky-800 dark:text-sky-300">
                            {entry.label}
                          </span>
                        </>
                      )}
                    </div>
                    {entry.notes && (
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                        {entry.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <span
                      className={`font-mono text-base font-bold tabular-nums ${
                        isDep
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {isDep ? '+' : '-'}
                      {formatRupiah(entry.amount)}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleStartEdit(entry)}
                        aria-label={`Ubah catatan ${formatRupiah(entry.amount)}`}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Ubah</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onRequestDeleteEntry(entry)}
                        aria-label={`Hapus catatan ${formatRupiah(entry.amount)}`}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/70 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
