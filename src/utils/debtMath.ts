import type {
  BillingStatus,
  Debt,
  DebtSummary,
  ScheduleRow,
  SimulationResult,
} from '../types/debt';
import {formatDateID, formatRupiah} from './formatters';

const MAX_SCHEDULE_MONTHS = 360;

export function daysInMonth(year: number, month1To12: number): number {
  return new Date(year, month1To12, 0).getDate();
}

export function clampDueDate(year: number, month1To12: number, dueDay: number): string {
  const maxDay = daysInMonth(year, month1To12);
  const clamped = Math.max(1, Math.min(maxDay, Math.round(dueDay)));
  return `${year}-${String(month1To12).padStart(2, '0')}-${String(clamped).padStart(2, '0')}`;
}

export function addMonthsToDueDate(baseIsoDate: string, monthsToAdd: number, dueDay: number): string {
  const [yStr, mStr] = baseIsoDate.split('-');
  const baseYear = Number(yStr);
  const baseMonth = Number(mStr); // 1..12
  const totalMonths = baseYear * 12 + (baseMonth - 1) + monthsToAdd;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  return clampDueDate(targetYear, targetMonth, dueDay);
}

export function diffDaysISO(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

export function getMonthlyInterestRate(debt: Pick<Debt, 'interestRate' | 'ratePeriod' | 'interestType'>): number {
  if (debt.interestType === 'tanpa_bunga' || debt.interestRate <= 0) {
    return 0;
  }
  const rateDecimal = debt.interestRate / 100;
  return debt.ratePeriod === 'tahun' ? rateDecimal / 12 : rateDecimal;
}

export function getCurrentMonthInterest(debt: Pick<Debt, 'initialPrincipal' | 'remainingBalance' | 'interestRate' | 'ratePeriod' | 'interestType'>): number {
  if (debt.remainingBalance <= 0 || debt.interestType === 'tanpa_bunga') {
    return 0;
  }
  const r = getMonthlyInterestRate(debt);
  if (debt.interestType === 'flat') {
    return Math.round(debt.initialPrincipal * r);
  }
  return Math.round(debt.remainingBalance * r);
}

export function calculateStandardMonthlyPayment(debt: Pick<Debt, 'initialPrincipal' | 'remainingBalance' | 'interestRate' | 'ratePeriod' | 'interestType' | 'tenorMonths' | 'minimumPayment'>): number {
  if (debt.remainingBalance <= 0) return 0;
  const tenor = Math.max(1, Math.round(debt.tenorMonths || 12));
  const r = getMonthlyInterestRate(debt);

  if (debt.interestType === 'tanpa_bunga' || r === 0) {
    const base = Math.ceil(debt.initialPrincipal / tenor);
    return Math.max(base, debt.minimumPayment || 0);
  }

  if (debt.interestType === 'flat') {
    const principalPart = debt.initialPrincipal / tenor;
    const interestPart = debt.initialPrincipal * r;
    const calculated = Math.ceil(principalPart + interestPart);
    return Math.max(calculated, debt.minimumPayment || 0);
  }

  // Menurun / Efektif (Anuitas)
  const factor = Math.pow(1 + r, tenor);
  const annuity = (debt.initialPrincipal * r * factor) / (factor - 1);
  const calculated = Math.ceil(annuity);
  return Math.max(calculated, debt.minimumPayment || 0);
}

export function generateAmortizationSchedule(
  debt: Debt,
  customMonthlyPayment?: number,
  referenceDateIso?: string
): {
  schedule: ScheduleRow[];
  totalPaid: number;
  totalInterest: number;
  feasible: boolean;
  reason?: string;
} {
  if (debt.remainingBalance <= 0) {
    return {schedule: [], totalPaid: 0, totalInterest: 0, feasible: true};
  }

  const r = getMonthlyInterestRate(debt);
  const basePayment = customMonthlyPayment ?? calculateStandardMonthlyPayment(debt);
  const refDate = referenceDateIso || debt.startDate;
  const firstDueDate = getNextCycleAnchorDate(debt, refDate);

  let balance = Math.round(debt.remainingBalance);
  const schedule: ScheduleRow[] = [];
  let totalPaid = 0;
  let totalInterest = 0;

  // Check feasibility for fixed monthly payment against ongoing interest
  const firstMonthInterest =
    debt.interestType === 'flat'
      ? Math.round(debt.initialPrincipal * r)
      : Math.round(balance * r);

  if (basePayment <= 0) {
    return {
      schedule: [],
      totalPaid: 0,
      totalInterest: 0,
      feasible: false,
      reason: 'Cicilan bulanan harus lebih besar dari Rp 0.',
    };
  }

  if (debt.interestType !== 'tanpa_bunga' && r > 0 && basePayment <= firstMonthInterest && balance > firstMonthInterest) {
    return {
      schedule: [],
      totalPaid: 0,
      totalInterest: 0,
      feasible: false,
      reason: `Cicilan (${formatRupiah(basePayment)}) harus lebih besar dari bunga bulanan (${formatRupiah(firstMonthInterest)}) agar pokok hutang berkurang.`,
    };
  }

  for (let m = 1; m <= MAX_SCHEDULE_MONTHS && balance > 0; m++) {
    const interest =
      debt.interestType === 'tanpa_bunga'
        ? 0
        : debt.interestType === 'flat'
          ? Math.round(debt.initialPrincipal * r)
          : Math.round(balance * r);

    const maxNeeded = balance + interest;
    const payment = Math.min(maxNeeded, Math.round(basePayment));
    const principal = Math.max(0, payment - interest);
    balance = Math.max(0, balance - principal);

    totalPaid += payment;
    totalInterest += interest;

    schedule.push({
      monthIndex: m,
      dueDate: addMonthsToDueDate(firstDueDate, m - 1, debt.dueDay),
      payment,
      principal,
      interest,
      remainingBalance: balance,
    });
  }

  if (balance > 0) {
    return {
      schedule,
      totalPaid,
      totalInterest,
      feasible: false,
      reason: 'Pelunasan melebihi batas simulasi 30 tahun. Tambah nominal cicilan per bulan.',
    };
  }

  return {
    schedule,
    totalPaid,
    totalInterest,
    feasible: true,
  };
}

function getNextCycleAnchorDate(debt: Debt, referenceDateIso: string): string {
  const billing = getBillingStatus(debt, referenceDateIso);
  return billing.currentDueDate;
}

export function calculateDebtSummary(debt: Debt, todayIso: string): DebtSummary {
  const monthlyRate = getMonthlyInterestRate(debt);
  const currentInterest = getCurrentMonthInterest(debt);
  const calculatedMonthlyPayment = calculateStandardMonthlyPayment({
    ...debt,
    minimumPayment: 0,
  });
  const effectiveMonthlyPayment = calculateStandardMonthlyPayment(debt);
  const {schedule, totalPaid, totalInterest} = generateAmortizationSchedule(
    debt,
    effectiveMonthlyPayment,
    todayIso
  );

  const estimatedMonthsLeft = schedule.length;
  const estimatedPayoffDate =
    schedule.length > 0
      ? schedule[schedule.length - 1].dueDate
      : todayIso;

  const ratePct = (monthlyRate * 100).toFixed(2).replace(/\.00$/, '').replace('.', ',');
  let formulaTitle = 'Rumus Bunga Tanpa Bunga (0%)';
  let formulaExpression = 'Cicilan = Pokok Awal ÷ Tenor';
  let formulaBreakdown = `${formatRupiah(debt.initialPrincipal)} ÷ ${debt.tenorMonths} bln = ${formatRupiah(calculatedMonthlyPayment)}/bln`;

  if (debt.remainingBalance <= 0) {
    formulaBreakdown = 'Hutang ini sudah lunas (sisa pokok Rp 0, bunga berjalan Rp 0).';
  } else if (debt.interestType === 'flat') {
    formulaTitle = 'Rumus Bunga Flat (Tetap dari Pokok Awal)';
    formulaExpression = 'Bunga/bln = Pokok Awal × Bunga/bln | Cicilan = (Pokok Awal ÷ Tenor) + Bunga/bln';
    const pokokPerBulan = Math.round(debt.initialPrincipal / Math.max(1, debt.tenorMonths));
    formulaBreakdown = `Pokok ${formatRupiah(pokokPerBulan)} + Bunga (${formatRupiah(debt.initialPrincipal)} × ${ratePct}% = ${formatRupiah(currentInterest)}) = ${formatRupiah(pokokPerBulan + currentInterest)}/bln`;
  } else if (debt.interestType === 'efektif') {
    formulaTitle = 'Rumus Bunga Menurun / Efektif (Dari Sisa Hutang)';
    formulaExpression = 'Bunga/bln = Sisa Hutang × Bunga/bln | Pokok = Cicilan − Bunga/bln';
    formulaBreakdown = `Bunga berjalan saat ini: ${formatRupiah(debt.remainingBalance)} × ${ratePct}% = ${formatRupiah(currentInterest)}/bln (bunga ikut mengecil seiring sisa hutang turun)`;
  }

  return {
    monthlyRate,
    currentInterest,
    calculatedMonthlyPayment,
    effectiveMonthlyPayment,
    totalRemainingPayment: totalPaid,
    totalRemainingInterest: totalInterest,
    estimatedMonthsLeft,
    estimatedPayoffDate,
    formulaTitle,
    formulaExpression,
    formulaBreakdown,
    schedule,
  };
}

export function simulateCustomPayment(
  debt: Debt,
  customMonthlyPayment: number,
  todayIso: string
): SimulationResult {
  const baseline = calculateDebtSummary(debt, todayIso);
  const sim = generateAmortizationSchedule(debt, customMonthlyPayment, todayIso);

  if (!sim.feasible) {
    return {
      feasible: false,
      reason: sim.reason,
      monthlyPayment: customMonthlyPayment,
      monthsToPayoff: 0,
      payoffDate: todayIso,
      totalPaid: 0,
      totalInterest: 0,
      interestSaved: 0,
      monthsSaved: 0,
      schedule: [],
    };
  }

  const payoffDate =
    sim.schedule.length > 0
      ? sim.schedule[sim.schedule.length - 1].dueDate
      : todayIso;

  return {
    feasible: true,
    monthlyPayment: customMonthlyPayment,
    monthsToPayoff: sim.schedule.length,
    payoffDate,
    totalPaid: sim.totalPaid,
    totalInterest: sim.totalInterest,
    interestSaved: Math.max(0, baseline.totalRemainingInterest - sim.totalInterest),
    monthsSaved: Math.max(0, baseline.estimatedMonthsLeft - sim.schedule.length),
    schedule: sim.schedule,
  };
}

export function getBillingStatus(debt: Debt, todayIso: string): BillingStatus {
  if (debt.remainingBalance <= 0) {
    return {
      status: 'lunas',
      daysDiff: 0,
      currentDueDate: todayIso,
      daysOverdue: 0,
      lateFee: 0,
      paidThisCycle: true,
      reminderBucket: null,
      statusLabel: 'Lunas',
    };
  }

  const [ty, tm] = todayIso.split('-').map(Number);
  const dueThisMonth = clampDueDate(ty, tm, debt.dueDay);
  const currentYearMonth = `${ty}-${String(tm).padStart(2, '0')}`;

  // Check if user already logged a payment during the current billing month
  const paidThisCycle = debt.payments.some((p) => p.date.startsWith(currentYearMonth));

  let targetDueDate = dueThisMonth;
  if (paidThisCycle) {
    targetDueDate = addMonthsToDueDate(dueThisMonth, 1, debt.dueDay);
  }

  const daysDiff = diffDaysISO(todayIso, targetDueDate);

  if (daysDiff < 0) {
    const daysOverdue = Math.abs(daysDiff);
    const baseInstallment = Math.max(debt.minimumPayment, calculateStandardMonthlyPayment(debt));
    const lateFee =
      debt.lateFeeValue <= 0
        ? 0
        : debt.lateFeeType === 'persen'
          ? Math.round((debt.lateFeeValue / 100) * baseInstallment)
          : Math.round(debt.lateFeeValue);

    return {
      status: 'telat',
      daysDiff,
      currentDueDate: targetDueDate,
      daysOverdue,
      lateFee,
      paidThisCycle,
      reminderBucket: 'TELAT',
      statusLabel: `Telat ${daysOverdue} hari`,
    };
  }

  if (daysDiff === 0) {
    return {
      status: 'jatuh_tempo',
      daysDiff: 0,
      currentDueDate: targetDueDate,
      daysOverdue: 0,
      lateFee: 0,
      paidThisCycle,
      reminderBucket: 'H-0',
      statusLabel: 'Jatuh Tempo Hari Ini',
    };
  }

  if (daysDiff === 1) {
    return {
      status: 'h_minus',
      daysDiff,
      currentDueDate: targetDueDate,
      daysOverdue: 0,
      lateFee: 0,
      paidThisCycle,
      reminderBucket: 'H-1',
      statusLabel: 'Jatuh tempo besok (H-1)',
    };
  }

  if (daysDiff <= 3) {
    return {
      status: 'h_minus',
      daysDiff,
      currentDueDate: targetDueDate,
      daysOverdue: 0,
      lateFee: 0,
      paidThisCycle,
      reminderBucket: 'H-3',
      statusLabel: `H-${daysDiff} (${formatDateID(targetDueDate)})`,
    };
  }

  if (daysDiff <= 7) {
    return {
      status: 'h_minus',
      daysDiff,
      currentDueDate: targetDueDate,
      daysOverdue: 0,
      lateFee: 0,
      paidThisCycle,
      reminderBucket: 'H-7',
      statusLabel: `H-${daysDiff} (${formatDateID(targetDueDate)})`,
    };
  }

  return {
    status: 'aman',
    daysDiff,
    currentDueDate: targetDueDate,
    daysOverdue: 0,
    lateFee: 0,
    paidThisCycle,
    reminderBucket: null,
    statusLabel: paidThisCycle ? 'Sudah bayar bulan ini' : `Jatuh tempo ${formatDateID(targetDueDate)}`,
  };
}

export function splitPaymentAmount(
  debt: Debt,
  amount: number,
  lateFeeDue: number
): {
  principalPaid: number;
  interestPaid: number;
  lateFeePaid: number;
  newRemainingBalance: number;
} {
  const cleanAmount = Math.max(0, Math.round(amount));
  let remainingPayment = cleanAmount;

  const lateFeePaid = Math.min(remainingPayment, Math.max(0, Math.round(lateFeeDue)));
  remainingPayment -= lateFeePaid;

  const currentInterest = getCurrentMonthInterest(debt);
  const interestPaid = Math.min(remainingPayment, currentInterest);
  remainingPayment -= interestPaid;

  const principalPaid = Math.min(remainingPayment, debt.remainingBalance);
  const newRemainingBalance = Math.max(0, debt.remainingBalance - principalPaid);

  return {
    principalPaid,
    interestPaid,
    lateFeePaid,
    newRemainingBalance,
  };
}
