import React, {useRef, useState} from 'react';
import type {User} from 'firebase/auth';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckSquare,
  Cloud,
  Database,
  FileJson,
  FileSpreadsheet,
  FileText,
  Info,
  Laptop,
  LogIn,
  LogOut,
  Moon,
  PiggyBank,
  RotateCcw,
  Square,
  Sun,
  Trash2,
  Upload,
  UserCheck,
  UserX,
} from 'lucide-react';
import type {
  BackupPayload,
  Debt,
  ReminderPreferences,
  ThemeMode,
} from '../types/debt';
import type {SavingsReminderPrefs} from '../types/savings';
import {DEBT_TYPE_LABELS, formatRupiah} from '../utils/formatters';
import {APP_VERSION, DEFAULT_SAVINGS_REMINDER, parseBackupJson} from '../utils/storage';
import {PWAInstallButton} from './PWAInstallButton';
import type {SyncState} from './SyncStatusBadge';

interface SettingsViewProps {
  debts: Debt[];
  invoiceCount: number;
  userDisplayName: string;
  currentUser: User | null;
  syncState: SyncState;
  themeMode: ThemeMode;
  reminderPrefs: ReminderPreferences;
  onUserDisplayNameChange: (name: string) => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onSignOut: () => void;
  onRequestDeleteAccount: () => void;
  onThemeChange: (mode: ThemeMode) => void;
  onReminderPrefsChange: (next: ReminderPreferences) => void;
  onRequestDeleteDebt: (debt: Debt) => void;
  onRequestDeleteSelected: (selectedDebts: Debt[]) => void;
  onRequestClearAll: () => void;
  onRequestResetSeed: () => void;
  onExportExcel: () => void;
  onDownloadBackupJson: () => void;
  onRestoreBackup: (payload: BackupPayload) => void;
  onOpenInvoiceHistory: () => void;
  savingsBalance?: number;
  savingsCount?: number;
  savingsReminder?: SavingsReminderPrefs;
  onOpenSavings?: () => void;
  onSavingsReminderChange?: (next: SavingsReminderPrefs) => void;
  onRequestClearSavings?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  debts,
  invoiceCount,
  userDisplayName,
  currentUser,
  syncState,
  themeMode,
  reminderPrefs,
  onUserDisplayNameChange,
  onOpenAuth,
  onSignOut,
  onRequestDeleteAccount,
  onThemeChange,
  onReminderPrefsChange,
  onRequestDeleteDebt,
  onRequestDeleteSelected,
  onRequestClearAll,
  onRequestResetSeed,
  onExportExcel,
  onDownloadBackupJson,
  onRestoreBackup,
  onOpenInvoiceHistory,
  savingsBalance = 0,
  savingsCount = 0,
  savingsReminder = DEFAULT_SAVINGS_REMINDER,
  onOpenSavings,
  onSavingsReminderChange,
  onRequestClearSavings,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [restoreFeedback, setRestoreFeedback] = useState<{
    kind: 'error' | 'success';
    text: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const validSelectedIds = selectedIds.filter((id) =>
    debts.some((d) => d.id === id)
  );
  const selectedDebts = debts.filter((d) => validSelectedIds.includes(d.id));
  const allSelected = debts.length > 0 && validSelectedIds.length === debts.length;

  const toggleDebtSelection = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(debts.map((d) => d.id));
    }
  };

  const handleRestoreFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = parseBackupJson(text);
      if (!parsed.valid || !parsed.data) {
        setRestoreFeedback({
          kind: 'error',
          text: parsed.error || 'File cadangan JSON tidak valid.',
        });
      } else {
        onRestoreBackup(parsed.data);
        setRestoreFeedback({
          kind: 'success',
          text: `Berhasil memulihkan ${parsed.data.debts.length} hutang dari cadangan JSON.`,
        });
      }
    } catch {
      setRestoreFeedback({
        kind: 'error',
        text: 'Gagal membaca file dari perangkat.',
      });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
          Pengaturan Aplikasi
        </h1>
        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
          Atur akun, sinkronisasi cloud, tampilan tema, pengingat tagihan, riwayat dokumen PDF, serta cadangan data Anda.
        </p>
      </div>

      {/* Akun & Sinkronisasi Online */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        {currentUser ? (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                <UserCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  {currentUser.displayName || userDisplayName}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {currentUser.email || 'Akun Terhubung'}
                </p>
                <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-sky-400">
                  <Cloud className="h-3.5 w-3.5" />
                  <span>
                    Status Cloud:{' '}
                    {syncState === 'offline'
                      ? 'Offline (perubahan tersimpan lokal & otomatis sinkron saat online)'
                      : syncState === 'syncing'
                        ? 'Menyimpan ke Cloud Firestore...'
                        : 'Tersinkron Otomatis'}
                  </span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <LogOut className="h-4 w-4" />
              <span>Keluar</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-400">
                <Cloud className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Akun & Sinkronisasi Online
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  Masuk dengan Google atau Email untuk menyimpan data secara online dan menyinkronkan lintas perangkat.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800 whitespace-nowrap dark:bg-sky-600 dark:hover:bg-sky-500"
              >
                <LogIn className="h-4 w-4" />
                <span>Masuk / Daftar</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Nama Pengguna untuk Dokumen PDF */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <label
          htmlFor="settings-user-display-name"
          className="font-display text-base font-bold text-slate-900 dark:text-slate-100"
        >
          Nama Pemilik Dokumen
        </label>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Nama ini akan dicantumkan di bagian atas Invoice, Bukti Pembayaran, dan Pengingat PDF.
        </p>
        <input
          id="settings-user-display-name"
          type="text"
          value={userDisplayName}
          onChange={(e) => onUserDisplayNameChange(e.target.value)}
          placeholder="Contoh: Budi Santoso"
          className="mt-3 min-h-[44px] w-full max-w-md rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        />
      </section>

      {/* a. Tampilan (Terang, Gelap, Ikuti Sistem) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
          Tampilan Aplikasi
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Pilihan tema langsung diterapkan dan tersimpan otomatis di perangkat Anda.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {(
            [
              {
                id: 'light' as const,
                label: 'Terang',
                desc: 'Latar cerah & nyaman siang hari',
                icon: Sun,
              },
              {
                id: 'dark' as const,
                label: 'Gelap',
                desc: 'Abu-biru tua nyaman di mata',
                icon: Moon,
              },
              {
                id: 'system' as const,
                label: 'Ikuti Sistem',
                desc: 'Otomatis sesuai tema HP/PC',
                icon: Laptop,
              },
            ] as const
          ).map((opt) => {
            const Icon = opt.icon;
            const active = themeMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => onThemeChange(opt.id)}
                className={`flex min-h-[60px] items-center gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                  active
                    ? 'border-sky-700 bg-sky-50 text-sky-900 dark:border-sky-500 dark:bg-sky-950/60 dark:text-sky-200'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    active
                      ? 'bg-sky-700 text-white dark:bg-sky-600'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold">{opt.label}</p>
                  <p className="text-[11px] opacity-80">{opt.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* f. Pengingat */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-400">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Pengingat Tagihan
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Aktifkan pengingat otomatis dan pilih hari pengingat sebelum jatuh tempo.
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
            className={`min-h-[44px] rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              reminderPrefs.enabled
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {reminderPrefs.enabled ? 'Pengingat Aktif' : 'Pengingat Nonaktif'}
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {(
            [
              {key: 'h7' as const, label: 'Pengingat H-7 (7 hari sebelum)'},
              {key: 'h3' as const, label: 'Pengingat H-3 (3 hari sebelum)'},
              {key: 'h1' as const, label: 'Pengingat H-1 (1 hari sebelum)'},
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className={`flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                reminderPrefs[item.key]
                  ? 'border-sky-300 bg-sky-50/70 text-slate-900 dark:border-sky-800 dark:bg-sky-950/40 dark:text-slate-100'
                  : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300'
              } ${!reminderPrefs.enabled ? 'opacity-60' : ''}`}
            >
              <input
                type="checkbox"
                disabled={!reminderPrefs.enabled}
                checked={reminderPrefs[item.key]}
                onChange={(e) =>
                  onReminderPrefsChange({
                    ...reminderPrefs,
                    [item.key]: e.target.checked,
                  })
                }
                className="h-4 w-4 rounded border-slate-300 text-sky-700 focus:ring-sky-600 dark:border-slate-600 dark:bg-slate-800"
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>

        {onSavingsReminderChange && (
          <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  Pengingat Tabungan Harian
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Notifikasi &ldquo;Sudah catat tabungan hari ini?&rdquo; jika belum ada setoran hari ini.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="time"
                  aria-label="Jam pengingat tabungan harian"
                  disabled={!savingsReminder.enabled}
                  value={savingsReminder.time}
                  onChange={(e) =>
                    onSavingsReminderChange({
                      ...savingsReminder,
                      time: e.target.value || '19:00',
                    })
                  }
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-semibold text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                <button
                  type="button"
                  role="switch"
                  aria-checked={savingsReminder.enabled}
                  onClick={() =>
                    onSavingsReminderChange({
                      ...savingsReminder,
                      enabled: !savingsReminder.enabled,
                    })
                  }
                  className={`min-h-[44px] rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    savingsReminder.enabled
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                      : 'border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {savingsReminder.enabled ? 'Tabungan Aktif' : 'Tabungan Nonaktif'}
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Pintasan Catatan Tabungan Harian */}
      {onOpenSavings && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                <PiggyBank className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Catatan Tabungan Harian
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Saldo terkumpul:{' '}
                  <span className="font-mono font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                    {formatRupiah(savingsBalance)}
                  </span>{' '}
                  · {savingsCount} catatan tersimpan (terpisah dari hutang).
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenSavings}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
            >
              <span>Buka Catatan Tabungan</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* f. Riwayat Dokumen (Invoice, Bukti, Pengingat) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-400">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Riwayat Dokumen
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {invoiceCount} dokumen (invoice, bukti pembayaran, dan pengingat tagihan) tersimpan di perangkat.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenInvoiceHistory}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800 whitespace-nowrap dark:bg-sky-600 dark:hover:bg-sky-500"
          >
            <span>Buka Riwayat Dokumen</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* b & c. Kelola Data & Hapus Hutang Terpilih */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Kelola Data & Hapus Hutang Terpilih
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Centang beberapa hutang sekaligus untuk dihapus bersamaan, atau hapus satu per satu.
            </p>
          </div>

          {debts.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleSelectAll}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {allSelected ? (
                  <CheckSquare className="h-4 w-4 text-sky-700 dark:text-sky-400" />
                ) : (
                  <Square className="h-4 w-4" />
                )}
                <span>{allSelected ? 'Batal Pilih Semua' : 'Pilih Semua'}</span>
              </button>

              <button
                type="button"
                disabled={selectedDebts.length === 0}
                onClick={() => onRequestDeleteSelected(selectedDebts)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
              >
                <Trash2 className="h-4 w-4" />
                <span>
                  Hapus Hutang Terpilih
                  {selectedDebts.length > 0 ? ` (${selectedDebts.length})` : ''}
                </span>
              </button>
            </div>
          )}
        </div>

        {debts.length === 0 ? (
          <p className="mt-4 rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
            Saat ini tidak ada data hutang yang tersimpan.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {debts.map((debt) => {
              const checked = validSelectedIds.includes(debt.id);
              return (
                <div
                  key={debt.id}
                  className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleDebtSelection(debt.id)}
                      aria-label={`Pilih ${debt.lenderName}`}
                      className="h-5 w-5 shrink-0 rounded border-slate-300 text-sky-700 focus:ring-sky-600 dark:border-slate-600 dark:bg-slate-800"
                    />
                    <div className="min-w-0">
                      <p className="truncate font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                        {debt.lenderName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {DEBT_TYPE_LABELS[debt.type]} · Sisa{' '}
                        <span className="font-mono font-semibold text-slate-700 tabular-nums dark:text-slate-300">
                          {formatRupiah(debt.remainingBalance)}
                        </span>
                      </p>
                    </div>
                  </label>

                  <button
                    type="button"
                    onClick={() => onRequestDeleteDebt(debt)}
                    aria-label={`Hapus ${debt.lenderName}`}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 whitespace-nowrap shrink-0 dark:border-red-900/70 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950/50"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>Hapus</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* e. Cadangan Data (Excel & JSON Backup/Restore) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
            <Database className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Cadangan Data (Excel & JSON)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Ekspor laporan ke Excel (.xlsx) atau buat file cadangan JSON untuk dipulihkan kapan saja.
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Ekspor ke Excel (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={onDownloadBackupJson}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <FileJson className="h-4 w-4 text-sky-700 dark:text-sky-400" />
            <span>Unduh Cadangan JSON</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Upload className="h-4 w-4 text-sky-700 dark:text-sky-400" />
            <span>Pulihkan File JSON</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleRestoreFileChange(e)}
            className="hidden"
          />
        </div>

        {restoreFeedback && (
          <p
            role="status"
            className={`mt-3 rounded-xl px-3.5 py-2.5 text-xs font-medium ${
              restoreFeedback.kind === 'error'
                ? 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
            }`}
          >
            {restoreFeedback.text}
          </p>
        )}
      </section>

      {/* d. Zona Bahaya */}
      <section className="rounded-2xl border border-red-200 bg-red-50/40 p-5 dark:border-red-900/70 dark:bg-red-950/25">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-red-700 dark:text-red-400">
              Zona Bahaya
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              Menghapus seluruh data akan membersihkan daftar hutang dan invoice dari perangkat ini. Untuk menghapus semua data, Anda akan diminta mengetik kata HAPUS terlebih dahulu.
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={onRequestClearAll}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap"
          >
            <Trash2 className="h-4 w-4" />
            <span>Hapus Semua Data</span>
          </button>

          {onRequestClearSavings && (
            <button
              type="button"
              onClick={onRequestClearSavings}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-red-300 bg-white px-4 py-2.5 text-xs font-semibold text-red-700 hover:bg-red-50 whitespace-nowrap dark:border-red-800 dark:bg-slate-900 dark:text-red-400 dark:hover:bg-red-950/50"
            >
              <Trash2 className="h-4 w-4" />
              <span>Hapus Semua Catatan Tabungan</span>
            </button>
          )}

          {currentUser && (
            <button
              type="button"
              onClick={onRequestDeleteAccount}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-red-300 bg-red-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-red-800 whitespace-nowrap dark:border-red-800"
            >
              <UserX className="h-4 w-4" />
              <span>Hapus Akun & Semua Data</span>
            </button>
          )}

          <button
            type="button"
            onClick={onRequestResetSeed}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Muat Ulang Data Contoh</span>
          </button>
        </div>
      </section>

      {/* g. Info Aplikasi */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <Info className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Info Aplikasi
            </h2>
            <dl className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">
              <div>
                <dt className="inline font-semibold">Nama Aplikasi: </dt>
                <dd className="inline">LunasKu — Pengelola Hutang Pribadi</dd>
              </div>
              <div>
                <dt className="inline font-semibold">Versi: </dt>
                <dd className="inline font-mono">v{APP_VERSION}</dd>
              </div>
              <div>
                <dt className="inline font-semibold">Penyimpanan: </dt>
                <dd className="inline">
                  {currentUser
                    ? 'Cloud Firestore + Cache Offline (Tersinkron ke Akun Anda)'
                    : 'Lokal di perangkat Anda (Offline-first PWA, tanpa login)'}
                </dd>
              </div>
            </dl>
            <div className="mt-3">
              <PWAInstallButton />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
