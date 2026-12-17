import type {
  BackupPayload,
  Debt,
  InvoiceRecord,
  ReminderPreferences,
  ThemeMode,
} from '../types/debt';
import type {
  SavingsEntry,
  SavingsReminderPrefs,
  SavingsTarget,
} from '../types/savings';
import {formatDateID, getTodayISO} from './formatters';
import {DEFAULT_REMINDER_PREFS} from './reminders';

const STORAGE_KEY = 'lunasku_debts_v1';
const BUDGET_KEY = 'lunasku_strategy_budget_v1';
const NOTIF_PREF_KEY = 'lunasku_notif_enabled_v1';
const REMINDER_PREFS_KEY = 'lunasku_reminder_prefs_v1';
const THEME_KEY = 'lunasku_theme_v1';
const INVOICES_KEY = 'lunasku_invoices_v1';
const USER_NAME_KEY = 'lunasku_user_name_v1';
const SAVINGS_KEY = 'lunasku_savings_v1';
const SAVINGS_TARGET_KEY = 'lunasku_savings_target_v1';
const SAVINGS_REMINDER_KEY = 'lunasku_savings_reminder_v1';

export const DEFAULT_SAVINGS_TARGET: SavingsTarget = {
  amount: 0,
  targetDate: '',
};

export const DEFAULT_SAVINGS_REMINDER: SavingsReminderPrefs = {
  enabled: true,
  time: '19:00',
};

export const APP_VERSION = '1.2.0';
export const DEFAULT_USER_DISPLAY_NAME = 'Pengguna LunasKu';

export function createSeedDebts(todayIso = getTodayISO()): Debt[] {
  const [yStr, mStr, dStr] = todayIso.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const ym = `${yStr}-${mStr}`;
  const prevYm =
    month === 1
      ? `${year - 1}-12`
      : `${year}-${String(month - 1).padStart(2, '0')}`;

  const overdueDay = day > 4 ? day - 4 : 1;
  const h1Day = day < 28 ? day + 1 : 28;
  const h3Day = day < 25 ? day + 3 : 27;
  const h7Day = day < 21 ? day + 7 : 26;

  return [
    {
      id: 'seed-bca-cc',
      lenderName: 'Kartu Kredit BCA',
      type: 'kartu_kredit',
      initialPrincipal: 12_000_000,
      remainingBalance: 8_400_000,
      interestRate: 1.75,
      ratePeriod: 'bulan',
      interestType: 'efektif',
      tenorMonths: 12,
      startDate: `${year}-07-10`,
      dueDay: overdueDay,
      minimumPayment: 840_000,
      lateFeeType: 'nominal',
      lateFeeValue: 75_000,
      notes: 'Tagihan bulanan kartu kredit utama. Usahakan bayar di atas minimum.',
      payments: [
        {
          id: 'pay-seed-1',
          date: `${prevYm}-${String(overdueDay).padStart(2, '0')}`,
          amount: 1_200_000,
          principalPaid: 1_030_000,
          interestPaid: 170_000,
          lateFeePaid: 0,
          notes: 'Pembayaran bulan lalu',
        },
      ],
      createdAt: `${year}-07-10T08:00:00Z`,
    },
    {
      id: 'seed-spaylater',
      lenderName: 'Shopee PayLater',
      type: 'paylater',
      initialPrincipal: 4_500_000,
      remainingBalance: 2_250_000,
      interestRate: 2.95,
      ratePeriod: 'bulan',
      interestType: 'flat',
      tenorMonths: 6,
      startDate: `${year}-09-15`,
      dueDay: h1Day,
      minimumPayment: 882_750,
      lateFeeType: 'persen',
      lateFeeValue: 5,
      notes: 'Cicilan 6 bulan kebutuhan rumah tangga.',
      payments: [
        {
          id: 'pay-seed-2',
          date: `${prevYm}-${String(h1Day).padStart(2, '0')}`,
          amount: 882_750,
          principalPaid: 750_000,
          interestPaid: 132_750,
          lateFeePaid: 0,
          notes: 'Cicilan ke-3 tepat waktu',
        },
      ],
      createdAt: `${year}-09-15T08:00:00Z`,
    },
    {
      id: 'seed-mandiri-kta',
      lenderName: 'KTA Bank Mandiri',
      type: 'bank',
      initialPrincipal: 25_000_000,
      remainingBalance: 16_500_000,
      interestRate: 1.2,
      ratePeriod: 'bulan',
      interestType: 'flat',
      tenorMonths: 24,
      startDate: `${year}-04-17`,
      dueDay: h3Day,
      minimumPayment: 1_342_000,
      lateFeeType: 'nominal',
      lateFeeValue: 50_000,
      notes: 'Pinjaman renovasi rumah, autodebet rekening tabungan.',
      payments: [
        {
          id: 'pay-seed-3',
          date: `${prevYm}-${String(h3Day).padStart(2, '0')}`,
          amount: 1_342_000,
          principalPaid: 1_042_000,
          interestPaid: 300_000,
          lateFeePaid: 0,
          notes: 'Angsuran rutin',
        },
      ],
      createdAt: `${year}-04-17T08:00:00Z`,
    },
    {
      id: 'seed-koperasi',
      lenderName: 'Koperasi Karyawan',
      type: 'koperasi',
      initialPrincipal: 6_000_000,
      remainingBalance: 3_000_000,
      interestRate: 12,
      ratePeriod: 'tahun',
      interestType: 'efektif',
      tenorMonths: 12,
      startDate: `${year}-06-05`,
      dueDay: 5,
      minimumPayment: 550_000,
      lateFeeType: 'nominal',
      lateFeeValue: 25_000,
      notes: 'Potong gaji tiap awal bulan.',
      payments: [
        {
          id: 'pay-seed-4',
          date: `${ym}-05`,
          amount: 550_000,
          principalPaid: 515_000,
          interestPaid: 35_000,
          lateFeePaid: 0,
          notes: 'Sudah dibayar bulan ini',
        },
      ],
      createdAt: `${year}-06-05T08:00:00Z`,
    },
    {
      id: 'seed-keluarga',
      lenderName: 'Pinjaman Kakak',
      type: 'keluarga',
      initialPrincipal: 3_000_000,
      remainingBalance: 1_500_000,
      interestRate: 0,
      ratePeriod: 'bulan',
      interestType: 'tanpa_bunga',
      tenorMonths: 6,
      startDate: `${year}-09-21`,
      dueDay: h7Day,
      minimumPayment: 500_000,
      lateFeeType: 'nominal',
      lateFeeValue: 0,
      notes: 'Tanpa bunga, komitmen transfer tiap tanggal gajian.',
      payments: [
        {
          id: 'pay-seed-5',
          date: `${prevYm}-${String(h7Day).padStart(2, '0')}`,
          amount: 500_000,
          principalPaid: 500_000,
          interestPaid: 0,
          lateFeePaid: 0,
          notes: 'Transfer cicilan ke-3',
        },
      ],
      createdAt: `${year}-09-21T08:00:00Z`,
    },
  ];
}

