/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, {useEffect, useMemo, useRef, useState} from 'react';
import {onAuthStateChanged, signOut, type User} from 'firebase/auth';
import {
  Bell,
  CalendarDays,
  Home,
  ListChecks,
  LogIn,
  PiggyBank,
  PlusCircle,
  Settings,
  TrendingDown,
  Undo2,
} from 'lucide-react';
import type {
  BackupPayload,
  Debt,
  InvoiceRecord,
  PaymentRecord,
  ReminderPreferences,
  ThemeMode,
} from './types/debt';
import type {
  SavingsEntry,
  SavingsKind,
  SavingsReminderPrefs,
  SavingsTarget,
} from './types/savings';
import {getTodayISO} from './utils/formatters';
import {
  computeSavingsStreak,
  computeSavingsSummary,
  computeSavingsTargetProgress,
} from './utils/savingsMath';
import {
  createSeedDebts,
  DEFAULT_USER_DISPLAY_NAME,
  downloadBackupJson,
  loadDebts,
  loadInvoices,
  loadReminderPrefs,
  loadSavings,
  loadSavingsReminderPrefs,
  loadSavingsTarget,
  loadStrategyBudget,
  loadThemeMode,
  loadUserDisplayName,
  saveDebts,
  saveInvoices,
  saveReminderPrefs,
  saveSavings,
  saveSavingsReminderPrefs,
  saveSavingsTarget,
  saveStrategyBudget,
  saveThemeMode,
  saveUserDisplayName,
} from './utils/storage';
import {buildActiveReminders} from './utils/reminders';
import {
  dispatchDueRemindersOncePerDay,
  dispatchSavingsDailyReminderIfDue,
} from './utils/notifications';
import {exportDebtsToExcel, exportSavingsToExcel} from './utils/excelExport';
import {
  createInvoiceFromDebt,
  createMonthlyReminderDoc,
  createReceiptFromPayment,
  createReminderDocFromDebt,
} from './utils/invoices';
import {auth} from './firebase/config';
import {mapFirebaseAuthError} from './firebase/authErrors';
import {
  clearAllSavingsFromFirestore,
  clearAllUserDataFromFirestore,
  deleteDebtsFromFirestore,
  deleteDocumentFromFirestore,
  deleteEntireAccountAndData,
  deleteSavingFromFirestore,
  migrateLocalDataToFirestore,
  recordPaymentToFirestore,
  restoreAllSavingsToFirestore,
  restoreAllUserDataToFirestore,
  restoreDebtsToFirestore,
  sanitizeFirestoreId,
  saveDebtToFirestore,
  saveDocumentToFirestore,
  saveSavingToFirestore,
  saveSettingsToFirestore,
  subscribeUserDebts,
  subscribeUserDocuments,
  subscribeUserPayments,
  subscribeUserSavings,
  subscribeUserSettings,
  upsertUserProfile,
} from './firebase/firestoreService';
import {DashboardView} from './components/DashboardView';
import {DebtListView} from './components/DebtListView';
import {DebtFormView} from './components/DebtFormView';
import {DebtDetailView} from './components/DebtDetailView';
import {CalendarRemindersView} from './components/CalendarRemindersView';
import {StrategyExportView} from './components/StrategyExportView';
import {SettingsView} from './components/SettingsView';
import {InvoiceHistoryView} from './components/InvoiceHistoryView';
import {InvoicePreviewModal} from './components/InvoicePreviewModal';
import {SavingsView} from './components/SavingsView';
import {SavingsPdfModal} from './components/SavingsPdfModal';
import {PaymentModal} from './components/PaymentModal';
import {CelebrationModal} from './components/CelebrationModal';
import {ConfirmDeleteModal} from './components/ConfirmDeleteModal';
import {AuthView, type AuthTabMode} from './components/AuthView';
import {MigrationModal} from './components/MigrationModal';
import {SyncStatusBadge, type SyncState} from './components/SyncStatusBadge';
import {PWAInstallButton} from './components/PWAInstallButton';
import {OfflineIndicator} from './components/OfflineIndicator';

type ViewScreen =
  | {type: 'dashboard'}
  | {type: 'list'}
  | {type: 'add'}
  | {type: 'edit'; debtId: string}
  | {type: 'detail'; debtId: string}
  | {type: 'calendar'}
  | {type: 'strategy'}
  | {type: 'settings'}
  | {type: 'savings'; initialKind?: SavingsKind}
  | {type: 'auth'; initialMode?: AuthTabMode}
  | {type: 'invoice-history'; filterDebtId?: string; returnTo?: 'settings' | 'detail'};

type ConfirmAction =
  | {kind: 'delete-debt'; debt: Debt}
  | {kind: 'delete-selected'; debts: Debt[]}
  | {kind: 'delete-invoice'; invoice: InvoiceRecord}
  | {kind: 'delete-saving'; entry: SavingsEntry}
  | {kind: 'clear-savings'}
  | {kind: 'reset-seed'}
  | {kind: 'clear-all'}
  | {kind: 'delete-account'};

interface ToastState {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  durationMs: number;
}

function getMigrationDismissKey(uid: string): string {
  return `lunasku_migrated_dismissed_${uid}`;
}

