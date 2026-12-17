import type {Debt, ReminderNotificationItem, ReminderPreferences} from '../types/debt';
import {calculateStandardMonthlyPayment, getBillingStatus} from './debtMath';
import {formatDateID, formatRupiah} from './formatters';

export const DEFAULT_REMINDER_PREFS: ReminderPreferences = {
  enabled: true,
  h7: true,
  h3: true,
  h1: true,
};

export function buildActiveReminders(
  debts: Debt[],
  todayIso: string,
  prefs: ReminderPreferences = DEFAULT_REMINDER_PREFS
): ReminderNotificationItem[] {
  if (!prefs.enabled) return [];

  const items: ReminderNotificationItem[] = [];

  for (const debt of debts) {
    if (debt.remainingBalance <= 0) continue;
    const billing = getBillingStatus(debt, todayIso);
    if (!billing.reminderBucket) continue;

    if (billing.reminderBucket === 'H-7' && !prefs.h7) continue;
    if (billing.reminderBucket === 'H-3' && !prefs.h3) continue;
    if (billing.reminderBucket === 'H-1' && !prefs.h1) continue;

    const amountDue = Math.min(
      debt.remainingBalance + (debt.interestType === 'tanpa_bunga' ? 0 : Math.round(debt.remainingBalance * 0.05)),
      Math.max(debt.minimumPayment, calculateStandardMonthlyPayment(debt))
    );

    let title = '';
    let body = '';

    if (billing.reminderBucket === 'TELAT') {
      title = `Tagihan Telat ${billing.daysOverdue} Hari: ${debt.lenderName}`;
      body = `Jatuh tempo ${formatDateID(billing.currentDueDate)}. Tagihan ${formatRupiah(amountDue)}${billing.lateFee > 0 ? ` + denda ${formatRupiah(billing.lateFee)}` : ''}.`;
    } else if (billing.reminderBucket === 'H-0') {
      title = `Hari Ini Jatuh Tempo: ${debt.lenderName}`;
      body = `Segera bayar cicilan sebesar ${formatRupiah(amountDue)} hari ini (${formatDateID(billing.currentDueDate)}) agar bebas denda.`;
    } else {
      title = `Pengingat ${billing.reminderBucket}: ${debt.lenderName}`;
      body = `Tagihan ${formatRupiah(amountDue)} jatuh tempo pada ${formatDateID(billing.currentDueDate)}.`;
    }

    items.push({
      id: `${debt.id}-${billing.reminderBucket}-${billing.currentDueDate}`,
      debtId: debt.id,
      lenderName: debt.lenderName,
      bucket: billing.reminderBucket,
      title,
      body,
      dueDate: billing.currentDueDate,
      amountDue,
      lateFee: billing.lateFee,
    });
  }

  const priorityOrder: Record<ReminderNotificationItem['bucket'], number> = {
    TELAT: 0,
    'H-0': 1,
    'H-1': 2,
    'H-3': 3,
    'H-7': 4,
  };

  return items.sort((a, b) => priorityOrder[a.bucket] - priorityOrder[b.bucket]);
}
