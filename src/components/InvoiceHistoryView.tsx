import React, {useMemo, useState} from 'react';
import {
  ArrowLeft,
  BellRing,
  CalendarDays,
  Download,
  Eye,
  FileText,
  Receipt,
  Search,
  Trash2,
} from 'lucide-react';
import type {InvoiceRecord} from '../types/debt';
import {DEBT_TYPE_LABELS, formatDateID, formatRupiah} from '../utils/formatters';
import {downloadInvoicePdf} from '../utils/invoices';

interface InvoiceHistoryViewProps {
  invoices: InvoiceRecord[];
  filterDebtId?: string;
  filterDebtName?: string;
  onClearDebtFilter: () => void;
  onBack: () => void;
  onPreview: (invoice: InvoiceRecord) => void;
  onDeleteRequest: (invoice: InvoiceRecord) => void;
  onNotify?: (message: string) => void;
}

type KindFilter = 'semua' | 'invoice' | 'kuitansi' | 'pengingat';

export const InvoiceHistoryView: React.FC<InvoiceHistoryViewProps> = ({
  invoices,
  filterDebtId,
  filterDebtName,
  onClearDebtFilter,
  onBack,
  onPreview,
  onDeleteRequest,
  onNotify,
}) => {
  const [kindFilter, setKindFilter] = useState<KindFilter>('semua');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...invoices]
      .sort((a, b) => b.issuedDate.localeCompare(a.issuedDate))
      .filter((inv) => {
        if (filterDebtId && inv.debtId !== filterDebtId) return false;
        if (kindFilter === 'invoice' && inv.kind !== 'invoice') return false;
        if (kindFilter === 'kuitansi' && inv.kind !== 'kuitansi') return false;
        if (
          kindFilter === 'pengingat' &&
          inv.kind !== 'pengingat' &&
          inv.kind !== 'pengingat_bulanan'
        ) {
          return false;
        }
        if (q) {
          const hitNo = inv.invoiceNumber.toLowerCase().includes(q);
          const hitLender = inv.lenderName.toLowerCase().includes(q);
          if (!hitNo && !hitLender) return false;
        }
        return true;
      });
  }, [invoices, filterDebtId, kindFilter, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
              Riwayat Dokumen
            </h1>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              {filterDebtName
                ? `Menampilkan dokumen untuk "${filterDebtName}"`
                : 'Semua invoice, bukti pembayaran, dan pengingat tagihan PDF yang telah dibuat.'}
            </p>
          </div>
        </div>

        {filterDebtId && (
          <button
            type="button"
            onClick={onClearDebtFilter}
            className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-sky-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-sky-400 dark:hover:bg-slate-800"
          >
            Tampilkan Semua Hutang
          </button>
        )}
      </div>

      {/* Search & Kind Tabs */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative flex-1 md:max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nomor INV/BYR/PNG atau nama pemberi..."
            aria-label="Cari riwayat dokumen"
            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
        </div>

        <div
          role="tablist"
          aria-label="Filter jenis dokumen"
          className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800"
        >
          {(
            [
              {id: 'semua', label: 'Semua'},
              {id: 'invoice', label: 'Invoice'},
              {id: 'kuitansi', label: 'Bukti'},
              {id: 'pengingat', label: 'Pengingat'},
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={kindFilter === tab.id}
              onClick={() => setKindFilter(tab.id)}
              className={`min-h-[40px] rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                kindFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
          <FileText className="mx-auto h-9 w-9 text-slate-400 dark:text-slate-500" />
          <p className="mt-3 font-display text-base font-bold text-slate-900 dark:text-slate-100">
            Belum Ada Dokumen Tersimpan
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Buka halaman Detail Hutang untuk membuat Invoice atau Pengingat PDF, catat pembayaran untuk Bukti Pembayaran, atau buat Pengingat Bulanan dari Kalender.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((inv) => {
            const isReceipt = inv.kind === 'kuitansi';
            const isReminder = inv.kind === 'pengingat';
            const isMonthly = inv.kind === 'pengingat_bulanan';

            const kindLabel = isReceipt
              ? 'Bukti Pembayaran'
              : isReminder
                ? 'Pengingat Tagihan'
                : isMonthly
                  ? 'Pengingat Bulanan'
                  : 'Invoice Tagihan';

            return (
              <div
                key={inv.id}
                className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                      isReceipt
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                        : isReminder || isMonthly
                          ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-400'
                    }`}
                  >
                    {isReceipt ? (
                      <Receipt className="h-5 w-5" />
                    ) : isMonthly ? (
                      <CalendarDays className="h-5 w-5" />
                    ) : isReminder ? (
                      <BellRing className="h-5 w-5" />
                    ) : (
                      <FileText className="h-5 w-5" />
                    )}
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
                        {inv.invoiceNumber}
                      </span>
                      <span className="text-xs text-slate-400">·</span>
                      <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        {kindLabel}
                      </span>
                      <span className="text-xs text-slate-400">·</span>
                      <span
                        className={`text-xs font-semibold ${
                          inv.status === 'Lunas'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : inv.status === 'Telat'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-sky-700 dark:text-sky-400'
                        }`}
                      >
                        {inv.status}
                      </span>
                    </div>

                    <p className="mt-1 font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {isMonthly
                        ? inv.lenderName
                        : `${inv.lenderName} (${DEBT_TYPE_LABELS[inv.debtType]})`}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Terbit {formatDateID(inv.issuedDate)} · Nominal:{' '}
                      <span className="font-mono font-semibold text-slate-800 tabular-nums dark:text-slate-200">
                        {formatRupiah(inv.totalBillAmount)}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                  <button
                    type="button"
                    onClick={() => onPreview(inv)}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-800 whitespace-nowrap dark:bg-sky-600 dark:hover:bg-sky-500"
                  >
                    <Eye className="h-4 w-4" />
                    <span>Pratinjau A4</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const filename = downloadInvoicePdf(inv);
                      onNotify?.(`PDF ${filename} berhasil diunduh.`);
                    }}
                    aria-label={`Unduh PDF ${inv.invoiceNumber}`}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <Download className="h-4 w-4" />
                    <span>Unduh PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteRequest(inv)}
                    aria-label={`Hapus ${inv.invoiceNumber}`}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-red-200 bg-white px-2.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/70 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950/50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
