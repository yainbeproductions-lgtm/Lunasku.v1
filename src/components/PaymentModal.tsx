import React, {useEffect, useMemo, useState} from 'react';
import {CheckCircle2, X} from 'lucide-react';
import type {Debt, PaymentRecord} from '../types/debt';
import {
  calculateDebtSummary,
  getBillingStatus,
  splitPaymentAmount,
} from '../utils/debtMath';
import {formatDateID, formatRupiah, getTodayISO, parseNumericInput} from '../utils/formatters';

interface PaymentModalProps {
  debt: Debt;
  onClose: () => void;
  onSavePayment: (debtId: string, payment: PaymentRecord, newRemaining: number) => void;
}

const PAYMENT_METHODS = [
  'Transfer Bank',
  'Autodebet',
  'E-Wallet / QRIS',
  'Tunai',
  'Kartu Debit',
  'Lainnya',
];

export const PaymentModal: React.FC<PaymentModalProps> = ({
  debt,
  onClose,
  onSavePayment,
}) => {
  const today = getTodayISO();
  const billing = useMemo(() => getBillingStatus(debt, today), [debt, today]);
  const summary = useMemo(() => calculateDebtSummary(debt, today), [debt, today]);

  const fullPayoffAmount =
    debt.remainingBalance + summary.currentInterest + billing.lateFee;

  const suggestedInstallment = Math.min(
    fullPayoffAmount,
    summary.effectiveMonthlyPayment + billing.lateFee
  );

  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState(suggestedInstallment);
  const [paymentMethod, setPaymentMethod] = useState('Transfer Bank');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const split = useMemo(
    () => splitPaymentAmount(debt, amount, billing.lateFee),
    [debt, amount, billing.lateFee]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!date) {
      setError('Tanggal pembayaran wajib diisi.');
      return;
    }
    if (amount <= 0) {
      setError('Jumlah pembayaran harus lebih besar dari Rp 0.');
      return;
    }

    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const record: PaymentRecord = {
      id: `pay-${Date.now()}`,
      date,
      time: timeStr,
      amount: Math.round(amount),
      principalPaid: split.principalPaid,
      interestPaid: split.interestPaid,
      lateFeePaid: split.lateFeePaid,
      paymentMethod,
      installmentNumber: debt.payments.length + 1,
      remainingBefore: debt.remainingBalance,
      remainingAfter: split.newRemainingBalance,
      notes: notes.trim() || 'Pembayaran cicilan',
    };

    onSavePayment(debt.id, record, split.newRemainingBalance);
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
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900 sm:max-w-lg sm:rounded-2xl sm:p-6">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700 sm:hidden" />
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="payment-modal-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              Catat Pembayaran
            </h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
              {debt.lenderName} · Sisa {formatRupiah(debt.remainingBalance)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form pembayaran"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {billing.lateFee > 0 && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-200">
              <p className="font-semibold">
                Tagihan terlambat {billing.daysOverdue} hari
              </p>
              <p className="mt-0.5 text-xs">
                Termasuk estimasi denda keterlambatan sebesar{' '}
                <span className="font-mono font-semibold tabular-nums">
                  {formatRupiah(billing.lateFee)}
                </span>
                .
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="payment-date"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Tanggal Bayar ({formatDateID(date)})
              </label>
              <input
                id="payment-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="payment-method"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Metode Pembayaran
              </label>
              <select
                id="payment-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="payment-amount"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Jumlah Pembayaran (Rp)
            </label>
            <input
              id="payment-amount"
              type="text"
              inputMode="numeric"
              value={amount > 0 ? amount.toLocaleString('id-ID') : ''}
              onChange={(e) => {
                setError('');
                setAmount(parseNumericInput(e.target.value));
              }}
              placeholder="Contoh: 1.500.000"
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-base font-semibold text-slate-900 tabular-nums focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <div className="mt-2 flex flex-wrap gap-2">
              {debt.minimumPayment > 0 && (
                <button
                  type="button"
                  onClick={() => setAmount(debt.minimumPayment + billing.lateFee)}
                  className="min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
                >
                  Minimum ({formatRupiah(debt.minimumPayment + billing.lateFee)})
                </button>
              )}
              <button
                type="button"
                onClick={() => setAmount(suggestedInstallment)}
                className="min-h-[44px] rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-medium text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/60 whitespace-nowrap"
              >
                Cicilan ({formatRupiah(suggestedInstallment)})
              </button>
              <button
                type="button"
                onClick={() => setAmount(fullPayoffAmount)}
                className="min-h-[44px] rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60 whitespace-nowrap"
              >
                Lunasi Semua ({formatRupiah(fullPayoffAmount)})
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/70">
            <p className="font-semibold text-slate-700 dark:text-slate-200">Rincian Alokasi Otomatis</p>
            <div className="mt-2 grid grid-cols-2 gap-y-1.5 text-slate-600 dark:text-slate-300">
              <span>Denda terbayar</span>
              <span className="text-right font-mono font-medium text-slate-900 tabular-nums dark:text-slate-100">
                {formatRupiah(split.lateFeePaid)}
              </span>
              <span>Bunga bulan berjalan</span>
              <span className="text-right font-mono font-medium text-slate-900 tabular-nums dark:text-slate-100">
                {formatRupiah(split.interestPaid)}
              </span>
              <span>Pengurang pokok</span>
              <span className="text-right font-mono font-semibold text-sky-700 tabular-nums dark:text-sky-400">
                {formatRupiah(split.principalPaid)}
              </span>
              <span className="border-t border-slate-200 pt-1.5 font-semibold text-slate-800 dark:border-slate-700 dark:text-slate-100">
                Sisa hutang setelah bayar
              </span>
              <span className="border-t border-slate-200 pt-1.5 text-right font-mono font-bold text-emerald-700 tabular-nums dark:border-slate-700 dark:text-emerald-400">
                {formatRupiah(split.newRemainingBalance)}
              </span>
            </div>
          </div>

          <div>
            <label
              htmlFor="payment-notes"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Catatan (Opsional)
            </label>
            <input
              id="payment-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Transfer BCA mobile"
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
              {error}
            </p>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Simpan Pembayaran</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