export function loadDebts(): Debt[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = createSeedDebts();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return createSeedDebts();
  }
}

export function saveDebts(debts: Debt[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(debts));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadStrategyBudget(defaultValue: number): number {
  try {
    const raw = localStorage.getItem(BUDGET_KEY);
    if (!raw) return defaultValue;
    const val = Number(raw);
    return Number.isFinite(val) && val > 0 ? val : defaultValue;
  } catch {
    return defaultValue;
  }
}

export function saveStrategyBudget(budget: number): void {
  try {
    localStorage.setItem(BUDGET_KEY, String(Math.round(budget)));
  } catch {
    // ignore
  }
}

export function loadReminderPrefs(): ReminderPreferences {
  try {
    const raw = localStorage.getItem(REMINDER_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
        h7: typeof parsed.h7 === 'boolean' ? parsed.h7 : true,
        h3: typeof parsed.h3 === 'boolean' ? parsed.h3 : true,
        h1: typeof parsed.h1 === 'boolean' ? parsed.h1 : true,
      };
    }
    const legacyEnabled = localStorage.getItem(NOTIF_PREF_KEY);
    return {
      ...DEFAULT_REMINDER_PREFS,
      enabled: legacyEnabled === null ? true : legacyEnabled === 'true',
    };
  } catch {
    return DEFAULT_REMINDER_PREFS;
  }
}

export function saveReminderPrefs(prefs: ReminderPreferences): void {
  try {
    localStorage.setItem(REMINDER_PREFS_KEY, JSON.stringify(prefs));
    localStorage.setItem(NOTIF_PREF_KEY, prefs.enabled ? 'true' : 'false');
  } catch {
    // ignore
  }
}

export function loadThemeMode(): ThemeMode {
  try {
    const raw = localStorage.getItem(THEME_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
    return 'light';
  } catch {
    return 'light';
  }
}

export function saveThemeMode(theme: ThemeMode): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore
  }
}

