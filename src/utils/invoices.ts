import {jsPDF} from 'jspdf';
import type {
  Debt,
  InvoiceKind,
  InvoiceRecord,
  InvoiceStatus,
  MonthlyBillItem,
  PaymentRecord,
} from '../types/debt';
import {
  calculateDebtSummary,
  clampDueDate,
  diffDaysISO,
  getBillingStatus,
} from './debtMath';
import {
  DEBT_TYPE_LABELS,
  formatDateID,
  formatMonthYearID,
  formatRupiah,
  getTodayISO,
} from './formatters';
import {DEFAULT_USER_DISPLAY_NAME} from './storage';

const MONTH_NAMES_FULL_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function currentTimeHHmm(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function sanitizeFilenameSegment(raw: string): string {
  const words = raw
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'LunasKu';
  return words
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('')
    .slice(0, 32);
}

export function buildDocumentFilename(doc: InvoiceRecord): string {
  const slug = sanitizeFilenameSegment(doc.lenderName);
  if (doc.kind === 'kuitansi') {
    return `Bukti-${doc.invoiceNumber}-${slug}.pdf`;
  }
  if (doc.kind === 'pengingat') {
    return `Pengingat-${doc.invoiceNumber}-${slug}.pdf`;
  }
  if (doc.kind === 'pengingat_bulanan') {
    const mm = doc.dueDate.slice(5, 7) || '01';
    const yyyy = doc.dueDate.slice(0, 4) || '2026';
    return `Pengingat-Bulanan-${mm}-${yyyy}-${doc.invoiceNumber}.pdf`;
  }
  return `Invoice-${doc.invoiceNumber}-${slug}.pdf`;
}

export function getNextInvoiceNumber(
  existing: InvoiceRecord[],
  kind: InvoiceKind,
  yearStr: string
): string {
  const primaryPrefix =
    kind === 'invoice'
      ? `INV-${yearStr}-`
      : kind === 'kuitansi'
        ? `BYR-${yearStr}-`
        : kind === 'pengingat'
          ? `PNG-${yearStr}-`
          : `PNB-${yearStr}-`;

  const matchPrefixes =
    kind === 'kuitansi'
      ? [`BYR-${yearStr}-`, `KWT-${yearStr}-`]
      : [primaryPrefix];

  let maxSeq = 0;

  for (const inv of existing) {
    for (const prefix of matchPrefixes) {
      if (inv.invoiceNumber.startsWith(prefix)) {
        const tail = inv.invoiceNumber.slice(prefix.length);
        const parsed = Number(tail);
        if (Number.isFinite(parsed) && parsed > maxSeq) {
          maxSeq = parsed;
        }
      }
    }
  }

  return `${primaryPrefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

export function createInvoiceFromDebt(
  debt: Debt,
  existingInvoices: InvoiceRecord[],
  todayIso: string = getTodayISO(),
  userName: string = DEFAULT_USER_DISPLAY_NAME
): InvoiceRecord {
  const yearStr = todayIso.slice(0, 4) || '2026';
  const summary = calculateDebtSummary(debt, todayIso);
  const billing = getBillingStatus(debt, todayIso);

  const status: InvoiceStatus =
    debt.remainingBalance <= 0
      ? 'Lunas'
      : billing.status === 'telat'
        ? 'Telat'
        : 'Belum Lunas';

  const totalBillAmount =
    debt.remainingBalance <= 0
      ? 0
      : Math.min(
          debt.remainingBalance + summary.currentInterest,
          summary.effectiveMonthlyPayment
        ) + billing.lateFee;

  return {
    id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    kind: 'invoice',
    invoiceNumber: getNextInvoiceNumber(existingInvoices, 'invoice', yearStr),
    issuedDate: todayIso,
    userName: userName.trim() || DEFAULT_USER_DISPLAY_NAME,
    debtId: debt.id,
    lenderName: debt.lenderName,
    debtType: debt.type,
    initialPrincipal: debt.initialPrincipal,
    remainingBalance: debt.remainingBalance,
    currentInterest: summary.currentInterest,
    lateFee: billing.lateFee,
    totalBillAmount,
    dueDate: billing.currentDueDate,
    status,
    installmentNumber: Math.min(
      Math.max(1, debt.tenorMonths),
      debt.payments.length + 1
    ),
    totalTenor: Math.max(1, debt.tenorMonths),
    paymentsSnapshot: [...debt.payments],
    notes: debt.notes,
  };
}

export function createReceiptFromPayment(
  debtAfterPayment: Debt,
  payment: PaymentRecord,
  existingInvoices: InvoiceRecord[],
  todayIso: string = getTodayISO(),
  userName: string = DEFAULT_USER_DISPLAY_NAME
): InvoiceRecord {
  const yearStr = (payment.date || todayIso).slice(0, 4) || '2026';
  const billing = getBillingStatus(debtAfterPayment, todayIso);
  const summary = calculateDebtSummary(debtAfterPayment, todayIso);
  const status: InvoiceStatus =
    debtAfterPayment.remainingBalance <= 0
      ? 'Lunas'
      : billing.status === 'telat'
        ? 'Telat'
        : 'Belum Lunas';

  const totalTenor = Math.max(1, debtAfterPayment.tenorMonths);
  const sortedAsc = [...debtAfterPayment.payments].sort((a, b) =>
    a.date.localeCompare(b.date)
  );
  const idxInPayments = sortedAsc.findIndex((p) => p.id === payment.id);
  const installmentNumber =
    payment.installmentNumber ??
    (idxInPayments >= 0 ? idxInPayments + 1 : Math.max(1, debtAfterPayment.payments.length));

  const remainingBefore =
    payment.remainingBefore ??
    debtAfterPayment.remainingBalance + payment.principalPaid;
  const remainingAfter =
    payment.remainingAfter ?? debtAfterPayment.remainingBalance;

  const stampLabel: 'Cicilan Lunas' | 'Hutang Lunas' =
    remainingAfter <= 0 ? 'Hutang Lunas' : 'Cicilan Lunas';

  const nextBillAmount =
    remainingAfter <= 0
      ? 0
      : Math.min(
          remainingAfter + summary.currentInterest,
          summary.effectiveMonthlyPayment
        ) + billing.lateFee;

  return {
    id: `byr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    kind: 'kuitansi',
    invoiceNumber: getNextInvoiceNumber(existingInvoices, 'kuitansi', yearStr),
    issuedDate: payment.date || todayIso,
    userName: userName.trim() || DEFAULT_USER_DISPLAY_NAME,
    debtId: debtAfterPayment.id,
    lenderName: debtAfterPayment.lenderName,
    debtType: debtAfterPayment.type,
    initialPrincipal: debtAfterPayment.initialPrincipal,
    remainingBalance: remainingAfter,
    remainingBefore,
    currentInterest: payment.interestPaid,
    lateFee: payment.lateFeePaid,
    totalBillAmount: payment.amount,
    dueDate: billing.currentDueDate,
    status,
    paymentsSnapshot: [...debtAfterPayment.payments],
    latestPayment: payment,
    paymentTime: payment.time || currentTimeHHmm(),
    paymentMethod: payment.paymentMethod || 'Transfer Bank',
    installmentNumber,
    totalTenor,
    stampLabel,
    nextDueDate: remainingAfter > 0 ? billing.currentDueDate : undefined,
    nextBillAmount,
    notes: payment.notes || debtAfterPayment.notes,
  };
}

