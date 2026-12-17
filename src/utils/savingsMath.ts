import type {SavingsEntry, SavingsKind, SavingsTarget} from '../types/savings';
import {diffDaysISO} from './debtMath';
import {formatDateID} from './formatters';

export interface SavingsSummary {
  balance: number;
  totalDeposits: number;
  totalWithdrawals: number;
  monthDeposits: number;
  monthWithdrawals: number;
  todayDeposits: number;
  todayWithdrawals: number;
  averagePerDay: number;
  activeDepositDays: number;
  hasDepositToday: boolean;
}

export interface SavingsStreakInfo {
  currentStreak: number;
  longestStreak: number;
  hasDepositToday: boolean;
}

export interface SavingsTargetProgress {
  hasTarget: boolean;
  targetAmount: number;
  targetDate: string;
  remainingAmount: number;
  progressPct: number;
  daysLeft: number | null;
  neededPerDay: number | null;
  isAchieved: boolean;
  statusMessage: string;
}

export interface SavingsBarPoint {
  key: string;
  label: string;
  depositAmount: number;
  withdrawalAmount: number;
}

export interface SavingsLinePoint {
  date: string;
  label: string;
  balance: number;
}

function addDaysISO(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function validateSavingsInput(input: {
  date: string;
  amount: number;
  kind: SavingsKind;
}): {valid: boolean; error?: string} {
  if (!input.date || !/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
    return {valid: false, error: 'Tanggal transaksi wajib diisi dengan benar.'};
  }
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    return {
      valid: false,
      error:
        input.kind === 'withdrawal'
          ? 'Jumlah penarikan harus lebih dari Rp 0.'
          : 'Jumlah setoran harus lebih dari Rp 0.',
    };
  }
  return {valid: true};
}

export function computeSavingsSummary(
  entries: SavingsEntry[],
  todayIso: string
): SavingsSummary {
  const currentMonth = todayIso.slice(0, 7);
  let totalDeposits = 0;
  let totalWithdrawals = 0;
  let monthDeposits = 0;
  let monthWithdrawals = 0;
  let todayDeposits = 0;
  let todayWithdrawals = 0;

  const depositDates = new Set<string>();
  let earliestDepositDate: string | null = null;

  for (const e of entries) {
    const amt = Math.max(0, Number(e.amount || 0));
    if (e.kind === 'deposit') {
      totalDeposits += amt;
      if (e.date.startsWith(currentMonth)) {
        monthDeposits += amt;
      }
      if (e.date === todayIso) {
        todayDeposits += amt;
      }
      if (amt > 0 && /^\d{4}-\d{2}-\d{2}$/.test(e.date)) {
        depositDates.add(e.date);
        if (!earliestDepositDate || e.date < earliestDepositDate) {
          earliestDepositDate = e.date;
        }
      }
    } else {
      totalWithdrawals += amt;
      if (e.date.startsWith(currentMonth)) {
        monthWithdrawals += amt;
      }
      if (e.date === todayIso) {
        todayWithdrawals += amt;
      }
    }
  }

  const balance = totalDeposits - totalWithdrawals;
  let averagePerDay = 0;
  if (totalDeposits > 0 && earliestDepositDate) {
    const spanDays = Math.max(1, diffDaysISO(earliestDepositDate, todayIso) + 1);
    averagePerDay = Math.round(totalDeposits / spanDays);
  }

  return {
    balance,
    totalDeposits,
    totalWithdrawals,
    monthDeposits,
    monthWithdrawals,
    todayDeposits,
    todayWithdrawals,
    averagePerDay,
    activeDepositDays: depositDates.size,
    hasDepositToday: depositDates.has(todayIso),
  };
}