export function loadInvoices(): InvoiceRecord[] {
  try {
    const raw = localStorage.getItem(INVOICES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveInvoices(invoices: InvoiceRecord[]): void {
  try {
    localStorage.setItem(INVOICES_KEY, JSON.stringify(invoices));
  } catch {
    // ignore
  }
}

export function loadUserDisplayName(): string {
  try {
    const raw = localStorage.getItem(USER_NAME_KEY);
    return raw && raw.trim() ? raw.trim() : DEFAULT_USER_DISPLAY_NAME;
  } catch {
    return DEFAULT_USER_DISPLAY_NAME;
  }
}

export function saveUserDisplayName(name: string): void {
  try {
    const clean = name.trim();
    if (clean) {
      localStorage.setItem(USER_NAME_KEY, clean);
    } else {
      localStorage.removeItem(USER_NAME_KEY);
    }
  } catch {
    // ignore
  }
}

export function loadSavings(): SavingsEntry[] {
  try {
    const raw = localStorage.getItem(SAVINGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSavings(entries: SavingsEntry[]): void {
  try {
    localStorage.setItem(SAVINGS_KEY, JSON.stringify(entries));
  } catch {
    // ignore storage quota errors
  }
}

export function loadSavingsTarget(): SavingsTarget {
  try {
    const raw = localStorage.getItem(SAVINGS_TARGET_KEY);
    if (!raw) return DEFAULT_SAVINGS_TARGET;
    const parsed = JSON.parse(raw);
    return {
      amount:
        typeof parsed.amount === 'number' && parsed.amount > 0
          ? parsed.amount
          : 0,
      targetDate:
        typeof parsed.targetDate === 'string' ? parsed.targetDate : '',
    };
  } catch {
    return DEFAULT_SAVINGS_TARGET;
  }
}

export function saveSavingsTarget(target: SavingsTarget): void {
  try {
    localStorage.setItem(SAVINGS_TARGET_KEY, JSON.stringify(target));
  } catch {
    // ignore
  }
}

export function loadSavingsReminderPrefs(): SavingsReminderPrefs {
  try {
    const raw = localStorage.getItem(SAVINGS_REMINDER_KEY);
    if (!raw) return DEFAULT_SAVINGS_REMINDER;
    const parsed = JSON.parse(raw);
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      time:
        typeof parsed.time === 'string' && /^\d{2}:\d{2}$/.test(parsed.time)
          ? parsed.time
          : '19:00',
    };
  } catch {
    return DEFAULT_SAVINGS_REMINDER;
  }
}

export function saveSavingsReminderPrefs(prefs: SavingsReminderPrefs): void {
  try {
    localStorage.setItem(SAVINGS_REMINDER_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export function downloadBackupJson(payload: Omit<BackupPayload, 'app' | 'version' | 'exportedAt'>): string {
  const today = getTodayISO();
  const full: BackupPayload = {
    app: 'LunasKu',
    version: APP_VERSION,
    exportedAt: new Date().toISOString(),
    ...payload,
  };
  const blob = new Blob([JSON.stringify(full, null, 2)], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const filename = `LunasKu-Backup-${formatDateID(today).replace(/\//g, '-')}.json`;
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return filename;
}

export function parseBackupJson(rawText: string): {
  valid: boolean;
  error?: string;
  data?: BackupPayload;
} {
  try {
    const parsed = JSON.parse(rawText) as Partial<BackupPayload>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.debts)) {
      return {
        valid: false,
        error: 'Format file JSON tidak valid. Pastikan file berasal dari cadangan LunasKu.',
      };
    }

    for (const d of parsed.debts) {
      if (
        !d ||
        typeof d.id !== 'string' ||
        typeof d.lenderName !== 'string' ||
        typeof d.initialPrincipal !== 'number' ||
        typeof d.remainingBalance !== 'number'
      ) {
        return {
          valid: false,
          error: 'Struktur data hutang di dalam file cadangan rusak atau tidak lengkap.',
        };
      }
    }

    const validSavings: SavingsEntry[] | undefined = Array.isArray(parsed.savings)
      ? parsed.savings.filter(
          (s): s is SavingsEntry =>
            Boolean(s) &&
            typeof s.id === 'string' &&
            typeof s.date === 'string' &&
            (s.kind === 'deposit' || s.kind === 'withdrawal') &&
            typeof s.amount === 'number' &&
            s.amount > 0
        )
      : undefined;

    const validTarget: SavingsTarget | undefined =
      parsed.savingsTarget && typeof parsed.savingsTarget === 'object'
        ? {
            amount:
              typeof parsed.savingsTarget.amount === 'number' &&
              parsed.savingsTarget.amount >= 0
                ? parsed.savingsTarget.amount
                : 0,
            targetDate:
              typeof parsed.savingsTarget.targetDate === 'string'
                ? parsed.savingsTarget.targetDate
                : '',
          }
        : undefined;

    const validSavingsReminder: SavingsReminderPrefs | undefined =
      parsed.savingsReminder && typeof parsed.savingsReminder === 'object'
        ? {
            enabled:
              typeof parsed.savingsReminder.enabled === 'boolean'
                ? parsed.savingsReminder.enabled
                : true,
            time:
              typeof parsed.savingsReminder.time === 'string' &&
              /^\d{2}:\d{2}$/.test(parsed.savingsReminder.time)
                ? parsed.savingsReminder.time
                : '19:00',
          }
        : undefined;

    return {
      valid: true,
      data: {
        app: 'LunasKu',
        version: typeof parsed.version === 'string' ? parsed.version : APP_VERSION,
        exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
        debts: parsed.debts,
        invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
        budget: typeof parsed.budget === 'number' ? parsed.budget : undefined,
        theme:
          parsed.theme === 'light' || parsed.theme === 'dark' || parsed.theme === 'system'
            ? parsed.theme
            : undefined,
        reminderPrefs: parsed.reminderPrefs,
        userDisplayName:
          typeof parsed.userDisplayName === 'string' && parsed.userDisplayName.trim()
            ? parsed.userDisplayName.trim()
            : undefined,
        savings: validSavings,
        savingsTarget: validTarget,
        savingsReminder: validSavingsReminder,
      },
    };
  } catch {
    return {
      valid: false,
      error: 'Gagal membaca file JSON. Pastikan file tidak rusak.',
    };
  }
}