export function createReminderDocFromDebt(
  debt: Debt,
  existingInvoices: InvoiceRecord[],
  todayIso: string = getTodayISO(),
  userName: string = DEFAULT_USER_DISPLAY_NAME
): InvoiceRecord {
  const yearStr = todayIso.slice(0, 4) || '2026';
  const summary = calculateDebtSummary(debt, todayIso);
  const billing = getBillingStatus(debt, todayIso);
  const totalTenor = Math.max(1, debt.tenorMonths);
  const installmentNumber = Math.min(totalTenor, debt.payments.length + 1);

  const baseCycleAmount =
    debt.remainingBalance <= 0
      ? 0
      : Math.min(
          debt.remainingBalance + summary.currentInterest,
          summary.effectiveMonthlyPayment
        );
  const totalBillAmount = baseCycleAmount + billing.lateFee;

  const status: InvoiceStatus =
    debt.remainingBalance <= 0
      ? 'Lunas'
      : billing.status === 'telat'
        ? 'Telat'
        : 'Belum Lunas';

  let countdownLabel = 'Sudah Lunas';
  if (debt.remainingBalance > 0) {
    if (billing.daysDiff < 0) {
      countdownLabel = `Telat ${Math.abs(billing.daysDiff)} hari`;
    } else if (billing.daysDiff === 0) {
      countdownLabel = 'Hari Ini (H-0)';
    } else {
      countdownLabel = `H-${billing.daysDiff}`;
    }
  }

  return {
    id: `png-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    kind: 'pengingat',
    invoiceNumber: getNextInvoiceNumber(existingInvoices, 'pengingat', yearStr),
    issuedDate: todayIso,
    userName: userName.trim() || DEFAULT_USER_DISPLAY_NAME,
    debtId: debt.id,
    lenderName: debt.lenderName,
    debtType: debt.type,
    initialPrincipal: debt.initialPrincipal,
    remainingBalance: debt.remainingBalance,
    currentInterest: summary.currentInterest,
    lateFee: billing.lateFee,
    monthlyInstallmentBase: Math.max(0, baseCycleAmount - summary.currentInterest),
    totalBillAmount,
    dueDate: billing.currentDueDate,
    status,
    daysDiff: billing.daysDiff,
    countdownLabel,
    installmentNumber,
    totalTenor,
    paymentsSnapshot: [...debt.payments],
    notes: debt.notes,
  };
}

export function createMonthlyReminderDoc(
  debts: Debt[],
  viewYear: number,
  viewMonth: number,
  existingInvoices: InvoiceRecord[],
  todayIso: string = getTodayISO(),
  userName: string = DEFAULT_USER_DISPLAY_NAME
): InvoiceRecord {
  const yearStr = String(viewYear);
  const monthStr = String(viewMonth).padStart(2, '0');
  const viewedYm = `${yearStr}-${monthStr}`;
  const monthLabel = `${MONTH_NAMES_FULL_ID[Math.max(0, Math.min(11, viewMonth - 1))]} ${viewYear}`;
  const activeDebts = debts.filter((d) => d.remainingBalance > 0);

  const items: MonthlyBillItem[] = activeDebts
    .map((debt) => {
      const summary = calculateDebtSummary(debt, todayIso);
      const billing = getBillingStatus(debt, todayIso);
      const dueDate = clampDueDate(viewYear, viewMonth, debt.dueDay);
      const paidThisMonth = debt.payments.some((p) => p.date.startsWith(viewedYm));
      const daysDiff = diffDaysISO(todayIso, dueDate);
      const isOverdue = !paidThisMonth && daysDiff < 0;

      const lateFee = isOverdue ? billing.lateFee : 0;
      const principalAndInterest = Math.min(
        debt.remainingBalance + summary.currentInterest,
        summary.effectiveMonthlyPayment
      );
      const amountDue = paidThisMonth ? 0 : principalAndInterest + lateFee;

      let statusText = 'Terjadwal';
      if (paidThisMonth) {
        statusText = 'Lunas Bulan Ini';
      } else if (daysDiff < 0) {
        statusText = `Telat ${Math.abs(daysDiff)} hari`;
      } else if (daysDiff === 0) {
        statusText = 'Jatuh Tempo Hari Ini';
      } else {
        statusText = `H-${daysDiff}`;
      }

      const totalTenor = Math.max(1, debt.tenorMonths);
      const installmentNumber = Math.min(totalTenor, debt.payments.length + 1);

      return {
        debtId: debt.id,
        lenderName: debt.lenderName,
        debtType: debt.type,
        installmentNumber,
        totalTenor,
        dueDate,
        daysDiff,
        statusText,
        isOverdue,
        paidThisMonth,
        principalAndInterest,
        lateFee,
        amountDue,
      };
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const totalToPrepare = items.reduce((sum, item) => sum + item.amountDue, 0);
  const hasOverdue = items.some((i) => i.isOverdue);
  const allPaid = items.length > 0 && items.every((i) => i.paidThisMonth);

  return {
    id: `pnb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    kind: 'pengingat_bulanan',
    invoiceNumber: getNextInvoiceNumber(
      existingInvoices,
      'pengingat_bulanan',
      todayIso.slice(0, 4) || yearStr
    ),
    issuedDate: todayIso,
    userName: userName.trim() || DEFAULT_USER_DISPLAY_NAME,
    debtId: 'monthly-summary',
    lenderName: `Rekap Tagihan ${monthLabel}`,
    debtType: 'bank',
    initialPrincipal: items.reduce((s, i) => s + i.principalAndInterest, 0),
    remainingBalance: activeDebts.reduce((s, d) => s + d.remainingBalance, 0),
    currentInterest: 0,
    lateFee: items.reduce((s, i) => s + i.lateFee, 0),
    totalBillAmount: totalToPrepare,
    dueDate: `${viewedYm}-01`,
    status: allPaid ? 'Lunas' : hasOverdue ? 'Telat' : 'Belum Lunas',
    monthLabel,
    monthlyBills: items,
    paymentsSnapshot: [],
    notes: `Daftar tagihan bulanan ${monthLabel} (${items.length} pinjaman aktif).`,
  };
}

