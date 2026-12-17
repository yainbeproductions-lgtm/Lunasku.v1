import React from 'react';
import {CloudUpload, Database} from 'lucide-react';

interface MigrationModalProps {
  localDebtCount: number;
  localDocCount: number;
  localSavingsCount?: number;
  importing: boolean;
  onImport: () => void;
  onSkip: () => void;
}

export const MigrationModal: React.FC<MigrationModalProps> = ({
  localDebtCount,
  localDocCount,
  localSavingsCount = 0,
  importing,
  onImport,
  onSkip,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="migration-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-400">
            <Database className="h-5 w-5" />
          </div>
          <div>
            <h2
              id="migration-modal-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              Data Lokal Ditemukan
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Perangkat ini menyimpan{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {localDebtCount} hutang
              </strong>
              {localDocCount > 0 ? `, ${localDocCount} dokumen PDF` : ''}
              {localSavingsCount > 0 ? `, dan ${localSavingsCount} catatan tabungan` : ''}.
              Apakah Anda ingin memindahkannya ke akun online Anda agar tersinkron di semua perangkat?
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            disabled={importing}
            onClick={onImport}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-sky-700 px-4 py-3 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-55 dark:bg-sky-600 dark:hover:bg-sky-500"
          >
            <CloudUpload className="h-4 w-4" />
            <span>
              {importing
                ? 'Mengimpor ke Akun...'
                : 'Impor data dari perangkat ini ke akun saya'}
            </span>
          </button>

          <button
            type="button"
            disabled={importing}
            onClick={onSkip}
            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-55 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Lewati (Gunakan Data Akun Saja)
          </button>
        </div>
      </div>
    </div>
  );
};
