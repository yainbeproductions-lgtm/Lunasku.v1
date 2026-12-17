import type {BillingStatus, Debt, DebtSummary} from '../types/debt';
import {
  calculateDebtSummary,
  getBillingStatus,
  getMonthlyInterestRate,
} from './debtMath';
import {DEBT_TYPE_LABELS} from './formatters';

export type DebtFilterTab = 'semua' | 'aktif' | 'telat' | 'lunas';

export type DebtSortField =
  | 'dueDay'
  | 'lenderName'
  | 'remainingBalance'
  | 'monthlyPayment'
  | 'interestRate'
  | 'progress';

export type SortDirection = 'asc' | 'desc';

export interface EnrichedDebtRow {
  debt: Debt;
  summary: DebtSummary;
  billing: BillingStatus;
  paidPct: number;
  monthlyRatePct: number;
  isPaidOff: boolean;
  isOverdue: boolean;
}

export function computeDebtPaidPercent(debt: Debt): number {
  if (debt.initialPrincipal <= 0) return 100;
  return Math.min(
    100,
    Math.max(
      0,
      Math.round(
        ((debt.initialPrincipal - debt.remainingBalance) / debt.initialPrincipal) *
          100
      )
    )
  );
}

export function filterAndSortDebts(
  debts: Debt[],
  options: {
    query: string;
    filter: DebtFilterTab;
    sortField: DebtSortField;
    sortDir: SortDirection;
    todayIso: string;
  }
): EnrichedDebtRow[] {
  const q = options.query.trim().toLowerCase();

  const enriched: EnrichedDebtRow[] = debts
    .map((debt) => {
      const summary = calculateDebtSummary(debt, options.todayIso);
      const billing = getBillingStatus(debt, options.todayIso);
      const paidPct = computeDebtPaidPercent(debt);
      const monthlyRatePct = getMonthlyInterestRate(debt) * 100;
      return {
        debt,
        summary,
        billing,
        paidPct,
        monthlyRatePct,
        isPaidOff: debt.remainingBalance <= 0,
        isOverdue: billing.status === 'telat',
      };
    })
    .filter((row) => {
      if (q) {
        const matchName = row.debt.lenderName.toLowerCase().includes(q);
        const matchType = DEBT_TYPE_LABELS[row.debt.type].toLowerCase().includes(q);
        const matchNotes = (row.debt.notes || '').toLowerCase().includes(q);
        if (!matchName && !matchType && !matchNotes) return false;
      }
      if (options.filter === 'aktif') return !row.isPaidOff;
      if (options.filter === 'telat') return row.isOverdue;
      if (options.filter === 'lunas') return row.isPaidOff;
      return true;
    });

  const dir = options.sortDir === 'asc' ? 1 : -1;

  return [...enriched].sort((a, b) => {
    let cmp = 0;

    switch (options.sortField) {
      case 'lenderName':
        cmp = a.debt.lenderName.localeCompare(b.debt.lenderName, 'id');
        break;
      case 'remainingBalance':
        cmp = a.debt.remainingBalance - b.debt.remainingBalance;
        break;
      case 'monthlyPayment': {
        const payA = a.isPaidOff ? 0 : a.summary.effectiveMonthlyPayment;
        const payB = b.isPaidOff ? 0 : b.summary.effectiveMonthlyPayment;
        cmp = payA - payB;
        break;
      }
      case 'interestRate':
        cmp = a.monthlyRatePct - b.monthlyRatePct;
        break;
      case 'progress':
        cmp = a.paidPct - b.paidPct;
        break;
      case 'dueDay':
      default: {
        // Priority order: overdue -> active by nearest daysDiff -> paid off
        const rank = (row: EnrichedDebtRow) => {
          if (row.isPaidOff) return 3;
          if (row.isOverdue) return 0;
          if (row.billing.status === 'jatuh_tempo') return 1;
          return 2;
        };
        const ra = rank(a);
        const rb = rank(b);
        if (ra !== rb) {
          cmp = ra - rb;
        } else if (!a.isPaidOff && !b.isPaidOff) {
          cmp = a.billing.daysDiff - b.billing.daysDiff;
        } else {
          cmp = a.debt.dueDay - b.debt.dueDay;
        }
        break;
      }
    }

    if (cmp !== 0) return cmp * dir;
    return a.debt.lenderName.localeCompare(b.debt.lenderName, 'id');
  });
}
