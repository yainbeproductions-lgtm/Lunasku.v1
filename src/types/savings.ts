export type SavingsKind = 'deposit' | 'withdrawal';

export interface SavingsEntry {
  id: string;
  date: string; // YYYY-MM-DD
  kind: SavingsKind;
  amount: number;
  label: string; // optional free text, e.g. "Untuk cicilan BCA"
  notes: string; // optional free text, e.g. "sisa uang makan"
  createdAt: string; // ISO timestamp
}

export interface SavingsTarget {
  amount: number; // 0 means no target
  targetDate: string; // YYYY-MM-DD or ''
}

export interface SavingsReminderPrefs {
  enabled: boolean;
  time: string; // HH:mm
}
