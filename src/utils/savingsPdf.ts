import {jsPDF} from 'jspdf';
import type {SavingsEntry, SavingsTarget} from '../types/savings';
import {
  computeSavingsStreak,
  computeSavingsSummary,
  computeSavingsTargetProgress,
} from './savingsMath';
import {formatDateID, formatMonthYearID, formatRupiah} from './formatters';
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

function fitTextSingleLine(doc: jsPDF, text: string, maxWidth: number): string {
  const clean = text || '-';
  if (doc.getTextWidth(clean) <= maxWidth) return clean;
  let trimmed = clean;
  while (trimmed.length > 3 && doc.getTextWidth(`${trimmed}...`) > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}...`;
}

export function formatMonthFullID(yearMonth: string): string {
  const [y, m] = yearMonth.split('-');
  const idx = Math.max(0, Math.min(11, (Number(m) || 1) - 1));
  return `${MONTH_NAMES_FULL_ID[idx]} ${y || ''}`;
}

export function buildSavingsSummaryPdf(options: {
  entries: SavingsEntry[];
  monthKey: string; // YYYY-MM
  target: SavingsTarget;
  todayIso: string;
  userName?: string;
}): {doc: jsPDF; filename: string} {
  const {entries, monthKey, target, todayIso, userName} = options;
  const doc = new jsPDF({unit: 'mm', format: 'a4'});
  const left = 16;
  const right = 194;
  const width = right - left;
  const maxContentY = 274;

  const owner = (userName || '').trim() || DEFAULT_USER_DISPLAY_NAME;
  const summary = computeSavingsSummary(entries, todayIso);
  const streak = computeSavingsStreak(entries, todayIso);
  const targetProgress = computeSavingsTargetProgress(
    summary.balance,
    target,
    todayIso
  );

  const monthEntries = entries
    .filter((e) => e.date.startsWith(monthKey))
    .sort((a, b) => {
      const cmp = b.date.localeCompare(a.date);
      if (cmp !== 0) return cmp;
      return b.createdAt.localeCompare(a.createdAt);
    });

  let monthDepositSum = 0;
  let monthWithdrawalSum = 0;
  for (const e of monthEntries) {
    if (e.kind === 'deposit') monthDepositSum += e.amount;
    else monthWithdrawalSum += e.amount;
  }

  // Top owner strip (always light mode)
  let y = 17;
  doc.setFillColor(236, 253, 245); // soft emerald-50
  doc.roundedRect(left, y - 5, width, 9, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(6, 95, 70);
  doc.text(fitTextSingleLine(doc, `Pemilik Akun: ${owner}`, 110), left + 3, y + 1);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Dicetak: ${formatDateID(todayIso)}`, right - 3, y + 1, {
    align: 'right',
  });

  y += 12;

  // Brand & Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(3, 105, 161);
  doc.text('LunasKu', left, y);

  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text('RINGKASAN TABUNGAN HARIAN', right, y, {align: 'right'});

  y += 5.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Catatan uang terkumpul pribadi (terpisah dari data hutang)',
    left,
    y
  );
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(5, 150, 105);
  doc.text(`Periode: ${formatMonthFullID(monthKey)}`, right, y, {
    align: 'right',
  });

  y += 4.5;
  doc.setDrawColor(203, 213, 225);
  doc.line(left, y, right, y);
  y += 7;

  // Summary Banner Box
  const bannerHeight = targetProgress.hasTarget ? 28 : 20;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(left, y - 3, width, bannerHeight, 2, 2, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Saldo Terkumpul Saat Ini', left + 4, y + 2.5);
  doc.text(`Setoran (${formatMonthYearID(monthKey)})`, left + 66, y + 2.5);
  doc.text(`Penarikan (${formatMonthYearID(monthKey)})`, left + 122, y + 2.5);
  doc.text('Streak', right - 4, y + 2.5, {align: 'right'});

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(5, 150, 105);
  doc.text(formatRupiah(summary.balance), left + 4, y + 9.5);

  doc.setFontSize(10.5);
  doc.setTextColor(3, 105, 161);
  doc.text(formatRupiah(monthDepositSum), left + 66, y + 9.5);

  doc.setTextColor(180, 83, 9);
  doc.text(formatRupiah(monthWithdrawalSum), left + 122, y + 9.5);

  doc.setTextColor(15, 23, 42);
  doc.text(`${streak.currentStreak} hari`, right - 4, y + 9.5, {
    align: 'right',
  });

  if (targetProgress.hasTarget) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    const targetInfo = `Target: ${formatRupiah(targetProgress.targetAmount)} (${targetProgress.progressPct}%)` +
      (targetProgress.targetDate
        ? ` · Batas: ${formatDateID(targetProgress.targetDate)}`
        : '') +
      (targetProgress.neededPerDay && targetProgress.neededPerDay > 0
        ? ` · Butuh ${formatRupiah(targetProgress.neededPerDay)}/hari`
        : '');
    doc.text(fitTextSingleLine(doc, targetInfo, width - 8), left + 4, y + 18.5);
  }

  y += bannerHeight + 6;

  // Table header
  doc.setFillColor(224, 242, 254);
  doc.rect(left, y - 4.5, width, 7.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Tanggal', left + 2, y);
  doc.text('Jenis', left + 26, y);
  doc.text('Label', left + 52, y);
  doc.text('Catatan', left + 96, y);
  doc.text('Jumlah (Rp)', right - 2, y, {align: 'right'});

  y += 6;

  if (monthEntries.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Belum ada catatan setoran atau penarikan pada bulan ${formatMonthFullID(monthKey)}.`,
      left + 2,
      y + 2
    );
  } else {
    const availableH = maxContentY - 12 - y;
    const rowStep = monthEntries.length > 22 ? 5.3 : 6.2;
    const fontSize = monthEntries.length > 22 ? 7.8 : 8.5;
    const maxRows = Math.max(1, Math.floor(availableH / rowStep));
    const displayRows = monthEntries.slice(0, maxRows);

    doc.setFontSize(fontSize);
    displayRows.forEach((entry, idx) => {
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(left, y - 3.8, width, rowStep, 'F');
      }

      const isDep = entry.kind === 'deposit';
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      doc.text(formatDateID(entry.date), left + 2, y);

      doc.setFont('helvetica', 'bold');
      if (isDep) {
        doc.setTextColor(5, 150, 105);
      } else {
        doc.setTextColor(217, 119, 6);
      }
      doc.text(isDep ? 'Setoran' : 'Penarikan', left + 26, y);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(30, 41, 59);
      doc.text(fitTextSingleLine(doc, entry.label || '-', 41), left + 52, y);
      doc.setTextColor(71, 85, 105);
      doc.text(fitTextSingleLine(doc, entry.notes || '-', 48), left + 96, y);

      doc.setFont('helvetica', 'bold');
      if (isDep) {
        doc.setTextColor(5, 150, 105);
      } else {
        doc.setTextColor(220, 38, 38);
      }
      doc.text(
        `${isDep ? '+' : '-'}${formatRupiah(entry.amount)}`,
        right - 2,
        y,
        {align: 'right'}
      );
      y += rowStep;
    });

    if (monthEntries.length > displayRows.length) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `+${monthEntries.length - displayRows.length} transaksi lainnya diringkas agar tetap 1 halaman A4.`,
        left,
        y + 1.5
      );
    }
  }

  // Footer
  doc.setDrawColor(226, 232, 240);
  doc.line(left, 280, right, 280);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('Dibuat dengan LunasKu', left, 285);
  doc.text(
    `Ringkasan Tabungan ${formatMonthFullID(monthKey)} · Halaman 1 dari 1`,
    right,
    285,
    {align: 'right'}
  );

  const [yyyy, mm] = monthKey.split('-');
  const filename = `Tabungan-${mm || '01'}-${yyyy || '2026'}.pdf`;
  return {doc, filename};
}

export function generateSavingsPdfBlob(options: {
  entries: SavingsEntry[];
  monthKey: string;
  target: SavingsTarget;
  todayIso: string;
  userName?: string;
}): {blob: Blob; filename: string} {
  const {doc, filename} = buildSavingsSummaryPdf(options);
  return {blob: doc.output('blob'), filename};
}

export function downloadSavingsPdf(options: {
  entries: SavingsEntry[];
  monthKey: string;
  target: SavingsTarget;
  todayIso: string;
  userName?: string;
}): string {
  const {doc, filename} = buildSavingsSummaryPdf(options);
  doc.save(filename);
  return filename;
}