export default function App() {
  const todayIso = useMemo(() => getTodayISO(), []);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const [debts, setDebts] = useState<Debt[]>(() => loadDebts());
  const [invoices, setInvoices] = useState<InvoiceRecord[]>(() => loadInvoices());
  const [savings, setSavings] = useState<SavingsEntry[]>(() => loadSavings());
  const [savingsTarget, setSavingsTarget] = useState<SavingsTarget>(() =>
    loadSavingsTarget()
  );
  const [savingsReminder, setSavingsReminder] = useState<SavingsReminderPrefs>(
    () => loadSavingsReminderPrefs()
  );
  const [view, setView] = useState<ViewScreen>({type: 'dashboard'});
  const [budget, setBudget] = useState<number>(() =>
    loadStrategyBudget(5_000_000)
  );
  const [reminderPrefs, setReminderPrefs] = useState<ReminderPreferences>(() =>
    loadReminderPrefs()
  );
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => loadThemeMode());
  const [userDisplayName, setUserDisplayName] = useState<string>(() =>
    loadUserDisplayName()
  );

  // Cloud Firestore snapshot state when signed in
  const [cloudDebtsBase, setCloudDebtsBase] = useState<Omit<Debt, 'payments'>[]>(
    []
  );
  const [cloudPaymentsByDebt, setCloudPaymentsByDebt] = useState<
    Map<string, PaymentRecord[]>
  >(() => new Map());
  const [cloudMigratedLocalAt, setCloudMigratedLocalAt] = useState<
    string | undefined
  >(undefined);
  const [cloudLoaded, setCloudLoaded] = useState<{
    debts: boolean;
    payments: boolean;
    docs: boolean;
    savings: boolean;
    settings: boolean;
  }>({
    debts: false,
    payments: false,
    docs: false,
    savings: false,
    settings: false,
  });
  const [hasPendingCloudWrites, setHasPendingCloudWrites] = useState(false);
  const [activeWriteOps, setActiveWriteOps] = useState(0);

  // Migration prompt state
  const [showMigrationModal, setShowMigrationModal] = useState(false);
  const [migratingLocal, setMigratingLocal] = useState(false);
  const [localMigrationSnapshot, setLocalMigrationSnapshot] = useState<{
    debts: Debt[];
    invoices: InvoiceRecord[];
    savings: SavingsEntry[];
  }>({debts: [], invoices: [], savings: []});

  const [payingDebt, setPayingDebt] = useState<Debt | null>(null);
  const [celebrationState, setCelebrationState] = useState<{
    debt: Debt;
    receipt: InvoiceRecord | null;
  } | null>(null);
  const [previewInvoice, setPreviewInvoice] = useState<InvoiceRecord | null>(
    null
  );
  const [savingsPdfMonth, setSavingsPdfMonth] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(
    null
  );
  const [toast, setToast] = useState<ToastState | null>(null);

  const userDisplayNameRef = useRef(userDisplayName);
  userDisplayNameRef.current = userDisplayName;

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      if (user) {
        setCloudLoaded({
          debts: false,
          payments: false,
          docs: false,
          savings: false,
          settings: false,
        });
        setCloudMigratedLocalAt(undefined);
        const preferredName =
          user.displayName?.trim() || user.email?.split('@')[0] || '';
        if (
          preferredName &&
          userDisplayNameRef.current === DEFAULT_USER_DISPLAY_NAME
        ) {
          setUserDisplayName(preferredName);
        }
        void upsertUserProfile(user).catch(() => {
          // Profile upsert errors are non-fatal for initial view
        });
      } else {
        setCloudDebtsBase([]);
        setCloudPaymentsByDebt(new Map());
        setCloudMigratedLocalAt(undefined);
        setHasPendingCloudWrites(false);
        setShowMigrationModal(false);
        setDebts(loadDebts());
        setInvoices(loadInvoices());
        setSavings(loadSavings());
        setSavingsTarget(loadSavingsTarget());
        setSavingsReminder(loadSavingsReminderPrefs());
        setBudget(loadStrategyBudget(5_000_000));
        setReminderPrefs(loadReminderPrefs());
        setThemeMode(loadThemeMode());
        setUserDisplayName(loadUserDisplayName());
      }
    });
    return () => unsub();
  }, []);

  // Subscribe to Cloud Firestore collections when signed in
  useEffect(() => {
    if (!currentUser) return;
    const uid = currentUser.uid;
    let pendingDebts = false;
    let pendingPayments = false;
    let pendingDocs = false;
    let pendingSavings = false;
    let pendingSettings = false;

    const refreshPending = () => {
      setHasPendingCloudWrites(
        pendingDebts ||
          pendingPayments ||
          pendingDocs ||
          pendingSavings ||
          pendingSettings
      );
    };

    const handleSubError = (err: Error) => {
      const msg = err.message.toLowerCase();
      if (msg.includes('permission') || msg.includes('insufficient')) {
        showToast(
          'Akses sinkronisasi cloud tertolak. Periksa login akun Anda.',
          {durationMs: 5000}
        );
      }
    };

    const unsubDebts = subscribeUserDebts(
      uid,
      (items, pending) => {
        pendingDebts = pending;
        refreshPending();
        setCloudDebtsBase(items);
        setCloudLoaded((prev) => ({...prev, debts: true}));
      },
      handleSubError
    );

    const unsubPayments = subscribeUserPayments(
      uid,
      (byDebt, pending) => {
        pendingPayments = pending;
        refreshPending();
        setCloudPaymentsByDebt(byDebt);
        setCloudLoaded((prev) => ({...prev, payments: true}));
      },
      handleSubError
    );

    const unsubDocs = subscribeUserDocuments(
      uid,
      (docs, pending) => {
        pendingDocs = pending;
        refreshPending();
        const sortedDocs = [...docs].sort((a, b) => {
          const dateCmp = b.issuedDate.localeCompare(a.issuedDate);
          if (dateCmp !== 0) return dateCmp;
          return b.invoiceNumber.localeCompare(a.invoiceNumber);
        });
        setInvoices(sortedDocs);
        setCloudLoaded((prev) => ({...prev, docs: true}));
      },
      handleSubError
    );

    const unsubSavings = subscribeUserSavings(
      uid,
      (items, pending) => {
        pendingSavings = pending;
        refreshPending();
        const sorted = [...items].sort((a, b) => {
          const cmp = b.date.localeCompare(a.date);
          if (cmp !== 0) return cmp;
          return b.createdAt.localeCompare(a.createdAt);
        });
        setSavings(sorted);
        setCloudLoaded((prev) => ({...prev, savings: true}));
      },
      handleSubError
    );

    const unsubSettings = subscribeUserSettings(
      uid,
      (settings, pending) => {
        pendingSettings = pending;
        refreshPending();
        if (settings) {
          setBudget(settings.budget);
          setThemeMode(settings.theme);
          setReminderPrefs(settings.reminderPrefs);
          if (settings.userDisplayName) {
            setUserDisplayName(settings.userDisplayName);
          }
          if (settings.savingsTarget) {
            setSavingsTarget(settings.savingsTarget);
          }
          if (settings.savingsReminder) {
            setSavingsReminder(settings.savingsReminder);
          }
          setCloudMigratedLocalAt(settings.migratedLocalAt);
        } else {
          setCloudMigratedLocalAt(undefined);
        }
        setCloudLoaded((prev) => ({...prev, settings: true}));
      },
      handleSubError
    );

    return () => {
      unsubDebts();
      unsubPayments();
      unsubDocs();
      unsubSavings();
      unsubSettings();
    };
  }, [currentUser]);

  // Combine cloud debts & payments into debts state when signed in
  useEffect(() => {
    if (!currentUser) return;
    const merged: Debt[] = [...cloudDebtsBase]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((base) => {
        const payments = [
          ...(cloudPaymentsByDebt.get(base.id) || []),
        ].sort((a, b) => {
          const dCmp = a.date.localeCompare(b.date);
          if (dCmp !== 0) return dCmp;
          return (a.time || '').localeCompare(b.time || '');
        });
        return {
          ...base,
          payments,
        };
      });
    setDebts(merged);
  }, [currentUser, cloudDebtsBase, cloudPaymentsByDebt]);

  // Offer first-login localStorage -> Firestore migration once initial cloud state loads
  useEffect(() => {
    if (!currentUser) return;
    if (
      !cloudLoaded.debts ||
      !cloudLoaded.payments ||
      !cloudLoaded.docs ||
      !cloudLoaded.savings ||
      !cloudLoaded.settings
    ) {
      return;
    }
    if (cloudMigratedLocalAt) return;

    const dismissKey = getMigrationDismissKey(currentUser.uid);
    if (localStorage.getItem(dismissKey) === 'true') return;

    const localDebts = loadDebts();
    const localDocs = loadInvoices();
    const localSavings = loadSavings();
    if (
      localDebts.length === 0 &&
      localDocs.length === 0 &&
      localSavings.length === 0
    ) {
      return;
    }

    const cloudIds = new Set(cloudDebtsBase.map((d) => d.id));
    const cloudSavingIds = new Set(savings.map((s) => s.id));
    const hasUnmigratedDebts = localDebts.some(
      (d) => !cloudIds.has(sanitizeFirestoreId(d.id))
    );
    const hasUnmigratedDocs = localDocs.length > 0;
    const hasUnmigratedSavings = localSavings.some(
      (s) => !cloudSavingIds.has(sanitizeFirestoreId(s.id))
    );

    if (hasUnmigratedDebts || hasUnmigratedDocs || hasUnmigratedSavings) {
      setLocalMigrationSnapshot({
        debts: localDebts,
        invoices: localDocs,
        savings: localSavings,
      });
      setShowMigrationModal(true);
    }
  }, [
    currentUser,
    cloudLoaded,
    cloudMigratedLocalAt,
    cloudDebtsBase,
    savings,
  ]);

  // Persist debts/invoices/savings to localStorage only in local (signed-out) mode
  useEffect(() => {
    if (!currentUser) {
      saveDebts(debts);
    }
  }, [currentUser, debts]);

  useEffect(() => {
    if (!currentUser) {
      saveInvoices(invoices);
    }
  }, [currentUser, invoices]);

  useEffect(() => {
    if (!currentUser) {
      saveSavings(savings);
    }
  }, [currentUser, savings]);

  useEffect(() => {
    saveSavingsTarget(savingsTarget);
  }, [savingsTarget]);

  useEffect(() => {
    saveSavingsReminderPrefs(savingsReminder);
  }, [savingsReminder]);

  useEffect(() => {
    saveStrategyBudget(budget);
  }, [budget]);

  useEffect(() => {
    saveReminderPrefs(reminderPrefs);
  }, [reminderPrefs]);

  useEffect(() => {
    saveUserDisplayName(userDisplayName);
  }, [userDisplayName]);

  useEffect(() => {
    saveThemeMode(themeMode);

    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const useDark =
        themeMode === 'dark' || (themeMode === 'system' && media.matches);
      root.classList.toggle('dark', useDark);
    };

    applyTheme();
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [themeMode]);

  const activeReminders = useMemo(
    () => buildActiveReminders(debts, todayIso, reminderPrefs),
    [debts, todayIso, reminderPrefs]
  );

  const savingsSummary = useMemo(
    () => computeSavingsSummary(savings, todayIso),
    [savings, todayIso]
  );
  const savingsStreak = useMemo(
    () => computeSavingsStreak(savings, todayIso),
    [savings, todayIso]
  );
  const savingsTargetProgress = useMemo(
    () => computeSavingsTargetProgress(savingsSummary.balance, savingsTarget, todayIso),
    [savingsSummary.balance, savingsTarget, todayIso]
  );

  useEffect(() => {
    if (reminderPrefs.enabled && activeReminders.length > 0) {
      void dispatchDueRemindersOncePerDay(activeReminders, todayIso);
    }
  }, [reminderPrefs.enabled, activeReminders, todayIso]);

  useEffect(() => {
    if (!savingsReminder.enabled || savingsSummary.hasDepositToday) return;
    const checkReminder = () => {
      void dispatchSavingsDailyReminderIfDue(
        savingsReminder,
        savingsSummary.hasDepositToday,
        todayIso
      );
    };
    checkReminder();
    const timer = setInterval(checkReminder, 60_000);
    return () => clearInterval(timer);
  }, [savingsReminder, savingsSummary.hasDepositToday, todayIso]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.durationMs);
    return () => clearTimeout(t);
  }, [toast]);

  const syncState: SyncState = !currentUser
    ? 'local'
    : !isOnline
      ? 'offline'
      : activeWriteOps > 0 || hasPendingCloudWrites
        ? 'syncing'
        : 'synced';

  const runCloudWrite = (task: Promise<unknown>, errorMessage: string) => {
    setActiveWriteOps((n) => n + 1);
    void task
      .catch(() => {
        showToast(errorMessage, {durationMs: 5000});
      })
      .finally(() => {
        setActiveWriteOps((n) => Math.max(0, n - 1));
      });
  };

  const syncPreferencesToCloud = (overrides?: {
    budget?: number;
    theme?: ThemeMode;
    reminderPrefs?: ReminderPreferences;
    userDisplayName?: string;
    migratedLocalAt?: string;
    savingsTarget?: SavingsTarget;
    savingsReminder?: SavingsReminderPrefs;
  }) => {
    if (!currentUser) return;
    runCloudWrite(
      saveSettingsToFirestore(currentUser.uid, {
        budget: overrides?.budget ?? budget,
        theme: overrides?.theme ?? themeMode,
        reminderPrefs: overrides?.reminderPrefs ?? reminderPrefs,
        userDisplayName: overrides?.userDisplayName ?? userDisplayName,
        migratedLocalAt: overrides?.migratedLocalAt ?? cloudMigratedLocalAt,
        savingsTarget: overrides?.savingsTarget ?? savingsTarget,
        savingsReminder: overrides?.savingsReminder ?? savingsReminder,
      }),
      'Gagal menyinkronkan pengaturan ke cloud.'
    );
  };

  const showToast = (
    message: string,
    options?: {
      durationMs?: number;
      actionLabel?: string;
      onAction?: () => void;
    }
  ) => {
    setToast({
      id: Date.now(),
      message,
      durationMs: options?.durationMs ?? 4000,
      actionLabel: options?.actionLabel,
      onAction: options?.onAction,
    });
  };

  const handleBudgetChange = (nextBudget: number) => {
    setBudget(nextBudget);
    syncPreferencesToCloud({budget: nextBudget});
  };

  const handleThemeChange = (nextTheme: ThemeMode) => {
    setThemeMode(nextTheme);
    syncPreferencesToCloud({theme: nextTheme});
  };

  const handleReminderPrefsChange = (nextPrefs: ReminderPreferences) => {
    setReminderPrefs(nextPrefs);
    syncPreferencesToCloud({reminderPrefs: nextPrefs});
  };

  const handleUserDisplayNameChange = (nextName: string) => {
    setUserDisplayName(nextName);
    syncPreferencesToCloud({userDisplayName: nextName});
  };

  const handleSaveSavingsTarget = (nextTarget: SavingsTarget) => {
    setSavingsTarget(nextTarget);
    syncPreferencesToCloud({savingsTarget: nextTarget});
    showToast(
      nextTarget.amount > 0
        ? 'Target tabungan berhasil disimpan.'
        : 'Target tabungan dihapus.'
    );
  };

  const handleSavingsReminderChange = (nextPrefs: SavingsReminderPrefs) => {
    setSavingsReminder(nextPrefs);
    syncPreferencesToCloud({savingsReminder: nextPrefs});
  };

  const handleSaveSaving = (entry: SavingsEntry, isEdit: boolean) => {
    if (currentUser) {
      runCloudWrite(
        saveSavingToFirestore(currentUser.uid, entry, isEdit),
        'Gagal menyimpan catatan tabungan ke Cloud Firestore.'
      );
    } else {
      setSavings((prev) => {
        if (isEdit) {
          return prev.map((item) => (item.id === entry.id ? entry : item));
        }
        return [entry, ...prev];
      });
    }
    showToast(
      isEdit
        ? 'Catatan tabungan berhasil diperbarui.'
        : entry.kind === 'deposit'
          ? 'Setoran tabungan berhasil dicatat.'
          : 'Penarikan tabungan berhasil dicatat.'
    );
  };

  const handleSaveDebt = (savedDebt: Debt) => {
    const exists = debts.some((d) => d.id === savedDebt.id);
    if (currentUser) {
      runCloudWrite(
        saveDebtToFirestore(currentUser.uid, savedDebt, exists),
        'Gagal menyimpan perubahan hutang ke Cloud Firestore.'
      );
      setView({type: 'detail', debtId: sanitizeFirestoreId(savedDebt.id)});
    } else {
      setDebts((prev) => {
        if (exists) {
          return prev.map((d) => (d.id === savedDebt.id ? savedDebt : d));
        }
        return [savedDebt, ...prev];
      });
      setView({type: 'detail', debtId: savedDebt.id});
    }
    showToast(`Data hutang "${savedDebt.lenderName}" berhasil disimpan.`);
  };

  const handleSavePayment = (
    debtId: string,
    payment: PaymentRecord,
    newRemaining: number
  ) => {
    const targetDebt = debts.find((d) => d.id === debtId);
    if (!targetDebt) return;

    const wasOpen = targetDebt.remainingBalance > 0;
    const updatedDebt: Debt = {
      ...targetDebt,
      remainingBalance: newRemaining,
      payments: [...targetDebt.payments, payment],
    };

    const receipt = createReceiptFromPayment(
      updatedDebt,
      payment,
      invoices,
      todayIso,
      userDisplayName
    );

    if (currentUser) {
      runCloudWrite(
        recordPaymentToFirestore(currentUser.uid, updatedDebt, payment, receipt),
        'Gagal menyimpan pembayaran ke Cloud Firestore.'
      );
    } else {
      setDebts((prev) =>
        prev.map((d) => (d.id === debtId ? updatedDebt : d))
      );
      setInvoices((prev) => [receipt, ...prev]);
    }
    setPayingDebt(null);

    if (wasOpen && newRemaining === 0) {
      setCelebrationState({debt: updatedDebt, receipt});
    } else {
      showToast('Pembayaran dicatat & bukti pembayaran dibuat.', {
        durationMs: 5000,
        actionLabel: 'Unduh Bukti PDF',
        onAction: () => setPreviewInvoice(receipt),
      });
    }
  };

  const handleCreateInvoice = (debt: Debt) => {
    const inv = createInvoiceFromDebt(debt, invoices, todayIso, userDisplayName);
    if (currentUser) {
      runCloudWrite(
        saveDocumentToFirestore(currentUser.uid, inv),
        'Gagal menyimpan invoice ke Cloud Firestore.'
      );
    } else {
      setInvoices((prev) => [inv, ...prev]);
    }
    setPreviewInvoice(inv);
    showToast(`Invoice ${inv.invoiceNumber} berhasil dibuat.`);
  };

  const handleCreateReminderDoc = (debt: Debt) => {
    const docRecord = createReminderDocFromDebt(
      debt,
      invoices,
      todayIso,
      userDisplayName
    );
    if (currentUser) {
      runCloudWrite(
        saveDocumentToFirestore(currentUser.uid, docRecord),
        'Gagal menyimpan pengingat ke Cloud Firestore.'
      );
    } else {
      setInvoices((prev) => [docRecord, ...prev]);
    }
    setPreviewInvoice(docRecord);
    showToast(`Pengingat ${docRecord.invoiceNumber} siap diunduh.`);
  };

  const handleCreateMonthlyReminderDoc = (
    viewYear: number,
    viewMonth: number
  ) => {
    const docRecord = createMonthlyReminderDoc(
      debts,
      viewYear,
      viewMonth,
      invoices,
      todayIso,
      userDisplayName
    );
    if (currentUser) {
      runCloudWrite(
        saveDocumentToFirestore(currentUser.uid, docRecord),
        'Gagal menyimpan pengingat bulanan ke Cloud Firestore.'
      );
    } else {
      setInvoices((prev) => [docRecord, ...prev]);
    }
    setPreviewInvoice(docRecord);
    showToast(`Pengingat Bulanan ${docRecord.invoiceNumber} siap diunduh.`);
  };

  const handleViewPaymentReceipt = (debt: Debt, payment: PaymentRecord) => {
    const existing = invoices.find(
      (inv) =>
        inv.kind === 'kuitansi' &&
        sanitizeFirestoreId(inv.debtId) === sanitizeFirestoreId(debt.id) &&
        inv.latestPayment?.id === payment.id
    );
    if (existing) {
      setPreviewInvoice(existing);
      return;
    }

    const receipt = createReceiptFromPayment(
      debt,
      payment,
      invoices,
      todayIso,
      userDisplayName
    );
    if (currentUser) {
      runCloudWrite(
        saveDocumentToFirestore(currentUser.uid, receipt),
        'Gagal menyimpan bukti pembayaran ke Cloud Firestore.'
      );
    } else {
      setInvoices((prev) => [receipt, ...prev]);
    }
    setPreviewInvoice(receipt);
  };

  const handleConfirmAction = () => {
    if (!confirmAction) return;

    if (confirmAction.kind === 'delete-debt') {
      const target = confirmAction.debt;
      const prevDebts = debts;
      if (currentUser) {
        runCloudWrite(
          deleteDebtsFromFirestore(currentUser.uid, [target]),
          'Gagal menghapus hutang dari Cloud Firestore.'
        );
      } else {
        setDebts((prev) => prev.filter((d) => d.id !== target.id));
      }
      if (view.type === 'detail' && view.debtId === target.id) {
        setView({type: 'list'});
      }
      showToast('Data dihapus', {
        durationMs: 5000,
        actionLabel: 'Urungkan',
        onAction: () => {
          if (currentUser) {
            runCloudWrite(
              restoreDebtsToFirestore(currentUser.uid, [target]),
              'Gagal mengembalikan data ke Cloud Firestore.'
            );
          } else {
            setDebts(prevDebts);
          }
          setToast(null);
        },
      });
    } else if (confirmAction.kind === 'delete-selected') {
      const targetList = confirmAction.debts;
      const idsToDelete = new Set(targetList.map((d) => d.id));
      const prevDebts = debts;
      if (currentUser) {
        runCloudWrite(
          deleteDebtsFromFirestore(currentUser.uid, targetList),
          'Gagal menghapus hutang terpilih dari Cloud Firestore.'
        );
      } else {
        setDebts((prev) => prev.filter((d) => !idsToDelete.has(d.id)));
      }
      if (view.type === 'detail' && idsToDelete.has(view.debtId)) {
        setView({type: 'list'});
      }
      showToast('Data dihapus', {
        durationMs: 5000,
        actionLabel: 'Urungkan',
        onAction: () => {
          if (currentUser) {
            runCloudWrite(
              restoreDebtsToFirestore(currentUser.uid, targetList),
              'Gagal mengembalikan data ke Cloud Firestore.'
            );
          } else {
            setDebts(prevDebts);
          }
          setToast(null);
        },
      });
    } else if (confirmAction.kind === 'delete-invoice') {
      const targetInv = confirmAction.invoice;
      const prevInvoices = invoices;
      if (currentUser) {
        runCloudWrite(
          deleteDocumentFromFirestore(currentUser.uid, targetInv.id),
          'Gagal menghapus dokumen dari Cloud Firestore.'
        );
      } else {
        setInvoices((prev) => prev.filter((inv) => inv.id !== targetInv.id));
      }
      showToast('Data dihapus', {
        durationMs: 5000,
        actionLabel: 'Urungkan',
        onAction: () => {
          if (currentUser) {
            runCloudWrite(
              saveDocumentToFirestore(currentUser.uid, targetInv),
              'Gagal mengembalikan dokumen ke Cloud Firestore.'
            );
          } else {
            setInvoices(prevInvoices);
          }
          setToast(null);
        },
      });
    } else if (confirmAction.kind === 'delete-saving') {
      const targetEntry = confirmAction.entry;
      const prevSavings = savings;
      if (currentUser) {
        runCloudWrite(
          deleteSavingFromFirestore(currentUser.uid, targetEntry.id),
          'Gagal menghapus catatan tabungan dari Cloud Firestore.'
        );
      } else {
        setSavings((prev) => prev.filter((item) => item.id !== targetEntry.id));
      }
      showToast('Data dihapus', {
        durationMs: 5000,
        actionLabel: 'Urungkan',
        onAction: () => {
          if (currentUser) {
            runCloudWrite(
              saveSavingToFirestore(currentUser.uid, targetEntry, false),
              'Gagal mengembalikan catatan tabungan ke Cloud Firestore.'
            );
          } else {
            setSavings(prevSavings);
          }
          setToast(null);
        },
      });
    } else if (confirmAction.kind === 'clear-savings') {
      const prevSavings = savings;
      if (currentUser) {
        runCloudWrite(
          clearAllSavingsFromFirestore(currentUser.uid, prevSavings),
          'Gagal menghapus semua catatan tabungan dari Cloud Firestore.'
        );
      } else {
        setSavings([]);
      }
      showToast('Data dihapus', {
        durationMs: 5000,
        actionLabel: 'Urungkan',
        onAction: () => {
          if (currentUser) {
            runCloudWrite(
              restoreAllSavingsToFirestore(currentUser.uid, prevSavings),
              'Gagal memulihkan catatan tabungan ke Cloud Firestore.'
            );
          } else {
            setSavings(prevSavings);
          }
          setToast(null);
        },
      });
    } else if (confirmAction.kind === 'reset-seed') {
      const fresh = createSeedDebts(todayIso);
      if (currentUser) {
        runCloudWrite(
          (async () => {
            await deleteDebtsFromFirestore(currentUser.uid, debts);
            await restoreDebtsToFirestore(currentUser.uid, fresh);
          })(),
          'Gagal memuat ulang data contoh di Cloud Firestore.'
        );
      } else {
        setDebts(fresh);
      }
      setView({type: 'dashboard'});
      showToast('Data contoh berhasil dimuat ulang.');
    } else if (confirmAction.kind === 'clear-all') {
      const prevDebts = debts;
      const prevInvoices = invoices;
      if (currentUser) {
        runCloudWrite(
          clearAllUserDataFromFirestore(
            currentUser.uid,
            prevDebts,
            prevInvoices
          ),
          'Gagal menghapus semua data dari Cloud Firestore.'
        );
      } else {
        setDebts([]);
        setInvoices([]);
      }
      setView({type: 'dashboard'});
      showToast('Data dihapus', {
        durationMs: 5000,
        actionLabel: 'Urungkan',
        onAction: () => {
          if (currentUser) {
            runCloudWrite(
              restoreAllUserDataToFirestore(
                currentUser.uid,
                prevDebts,
                prevInvoices
              ),
              'Gagal memulihkan data ke Cloud Firestore.'
            );
          } else {
            setDebts(prevDebts);
            setInvoices(prevInvoices);
          }
          setToast(null);
        },
      });
    } else if (confirmAction.kind === 'delete-account') {
      if (currentUser) {
        const targetUser = currentUser;
        const snapshotDebts = debts;
        const snapshotDocs = invoices;
        const snapshotSavings = savings;
        setActiveWriteOps((n) => n + 1);
        void deleteEntireAccountAndData(
          targetUser,
          snapshotDebts,
          snapshotDocs,
          snapshotSavings
        )
          .then(() => {
            localStorage.removeItem(getMigrationDismissKey(targetUser.uid));
            saveDebts([]);
            saveInvoices([]);
            saveSavings([]);
            setView({type: 'dashboard'});
            showToast('Akun dan seluruh data berhasil dihapus.');
          })
          .catch((err) => {
            showToast(mapFirebaseAuthError(err), {durationMs: 6000});
          })
          .finally(() => {
            setActiveWriteOps((n) => Math.max(0, n - 1));
          });
      }
    }

    setConfirmAction(null);
  };

  const handleSignOut = () => {
    void signOut(auth)
      .then(() => {
        setView({type: 'dashboard'});
        showToast('Berhasil keluar dari akun.');
      })
      .catch((err) => {
        showToast(mapFirebaseAuthError(err), {durationMs: 5000});
      });
  };

  const handleImportLocalToCloud = async () => {
    if (!currentUser) return;
    setMigratingLocal(true);
    try {
      const existingDebtIds = new Set(cloudDebtsBase.map((d) => d.id));
      const existingDocIds = new Set(invoices.map((d) => d.id));
      const existingSavingIds = new Set(savings.map((s) => s.id));
      const result = await migrateLocalDataToFirestore(
        currentUser.uid,
        localMigrationSnapshot.debts,
        localMigrationSnapshot.invoices,
        existingDebtIds,
        existingDocIds,
        {
          budget,
          theme: themeMode,
          reminderPrefs,
          userDisplayName,
          savingsTarget,
          savingsReminder,
        },
        localMigrationSnapshot.savings,
        existingSavingIds
      );
      localStorage.setItem(getMigrationDismissKey(currentUser.uid), 'true');
      setShowMigrationModal(false);
      showToast(
        `Berhasil mengimpor ${result.importedDebts} hutang, ${result.importedDocuments} dokumen, dan ${result.importedSavings} catatan tabungan ke akun Anda.`
      );
    } catch {
      showToast('Gagal mengimpor data lokal ke akun. Silakan coba lagi.', {
        durationMs: 5000,
      });
    } finally {
      setMigratingLocal(false);
    }
  };

  const handleSkipMigration = () => {
    if (currentUser) {
      localStorage.setItem(getMigrationDismissKey(currentUser.uid), 'true');
      const nowIso = new Date().toISOString();
      setCloudMigratedLocalAt(nowIso);
      syncPreferencesToCloud({migratedLocalAt: nowIso});
    }
    setShowMigrationModal(false);
  };

  const handleExportExcel = () => {
    const filename = exportDebtsToExcel(debts, savings);
    showToast(`Berhasil mengunduh ${filename}`);
  };

  const handleExportSavingsExcel = () => {
    const filename = exportSavingsToExcel(savings, savingsTarget, todayIso);
    showToast(`Berhasil mengunduh ${filename}`);
  };

  const handleDownloadBackupJson = () => {
    const filename = downloadBackupJson({
      debts,
      invoices,
      budget,
      theme: themeMode,
      reminderPrefs,
      userDisplayName,
      savings,
      savingsTarget,
      savingsReminder,
    });
    showToast(`Cadangan JSON ${filename} berhasil diunduh.`);
  };

  const handleRestoreBackup = (payload: BackupPayload) => {
    const nextInvoices = Array.isArray(payload.invoices) ? payload.invoices : [];
    const nextBudget =
      typeof payload.budget === 'number' && payload.budget > 0
        ? payload.budget
        : budget;
    const nextTheme = payload.theme ?? themeMode;
    const nextReminderPrefs = payload.reminderPrefs ?? reminderPrefs;
    const nextDisplayName = payload.userDisplayName ?? userDisplayName;
    const hasSavingsInBackup = Array.isArray(payload.savings);
    const nextSavings = hasSavingsInBackup ? payload.savings! : savings;
    const nextSavingsTarget = payload.savingsTarget ?? savingsTarget;
    const nextSavingsReminder = payload.savingsReminder ?? savingsReminder;

    setBudget(nextBudget);
    setThemeMode(nextTheme);
    setReminderPrefs(nextReminderPrefs);
    setUserDisplayName(nextDisplayName);
    setSavingsTarget(nextSavingsTarget);
    setSavingsReminder(nextSavingsReminder);

    if (currentUser) {
      runCloudWrite(
        (async () => {
          await clearAllUserDataFromFirestore(
            currentUser.uid,
            debts,
            invoices
          );
          await restoreAllUserDataToFirestore(
            currentUser.uid,
            payload.debts,
            nextInvoices
          );
          if (hasSavingsInBackup) {
            await clearAllSavingsFromFirestore(currentUser.uid, savings);
            await restoreAllSavingsToFirestore(currentUser.uid, nextSavings);
          }
          await saveSettingsToFirestore(currentUser.uid, {
            budget: nextBudget,
            theme: nextTheme,
            reminderPrefs: nextReminderPrefs,
            userDisplayName: nextDisplayName,
            migratedLocalAt: cloudMigratedLocalAt,
            savingsTarget: nextSavingsTarget,
            savingsReminder: nextSavingsReminder,
          });
        })(),
        'Gagal memulihkan cadangan JSON ke Cloud Firestore.'
      );
    } else {
      setDebts(payload.debts);
      setInvoices(nextInvoices);
      if (hasSavingsInBackup) {
        setSavings(nextSavings);
      }
    }
    showToast(
      `Cadangan JSON dipulihkan (${payload.debts.length} hutang${
        hasSavingsInBackup ? `, ${nextSavings.length} catatan tabungan` : ''
      }).`
    );
  };

  const currentDebt =
    view.type === 'detail' || view.type === 'edit'
      ? debts.find((d) => d.id === view.debtId)
      : undefined;

  const activeNavKey =
    view.type === 'dashboard'
      ? 'dashboard'
      : view.type === 'list' || view.type === 'detail' || view.type === 'edit'
        ? 'list'
        : view.type === 'add'
          ? 'add'
          : view.type === 'calendar'
            ? 'calendar'
            : view.type === 'strategy'
              ? 'strategy'
              : view.type === 'savings'
                ? 'savings'
                : 'settings';

  const accountInitial = (
    currentUser?.displayName ||
    currentUser?.email ||
    userDisplayName ||
    'U'
  )
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100 md:flex">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-xl focus:bg-sky-700 focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Lewati ke konten utama
      </a>

      {/* Tablet & Desktop Left Sidebar (>= 768px) */}
      <aside
        aria-label="Navigasi samping"
        className="hidden border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 md:sticky md:top-0 md:z-20 md:flex md:h-screen md:w-52 md:shrink-0 md:flex-col lg:w-64"
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-100 px-5 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setView({type: 'dashboard'})}
            className="rounded-lg text-left"
          >
            <span className="font-display text-xl font-extrabold tracking-tight text-sky-800 dark:text-sky-400">
              LunasKu
            </span>
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Pengelola Hutang
            </span>
          </button>
        </div>

        <nav
          aria-label="Navigasi utama"
          className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
        >
          {(
            [
              {
                id: 'dashboard',
                label: 'Beranda',
                icon: Home,
                screen: {type: 'dashboard'} as ViewScreen,
              },
              {
                id: 'list',
                label: 'Hutang',
                icon: ListChecks,
                screen: {type: 'list'} as ViewScreen,
              },
              {
                id: 'add',
                label: 'Tambah',
                icon: PlusCircle,
                screen: {type: 'add'} as ViewScreen,
              },
              {
                id: 'calendar',
                label: 'Kalender',
                icon: CalendarDays,
                screen: {type: 'calendar'} as ViewScreen,
                badge: activeReminders.length,
              },
              {
                id: 'strategy',
                label: 'Strategi',
                icon: TrendingDown,
                screen: {type: 'strategy'} as ViewScreen,
              },
              {
                id: 'savings',
                label: 'Tabungan',
                icon: PiggyBank,
                screen: {type: 'savings'} as ViewScreen,
              },
              {
                id: 'settings',
                label: 'Pengaturan',
                icon: Settings,
                screen: {type: 'settings'} as ViewScreen,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const isActive = activeNavKey === item.id;
            const isAdd = item.id === 'add';
            const badgeCount = 'badge' in item ? item.badge : 0;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.screen)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex min-h-[44px] w-full items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                  isActive
                    ? isAdd
                      ? 'bg-sky-700 text-white dark:bg-sky-600'
                      : 'bg-sky-50 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300'
                    : isAdd
                      ? 'text-sky-700 hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-sky-950/40'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className="h-[19px] w-[19px] shrink-0"
                    strokeWidth={isActive ? 2.3 : 1.9}
                  />
                  <span>{item.label}</span>
                </span>
                {badgeCount > 0 && (
                  <span
                    className={`flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 font-mono text-[11px] font-bold tabular-nums ${
                      isActive
                        ? 'bg-red-600 text-white'
                        : 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300'
                    }`}
                  >
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="space-y-2.5 border-t border-slate-200 p-3 dark:border-slate-800">
          <div className="flex justify-stretch [&>button]:w-full">
            <PWAInstallButton />
          </div>

          <div className="flex items-center justify-between gap-2">
            <SyncStatusBadge state={syncState} />
            {currentUser ? (
              <button
                type="button"
                onClick={() => setView({type: 'settings'})}
                aria-label={`Akun ${currentUser.displayName || currentUser.email || 'Pengguna'}`}
                title={currentUser.email || 'Akun LunasKu'}
                className="flex min-h-[40px] min-w-0 items-center gap-2 rounded-xl px-2 py-1 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sky-700 text-xs font-bold text-white dark:bg-sky-600">
                  {accountInitial}
                </span>
                <span className="truncate text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {currentUser.displayName || userDisplayName}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setView({type: 'auth', initialMode: 'login'})}
                aria-label="Masuk ke akun"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-sky-400 dark:hover:bg-slate-700"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Masuk</span>
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Bar (< 768px only) */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95 md:hidden">
          <div className="mx-auto flex h-12 items-center justify-between gap-2 px-4 sm:px-6">
            <button
              type="button"
              onClick={() => setView({type: 'dashboard'})}
              className="rounded-lg font-display text-xl font-extrabold tracking-tight text-sky-800 whitespace-nowrap shrink-0 dark:text-sky-400"
            >
              LunasKu
            </button>

            <div className="flex items-center gap-1 shrink-0 sm:gap-1.5">
              <SyncStatusBadge state={syncState} />
              <PWAInstallButton compact />

              {currentUser ? (
                <button
                  type="button"
                  onClick={() => setView({type: 'settings'})}
                  aria-label={`Akun ${currentUser.displayName || currentUser.email || 'Pengguna'}`}
                  title={currentUser.email || 'Akun LunasKu'}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-sky-700 text-xs font-bold text-white dark:bg-sky-600">
                    {accountInitial}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setView({type: 'auth', initialMode: 'login'})}
                  aria-label="Masuk ke akun"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-sky-800 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-sky-400 dark:hover:bg-slate-700"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>Masuk</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setView({type: 'calendar'})}
                aria-label={`Pengingat tagihan (${activeReminders.length} aktif)`}
                className="relative flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Bell className="h-5 w-5" />
                {activeReminders.length > 0 && (
                  <span className="absolute right-2 top-2 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                    {activeReminders.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setView({type: 'settings'})}
                aria-label="Pengaturan"
                aria-current={view.type === 'settings' ? 'page' : undefined}
                className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl transition-colors ${
                  view.type === 'settings' || view.type === 'invoice-history'
                    ? 'bg-sky-50 text-sky-800 dark:bg-sky-950/70 dark:text-sky-400'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <Settings className="h-5 w-5" />
              </button>
            </div>
          </div>
        </header>

        {/* Main Content (Max ~1200px, centered) */}
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 px-4 pb-24 pt-5 focus:outline-none sm:px-6 md:px-6 md:py-8 lg:px-8"
        >
          <div className="mx-auto w-full max-w-[1200px]">

        {view.type === 'dashboard' && (
          <DashboardView
            debts={debts}
            todayIso={todayIso}
            reminderPrefs={reminderPrefs}
            savingsSummary={savingsSummary}
            savingsStreak={savingsStreak}
            savingsTargetProgress={savingsTargetProgress}
            onOpenSavings={() => setView({type: 'savings'})}
            onOpenDetail={(debtId) => setView({type: 'detail', debtId})}
            onOpenPay={(debt) => setPayingDebt(debt)}
            onOpenAdd={() => setView({type: 'add'})}
            onNavigateCalendar={() => setView({type: 'calendar'})}
            onNavigateStrategy={() => setView({type: 'strategy'})}
            onExportExcel={handleExportExcel}
          />
        )}

        {view.type === 'list' && (
          <DebtListView
            debts={debts}
            todayIso={todayIso}
            onOpenDetail={(debtId) => setView({type: 'detail', debtId})}
            onOpenPay={(debt) => setPayingDebt(debt)}
            onOpenAdd={() => setView({type: 'add'})}
          />
        )}

        {view.type === 'add' && (
          <DebtFormView
            onCancel={() => setView({type: 'dashboard'})}
            onSubmit={handleSaveDebt}
          />
        )}

        {view.type === 'edit' && currentDebt && (
          <DebtFormView
            initialDebt={currentDebt}
            onCancel={() => setView({type: 'detail', debtId: currentDebt.id})}
            onSubmit={handleSaveDebt}
          />
        )}

        {view.type === 'detail' && currentDebt && (
          <DebtDetailView
            debt={currentDebt}
            todayIso={todayIso}
            invoiceCountForDebt={
              invoices.filter(
                (inv) =>
                  sanitizeFirestoreId(inv.debtId) ===
                  sanitizeFirestoreId(currentDebt.id)
              ).length
            }
            onBack={() => setView({type: 'list'})}
            onEdit={(d) => setView({type: 'edit', debtId: d.id})}
            onDeleteRequest={(d) => setConfirmAction({kind: 'delete-debt', debt: d})}
            onOpenPay={(d) => setPayingDebt(d)}
            onCreateInvoice={handleCreateInvoice}
            onCreateReminderDoc={handleCreateReminderDoc}
            onOpenInvoiceHistory={(debtId) =>
              setView({
                type: 'invoice-history',
                filterDebtId: debtId,
                returnTo: 'detail',
              })
            }
            onViewPaymentReceipt={handleViewPaymentReceipt}
          />
        )}

        {view.type === 'detail' && !currentDebt && (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
            <p className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              Data Hutang Tidak Ditemukan
            </p>
            <button
              type="button"
              onClick={() => setView({type: 'list'})}
              className="mt-4 min-h-[44px] rounded-xl bg-sky-700 px-5 py-2.5 text-sm font-semibold text-white dark:bg-sky-600"
            >
              Kembali ke Daftar Hutang
            </button>
          </div>
        )}

        {view.type === 'calendar' && (
          <CalendarRemindersView
            debts={debts}
            todayIso={todayIso}
            notifEnabled={reminderPrefs.enabled}
            reminderPrefs={reminderPrefs}
            onToggleNotif={(enabled) =>
              handleReminderPrefsChange({...reminderPrefs, enabled})
            }
            onOpenPay={(d) => setPayingDebt(d)}
            onOpenDetail={(debtId) => setView({type: 'detail', debtId})}
            onCreateReminderDoc={handleCreateReminderDoc}
            onCreateMonthlyReminderDoc={handleCreateMonthlyReminderDoc}
          />
        )}

        {view.type === 'strategy' && (
          <StrategyExportView
            debts={debts}
            todayIso={todayIso}
            budget={budget}
            onBudgetChange={handleBudgetChange}
            onExportExcel={handleExportExcel}
            onRequestResetSeed={() => setConfirmAction({kind: 'reset-seed'})}
            onRequestClearAll={() => setConfirmAction({kind: 'clear-all'})}
          />
        )}

        {view.type === 'settings' && (
          <SettingsView
            debts={debts}
            invoiceCount={invoices.length}
            userDisplayName={userDisplayName}
            currentUser={currentUser}
            syncState={syncState}
            themeMode={themeMode}
            reminderPrefs={reminderPrefs}
            onUserDisplayNameChange={handleUserDisplayNameChange}
            onOpenAuth={(mode) =>
              setView({type: 'auth', initialMode: mode || 'login'})
            }
            onSignOut={handleSignOut}
            onRequestDeleteAccount={() =>
              setConfirmAction({kind: 'delete-account'})
            }
            onThemeChange={handleThemeChange}
            onReminderPrefsChange={handleReminderPrefsChange}
            onRequestDeleteDebt={(debt) =>
              setConfirmAction({kind: 'delete-debt', debt})
            }
            onRequestDeleteSelected={(selectedDebts) =>
              setConfirmAction({kind: 'delete-selected', debts: selectedDebts})
            }
            onRequestClearAll={() => setConfirmAction({kind: 'clear-all'})}
            onRequestResetSeed={() => setConfirmAction({kind: 'reset-seed'})}
            onExportExcel={handleExportExcel}
            onDownloadBackupJson={handleDownloadBackupJson}
            onRestoreBackup={handleRestoreBackup}
            onOpenInvoiceHistory={() =>
              setView({type: 'invoice-history', returnTo: 'settings'})
            }
            savingsBalance={savingsSummary.balance}
            savingsCount={savings.length}
            savingsReminder={savingsReminder}
            onOpenSavings={() => setView({type: 'savings'})}
            onSavingsReminderChange={handleSavingsReminderChange}
            onRequestClearSavings={() => setConfirmAction({kind: 'clear-savings'})}
          />
        )}

        {view.type === 'savings' && (
          <SavingsView
            entries={savings}
            target={savingsTarget}
            reminderPrefs={savingsReminder}
            todayIso={todayIso}
            initialKind={view.initialKind}
            onBack={() => setView({type: 'dashboard'})}
            onSaveEntry={handleSaveSaving}
            onRequestDeleteEntry={(entry) =>
              setConfirmAction({kind: 'delete-saving', entry})
            }
            onSaveTarget={handleSaveSavingsTarget}
            onReminderPrefsChange={handleSavingsReminderChange}
            onExportExcel={handleExportSavingsExcel}
            onOpenPdfPreview={(monthKey) => setSavingsPdfMonth(monthKey)}
          />
        )}

        {view.type === 'auth' && (
          <AuthView
            initialMode={view.initialMode}
            onBack={() => setView({type: 'settings'})}
            onSuccess={(msg) => {
              setView({type: 'dashboard'});
              showToast(msg);
            }}
          />
        )}

        {view.type === 'invoice-history' && (
          <InvoiceHistoryView
            invoices={invoices}
            filterDebtId={view.filterDebtId}
            filterDebtName={
              view.filterDebtId
                ? debts.find((d) => d.id === view.filterDebtId)?.lenderName
                : undefined
            }
            onClearDebtFilter={() =>
              setView({type: 'invoice-history', returnTo: 'settings'})
            }
            onBack={() => {
              if (view.returnTo === 'detail' && view.filterDebtId) {
                setView({type: 'detail', debtId: view.filterDebtId});
              } else {
                setView({type: 'settings'});
              }
            }}
            onPreview={(inv) => setPreviewInvoice(inv)}
            onDeleteRequest={(inv) =>
              setConfirmAction({kind: 'delete-invoice', invoice: inv})
            }
            onNotify={(msg) => showToast(msg)}
          />
        )}
          </div>
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (< 768px only, strictly 5 tabs) */}
      <nav
        aria-label="Navigasi bawah seluler"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] md:hidden dark:border-slate-800 dark:bg-slate-900/95"
      >
        <div className="grid h-14 grid-cols-5 items-center">
          {(
            [
              {
                id: 'dashboard',
                label: 'Beranda',
                icon: Home,
                screen: {type: 'dashboard'} as ViewScreen,
              },
              {
                id: 'list',
                label: 'Hutang',
                icon: ListChecks,
                screen: {type: 'list'} as ViewScreen,
              },
              {
                id: 'add',
                label: 'Tambah',
                icon: PlusCircle,
                screen: {type: 'add'} as ViewScreen,
              },
              {
                id: 'calendar',
                label: 'Kalender',
                icon: CalendarDays,
                screen: {type: 'calendar'} as ViewScreen,
              },
              {
                id: 'strategy',
                label: 'Strategi',
                icon: TrendingDown,
                screen: {type: 'strategy'} as ViewScreen,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const isActive = activeNavKey === tab.id;
            const isAdd = tab.id === 'add';

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setView(tab.screen)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
                  isAdd
                    ? 'text-sky-700 dark:text-sky-400'
                    : isActive
                      ? 'text-sky-800 dark:text-sky-400'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Icon
                  className={isAdd ? 'h-6 w-6' : 'h-[22px] w-[22px]'}
                  strokeWidth={isActive || isAdd ? 2.4 : 1.9}
                />
                <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals & Toasts */}
      {payingDebt && (
        <PaymentModal
          debt={payingDebt}
          onClose={() => setPayingDebt(null)}
          onSavePayment={handleSavePayment}
        />
      )}

      {celebrationState && (
        <CelebrationModal
          debt={celebrationState.debt}
          receipt={celebrationState.receipt}
          onViewReceipt={(receipt) => {
            setCelebrationState(null);
            setPreviewInvoice(receipt);
          }}
          onClose={() => setCelebrationState(null)}
        />
      )}

      {previewInvoice && (
        <InvoicePreviewModal
          invoice={previewInvoice}
          onClose={() => setPreviewInvoice(null)}
          onNotify={(msg) => showToast(msg)}
        />
      )}

      {savingsPdfMonth && (
        <SavingsPdfModal
          entries={savings}
          initialMonthKey={savingsPdfMonth}
          target={savingsTarget}
          todayIso={todayIso}
          userName={userDisplayName}
          onClose={() => setSavingsPdfMonth(null)}
          onNotify={(msg) => showToast(msg)}
        />
      )}

      {showMigrationModal && (
        <MigrationModal
          localDebtCount={localMigrationSnapshot.debts.length}
          localDocCount={localMigrationSnapshot.invoices.length}
          localSavingsCount={localMigrationSnapshot.savings.length}
          importing={migratingLocal}
          onImport={() => void handleImportLocalToCloud()}
          onSkip={handleSkipMigration}
        />
      )}

      {confirmAction && (
        <ConfirmDeleteModal
          title={
            confirmAction.kind === 'delete-debt'
              ? `Hapus "${confirmAction.debt.lenderName}"?`
              : confirmAction.kind === 'delete-selected'
                ? `Hapus ${confirmAction.debts.length} Hutang Terpilih?`
                : confirmAction.kind === 'delete-invoice'
                  ? `Hapus Dokumen "${confirmAction.invoice.invoiceNumber}"?`
                  : confirmAction.kind === 'delete-saving'
                    ? `Hapus Catatan Tabungan (${confirmAction.entry.kind === 'deposit' ? 'Setoran' : 'Penarikan'})?`
                    : confirmAction.kind === 'clear-savings'
                      ? 'Hapus Semua Catatan Tabungan?'
                      : confirmAction.kind === 'reset-seed'
                        ? 'Muat Ulang Data Contoh?'
                        : confirmAction.kind === 'delete-account'
                          ? 'Hapus Akun & Semua Data?'
                          : 'Hapus Semua Data Hutang?'
          }
          description={
            confirmAction.kind === 'delete-debt'
              ? `Data pinjaman "${confirmAction.debt.lenderName}" beserta seluruh riwayat pembayarannya akan dihapus.`
              : confirmAction.kind === 'delete-selected'
                ? `Hutang berikut akan dihapus: ${confirmAction.debts.map((d) => d.lenderName).join(', ')}.`
                : confirmAction.kind === 'delete-invoice'
                  ? `Dokumen ${confirmAction.invoice.invoiceNumber} untuk "${confirmAction.invoice.lenderName}" akan dihapus dari riwayat.`
                  : confirmAction.kind === 'delete-saving'
                    ? `Catatan ${confirmAction.entry.kind === 'deposit' ? 'setoran' : 'penarikan'} sebesar Rp ${confirmAction.entry.amount.toLocaleString('id-ID')}${confirmAction.entry.label ? ` (${confirmAction.entry.label})` : ''} akan dihapus.`
                    : confirmAction.kind === 'clear-savings'
                      ? 'Seluruh catatan tabungan harian akan dihapus. Data hutang Anda tetap aman dan tidak terpengaruh.'
                      : confirmAction.kind === 'reset-seed'
                        ? 'Data Anda saat ini akan diganti dengan data contoh awal aplikasi.'
                        : confirmAction.kind === 'delete-account'
                          ? 'Akun Anda dan seluruh data hutang, riwayat pembayaran, dokumen PDF, serta catatan tabungan di cloud dan perangkat akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.'
                          : 'Semua daftar hutang, riwayat pembayaran, dan dokumen PDF akan dihapus.'
          }
          requireTypedWord={
            confirmAction.kind === 'clear-all' ||
            confirmAction.kind === 'clear-savings' ||
            confirmAction.kind === 'delete-account'
              ? 'HAPUS'
              : undefined
          }
          confirmLabel={
            confirmAction.kind === 'reset-seed'
              ? 'Ya, Muat Ulang'
              : confirmAction.kind === 'delete-account'
                ? 'Hapus Akun Permanen'
                : 'Ya, Hapus Data'
          }
          onCancel={() => setConfirmAction(null)}
          onConfirm={handleConfirmAction}
        />
      )}

      {toast && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 z-50 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg md:bottom-6 md:left-[calc(50%+7rem)] lg:left-[calc(50%+8rem)] dark:border dark:border-slate-700 dark:bg-slate-800"
        >
          <span>{toast.message}</span>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              onClick={toast.onAction}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-500 whitespace-nowrap"
            >
              {toast.actionLabel === 'Urungkan' && (
                <Undo2 className="h-3.5 w-3.5" />
              )}
              <span>{toast.actionLabel}</span>
            </button>
          )}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}