export function computeSavingsStreak(
  entries: SavingsEntry[],
  todayIso: string
): SavingsStreakInfo {
  const depositDates = new Set<string>();
  for (const e of entries) {
    if (e.kind === 'deposit' && e.amount > 0 && /^\d{4}-\d{2}-\d{2}$/.test(e.date)) {
      depositDates.add(e.date);
    }
  }

  const hasDepositToday = depositDates.has(todayIso);
  if (depositDates.size === 0) {
    return {currentStreak: 0, longestStreak: 0, hasDepositToday: false};
  }

  // Current streak: count backwards from today (if saved today) or yesterday (grace before today ends)
  let currentStreak = 0;
  const yesterdayIso = addDaysISO(todayIso, -1);
  let cursor = hasDepositToday
    ? todayIso
    : depositDates.has(yesterdayIso)
      ? yesterdayIso
      : '';

  while (cursor && depositDates.has(cursor)) {
    currentStreak += 1;
    cursor = addDaysISO(cursor, -1);
  }

  // Longest streak across all deposit dates
  const sortedAsc = Array.from(depositDates).sort((a, b) => a.localeCompare(b));
  let longestStreak = 0;
  let run = 0;
  let prevDate = '';

  for (const d of sortedAsc) {
    if (prevDate && diffDaysISO(prevDate, d) === 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prevDate = d;
  }

  return {currentStreak, longestStreak, hasDepositToday};
}

export function computeSavingsTargetProgress(
  balance: number,
  target: SavingsTarget,
  todayIso: string
): SavingsTargetProgress {
  const targetAmount = Math.max(0, Number(target.amount || 0));
  if (targetAmount <= 0) {
    return {
      hasTarget: false,
      targetAmount: 0,
      targetDate: '',
      remainingAmount: 0,
      progressPct: 0,
      daysLeft: null,
      neededPerDay: null,
      isAchieved: false,
      statusMessage: '',
    };
  }

  const remainingAmount = Math.max(0, targetAmount - balance);
  const progressPct = Math.min(
    100,
    Math.max(0, Math.round((balance / targetAmount) * 100))
  );
  const isAchieved = balance >= targetAmount;

  if (!target.targetDate || !/^\d{4}-\d{2}-\d{2}$/.test(target.targetDate)) {
    return {
      hasTarget: true,
      targetAmount,
      targetDate: '',
      remainingAmount,
      progressPct,
      daysLeft: null,
      neededPerDay: null,
      isAchieved,
      statusMessage: isAchieved
        ? 'Target tabungan sudah tercapai!'
        : `Tentukan tanggal target untuk menghitung kebutuhan harian.`,
    };
  }

  const rawDaysLeft = diffDaysISO(todayIso, target.targetDate);
  const daysLeft = Math.max(0, rawDaysLeft);

  if (isAchieved) {
    return {
      hasTarget: true,
      targetAmount,
      targetDate: target.targetDate,
      remainingAmount: 0,
      progressPct: 100,
      daysLeft,
      neededPerDay: 0,
      isAchieved: true,
      statusMessage: 'Selamat! Target tabungan sudah tercapai.',
    };
  }

  const effectiveDays = Math.max(1, rawDaysLeft);
  const neededPerDay =
    rawDaysLeft <= 0
      ? remainingAmount
      : Math.ceil(remainingAmount / effectiveDays);

  const statusMessage =
    rawDaysLeft < 0
      ? `Tanggal target (${formatDateID(target.targetDate)}) sudah lewat. Kurang ${remainingAmount.toLocaleString('id-ID')}.`
      : rawDaysLeft === 0
        ? `Hari ini batas target. Butuh Rp ${neededPerDay.toLocaleString('id-ID')} hari ini.`
        : `${daysLeft} hari tersisa hingga ${formatDateID(target.targetDate)}.`;

  return {
    hasTarget: true,
    targetAmount,
    targetDate: target.targetDate,
    remainingAmount,
    progressPct,
    daysLeft,
    neededPerDay,
    isAchieved: false,
    statusMessage,
  };
}

export function buildSavingsBarSeries(
  entries: SavingsEntry[],
  todayIso: string,
  mode: 'daily' | 'weekly'
): SavingsBarPoint[] {
  if (mode === 'daily') {
    const daysCount = 14;
    const byDate = new Map<string, {dep: number; wit: number}>();
    for (const e of entries) {
      const cur = byDate.get(e.date) || {dep: 0, wit: 0};
      if (e.kind === 'deposit') cur.dep += e.amount;
      else cur.wit += e.amount;
      byDate.set(e.date, cur);
    }

    const out: SavingsBarPoint[] = [];
    for (let i = daysCount - 1; i >= 0; i--) {
      const dIso = addDaysISO(todayIso, -i);
      const val = byDate.get(dIso) || {dep: 0, wit: 0};
      out.push({
        key: dIso,
        label: `${dIso.slice(8, 10)}/${dIso.slice(5, 7)}`,
        depositAmount: val.dep,
        withdrawalAmount: val.wit,
      });
    }
    return out;
  }

  // Weekly mode: last 8 7-day buckets ending at todayIso
  const weeksCount = 8;
  const out: SavingsBarPoint[] = [];
  for (let w = weeksCount - 1; w >= 0; w--) {
    const endIso = addDaysISO(todayIso, -w * 7);
    const startIso = addDaysISO(endIso, -6);
    let dep = 0;
    let wit = 0;
    for (const e of entries) {
      if (e.date >= startIso && e.date <= endIso) {
        if (e.kind === 'deposit') dep += e.amount;
        else wit += e.amount;
      }
    }
    out.push({
      key: `${startIso}_${endIso}`,
      label: `${startIso.slice(8, 10)}/${startIso.slice(5, 7)}`,
      depositAmount: dep,
      withdrawalAmount: wit,
    });
  }
  return out;
}

export function buildSavingsBalanceTimeline(
  entries: SavingsEntry[]
): SavingsLinePoint[] {
  if (entries.length === 0) return [];
  const sorted = [...entries].sort((a, b) => {
    const cmp = a.date.localeCompare(b.date);
    if (cmp !== 0) return cmp;
    return a.createdAt.localeCompare(b.createdAt);
  });

  // Aggregate by date so each day has clean closing balance
  const dailyDelta = new Map<string, number>();
  for (const e of sorted) {
    const delta = e.kind === 'deposit' ? e.amount : -e.amount;
    dailyDelta.set(e.date, (dailyDelta.get(e.date) || 0) + delta);
  }

  let running = 0;
  const points: SavingsLinePoint[] = [];
  for (const [date, delta] of Array.from(dailyDelta.entries()).sort((a, b) =>
    a[0].localeCompare(b[0])
  )) {
    running += delta;
    points.push({
      date,
      label: `${date.slice(8, 10)}/${date.slice(5, 7)}`,
      balance: running,
    });
  }

  return points.slice(-30);
}