export function buildInvoiceShareText(invoice: InvoiceRecord): string {
  const owner = invoice.userName || DEFAULT_USER_DISPLAY_NAME;

  if (invoice.kind === 'pengingat_bulanan') {
    const bills = invoice.monthlyBills || [];
    const lines = [
      `*PENGINGAT TAGIHAN BULANAN — LunasKu*`,
      `Nama: ${owner}`,
      `No: ${invoice.invoiceNumber} | Periode: ${invoice.monthLabel || formatMonthYearID(invoice.dueDate)}`,
      `Tanggal Terbit: ${formatDateID(invoice.issuedDate)}`,
      ``,
      ...bills.map(
        (b, i) =>
          `${i + 1}. ${b.lenderName} (${formatDateID(b.dueDate)}, ${b.statusText}): ${
            b.paidThisMonth ? 'Sudah dibayar' : formatRupiah(b.amountDue)
          }`
      ),
      ``,
      `*Total Harus Disiapkan: ${formatRupiah(invoice.totalBillAmount)}*`,
      `Dibuat dengan LunasKu`,
    ];
    return lines.join('\n');
  }

  if (invoice.kind === 'pengingat') {
    const lines = [
      `*PENGINGAT TAGIHAN — LunasKu*`,
      `Nama: ${owner}`,
      `No: ${invoice.invoiceNumber}`,
      `Pemberi Pinjaman: ${invoice.lenderName} (${DEBT_TYPE_LABELS[invoice.debtType]})`,
      `Cicilan ke-${invoice.installmentNumber || 1} dari ${invoice.totalTenor || '-'}`,
      `Jatuh Tempo: ${formatDateID(invoice.dueDate)} (${invoice.countdownLabel || invoice.status})`,
      `Total Harus Dibayar: ${formatRupiah(invoice.totalBillAmount)}`,
      `Sisa Hutang: ${formatRupiah(invoice.remainingBalance)}`,
      `Dibuat dengan LunasKu`,
    ];
    return lines.join('\n');
  }

  const docTitle =
    invoice.kind === 'kuitansi' ? 'BUKTI PEMBAYARAN' : 'INVOICE TAGIHAN HUTANG';
  const lines = [
    `*${docTitle} — LunasKu*`,
    `Nama: ${owner}`,
    `No: ${invoice.invoiceNumber}`,
    `Tanggal Terbit: ${formatDateID(invoice.issuedDate)}${invoice.paymentTime ? ` ${invoice.paymentTime}` : ''}`,
    `Pemberi Pinjaman: ${invoice.lenderName} (${DEBT_TYPE_LABELS[invoice.debtType]})`,
    `Status: ${invoice.status}`,
    ``,
    `Pokok Awal: ${formatRupiah(invoice.initialPrincipal)}`,
    `Sisa Pokok: ${formatRupiah(invoice.remainingBalance)}`,
  ];

  if (invoice.kind === 'kuitansi' && invoice.latestPayment) {
    lines.push(
      `Cicilan ke-${invoice.installmentNumber || 1} dari ${invoice.totalTenor || '-'}`
    );
    lines.push(`Nominal Dibayar: ${formatRupiah(invoice.latestPayment.amount)}`);
    lines.push(
      `Rincian: Pokok ${formatRupiah(invoice.latestPayment.principalPaid)}, Bunga ${formatRupiah(invoice.latestPayment.interestPaid)}${invoice.latestPayment.lateFeePaid > 0 ? `, Denda ${formatRupiah(invoice.latestPayment.lateFeePaid)}` : ''}`
    );
    lines.push(`Metode: ${invoice.paymentMethod || invoice.latestPayment.paymentMethod || 'Transfer Bank'}`);
    if (invoice.stampLabel) {
      lines.push(`Keterangan: ${invoice.stampLabel}`);
    }
    if (invoice.nextDueDate) {
      lines.push(
        `Tagihan Berikutnya: ${formatDateID(invoice.nextDueDate)} (${formatRupiah(invoice.nextBillAmount || 0)})`
      );
    }
  } else {
    lines.push(`Bunga Berjalan: ${formatRupiah(invoice.currentInterest)}`);
    if (invoice.lateFee > 0) {
      lines.push(`Denda Telat: ${formatRupiah(invoice.lateFee)}`);
    }
    lines.push(`Total Tagihan: ${formatRupiah(invoice.totalBillAmount)}`);
    lines.push(`Jatuh Tempo: ${formatDateID(invoice.dueDate)}`);
  }

  if (invoice.notes) {
    lines.push(`Catatan: ${invoice.notes}`);
  }
  lines.push(`Dibuat dengan LunasKu`);

  return lines.join('\n');
}

