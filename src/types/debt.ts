export type DebtType =
  | 'bank'
  | 'kartu_kredit'
  | 'pinjol'
  | 'paylater'
  | 'koperasi'
  | 'keluarga';

export type InterestType = 'flat' | 'efektif' | 'tanpa_bunga';

export type RatePeriod = 'bulan' | 'tahun';

export type LateFeeType = 'nominal' | 'persen';

export interface PaymentRecord {
  id: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  amount: number;
  principalPaid: number;
  interestPaid: number;
  lateFeePaid: number;
  paymentMethod?: string;
  installmentNumber?: number;
  remainingBefore?: number;
  remainingAfter?: number;
  notes: string;
}

export interface Debt {
  id: string;
  lenderName: string;
  type: DebtType;
  initialPrincipal: number;
  remainingBalance: number;
  interestRate: number;
  ratePeriod: RatePeriod;
  interestType: InterestType;
  tenorMonths: number;
  startDate: string; // YYYY-MM-DD
  dueDay: number; // 1 - 31
  minimumPayment: number;
  lateFeeType: LateFeeType;
  lateFeeValue: number;
  notes: string;
  payments: PaymentRecord[];
  createdAt: string;
}

export interface ScheduleRow {
  monthIndex: number;
  dueDate: string; // YYYY-MM-DD
  payment: number;
  principal: number;
  interest: number;
  remainingBalance: number;
}

export interface DebtSummary {
  monthlyRate: number;
  currentInterest: number;
  calculatedMonthlyPayment: number;
  effectiveMonthlyPayment: number;
  totalRemainingPayment: number;
  totalRemainingInterest: number;
  estimatedMonthsLeft: number;
  estimatedPayoffDate: string; // YYYY-MM-DD
  formulaTitle: string;
  formulaExpression: string;
  formulaBreakdown: string;
  schedule: ScheduleRow[];
}

export interface SimulationResult {
  feasible: boolean;
  reason?: string;
  monthlyPayment: number;
  monthsToPayoff: number;
  payoffDate: string; // YYYY-MM-DD
  totalPaid: number;
  totalInterest: number;
  interestSaved: number;
  monthsSaved: number;
  schedule: ScheduleRow[];
}

export interface BillingStatus {
  status: 'lunas' | 'telat' | 'jatuh_tempo' | 'h_minus' | 'aman';
  daysDiff: number;
  currentDueDate: string; // YYYY-MM-DD
  daysOverdue: number;
  lateFee: number;
  paidThisCycle: boolean;
  reminderBucket: 'H-7' | 'H-3' | 'H-1' | 'H-0' | 'TELAT' | null;
  statusLabel: string;
}

export type StrategyMode = 'avalanche' | 'snowball';

export interface DebtMonthAllocation {
  debtId: string;
  lenderName: string;
  payment: number;
  principal: number;
  interest: number;
  remainingAfter: number;
  paidOffThisMonth: boolean;
}

export interface StrategyMonthPlan {
  monthIndex: number;
  date: string; // YYYY-MM-DD
  totalPayment: number;
  totalPrincipal: number;
  totalInterest: number;
  totalRemaining: number;
  allocations: DebtMonthAllocation[];
}

export interface StrategyPayoffOrderItem {
  debtId: string;
  lenderName: string;
  payoffMonth: number;
  payoffDate: string;
}

export interface StrategyResult {
  mode: StrategyMode;
  feasible: boolean;
  reason?: string;
  monthlyBudget: number;
  minimumRequired: number;
  monthsToPayoff: number;
  payoffDate: string; // YYYY-MM-DD
  totalPaid: number;
  totalInterest: number;
  interestSavedVsMinimum: number;
  monthsSavedVsMinimum: number;
  monthlyPlan: StrategyMonthPlan[];
  payoffOrder: StrategyPayoffOrderItem[];
}

export interface ReminderNotificationItem {
  id: string;
  debtId: string;
  lenderName: string;
  bucket: 'H-7' | 'H-3' | 'H-1' | 'H-0' | 'TELAT';
  title: string;
  body: string;
  dueDate: string;
  amountDue: number;
  lateFee: number;
}

export type ThemeMode = 'light' | 'dark' | 'system';

export interface ReminderPreferences {
  enabled: boolean;
  h7: boolean;
  h3: boolean;
  h1: boolean;
}

export type InvoiceKind =
  | 'invoice'
  | 'kuitansi'
  | 'pengingat'
  | 'pengingat_bulanan';

export type InvoiceStatus = 'Belum Lunas' | 'Telat' | 'Lunas';

export interface MonthlyBillItem {
  debtId: string;
  lenderName: string;
  debtType: DebtType;
  installmentNumber: number;
  totalTenor: number;
  dueDate: string; // YYYY-MM-DD
  daysDiff: number;
  statusText: string;
  isOverdue: boolean;
  paidThisMonth: boolean;
  principalAndInterest: number;
  lateFee: number;
  amountDue: number;
}

export interface InvoiceRecord {
  id: string;
  kind: InvoiceKind;
  invoiceNumber: string;
  issuedDate: string; // YYYY-MM-DD
  userName?: string;
  debtId: string;
  lenderName: string;
  debtType: DebtType;
  initialPrincipal: number;
  remainingBalance: number;
  currentInterest: number;
  lateFee: number;
  totalBillAmount: number;
  dueDate: string; // YYYY-MM-DD
  status: InvoiceStatus;
  paymentsSnapshot: PaymentRecord[];
  latestPayment?: PaymentRecord;
  paymentTime?: string;
  paymentMethod?: string;
  installmentNumber?: number;
  totalTenor?: number;
  remainingBefore?: number;
  stampLabel?: 'Cicilan Lunas' | 'Hutang Lunas';
  nextDueDate?: string;
  nextBillAmount?: number;
  daysDiff?: number;
  countdownLabel?: string;
  monthlyInstallmentBase?: number;
  monthLabel?: string;
  monthlyBills?: MonthlyBillItem[];
  notes: string;
}

import type {
  SavingsEntry,
  SavingsReminderPrefs,
  SavingsTarget,
} from './savings';

export interface BackupPayload {
  app: 'LunasKu';
  version: string;
  exportedAt: string;
  debts: Debt[];
  invoices: InvoiceRecord[];
  budget?: number;
  theme?: ThemeMode;
  reminderPrefs?: ReminderPreferences;
  userDisplayName?: string;
  savings?: SavingsEntry[];
  savingsTarget?: SavingsTarget;
  savingsReminder?: SavingsReminderPrefs;
}

