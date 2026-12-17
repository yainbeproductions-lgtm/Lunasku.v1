import React, {useEffect, useMemo, useState} from 'react';
import {
  Check,
  Copy,
  Download,
  MessageCircle,
  Printer,
  Share2,
  X,
} from 'lucide-react';
import type {SavingsEntry, SavingsTarget} from '../types/savings';
import {
  computeSavingsStreak,
  computeSavingsSummary,
  computeSavingsTargetProgress,
} from '../utils/savingsMath';
import {
  downloadSavingsPdf,
  formatMonthFullID,
  generateSavingsPdfBlob,
} from '../utils/savingsPdf';
import {formatDateID, formatRupiah} from '../utils/formatters';
import {DEFAULT_USER_DISPLAY_NAME} from '../utils/storage';

interface SavingsPdfModalProps {
  entries: SavingsEntry[];
  initialMonthKey: string; // YYYY-MM
  target: SavingsTarget;
  todayIso: string;
  userName?: string;
  onClose: () => void;
  onNotify?: (message: string) => void;
}

export const SavingsPdfModal: React.FC<SavingsPdfModalProps> = ({
  entries,
  initialMonthKey,
  target,
  todayIso,
  userName,
  onClose,
  onNotify,
}) => {
  const [selectedMonth, setSelectedMonth] = useState(
    initialMonthKey || todayIso.slice(0, 7)
  );
  const [copied, setCopied] = useState(false);

  const ownerName = (userName || '').trim() || DEFAULT_USER_DISPLAY_NAME;
  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const availableMonths = useMemo(() => {
    const set = new Set<string>([
      todayIso.slice(0, 7),
      initialMonthKey || todayIso.slice(0, 7),
    ]);
    for (const e of entries) {
      if (/^\d{4}-\d{2}/.test(e.date)) {
        set.add(e.date.slice(0, 7));
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [entries, todayIso, initialMonthKey]);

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

  const monthEntries = useMemo(
    () =>
      entries
        .filter((e) => e.date.startsWith(selectedMonth))
        .sort((a, b) => {
          const cmp = b.date.localeCompare(a.date);
          if (cmp !== 0) return cmp;
          return b.createdAt.localeCompare(a.createdAt);
        }),
    [entries, selectedMonth]
  );

  const {monthDeposits, monthWithdrawals} = useMemo(() => {
    let dep = 0;
    let wit = 0;
    for (const e of monthEntries) {
      if (e.kind === 'deposit') dep += e.amount;
      else wit += e.amount;
    }
    return {monthDeposits: dep, monthWithdrawals: wit};
  }, [monthEntries]);

  const [yyyy, mm] = selectedMonth.split('-');
  const previewFilename = `Tabungan-${mm || '01'}-${yyyy || '2026'}.pdf`;

  const shareText = [
    `*Ringkasan Tabungan Harian LunasKu (${formatMonthFullID(selectedMonth)})*`,
    `Pemilik: ${ownerName}`,
    `Saldo Terkumpul: ${formatRupiah(summary.balance)}`,
    `Total Masuk Bulan Ini: ${formatRupiah(monthDeposits)}`,
    `Total Penarikan Bulan Ini: ${formatRupiah(monthWithdrawals)}`,
    `Streak Menabung: ${streak.currentStreak} hari`,
    `Dicatat dengan LunasKu`,
  ].join('\n');

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  const handleDownloadPdf = () => {
    const filename = downloadSavingsPdf({
      entries,
      monthKey: selectedMonth,
      target,
      todayIso,
      userName: ownerName,
    });
    onNotify?.(`PDF ${filename} berhasil diunduh.`);
  };

  const handleCopyShareText = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      onNotify?.('Ringkasan tabungan disalin ke papan klip.');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      onNotify?.('Gagal menyalin teks. Gunakan tombol Bagikan WhatsApp.');
    }
  };

  const handleNativeShare = async () => {
    if (!canNativeShare) return;
    try {
      const {blob, filename} = generateSavingsPdfBlob({
        entries,
        monthKey: selectedMonth,
        target,
        todayIso,
        userName: ownerName,
      });
      const file = new File([blob], filename, {type: 'application/pdf'});
      if (
        typeof navigator.canShare === 'function' &&
        navigator.canShare({files: [file]})
      ) {
        await navigator.share({
          files: [file],
          title: `Ringkasan Tabungan ${formatMonthFullID(selectedMonth)}`,
          text: shareText,
        });
        return;
      }
      await navigator.share({
        title: `Ringkasan Tabungan ${formatMonthFullID(selectedMonth)}`,
        text: shareText,
      });
    } catch {
      // Dismissed native share sheet
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/80 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="savings-pdf-modal-title"
    >
      {/* Top Toolbar */}
      <div className="print:hidden border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 md:px-6">
        <div className="mx-auto flex max-w-[920px] flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau ringkasan tabungan"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <X className="h-5 w-5" />
            </button>
            <div>
              <h2
                id="savings-pdf-modal-title"
                className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 sm:text-base"
              >
                Pratinjau Ringkasan Tabungan
              </h2>
              <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                {previewFilename} · 1 Halaman A4 (Mode Cetak Terang)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Pilih bulan ringkasan PDF"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {availableMonths.map((ym) => (
                <option key={ym} value={ym}>
                  {formatMonthFullID(ym)}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              <span>Unduh PDF</span>
            </button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-800 whitespace-nowrap dark:bg-sky-600 dark:hover:bg-sky-500"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Bagikan WhatsApp</span>
            </a>

            {canNativeShare && (
              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Share2 className="h-4 w-4" />
                <span>Bagikan</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleCopyShareText()}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {copied ? (
                <Check className="h-4 w-4 text-emerald-600" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              <span>{copied ? 'Tersalin' : 'Salin Teks'}</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Printer className="h-4 w-4" />
              <span>Cetak</span>
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Always-Light A4 Paper Sheet */}
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        className="flex-1 overflow-y-auto p-4 sm:p-8 lg:p-10 print:overflow-visible print:p-0"
      >
        <article
          id="invoice-print-sheet"
          className="mx-auto w-full max-w-[794px] rounded-xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl ring-1 ring-black/5 sm:p-10 lg:p-12 print:max-w-none print:rounded-none print:border-0 print:p-6 print:shadow-none print:ring-0"
        >
          {/* Top User Identity Strip */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-50 px-3.5 py-2 text-xs text-emerald-900">
            <span className="font-semibold">Pemilik Akun: {ownerName}</span>
            <span className="text-slate-600">
              Dicetak: {formatDateID(todayIso)}
            </span>
          </div>

          {/* Letterhead */}
          <div className="flex flex-col gap-3 border-b border-slate-200 pb-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="font-display text-2xl font-extrabold tracking-tight text-sky-700">
                LunasKu
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Catatan uang terkumpul pribadi (terpisah dari data hutang)
              </p>
            </div>
            <div className="sm:text-right">
              <p className="font-display text-lg font-bold tracking-tight text-slate-900 uppercase">
                Ringkasan Tabungan Harian
              </p>
              <p className="mt-1 font-mono text-sm font-bold text-emerald-700">
                Periode: {formatMonthFullID(selectedMonth)}
              </p>
            </div>
          </div>

          {/* Summary Box */}
          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <p className="text-[11px] font-semibold text-slate-500">
                  Saldo Terkumpul Saat Ini
                </p>
                <p className="mt-1 font-mono text-base font-bold text-emerald-700 tabular-nums">
                  {formatRupiah(summary.balance)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-500">
                  Setoran Bulan Ini
                </p>
                <p className="mt-1 font-mono text-base font-bold text-sky-700 tabular-nums">
                  {formatRupiah(monthDeposits)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-500">
                  Penarikan Bulan Ini
                </p>
                <p className="mt-1 font-mono text-base font-bold text-amber-700 tabular-nums">
                  {formatRupiah(monthWithdrawals)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-500">
                  Streak Menabung
                </p>
                <p className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
                  {streak.currentStreak} hari
                </p>
              </div>
            </div>

            {targetProgress.hasTarget && (
              <p className="mt-3 border-t border-slate-200 pt-2.5 text-xs text-slate-700">
                Target: <strong className="font-mono">{formatRupiah(targetProgress.targetAmount)}</strong> ({targetProgress.progressPct}%)
                {targetProgress.targetDate
                  ? ` · Batas: ${formatDateID(targetProgress.targetDate)}`
                  : ''}
                {targetProgress.neededPerDay && targetProgress.neededPerDay > 0
                  ? ` · Butuh ${formatRupiah(targetProgress.neededPerDay)}/hari`
                  : ''}
              </p>
            )}
          </div>

          {/* Monthly Entries Table */}
          <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-sky-50 text-slate-800">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Tanggal</th>
                  <th className="px-3 py-2.5 font-semibold">Jenis</th>
                  <th className="px-3 py-2.5 font-semibold">Label</th>
                  <th className="px-3 py-2.5 font-semibold">Catatan</th>
                  <th className="px-3 py-2.5 text-right font-semibold">
                    Jumlah (Rp)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {monthEntries.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-6 text-center text-slate-500"
                    >
                      Belum ada catatan setoran atau penarikan pada bulan{' '}
                      {formatMonthFullID(selectedMonth)}.
                    </td>
                  </tr>
                ) : (
                  monthEntries.map((entry) => {
                    const isDeposit = entry.kind === 'deposit';
                    return (
                      <tr key={entry.id}>
                        <td className="px-3 py-2.5 font-mono text-slate-700">
                          {formatDateID(entry.date)}
                        </td>
                        <td
                          className={`px-3 py-2.5 font-semibold ${
                            isDeposit ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {isDeposit ? 'Setoran' : 'Penarikan'}
                        </td>
                        <td className="px-3 py-2.5 text-slate-800">
                          {entry.label || '-'}
                        </td>
                        <td className="px-3 py-2.5 text-slate-600">
                          {entry.notes || '-'}
                        </td>
                        <td
                          className={`px-3 py-2.5 text-right font-mono font-bold tabular-nums ${
                            isDeposit ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {isDeposit ? '+' : '-'}
                          {formatRupiah(entry.amount)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Footer */}
          <div className="mt-7 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3.5 text-[11px] text-slate-500">
            <span className="font-semibold text-slate-700">
              Dibuat dengan LunasKu
            </span>
            <span>
              Ringkasan Tabungan {formatMonthFullID(selectedMonth)} · Halaman 1 dari 1
            </span>
          </div>
        </article>
      </div>
    </div>
  );
};