function fitTextSingleLine(
  doc: jsPDF,
  text: string,
  maxWidth: number
): string {
  if (doc.getTextWidth(text) <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 3 && doc.getTextWidth(`${clipped}...`) > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}...`;
}

function renderPdfFooter(doc: jsPDF, docNumber: string, left: number, right: number) {
  doc.setDrawColor(226, 232, 240);
  doc.line(left, 280, right, 280);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Dibuat dengan LunasKu', left, 286);
  doc.text(`${docNumber} · Halaman 1 / 1`, right, 286, {align: 'right'});
}

function renderPdfHeader(
  doc: jsPDF,
  invoice: InvoiceRecord,
  titleText: string,
  left: number,
  right: number
): number {
  const owner = invoice.userName || DEFAULT_USER_DISPLAY_NAME;
  let y = 17;

  // Top user strip
  doc.setFillColor(240, 249, 255); // soft sky-50
  doc.roundedRect(left, y - 5, right - left, 9, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(3, 105, 161);
  doc.text(fitTextSingleLine(doc, `Pemilik Akun: ${owner}`, 110), left + 3, y + 1);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Terbit: ${formatDateID(invoice.issuedDate)}${invoice.paymentTime ? ` · ${invoice.paymentTime}` : ''}`,
    right - 3,
    y + 1,
    {align: 'right'}
  );

  y += 12;

  // Brand & Document Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(3, 105, 161); // #0369A1
  doc.text('LunasKu', left, y);

  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(titleText, right, y, {align: 'right'});

  y += 5.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text('Pengelola Hutang & Catatan Keuangan Pribadi', left, y);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(3, 105, 161);
  doc.text(`No: ${invoice.invoiceNumber}`, right, y, {align: 'right'});

  y += 4.5;
  doc.setDrawColor(203, 213, 225);
  doc.line(left, y, right, y);

  return y + 7;
}

