import React, {useEffect} from 'react';
import {Award, CheckCircle2, FileText} from 'lucide-react';
import type {Debt, InvoiceRecord} from '../types/debt';
import {formatRupiah} from '../utils/formatters';

interface CelebrationModalProps {
  debt: Debt;
  receipt?: InvoiceRecord | null;
  onViewReceipt?: (invoice: InvoiceRecord) => void;
  onClose: () => void;
}

export const CelebrationModal: React.FC<CelebrationModalProps> = ({
  debt,
  receipt,
  onViewReceipt,
  onClose,
}) => {
  const totalPaidHistory = debt.payments.reduce((s, p) => s + p.amount, 0);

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="celebration-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-3xl border border-emerald-200 bg-white p-6 text-center shadow-2xl dark:border-emerald-900 dark:bg-slate-900">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
          <Award className="h-9 w-9" />
        </div>
        <h2
          id="celebration-title"
          className="mt-4 font-display text-2xl font-bold text-slate-900 dark:text-slate-100"
        >
          Selamat! Hutang Lunas
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          Satu beban finansial berhasil Anda selesaikan. Hutang{' '}
          <strong className="text-slate-900 dark:text-slate-100">{debt.lenderName}</strong> kini resmi
          berstatus <strong className="text-emerald-700 dark:text-emerald-400">Lunas (Rp 0)</strong>.
        </p>

        <div className="mt-5 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/40">
          <div className="flex items-center justify-between text-xs text-emerald-900 dark:text-emerald-200">
            <span>Pokok Awal</span>
            <span className="font-mono font-semibold tabular-nums">
              {formatRupiah(debt.initialPrincipal)}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-emerald-900 dark:text-emerald-200">
            <span>Total Tercatat Dibayar</span>
            <span className="font-mono font-bold tabular-nums">
              {formatRupiah(totalPaidHistory)}
            </span>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2.5">
          {receipt && onViewReceipt && (
            <button
              type="button"
              onClick={() => onViewReceipt(receipt)}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <FileText className="h-4 w-4 text-sky-700 dark:text-sky-400" />
              <span>Unduh Bukti PDF ({receipt.invoiceNumber})</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>Lanjut Pantau Keuangan</span>
          </button>
        </div>
      </div>
    </div>
  );
};
