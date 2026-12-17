import React, {useEffect, useState} from 'react';
import {
  Check,
  Copy,
  Download,
  MessageCircle,
  Printer,
  Share2,
  X,
} from 'lucide-react';
import type {InvoiceRecord} from '../types/debt';
import {DEBT_TYPE_LABELS, formatDateID, formatRupiah} from '../utils/formatters';
import {
  buildInvoiceShareText,
  downloadInvoicePdf,
  generateInvoicePdfBlob,
} from '../utils/invoices';
import {DEFAULT_USER_DISPLAY_NAME} from '../utils/storage';

interface InvoicePreviewModalProps {
  invoice: InvoiceRecord;
  onClose: () => void;
  onNotify?: (message: string) => void;
}

export const InvoicePreviewModal: React.FC<InvoicePreviewModalProps> = ({
  invoice,
  onClose,
  onNotify,
}) => {
  const [copied, setCopied] = useState(false);

  const shareText = buildInvoiceShareText(invoice);
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const isReceipt = invoice.kind === 'kuitansi';
  const isReminder = invoice.kind === 'pengingat';
  const isMonthlyReminder = invoice.kind === 'pengingat_bulanan';
  const ownerName = invoice.userName || DEFAULT_USER_DISPLAY_NAME;
  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleDownloadPdf = () => {
    const filename = downloadInvoicePdf(invoice);
    onNotify?.(`PDF ${filename} berhasil diunduh.`);
  };

  const handleCopyShareText = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      onNotify?.('Ringkasan dokumen disalin ke papan klip.');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      onNotify?.('Gagal menyalin teks. Gunakan tombol Bagikan WhatsApp.');
    }
  };

  const handleNativeShare = async () => {
    if (!canNativeShare) return;
    try {
      const {blob, filename} = generateInvoicePdfBlob(invoice);
      const file = new File([blob], filename, {type: 'application/pdf'});
      if (
        typeof navigator.canShare === 'function' &&
        navigator.canShare({files: [file]})
      ) {
        await navigator.share({
          files: [file],
          title: `${invoice.invoiceNumber} — ${invoice.lenderName}`,
          text: shareText,
        });
        return;
      }
      await navigator.share({
        title: `${invoice.invoiceNumber} — ${invoice.lenderName}`,
        text: shareText,
      });
    } catch {
      // User dismissed native share sheet
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const sortedPayments = [...invoice.paymentsSnapshot].sort((a, b) =>
    b.date.localeCompare(a.date)
  );

  const modalHeading = isReceipt
    ? 'Pratinjau Bukti Pembayaran'
    : isReminder
      ? 'Pratinjau Pengingat Tagihan'
      : isMonthlyReminder
        ? 'Pratinjau Pengingat Bulanan'
        : 'Pratinjau Invoice Tagihan';

  const sheetTitle = isReceipt
    ? 'Bukti Pembayaran'
    : isReminder
      ? 'Pengingat Tagihan'
      : isMonthlyReminder
        ? 'Pengingat Tagihan Bulanan'
        : 'Invoice Tagihan Hutang';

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
      aria-labelledby="invoice-modal-title"
    >
      {/* Top Action Toolbar (Hidden when printing) */}
      <div className="print:hidden border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 md:px-6">
        <div className="mx-auto flex max-w-[920px] flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <X className="h-5 w-5" />
            </button>
            <div>
              <h2
                id="invoice-modal-title"
                className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 sm:text-base"
              >
                {modalHeading}
              </h2>
              <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                {invoice.invoiceNumber} · 1 Halaman A4 (Mode Cetak Terang)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-800 whitespace-nowrap dark:bg-sky-600 dark:hover:bg-sky-500"
            >
              <Download className="h-4 w-4" />
              <span>Unduh PDF</span>
            </button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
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
              onClick={handlePrint}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Printer className="h-4 w-4" />
              <span>Cetak</span>
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable A4 Paper Container (Always Light Theme for Print Readability) */}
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
          {/* User Identity Strip */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-sky-50 px-3.5 py-2 text-xs text-sky-900">
            <span className="font-semibold">Pemilik Akun: {ownerName}</span>
            <span className="text-slate-600">
              Terbit: {formatDateID(invoice.issuedDate)}
              {invoice.paymentTime ? ` · ${invoice.paymentTime} WIB` : ''}
            </span>
          </div>

          {/* Letterhead */}
          <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="font-display text-2xl font-extrabold tracking-tight text-sky-700">
                LunasKu
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Pengelola Hutang & Catatan Pembayaran Pribadi
              </p>
            </div>
            <div className="sm:text-right">
              <p className="font-display text-lg font-bold tracking-tight text-slate-900 uppercase">
                {sheetTitle}
              </p>
              <p className="mt-1 font-mono text-sm font-bold text-sky-700">
                {invoice.invoiceNumber}
              </p>
            </div>
          </div>

          {isMonthlyReminder ? (
            <>
              <div className="mt-5 flex flex-col gap-3 rounded-xl bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Periode Tagihan Bulanan
                  </p>
                  <p className="mt-0.5 font-display text-base font-bold text-slate-900">
                    {invoice.monthLabel}
                  </p>
                  <p className="text-xs text-slate-600">
                    {(invoice.monthlyBills || []).length} pinjaman aktif · diurutkan dari jatuh tempo terdekat
                  </p>
                </div>
                <div className="sm:text-right">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Total Dana Disiapkan
                  </p>
                  <p className="mt-0.5 font-mono text-xl font-extrabold text-sky-700 tabular-nums">
                    {formatRupiah(invoice.totalBillAmount)}
                  </p>
                </div>
              </div>

              <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-sky-50 text-slate-700">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">No</th>
                      <th className="px-3 py-2.5 font-semibold">Pemberi Pinjaman</th>
                      <th className="px-3 py-2.5 font-semibold">Cicilan</th>
                      <th className="px-3 py-2.5 font-semibold">Jatuh Tempo</th>
                      <th className="px-3 py-2.5 font-semibold">Status</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Tagihan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {(invoice.monthlyBills || []).length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                          Tidak ada tagihan aktif pada periode ini.
                        </td>
                      </tr>
                    ) : (
                      (invoice.monthlyBills || []).map((item, idx) => (
                        <tr key={item.debtId}>
                          <td className="px-3 py-2.5 font-mono text-slate-600">{idx + 1}</td>
                          <td className="px-3 py-2.5 font-semibold text-slate-900">
                            {item.lenderName}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-slate-600">
                            ke-{item.installmentNumber}/{item.totalTenor}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-slate-700">
                            {formatDateID(item.dueDate)}
                          </td>
                          <td
                            className={`px-3 py-2.5 font-semibold ${
                              item.isOverdue
                                ? 'text-red-600'
                                : item.paidThisMonth
                                  ? 'text-emerald-700'
                                  : 'text-sky-700'
                            }`}
                          >
                            {item.statusText}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                            {item.paidThisMonth
                              ? 'Rp 0 (Lunas)'
                              : formatRupiah(item.amountDue)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <>
              {/* Parties & Status Metadata */}
              <div className="mt-5 grid grid-cols-1 gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Pemberi Pinjaman
                  </p>
                  <p className="mt-1 font-display text-base font-bold text-slate-900">
                    {invoice.lenderName}
                  </p>
                  <p className="text-xs text-slate-600">
                    Jenis: {DEBT_TYPE_LABELS[invoice.debtType]}
                    {invoice.installmentNumber && invoice.totalTenor
                      ? ` · Cicilan ke-${invoice.installmentNumber} dari ${invoice.totalTenor}`
                      : ''}
                  </p>
                </div>

                <div className="sm:text-right">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {isReceipt
                      ? 'Metode & Status'
                      : isReminder
                        ? 'Jatuh Tempo & Sisa Hari'
                        : 'Status & Jatuh Tempo'}
                  </p>
                  {isReceipt ? (
                    <>
                      <span className="mt-1 inline-block rounded-lg border-2 border-emerald-600 bg-emerald-50 px-3 py-0.5 font-display text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                        {invoice.stampLabel || 'Cicilan Lunas'}
                      </span>
                      <p className="mt-1 text-xs text-slate-600">
                        Metode: {invoice.paymentMethod || 'Transfer Bank'}
                      </p>
                    </>
                  ) : isReminder ? (
                    <>
                      <p
                        className={`mt-1 font-display text-base font-bold ${
                          invoice.status === 'Telat' || (invoice.daysDiff ?? 0) < 0
                            ? 'text-red-600'
                            : invoice.status === 'Lunas'
                              ? 'text-emerald-700'
                              : 'text-sky-700'
                        }`}
                      >
                        {invoice.countdownLabel || invoice.status}
                      </p>
                      <p className="text-xs text-slate-600">
                        Jatuh Tempo: {formatDateID(invoice.dueDate)}
                      </p>
                    </>
                  ) : (
                    <>
                      <p
                        className={`mt-1 font-display text-base font-bold ${
                          invoice.status === 'Lunas'
                            ? 'text-emerald-700'
                            : invoice.status === 'Telat'
                              ? 'text-red-600'
                              : 'text-sky-700'
                        }`}
                      >
                        {invoice.status}
                      </p>
                      <p className="text-xs text-slate-600">
                        {invoice.status === 'Lunas'
                          ? 'Seluruh tagihan telah dilunasi'
                          : `Jatuh Tempo: ${formatDateID(invoice.dueDate)}`}
                      </p>
                    </>
                  )}
                </div>
              </div>

              {/* Calculation Table */}
              <div className="mt-5 overflow-hidden rounded-xl border border-slate-200">
                <table className="w-full text-left text-sm">
                  <thead className="bg-sky-50 text-xs uppercase text-slate-700">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Komponen Perhitungan</th>
                      <th className="px-4 py-3 text-right font-semibold">Nominal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {isReceipt && invoice.latestPayment ? (
                      <>
                        <tr>
                          <td className="px-4 py-2.5 text-slate-700">Pokok Pinjaman Awal</td>
                          <td className="px-4 py-2.5 text-right font-mono font-medium text-slate-900 tabular-nums">
                            {formatRupiah(invoice.initialPrincipal)}
                          </td>
                        </tr>
                        <tr>
                          <td className="px-4 py-2.5 text-slate-700">Sisa Hutang Sebelum Bayar</td>
                          <td className="px-4 py-2.5 text-right font-mono font-medium text-slate-900 tabular-nums">
                            {formatRupiah(
                              invoice.remainingBefore ??
                                invoice.remainingBalance + invoice.latestPayment.principalPaid
                            )}
                          </td>
                        </tr>
                        <tr>
                          <td className="px-4 py-2.5 text-slate-700">
                            Pokok Dibayar (Transaksi {formatDateID(invoice.latestPayment.date)})
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-medium text-slate-900 tabular-nums">
                            {formatRupiah(invoice.latestPayment.principalPaid)}
                          </td>
                        </tr>
                        <tr>
                          <td className="px-4 py-2.5 text-slate-700">Bunga Dibayar</td>
                          <td className="px-4 py-2.5 text-right font-mono font-medium text-slate-900 tabular-nums">
                            {formatRupiah(invoice.latestPayment.interestPaid)}
                          </td>
                        </tr>
                        {invoice.latestPayment.lateFeePaid > 0 && (
                          <tr>
                            <td className="px-4 py-2.5 text-red-700">
                              Denda Keterlambatan Dibayar
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono font-medium text-red-700 tabular-nums">
                              {formatRupiah(invoice.latestPayment.lateFeePaid)}
                            </td>
                          </tr>
                        )}
                        <tr>
                          <td className="px-4 py-2.5 font-medium text-slate-800">
                            Sisa Hutang Setelah Bayar
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900 tabular-nums">
                            {formatRupiah(invoice.remainingBalance)}
                          </td>
                        </tr>
                        <tr className="bg-emerald-50/80">
                          <td className="px-4 py-3.5 font-display font-bold text-slate-900">
                            Total Nominal Dibayar
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono text-base font-bold text-emerald-700 tabular-nums">
                            {formatRupiah(invoice.latestPayment.amount)}
                          </td>
                        </tr>
                      </>
                    ) : isReminder ? (
                      <>
                        <tr>
                          <td className="px-4 py-2.5 text-slate-700">
                            Cicilan Pokok (Cicilan ke-{invoice.installmentNumber || 1})
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-medium text-slate-900 tabular-nums">
                            {formatRupiah(
                              invoice.monthlyInstallmentBase ??
                                Math.max(
                                  0,
                                  invoice.totalBillAmount -
                                    invoice.currentInterest -
                                    invoice.lateFee
                                )
                            )}
                          </td>
                        </tr>
                        <tr>
                          <td className="px-4 py-2.5 text-slate-700">Bunga Berjalan Periode Ini</td>
                          <td className="px-4 py-2.5 text-right font-mono font-medium text-slate-900 tabular-nums">
                            {formatRupiah(invoice.currentInterest)}
                          </td>
                        </tr>
                        <tr>
                          <td
                            className={`px-4 py-2.5 ${
                              invoice.lateFee > 0 ? 'font-semibold text-red-700' : 'text-slate-700'
                            }`}
                          >
                            Denda Keterlambatan Berjalan
                          </td>
                          <td
                            className={`px-4 py-2.5 text-right font-mono font-medium tabular-nums ${
                              invoice.lateFee > 0 ? 'text-red-700' : 'text-slate-900'
                            }`}
                          >
                            {formatRupiah(invoice.lateFee)}
                          </td>
                        </tr>
                        <tr>
                          <td className="px-4 py-2.5 text-slate-700">Sisa Hutang Saat Ini</td>
                          <td className="px-4 py-2.5 text-right font-mono font-medium text-slate-900 tabular-nums">
                            {formatRupiah(invoice.remainingBalance)}
                          </td>
                        </tr>
                        <tr className={invoice.status === 'Telat' ? 'bg-red-50/70' : 'bg-sky-50/70'}>
                          <td className="px-4 py-3.5 font-display font-bold text-slate-900">
                            Total yang Harus Dibayar
                          </td>
                          <td
                            className={`px-4 py-3.5 text-right font-mono text-base font-bold tabular-nums ${
                              invoice.status === 'Telat' ? 'text-red-700' : 'text-sky-800'
                            }`}
                          >
                            {formatRupiah(invoice.totalBillAmount)}
                          </td>
                        </tr>
                      </>
                    ) : (
                      <>
                        <tr>
                          <td className="px-4 py-2.5 text-slate-700">Pokok Pinjaman Awal</td>
                          <td className="px-4 py-2.5 text-right font-mono font-medium text-slate-900 tabular-nums">
                            {formatRupiah(invoice.initialPrincipal)}
                          </td>
                        </tr>
                        <tr>
                          <td className="px-4 py-2.5 text-slate-700">Sisa Pokok Hutang</td>
                          <td className="px-4 py-2.5 text-right font-mono font-medium text-slate-900 tabular-nums">
                            {formatRupiah(invoice.remainingBalance)}
                          </td>
                        </tr>
                        <tr>
                          <td className="px-4 py-2.5 text-slate-700">Bunga Berjalan Bulan Ini</td>
                          <td className="px-4 py-2.5 text-right font-mono font-medium text-slate-900 tabular-nums">
                            {formatRupiah(invoice.currentInterest)}
                          </td>
                        </tr>
                        {invoice.lateFee > 0 && (
                          <tr>
                            <td className="px-4 py-2.5 text-red-700">Denda Keterlambatan</td>
                            <td className="px-4 py-2.5 text-right font-mono font-medium text-red-700 tabular-nums">
                              {formatRupiah(invoice.lateFee)}
                            </td>
                          </tr>
                        )}
                        <tr className="bg-sky-50/70">
                          <td className="px-4 py-3.5 font-display font-bold text-slate-900">
                            Total Tagihan Saat Ini
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono text-base font-bold text-sky-800 tabular-nums">
                            {formatRupiah(invoice.totalBillAmount)}
                          </td>
                        </tr>
                      </>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Next due banner on Receipt */}
              {isReceipt && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
                  {invoice.remainingBalance <= 0 || !invoice.nextDueDate ? (
                    <span className="font-semibold text-emerald-700">
                      Tagihan Berikutnya: Tidak ada (Hutang telah dilunasi sepenuhnya).
                    </span>
                  ) : (
                    <>
                      <span className="font-semibold text-slate-800">
                        Jatuh Tempo Berikutnya: {formatDateID(invoice.nextDueDate)}
                      </span>
                      <span className="font-mono font-bold text-sky-700 tabular-nums">
                        Perkiraan Tagihan: {formatRupiah(invoice.nextBillAmount || 0)}
                      </span>
                    </>
                  )}
                </div>
              )}

              {/* Notes */}
              {invoice.notes && (
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 text-xs">
                  <p className="font-semibold text-slate-800">Catatan:</p>
                  <p className="mt-1 leading-relaxed text-slate-600">{invoice.notes}</p>
                </div>
              )}

              {/* Handwritten Notes Box for Reminder PDF */}
              {isReminder && (
                <div className="mt-5">
                  <p className="text-xs font-semibold text-slate-800">
                    Kotak Catatan (Untuk Tulisan Tangan):
                  </p>
                  <div className="mt-1.5 h-28 rounded-xl border-2 border-dashed border-slate-300 bg-white p-3">
                    <div className="h-6 border-b border-slate-200" />
                    <div className="h-6 border-b border-slate-200" />
                    <div className="h-6 border-b border-slate-200" />
                  </div>
                </div>
              )}

              {/* Payment History Snapshot (for Invoice and Bukti Pembayaran) */}
              {!isReminder && (
                <div className="mt-5">
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Ringkasan Riwayat Pembayaran ({sortedPayments.length} transaksi)
                  </h3>
                  {sortedPayments.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">
                      Belum ada riwayat pembayaran yang tercatat pada hutang ini.
                    </p>
                  ) : (
                    <div className="mt-2 overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-600">
                          <tr>
                            <th className="px-3 py-2 font-semibold">Tanggal</th>
                            <th className="px-3 py-2 font-semibold">Keterangan</th>
                            <th className="px-3 py-2 text-right font-semibold">Pokok</th>
                            <th className="px-3 py-2 text-right font-semibold">Bunga</th>
                            <th className="px-3 py-2 text-right font-semibold">Total Bayar</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                          {sortedPayments.slice(0, 8).map((p) => (
                            <tr key={p.id}>
                              <td className="px-3 py-2 font-sans text-slate-700">
                                {formatDateID(p.date)}
                              </td>
                              <td className="px-3 py-2 font-sans text-slate-700">
                                {p.paymentMethod ? `[${p.paymentMethod}] ` : ''}
                                {p.notes || 'Pembayaran cicilan'}
                              </td>
                              <td className="px-3 py-2 text-right text-slate-600">
                                {formatRupiah(p.principalPaid)}
                              </td>
                              <td className="px-3 py-2 text-right text-slate-600">
                                {formatRupiah(p.interestPaid)}
                              </td>
                              <td className="px-3 py-2 text-right font-semibold text-slate-900">
                                {formatRupiah(p.amount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* Document Footer */}
          <div className="mt-7 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3.5 text-[11px] text-slate-500">
            <span className="font-semibold text-slate-700">Dibuat dengan LunasKu</span>
            <span>
              {invoice.invoiceNumber} · Diterbitkan pada {formatDateID(invoice.issuedDate)}
            </span>
          </div>
        </article>
      </div>
    </div>
  );
};