export function buildDocumentPdf(invoice: InvoiceRecord): {
  doc: jsPDF;
  filename: string;
} {
  const doc = new jsPDF({unit: 'mm', format: 'a4'});
  const left = 16;
  const right = 194;
  const width = right - left;
  const maxContentY = 274;

  if (invoice.kind === 'pengingat_bulanan') {
    let y = renderPdfHeader(doc, invoice, 'PENGINGAT TAGIHAN BULANAN', left, right);
    const bills = invoice.monthlyBills || [];

    // Summary Banner
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(left, y - 3, width, 16, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `Periode Tagihan: ${invoice.monthLabel || formatMonthYearID(invoice.dueDate)}`,
      left + 3,
      y + 3
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Total ${bills.length} pinjaman aktif (diurutkan dari jatuh tempo terdekat)`,
      left + 3,
      y + 8.5
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(3, 105, 161);
    doc.text(`Total Siapkan: ${formatRupiah(invoice.totalBillAmount)}`, right - 3, y + 6, {
      align: 'right',
    });

    y += 19;

    // Table Header
    doc.setFillColor(224, 242, 254);
    doc.rect(left, y - 4.5, width, 7.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text('No', left + 2, y);
    doc.text('Pemberi Pinjaman', left + 10, y);
    doc.text('Cicilan', left + 76, y);
    doc.text('Jatuh Tempo', left + 98, y);
    doc.text('Status', left + 126, y);
    doc.text('Tagihan', right - 2, y, {align: 'right'});

    y += 6;

    const maxRows = Math.max(1, Math.floor((maxContentY - 28 - y) / 6.2));
    const displayBills = bills.slice(0, maxRows);
    const rowStep = bills.length > 18 ? 5.6 : 6.4;
    const fontSize = bills.length > 18 ? 8 : 8.5;

    doc.setFontSize(fontSize);
    displayBills.forEach((b, idx) => {
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(left, y - 4, width, rowStep, 'F');
      }
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      doc.text(String(idx + 1), left + 2, y);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(fitTextSingleLine(doc, b.lenderName, 62), left + 10, y);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text(`ke-${b.installmentNumber}/${b.totalTenor}`, left + 76, y);
      doc.text(formatDateID(b.dueDate), left + 98, y);

      if (b.isOverdue) {
        doc.setTextColor(220, 38, 38);
      } else if (b.paidThisMonth) {
        doc.setTextColor(5, 150, 105);
      } else {
        doc.setTextColor(3, 105, 161);
      }
      doc.setFont('helvetica', 'bold');
      doc.text(fitTextSingleLine(doc, b.statusText, 30), left + 126, y);

      doc.setTextColor(15, 23, 42);
      doc.text(
        b.paidThisMonth ? 'Rp 0 (Lunas)' : formatRupiah(b.amountDue),
        right - 2,
        y,
        {align: 'right'}
      );
      y += rowStep;
    });

    if (bills.length > displayBills.length) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `+${bills.length - displayBills.length} tagihan lainnya diringkas agar tetap 1 halaman A4.`,
        left,
        y + 1
      );
      y += 6;
    }

    // Total Footer Box
    y = Math.min(maxContentY - 16, y + 4);
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(167, 243, 208);
    doc.roundedRect(left, y, width, 13, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(6, 95, 70);
    doc.text('TOTAL DANA YANG HARUS DISIAPKAN BULAN INI', left + 4, y + 8);
    doc.setFontSize(12);
    doc.text(formatRupiah(invoice.totalBillAmount), right - 4, y + 8.2, {
      align: 'right',
    });

    renderPdfFooter(doc, invoice.invoiceNumber, left, right);
    return {doc, filename: buildDocumentFilename(invoice)};
  }

  if (invoice.kind === 'pengingat') {
    let y = renderPdfHeader(doc, invoice, 'PENGINGAT TAGIHAN', left, right);
    const isOverdue = invoice.status === 'Telat' || (invoice.daysDiff ?? 0) < 0;

    // Lender & Countdown Card
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(left, y - 3, width, 24, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text('Pemberi Pinjaman', left + 4, y + 2.5);
    doc.text('Jatuh Tempo & Sisa Hari', 118, y + 2.5);

    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(fitTextSingleLine(doc, invoice.lenderName, 92), left + 4, y + 9);

    if (isOverdue) {
      doc.setTextColor(220, 38, 38);
    } else if (invoice.status === 'Lunas') {
      doc.setTextColor(5, 150, 105);
    } else {
      doc.setTextColor(3, 105, 161);
    }
    doc.text(
      fitTextSingleLine(doc, invoice.countdownLabel || invoice.status, 70),
      118,
      y + 9
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Jenis: ${DEBT_TYPE_LABELS[invoice.debtType]} · Cicilan ke-${invoice.installmentNumber || 1} dari ${invoice.totalTenor || '-'}`,
      left + 4,
      y + 16
    );
    doc.text(
      `Tanggal Jatuh Tempo: ${formatDateID(invoice.dueDate)}`,
      118,
      y + 16
    );

    y += 28;

    // Breakdown Table
    doc.setFillColor(224, 242, 254);
    doc.rect(left, y - 4.5, width, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Rincian Tagihan Jatuh Tempo', left + 3, y + 1);
    doc.text('Nominal (Rp)', right - 3, y + 1, {align: 'right'});

    const rows: [string, string, boolean?][] = [
      [
        `Cicilan Pokok (Cicilan ke-${invoice.installmentNumber || 1})`,
        formatRupiah(
          invoice.monthlyInstallmentBase ??
            Math.max(
              0,
              invoice.totalBillAmount - invoice.currentInterest - invoice.lateFee
            )
        ),
      ],
      ['Bunga Berjalan Periode Ini', formatRupiah(invoice.currentInterest)],
      [
        'Denda Keterlambatan Berjalan',
        formatRupiah(invoice.lateFee),
        invoice.lateFee > 0,
      ],
      ['Sisa Hutang Saat Ini', formatRupiah(invoice.remainingBalance)],
      ['TOTAL YANG HARUS DIBAYAR', formatRupiah(invoice.totalBillAmount)],
    ];

    y += 8;
    rows.forEach(([label, val, isRed], idx) => {
      const isLast = idx === rows.length - 1;
      if (isLast) {
        doc.setDrawColor(203, 213, 225);
        doc.line(left, y - 3.5, right, y - 3.5);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        if (isOverdue) {
          doc.setTextColor(220, 38, 38);
        } else {
          doc.setTextColor(3, 105, 161);
        }
      } else {
        doc.setFont('helvetica', isRed ? 'bold' : 'normal');
        doc.setFontSize(9.5);
        if (isRed) {
          doc.setTextColor(220, 38, 38);
        } else {
          doc.setTextColor(51, 65, 85);
        }
      }
      doc.text(label, left + 3, y + 1.5);
      doc.text(val, right - 3, y + 1.5, {align: 'right'});
      y += isLast ? 10 : 7.5;
    });

    if (invoice.notes) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(15, 23, 42);
      doc.text('Catatan Hutang:', left, y + 2);
      y += 6.5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      const wrapped = doc.splitTextToSize(invoice.notes, width).slice(0, 3);
      doc.text(wrapped, left, y);
      y += wrapped.length * 4.5 + 4;
    }

    // Empty Handwritten Notes Box
    y = Math.max(y + 4, 175);
    const boxHeight = Math.min(48, Math.max(26, maxContentY - y - 6));
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Kotak Catatan (Untuk Tulisan Tangan):', left, y);
    y += 3;
    doc.setDrawColor(148, 163, 184);
    doc.setLineDashPattern([2, 1.5], 0);
    doc.roundedRect(left, y, width, boxHeight, 2, 2, 'S');
    doc.setLineDashPattern([], 0);

    // Subtle ruled lines inside handwritten box
    doc.setDrawColor(226, 232, 240);
    for (let ly = y + 9; ly < y + boxHeight - 3; ly += 8) {
      doc.line(left + 4, ly, right - 4, ly);
    }

    renderPdfFooter(doc, invoice.invoiceNumber, left, right);
    return {doc, filename: buildDocumentFilename(invoice)};
  }

  // INVOICE or BUKTI PEMBAYARAN (kuitansi)
  const isReceipt = invoice.kind === 'kuitansi';
  const titleText = isReceipt ? 'BUKTI PEMBAYARAN' : 'INVOICE TAGIHAN HUTANG';
  let y = renderPdfHeader(doc, invoice, titleText, left, right);

  // Lender + Status / Stamp Header Card
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(left, y - 3, width, 24, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Pemberi Pinjaman', left + 4, y + 2);
  doc.text(isReceipt ? 'Status Pembayaran' : 'Status Tagihan', 124, y + 2);

  doc.setFontSize(11.5);
  doc.setTextColor(15, 23, 42);
  doc.text(fitTextSingleLine(doc, invoice.lenderName, 96), left + 4, y + 8);

  if (invoice.status === 'Lunas' || isReceipt) {
    doc.setTextColor(5, 150, 105);
  } else if (invoice.status === 'Telat') {
    doc.setTextColor(220, 38, 38);
  } else {
    doc.setTextColor(3, 105, 161);
  }
  doc.text(
    isReceipt
      ? (invoice.stampLabel || 'Cicilan Lunas').toUpperCase()
      : invoice.status.toUpperCase(),
    124,
    y + 8
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const subLeft =
    isReceipt && invoice.installmentNumber
      ? `${DEBT_TYPE_LABELS[invoice.debtType]} · Cicilan ke-${invoice.installmentNumber} dari ${invoice.totalTenor || '-'}`
      : `Jenis: ${DEBT_TYPE_LABELS[invoice.debtType]}`;
  doc.text(subLeft, left + 4, y + 14.5);

  if (isReceipt) {
    doc.text(
      `Metode: ${invoice.paymentMethod || invoice.latestPayment?.paymentMethod || 'Transfer Bank'}`,
      124,
      y + 14.5
    );
  } else {
    doc.text(
      invoice.status === 'Lunas'
        ? 'Tagihan telah lunas'
        : `Jatuh Tempo: ${formatDateID(invoice.dueDate)}`,
      124,
      y + 14.5
    );
  }

  y += 28;

  // Stamp badge for Bukti Pembayaran
  if (isReceipt) {
    const stampText = (invoice.stampLabel || 'Cicilan Lunas').toUpperCase();
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(16, 185, 129);
    doc.roundedRect(right - 48, y - 2, 48, 10, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(4, 120, 87);
    doc.text(stampText, right - 24, y + 4.5, {align: 'center'});

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `Waktu Bayar: ${formatDateID(invoice.issuedDate)} pukul ${invoice.paymentTime || '00:00'} WIB`,
      left,
      y + 4.5
    );
    y += 13;
  }

  // Financial Summary Table
  doc.setFillColor(224, 242, 254);
  doc.rect(left, y - 4.5, width, 7.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('Komponen Perhitungan', left + 3, y + 0.5);
  doc.text('Nominal (Rp)', right - 3, y + 0.5, {align: 'right'});

  const rows: [string, string, boolean?][] = [];
  if (isReceipt && invoice.latestPayment) {
    const remBefore =
      invoice.remainingBefore ??
      invoice.remainingBalance + invoice.latestPayment.principalPaid;
    rows.push(['Pokok Pinjaman Awal', formatRupiah(invoice.initialPrincipal)]);
    rows.push(['Sisa Hutang Sebelum Bayar', formatRupiah(remBefore)]);
    rows.push([
      'Pokok Dibayar (Transaksi Ini)',
      formatRupiah(invoice.latestPayment.principalPaid),
    ]);
    rows.push([
      'Bunga Dibayar (Transaksi Ini)',
      formatRupiah(invoice.latestPayment.interestPaid),
    ]);
    if (invoice.latestPayment.lateFeePaid > 0) {
      rows.push([
        'Denda Keterlambatan Dibayar',
        formatRupiah(invoice.latestPayment.lateFeePaid),
        true,
      ]);
    }
    rows.push([
      'Sisa Hutang Setelah Bayar',
      formatRupiah(invoice.remainingBalance),
    ]);
    rows.push(['TOTAL DIBAYAR', formatRupiah(invoice.latestPayment.amount)]);
  } else {
    rows.push(['Pokok Pinjaman Awal', formatRupiah(invoice.initialPrincipal)]);
    rows.push(['Sisa Pokok Hutang', formatRupiah(invoice.remainingBalance)]);
    rows.push(['Bunga Berjalan Bulan Ini', formatRupiah(invoice.currentInterest)]);
    if (invoice.lateFee > 0) {
      rows.push(['Denda Keterlambatan', formatRupiah(invoice.lateFee), true]);
    }
    rows.push(['TOTAL TAGIHAN SAAT INI', formatRupiah(invoice.totalBillAmount)]);
  }

  y += 6.5;
  rows.forEach(([label, val, isRed], idx) => {
    const isLast = idx === rows.length - 1;
    if (isLast) {
      doc.setDrawColor(203, 213, 225);
      doc.line(left, y - 3.2, right, y - 3.2);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(isReceipt ? 5 : 3, isReceipt ? 150 : 105, isReceipt ? 105 : 161);
    } else {
      doc.setFont('helvetica', isRed ? 'bold' : 'normal');
      doc.setFontSize(9);
      if (isRed) {
        doc.setTextColor(220, 38, 38);
      } else {
        doc.setTextColor(51, 65, 85);
      }
    }
    doc.text(label, left + 3, y + 1);
    doc.text(val, right - 3, y + 1, {align: 'right'});
    y += isLast ? 8 : 6.4;
  });

  // Next Due Info on Bukti Pembayaran
  if (isReceipt) {
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(left, y - 2, width, 11, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    if (invoice.remainingBalance <= 0 || !invoice.nextDueDate) {
      doc.setTextColor(5, 150, 105);
      doc.text(
        'Tagihan Berikutnya: Tidak ada tagihan berikutnya (Hutang sudah lunas).',
        left + 3,
        y + 4.5
      );
    } else {
      doc.text(
        `Jatuh Tempo Berikutnya: ${formatDateID(invoice.nextDueDate)}`,
        left + 3,
        y + 4.5
      );
      doc.setTextColor(3, 105, 161);
      doc.text(
        `Perkiraan Tagihan: ${formatRupiah(invoice.nextBillAmount || 0)}`,
        right - 3,
        y + 4.5,
        {align: 'right'}
      );
    }
    y += 14;
  }

  // Notes (capped so it never causes overflow)
  if (invoice.notes) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text('Catatan:', left, y);
    y += 4.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    const wrapped = doc.splitTextToSize(invoice.notes, width).slice(0, 3);
    doc.text(wrapped, left, y);
    y += wrapped.length * 4.2 + 4;
  }

  // Payment History Snapshot strictly fit within page 1
  if (y < maxContentY - 14) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `Ringkasan Riwayat Pembayaran (${invoice.paymentsSnapshot.length} transaksi)`,
      left,
      y
    );
    y += 5;

    if (invoice.paymentsSnapshot.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text('Belum ada catatan pembayaran.', left, y);
    } else {
      const sorted = [...invoice.paymentsSnapshot].sort((a, b) =>
        b.date.localeCompare(a.date)
      );
      const rowH = 4.8;
      const availableRows = Math.max(1, Math.floor((maxContentY - y - 5) / rowH));
      const shown = sorted.slice(0, availableRows);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      for (const p of shown) {
        doc.setTextColor(51, 65, 85);
        const label = `${formatDateID(p.date)}${p.paymentMethod ? ` [${p.paymentMethod}]` : ''} — ${p.notes || 'Pembayaran cicilan'}`;
        doc.text(fitTextSingleLine(doc, label, width - 35), left, y);
        doc.text(formatRupiah(p.amount), right, y, {align: 'right'});
        y += rowH;
      }
      if (sorted.length > shown.length) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7.8);
        doc.setTextColor(100, 116, 139);
        doc.text(
          `...dan ${sorted.length - shown.length} transaksi lainnya (diringkas agar tetap 1 halaman A4).`,
          left,
          y + 0.5
        );
      }
    }
  }

  renderPdfFooter(doc, invoice.invoiceNumber, left, right);
  return {doc, filename: buildDocumentFilename(invoice)};
}

export function generateInvoicePdfBlob(invoice: InvoiceRecord): {
  blob: Blob;
  filename: string;
} {
  const {doc, filename} = buildDocumentPdf(invoice);
  return {blob: doc.output('blob'), filename};
}

export function downloadInvoicePdf(invoice: InvoiceRecord): string {
  const {doc, filename} = buildDocumentPdf(invoice);
  doc.save(filename);
  return filename;
}
