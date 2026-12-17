import type {
  Debt,
  DebtMonthAllocation,
  StrategyMode,
  StrategyMonthPlan,
  StrategyPayoffOrderItem,
  StrategyResult,
} from '../types/debt';
import {
  addMonthsToDueDate,
  calculateStandardMonthlyPayment,
  getMonthlyInterestRate,
} from './debtMath';
import {formatRupiah} from './formatters';

const MAX_STRATEGY_MONTHS = 360;

interface WorkingDebt {
  debt: Debt;
  balance: number;
  monthlyRate: number;
  minPayment: number;
  paidOffMonth: number | null;
}

function getMinimumRequiredForActiveDebts(activeDebts: Debt[]): number {
  return activeDebts.reduce((sum, d) => {
    const min = d.minimumPayment > 0 ? d.minimumPayment : calculateStandardMonthlyPayment(d);
    return sum + Math.min(d.remainingBalance + Math.round(d.remainingBalance * getMonthlyInterestRate(d)), min);
  }, 0);
}

export function calculateStrategyPlan(
  debts: Debt[],
  monthlyBudget: number,
  mode: StrategyMode,
  todayIso: string
): StrategyResult {
  const activeDebts = debts.filter((d) => d.remainingBalance > 0);
  if (activeDebts.length === 0) {
    return {
      mode,
      feasible: true,
      monthlyBudget,
      minimumRequired: 0,
      monthsToPayoff: 0,
      payoffDate: todayIso,
      totalPaid: 0,
      totalInterest: 0,
      interestSavedVsMinimum: 0,
      monthsSavedVsMinimum: 0,
      monthlyPlan: [],
      payoffOrder: [],
    };
  }

  const minimumRequired = getMinimumRequiredForActiveDebts(activeDebts);
  const cleanBudget = Math.round(monthlyBudget);

  if (cleanBudget < minimumRequired) {
    return {
      mode,
      feasible: false,
      reason: `Anggaran bulanan (${formatRupiah(cleanBudget)}) masih di bawah total cicilan minimum (${formatRupiah(minimumRequired)}). Naikkan anggaran agar semua tagihan minimum terpenuhi.`,
      monthlyBudget: cleanBudget,
      minimumRequired,
      monthsToPayoff: 0,
      payoffDate: todayIso,
      totalPaid: 0,
      totalInterest: 0,
      interestSavedVsMinimum: 0,
      monthsSavedVsMinimum: 0,
      monthlyPlan: [],
      payoffOrder: [],
    };
  }

  const runSimulation = (budgetToUse: number, useSnowballExtra: boolean) => {
    const items: WorkingDebt[] = activeDebts.map((debt) => ({
      debt,
      balance: Math.round(debt.remainingBalance),
      monthlyRate: getMonthlyInterestRate(debt),
      minPayment:
        debt.minimumPayment > 0
          ? Math.round(debt.minimumPayment)
          : calculateStandardMonthlyPayment(debt),
      paidOffMonth: null,
    }));

    // Order priority
    items.sort((a, b) => {
      if (mode === 'avalanche') {
        if (b.monthlyRate !== a.monthlyRate) return b.monthlyRate - a.monthlyRate;
        return a.balance - b.balance;
      }
      // Snowball: smallest balance first
      if (a.balance !== b.balance) return a.balance - b.balance;
      return b.monthlyRate - a.monthlyRate;
    });

    const monthlyPlan: StrategyMonthPlan[] = [];
    const payoffOrder: StrategyPayoffOrderItem[] = [];
    let totalPaid = 0;
    let totalInterest = 0;

    for (let monthIdx = 1; monthIdx <= MAX_STRATEGY_MONTHS; monthIdx++) {
      const stillOpen = items.filter((it) => it.balance > 0);
      if (stillOpen.length === 0) break;

      const planDate = addMonthsToDueDate(todayIso, monthIdx, 1);

      // Step 1: Calculate monthly interest & minimum payment per active debt
      const interestMap = new Map<string, number>();
      const paymentMap = new Map<string, number>();
      let spent = 0;

      for (const it of stillOpen) {
        const interest =
          it.debt.interestType === 'tanpa_bunga'
            ? 0
            : it.debt.interestType === 'flat'
              ? Math.round(it.debt.initialPrincipal * it.monthlyRate)
              : Math.round(it.balance * it.monthlyRate);
        interestMap.set(it.debt.id, interest);

        const maxNeeded = it.balance + interest;
        const pay = Math.min(maxNeeded, it.minPayment);
        paymentMap.set(it.debt.id, pay);
        spent += pay;
      }

      // Step 2: Allocate extra surplus according to priority order (Avalanche or Snowball)
      if (useSnowballExtra) {
        let extra = Math.max(0, budgetToUse - spent);
        for (const it of stillOpen) {
          if (extra <= 0) break;
          const interest = interestMap.get(it.debt.id) || 0;
          const currentPay = paymentMap.get(it.debt.id) || 0;
          const maxNeeded = it.balance + interest;
          const room = Math.max(0, maxNeeded - currentPay);
          if (room > 0) {
            const add = Math.min(extra, room);
            paymentMap.set(it.debt.id, currentPay + add);
            extra -= add;
          }
        }
      }

      // Step 3: Apply payments and record allocations
      let monthPayment = 0;
      let monthPrincipal = 0;
      let monthInterest = 0;
      let monthRemaining = 0;
      const allocations: DebtMonthAllocation[] = [];

      for (const it of stillOpen) {
        const interest = interestMap.get(it.debt.id) || 0;
        const pay = paymentMap.get(it.debt.id) || 0;
        const principal = Math.max(0, pay - interest);
        it.balance = Math.max(0, it.balance - principal);

        const paidOffNow = it.balance === 0 && it.paidOffMonth === null;
        if (paidOffNow) {
          it.paidOffMonth = monthIdx;
          payoffOrder.push({
            debtId: it.debt.id,
            lenderName: it.debt.lenderName,
            payoffMonth: monthIdx,
            payoffDate: planDate,
          });
        }

        monthPayment += pay;
        monthPrincipal += principal;
        monthInterest += interest;
        monthRemaining += it.balance;

        allocations.push({
          debtId: it.debt.id,
          lenderName: it.debt.lenderName,
          payment: pay,
          principal,
          interest,
          remainingAfter: it.balance,
          paidOffThisMonth: paidOffNow,
        });
      }

      totalPaid += monthPayment;
      totalInterest += monthInterest;

      monthlyPlan.push({
        monthIndex: monthIdx,
        date: planDate,
        totalPayment: monthPayment,
        totalPrincipal: monthPrincipal,
        totalInterest: monthInterest,
        totalRemaining: monthRemaining,
        allocations,
      });
    }

    const unfinished = items.some((it) => it.balance > 0);
    return {
      monthlyPlan,
      payoffOrder,
      totalPaid,
      totalInterest,
      unfinished,
    };
  };

  const mainRun = runSimulation(cleanBudget, true);
  const minimumBaselineRun = runSimulation(minimumRequired, false);

  if (mainRun.unfinished) {
    return {
      mode,
      feasible: false,
      reason: 'Anggaran belum cukup untuk melunasi semua bunga berjalan. Naikkan alokasi bulanan Anda.',
      monthlyBudget: cleanBudget,
      minimumRequired,
      monthsToPayoff: 0,
      payoffDate: todayIso,
      totalPaid: 0,
      totalInterest: 0,
      interestSavedVsMinimum: 0,
      monthsSavedVsMinimum: 0,
      monthlyPlan: [],
      payoffOrder: [],
    };
  }

  const monthsToPayoff = mainRun.monthlyPlan.length;
  const payoffDate =
    monthsToPayoff > 0
      ? mainRun.monthlyPlan[monthsToPayoff - 1].date
      : todayIso;

  const interestSavedVsMinimum = minimumBaselineRun.unfinished
    ? 0
    : Math.max(0, minimumBaselineRun.totalInterest - mainRun.totalInterest);

  const monthsSavedVsMinimum = minimumBaselineRun.unfinished
    ? 0
    : Math.max(0, minimumBaselineRun.monthlyPlan.length - monthsToPayoff);

  return {
    mode,
    feasible: true,
    monthlyBudget: cleanBudget,
    minimumRequired,
    monthsToPayoff,
    payoffDate,
    totalPaid: mainRun.totalPaid,
    totalInterest: mainRun.totalInterest,
    interestSavedVsMinimum,
    monthsSavedVsMinimum,
    monthlyPlan: mainRun.monthlyPlan,
    payoffOrder: mainRun.payoffOrder,
  };
}
