import type {DebtType, InterestType} from '../types/debt';

export function formatRupiah(value: number): string {
  const rounded = Math.round(Number.isFinite(value) ? value : 0);
  const abs = Math.abs(rounded);
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return rounded < 0 ? `-Rp ${formatted}` : `Rp ${formatted}`;
}

export function formatRupiahCompact(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000).toFixed(1).replace('.', ',')} M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp ${(abs / 1_000_000).toFixed(1).replace('.', ',')} Jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp ${Math.round(abs / 1_000)} Rb`;
  }
  return formatRupiah(value);
}

export function formatDateID(isoDate: string): string {
  if (!isoDate) return '-';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return isoDate;
  const [, year, month, day] = match;
  return `${day}/${month}/${year}`;
}

export function formatMonthYearID(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})/.exec(isoDate.trim());
  if (!match) return isoDate;
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
  ];
  const monthIdx = Math.max(0, Math.min(11, Number(match[2]) - 1));
  return `${months[monthIdx]} ${match[1]}`;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseNumericInput(raw: string): number {
  const digits = raw.replace(/[^\d]/g, '');
  return digits ? Number(digits) : 0;
}

export const DEBT_TYPE_LABELS: Record<DebtType, string> = {
  bank: 'Bank / KTA / KPR',
  kartu_kredit: 'Kartu Kredit',
  pinjol: 'Pinjaman Online',
  paylater: 'PayLater',
  koperasi: 'Koperasi',
  keluarga: 'Teman / Keluarga',
};

export const INTEREST_TYPE_LABELS: Record<InterestType, string> = {
  flat: 'Bunga Flat',
  efektif: 'Bunga Menurun / Efektif',
  tanpa_bunga: 'Tanpa Bunga (0%)',
};
