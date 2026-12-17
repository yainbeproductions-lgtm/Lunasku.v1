import {deleteUser, type User} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import type {
  Debt,
  InvoiceRecord,
  PaymentRecord,
  ReminderPreferences,
  ThemeMode,
} from '../types/debt';
import type {
  SavingsEntry,
  SavingsReminderPrefs,
  SavingsTarget,
} from '../types/savings';
import {auth, db} from './config';
import {sanitizeFirestoreId} from './idUtils';

export {sanitizeFirestoreId};

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function timestampToIso(val: unknown): string {
  if (typeof val === 'string') return val;
  if (
    val &&
    typeof val === 'object' &&
    'toDate' in val &&
    typeof (val as Timestamp).toDate === 'function'
  ) {
    return (val as Timestamp).toDate().toISOString();
  }
  return new Date().toISOString();
}

export interface CloudSettingsData {
  budget: number;
  theme: ThemeMode;
  reminderPrefs: ReminderPreferences;
  userDisplayName: string;
  migratedLocalAt?: string;
  savingsTarget?: SavingsTarget;
  savingsReminder?: SavingsReminderPrefs;
}

export function subscribeUserDebts(
  uid: string,
  onData: (debts: Omit<Debt, 'payments'>[], hasPendingWrites: boolean) => void,
  onError?: (error: Error) => void
): () => void {
  const path = `users/${uid}/debts`;
  const q = query(
    collection(db, path),
    where('userId', '==', uid),
    limit(200)
  );
  return onSnapshot(
    q,
    {includeMetadataChanges: true},
    (snap) => {
      const items: Omit<Debt, 'payments'>[] = snap.docs.map((d) => {
        const raw = d.data({serverTimestamps: 'estimate'});
        return {
          id: d.id,
          lenderName: String(raw.lenderName || ''),
          type: raw.type,
          initialPrincipal: Number(raw.initialPrincipal || 0),
          remainingBalance: Number(raw.remainingBalance || 0),
          interestRate: Number(raw.interestRate || 0),
          ratePeriod: raw.ratePeriod,
          interestType: raw.interestType,
          tenorMonths: Number(raw.tenorMonths || 1),
          startDate: String(raw.startDate || ''),
          dueDay: Number(raw.dueDay || 1),
          minimumPayment: Number(raw.minimumPayment || 0),
          lateFeeType: raw.lateFeeType,
          lateFeeValue: Number(raw.lateFeeValue || 0),
          notes: String(raw.notes || ''),
          createdAt: timestampToIso(raw.createdAt),
        };
      });
      onData(items, snap.metadata.hasPendingWrites);
    },
    (err) => {
      if (onError) onError(err);
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribeUserPayments(
  uid: string,
  onData: (paymentsByDebt: Map<string, PaymentRecord[]>, hasPendingWrites: boolean) => void,
  onError?: (error: Error) => void
): () => void {
  const path = `users/${uid}/payments`;
  const q = query(
    collection(db, path),
    where('userId', '==', uid),
    limit(500)
  );
  return onSnapshot(
    q,
    {includeMetadataChanges: true},
    (snap) => {
      const byDebt = new Map<string, PaymentRecord[]>();
      for (const d of snap.docs) {
        const raw = d.data({serverTimestamps: 'estimate'});
        const debtId = String(raw.debtId || '');
        const record: PaymentRecord = {
          id: d.id,
          date: String(raw.date || ''),
          time: typeof raw.time === 'string' ? raw.time : undefined,
          amount: Number(raw.amount || 0),
          principalPaid: Number(raw.principalPaid || 0),
          interestPaid: Number(raw.interestPaid || 0),
          lateFeePaid: Number(raw.lateFeePaid || 0),
          paymentMethod:
            typeof raw.paymentMethod === 'string' ? raw.paymentMethod : undefined,
          installmentNumber:
            typeof raw.installmentNumber === 'number'
              ? raw.installmentNumber
              : undefined,
          remainingBefore:
            typeof raw.remainingBefore === 'number'
              ? raw.remainingBefore
              : undefined,
          remainingAfter:
            typeof raw.remainingAfter === 'number'
              ? raw.remainingAfter
              : undefined,
          notes: String(raw.notes || ''),
        };
        const list = byDebt.get(debtId) || [];
        list.push(record);
        byDebt.set(debtId, list);
      }
      onData(byDebt, snap.metadata.hasPendingWrites);
    },
    (err) => {
      if (onError) onError(err);
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribeUserDocuments(
  uid: string,
  onData: (docs: InvoiceRecord[], hasPendingWrites: boolean) => void,
  onError?: (error: Error) => void
): () => void {
  const path = `users/${uid}/documents`;
  const q = query(
    collection(db, path),
    where('userId', '==', uid),
    limit(300)
  );
  return onSnapshot(
    q,
    {includeMetadataChanges: true},
    (snap) => {
      const items: InvoiceRecord[] = snap.docs.map((d) => {
        const raw = d.data({serverTimestamps: 'estimate'});
        return {
          ...(raw as Omit<InvoiceRecord, 'id'>),
          id: d.id,
          paymentsSnapshot: Array.isArray(raw.paymentsSnapshot)
            ? raw.paymentsSnapshot
            : [],
        };
      });
      onData(items, snap.metadata.hasPendingWrites);
    },
    (err) => {
      if (onError) onError(err);
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribeUserSettings(
  uid: string,
  onData: (settings: CloudSettingsData | null, hasPendingWrites: boolean) => void,
  onError?: (error: Error) => void
): () => void {
  const path = `users/${uid}/settings/preferences`;
  return onSnapshot(
    doc(db, 'users', uid, 'settings', 'preferences'),
    {includeMetadataChanges: true},
    (snap) => {
      if (!snap.exists()) {
        onData(null, snap.metadata.hasPendingWrites);
        return;
      }
      const raw = snap.data({serverTimestamps: 'estimate'});
      onData(
        {
          budget: Number(raw.budget || 5_000_000),
          theme: raw.theme || 'light',
          reminderPrefs: raw.reminderPrefs || {
            enabled: true,
            h7: true,
            h3: true,
            h1: true,
          },
          userDisplayName: String(raw.userDisplayName || ''),
          migratedLocalAt:
            typeof raw.migratedLocalAt === 'string'
              ? raw.migratedLocalAt
              : undefined,
          savingsTarget:
            raw.savingsTarget && typeof raw.savingsTarget === 'object'
              ? {
                  amount: Number(raw.savingsTarget.amount || 0),
                  targetDate: String(raw.savingsTarget.targetDate || ''),
                }
              : undefined,
          savingsReminder:
            raw.savingsReminder && typeof raw.savingsReminder === 'object'
              ? {
                  enabled:
                    typeof raw.savingsReminder.enabled === 'boolean'
                      ? raw.savingsReminder.enabled
                      : true,
                  time: String(raw.savingsReminder.time || '19:00'),
                }
              : undefined,
        },
        snap.metadata.hasPendingWrites
      );
    },
    (err) => {
      if (onError) onError(err);
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export function subscribeUserSavings(
  uid: string,
  onData: (savings: SavingsEntry[], hasPendingWrites: boolean) => void,
  onError?: (error: Error) => void
): () => void {
  const path = `users/${uid}/savings`;
  const q = query(
    collection(db, path),
    where('userId', '==', uid),
    limit(500)
  );
  return onSnapshot(
    q,
    {includeMetadataChanges: true},
    (snap) => {
      const items: SavingsEntry[] = snap.docs.map((d) => {
        const raw = d.data({serverTimestamps: 'estimate'});
        return {
          id: d.id,
          date: String(raw.date || ''),
          kind: raw.kind === 'withdrawal' ? 'withdrawal' : 'deposit',
          amount: Number(raw.amount || 0),
          label: String(raw.label || ''),
          notes: String(raw.notes || ''),
          createdAt: timestampToIso(raw.createdAt),
        };
      });
      onData(items, snap.metadata.hasPendingWrites);
    },
    (err) => {
      if (onError) onError(err);
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function upsertUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = (
    user.displayName ||
    user.email?.split('@')[0] ||
    'Pengguna LunasKu'
  ).slice(0, 120);

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(
        ref,
        stripUndefined({
          userId: user.uid,
          displayName,
          email: user.email || '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      await updateDoc(
        ref,
        stripUndefined({
          displayName,
          email: user.email || '',
          updatedAt: serverTimestamp(),
        })
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function buildDebtPayload(uid: string, debt: Debt, isCreate: boolean) {
  const base = {
    userId: uid,
    lenderName: debt.lenderName.slice(0, 140),
    type: debt.type,
    initialPrincipal: Number(debt.initialPrincipal || 0),
    remainingBalance: Number(debt.remainingBalance || 0),
    interestRate: Number(debt.interestRate || 0),
    ratePeriod: debt.ratePeriod,
    interestType: debt.interestType,
    tenorMonths: Math.max(1, Math.min(600, Math.round(debt.tenorMonths || 12))),
    startDate: debt.startDate,
    dueDay: Math.max(1, Math.min(31, Math.round(debt.dueDay || 1))),
    minimumPayment: Number(debt.minimumPayment || 0),
    lateFeeType: debt.lateFeeType,
    lateFeeValue: Number(debt.lateFeeValue || 0),
    notes: (debt.notes || '').slice(0, 1000),
    updatedAt: serverTimestamp(),
  };

  if (isCreate) {
    return {
      ...base,
      createdAt: serverTimestamp(),
    };
  }
  return base;
}

function buildPaymentPayload(uid: string, debtId: string, p: PaymentRecord) {
  return stripUndefined({
    userId: uid,
    debtId: sanitizeFirestoreId(debtId),
    date: p.date,
    time: p.time ? p.time.slice(0, 10) : undefined,
    amount: Number(p.amount || 0),
    principalPaid: Number(p.principalPaid || 0),
    interestPaid: Number(p.interestPaid || 0),
    lateFeePaid: Number(p.lateFeePaid || 0),
    paymentMethod: p.paymentMethod ? p.paymentMethod.slice(0, 60) : undefined,
    installmentNumber:
      typeof p.installmentNumber === 'number'
        ? Math.max(1, Math.round(p.installmentNumber))
        : undefined,
    remainingBefore: p.remainingBefore,
    remainingAfter: p.remainingAfter,
    notes: (p.notes || '').slice(0, 500),
    createdAt: serverTimestamp(),
  });
}

function buildDocumentPayload(uid: string, inv: InvoiceRecord) {
  return stripUndefined({
    userId: uid,
    kind: inv.kind,
    invoiceNumber: inv.invoiceNumber.slice(0, 60),
    issuedDate: inv.issuedDate,
    userName: inv.userName ? inv.userName.slice(0, 120) : undefined,
    debtId: sanitizeFirestoreId(inv.debtId),
    lenderName: inv.lenderName.slice(0, 140),
    debtType: inv.debtType,
    initialPrincipal: Number(inv.initialPrincipal || 0),
    remainingBalance: Number(inv.remainingBalance || 0),
    currentInterest: Number(inv.currentInterest || 0),
    lateFee: Number(inv.lateFee || 0),
    totalBillAmount: Number(inv.totalBillAmount || 0),
    dueDate: inv.dueDate,
    status: inv.status,
    paymentsSnapshot: inv.paymentsSnapshot.slice(-50),
    latestPayment: inv.latestPayment,
    paymentTime: inv.paymentTime ? inv.paymentTime.slice(0, 10) : undefined,
    paymentMethod: inv.paymentMethod
      ? inv.paymentMethod.slice(0, 60)
      : undefined,
    installmentNumber: inv.installmentNumber,
    totalTenor: inv.totalTenor,
    remainingBefore: inv.remainingBefore,
    stampLabel: inv.stampLabel,
    nextDueDate: inv.nextDueDate,
    nextBillAmount: inv.nextBillAmount,
    daysDiff: inv.daysDiff,
    countdownLabel: inv.countdownLabel
      ? inv.countdownLabel.slice(0, 60)
      : undefined,
    monthlyInstallmentBase: inv.monthlyInstallmentBase,
    monthLabel: inv.monthLabel ? inv.monthLabel.slice(0, 40) : undefined,
    monthlyBills: inv.monthlyBills ? inv.monthlyBills.slice(0, 80) : undefined,
    notes: (inv.notes || '').slice(0, 1000),
    createdAt: serverTimestamp(),
  });
}

export async function saveDebtToFirestore(
  uid: string,
  debt: Debt,
  isExisting: boolean
): Promise<void> {
  const safeId = sanitizeFirestoreId(debt.id);
  const path = `users/${uid}/debts/${safeId}`;
  const ref = doc(db, 'users', uid, 'debts', safeId);
  try {
    if (isExisting) {
      const {
        userId: _u,
        ...updateOnly
      } = buildDebtPayload(uid, debt, false);
      void _u;
      await updateDoc(ref, updateOnly);
    } else {
      await setDoc(ref, buildDebtPayload(uid, debt, true));
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isExisting ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function recordPaymentToFirestore(
  uid: string,
  updatedDebt: Debt,
  payment: PaymentRecord,
  receiptDoc: InvoiceRecord
): Promise<void> {
  const debtId = sanitizeFirestoreId(updatedDebt.id);
  const paymentId = sanitizeFirestoreId(payment.id);
  const docId = sanitizeFirestoreId(receiptDoc.id);
  const batch = writeBatch(db);

  batch.update(doc(db, 'users', uid, 'debts', debtId), {
    remainingBalance: Number(updatedDebt.remainingBalance || 0),
    updatedAt: serverTimestamp(),
  });
  batch.set(
    doc(db, 'users', uid, 'payments', paymentId),
    buildPaymentPayload(uid, debtId, payment)
  );
  batch.set(
    doc(db, 'users', uid, 'documents', docId),
    buildDocumentPayload(uid, receiptDoc)
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/debts/${debtId}`);
  }
}

export async function saveDocumentToFirestore(
  uid: string,
  docRecord: InvoiceRecord
): Promise<void> {
  const safeId = sanitizeFirestoreId(docRecord.id);
  const path = `users/${uid}/documents/${safeId}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'documents', safeId),
      buildDocumentPayload(uid, docRecord)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteDocumentFromFirestore(
  uid: string,
  docId: string
): Promise<void> {
  const safeId = sanitizeFirestoreId(docId);
  const path = `users/${uid}/documents/${safeId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid, 'documents', safeId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

async function commitOperationsInChunks(
  ops: Array<(batch: ReturnType<typeof writeBatch>) => void>
): Promise<void> {
  const CHUNK_SIZE = 420;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    const slice = ops.slice(i, i + CHUNK_SIZE);
    for (const apply of slice) {
      apply(batch);
    }
    await batch.commit();
  }
}

export async function deleteDebtsFromFirestore(
  uid: string,
  debtsToDelete: Debt[]
): Promise<void> {
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
  for (const debt of debtsToDelete) {
    const debtId = sanitizeFirestoreId(debt.id);
    ops.push((b) => b.delete(doc(db, 'users', uid, 'debts', debtId)));
    for (const p of debt.payments) {
      const paymentId = sanitizeFirestoreId(p.id);
      ops.push((b) => b.delete(doc(db, 'users', uid, 'payments', paymentId)));
    }
  }
  try {
    await commitOperationsInChunks(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/debts`);
  }
}

export async function restoreDebtsToFirestore(
  uid: string,
  debtsToRestore: Debt[]
): Promise<void> {
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
  for (const debt of debtsToRestore) {
    const debtId = sanitizeFirestoreId(debt.id);
    ops.push((b) =>
      b.set(
        doc(db, 'users', uid, 'debts', debtId),
        buildDebtPayload(uid, debt, true)
      )
    );
    for (const p of debt.payments) {
      const paymentId = sanitizeFirestoreId(p.id);
      ops.push((b) =>
        b.set(
          doc(db, 'users', uid, 'payments', paymentId),
          buildPaymentPayload(uid, debtId, p)
        )
      );
    }
  }
  try {
    await commitOperationsInChunks(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/debts`);
  }
}

export async function clearAllUserDataFromFirestore(
  uid: string,
  debts: Debt[],
  documents: InvoiceRecord[]
): Promise<void> {
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
  for (const debt of debts) {
    const debtId = sanitizeFirestoreId(debt.id);
    ops.push((b) => b.delete(doc(db, 'users', uid, 'debts', debtId)));
    for (const p of debt.payments) {
      const paymentId = sanitizeFirestoreId(p.id);
      ops.push((b) => b.delete(doc(db, 'users', uid, 'payments', paymentId)));
    }
  }
  for (const d of documents) {
    const docId = sanitizeFirestoreId(d.id);
    ops.push((b) => b.delete(doc(db, 'users', uid, 'documents', docId)));
  }
  try {
    await commitOperationsInChunks(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}

export async function restoreAllUserDataToFirestore(
  uid: string,
  debts: Debt[],
  documents: InvoiceRecord[]
): Promise<void> {
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
  for (const debt of debts) {
    const debtId = sanitizeFirestoreId(debt.id);
    ops.push((b) =>
      b.set(
        doc(db, 'users', uid, 'debts', debtId),
        buildDebtPayload(uid, debt, true)
      )
    );
    for (const p of debt.payments) {
      const paymentId = sanitizeFirestoreId(p.id);
      ops.push((b) =>
        b.set(
          doc(db, 'users', uid, 'payments', paymentId),
          buildPaymentPayload(uid, debtId, p)
        )
      );
    }
  }
  for (const d of documents) {
    const docId = sanitizeFirestoreId(d.id);
    ops.push((b) =>
      b.set(
        doc(db, 'users', uid, 'documents', docId),
        buildDocumentPayload(uid, d)
      )
    );
  }
  try {
    await commitOperationsInChunks(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}`);
  }
}

function buildSavingPayload(uid: string, entry: SavingsEntry, isCreate: boolean) {
  const base = {
    userId: uid,
    date: entry.date,
    kind: entry.kind,
    amount: Math.max(1, Number(entry.amount || 0)),
    label: (entry.label || '').slice(0, 80),
    notes: (entry.notes || '').slice(0, 300),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) {
    return {
      ...base,
      createdAt: serverTimestamp(),
    };
  }
  return base;
}

export async function saveSavingToFirestore(
  uid: string,
  entry: SavingsEntry,
  isExisting: boolean
): Promise<void> {
  const safeId = sanitizeFirestoreId(entry.id);
  const path = `users/${uid}/savings/${safeId}`;
  const ref = doc(db, 'users', uid, 'savings', safeId);
  try {
    if (isExisting) {
      const {userId: _u, ...updateOnly} = buildSavingPayload(uid, entry, false);
      void _u;
      await updateDoc(ref, updateOnly);
    } else {
      await setDoc(ref, buildSavingPayload(uid, entry, true));
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isExisting ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function deleteSavingFromFirestore(
  uid: string,
  savingId: string
): Promise<void> {
  const safeId = sanitizeFirestoreId(savingId);
  const path = `users/${uid}/savings/${safeId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid, 'savings', safeId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearAllSavingsFromFirestore(
  uid: string,
  savings: SavingsEntry[]
): Promise<void> {
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
  for (const s of savings) {
    const safeId = sanitizeFirestoreId(s.id);
    ops.push((b) => b.delete(doc(db, 'users', uid, 'savings', safeId)));
  }
  try {
    await commitOperationsInChunks(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/savings`);
  }
}

export async function restoreAllSavingsToFirestore(
  uid: string,
  savings: SavingsEntry[]
): Promise<void> {
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
  for (const s of savings) {
    const safeId = sanitizeFirestoreId(s.id);
    ops.push((b) =>
      b.set(
        doc(db, 'users', uid, 'savings', safeId),
        buildSavingPayload(uid, s, true)
      )
    );
  }
  try {
    await commitOperationsInChunks(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/savings`);
  }
}

export async function saveSettingsToFirestore(
  uid: string,
  settings: CloudSettingsData
): Promise<void> {
  const path = `users/${uid}/settings/preferences`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'settings', 'preferences'),
      stripUndefined({
        userId: uid,
        budget: Number(settings.budget || 5_000_000),
        theme: settings.theme,
        reminderPrefs: settings.reminderPrefs,
        userDisplayName: settings.userDisplayName
          ? settings.userDisplayName.slice(0, 120)
          : undefined,
        migratedLocalAt: settings.migratedLocalAt,
        savingsTarget: settings.savingsTarget
          ? {
              amount: Math.max(0, Number(settings.savingsTarget.amount || 0)),
              targetDate: String(settings.savingsTarget.targetDate || '').slice(0, 20),
            }
          : undefined,
        savingsReminder: settings.savingsReminder
          ? {
              enabled: Boolean(settings.savingsReminder.enabled),
              time: String(settings.savingsReminder.time || '19:00').slice(0, 10),
            }
          : undefined,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function migrateLocalDataToFirestore(
  uid: string,
  localDebts: Debt[],
  localDocuments: InvoiceRecord[],
  existingCloudDebtIds: Set<string>,
  existingCloudDocIds: Set<string>,
  settings: CloudSettingsData,
  localSavings: SavingsEntry[] = [],
  existingCloudSavingIds: Set<string> = new Set()
): Promise<{
  importedDebts: number;
  importedDocuments: number;
  importedSavings: number;
}> {
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
  let importedDebts = 0;
  let importedDocuments = 0;
  let importedSavings = 0;

  for (const debt of localDebts) {
    const debtId = sanitizeFirestoreId(debt.id);
    if (!existingCloudDebtIds.has(debtId)) {
      importedDebts += 1;
      ops.push((b) =>
        b.set(
          doc(db, 'users', uid, 'debts', debtId),
          buildDebtPayload(uid, debt, true)
        )
      );
      for (const p of debt.payments) {
        const paymentId = sanitizeFirestoreId(p.id);
        ops.push((b) =>
          b.set(
            doc(db, 'users', uid, 'payments', paymentId),
            buildPaymentPayload(uid, debtId, p)
          )
        );
      }
    }
  }

  for (const d of localDocuments) {
    const docId = sanitizeFirestoreId(d.id);
    if (!existingCloudDocIds.has(docId)) {
      importedDocuments += 1;
      ops.push((b) =>
        b.set(
          doc(db, 'users', uid, 'documents', docId),
          buildDocumentPayload(uid, d)
        )
      );
    }
  }

  for (const s of localSavings) {
    const savingId = sanitizeFirestoreId(s.id);
    if (!existingCloudSavingIds.has(savingId) && s.amount > 0) {
      importedSavings += 1;
      ops.push((b) =>
        b.set(
          doc(db, 'users', uid, 'savings', savingId),
          buildSavingPayload(uid, s, true)
        )
      );
    }
  }

  const migratedAt = new Date().toISOString();
  ops.push((b) =>
    b.set(
      doc(db, 'users', uid, 'settings', 'preferences'),
      stripUndefined({
        userId: uid,
        budget: Number(settings.budget || 5_000_000),
        theme: settings.theme,
        reminderPrefs: settings.reminderPrefs,
        userDisplayName: settings.userDisplayName
          ? settings.userDisplayName.slice(0, 120)
          : undefined,
        migratedLocalAt: migratedAt,
        savingsTarget: settings.savingsTarget
          ? {
              amount: Math.max(0, Number(settings.savingsTarget.amount || 0)),
              targetDate: String(settings.savingsTarget.targetDate || '').slice(0, 20),
            }
          : undefined,
        savingsReminder: settings.savingsReminder
          ? {
              enabled: Boolean(settings.savingsReminder.enabled),
              time: String(settings.savingsReminder.time || '19:00').slice(0, 10),
            }
          : undefined,
        updatedAt: serverTimestamp(),
      })
    )
  );

  try {
    await commitOperationsInChunks(ops);
    return {importedDebts, importedDocuments, importedSavings};
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function deleteEntireAccountAndData(
  user: User,
  debts: Debt[],
  documents: InvoiceRecord[],
  savings: SavingsEntry[] = []
): Promise<void> {
  const uid = user.uid;
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  for (const debt of debts) {
    const debtId = sanitizeFirestoreId(debt.id);
    ops.push((b) => b.delete(doc(db, 'users', uid, 'debts', debtId)));
    for (const p of debt.payments) {
      const paymentId = sanitizeFirestoreId(p.id);
      ops.push((b) => b.delete(doc(db, 'users', uid, 'payments', paymentId)));
    }
  }
  for (const d of documents) {
    const docId = sanitizeFirestoreId(d.id);
    ops.push((b) => b.delete(doc(db, 'users', uid, 'documents', docId)));
  }
  for (const s of savings) {
    const savingId = sanitizeFirestoreId(s.id);
    ops.push((b) => b.delete(doc(db, 'users', uid, 'savings', savingId)));
  }
  ops.push((b) => b.delete(doc(db, 'users', uid, 'settings', 'preferences')));
  ops.push((b) => b.delete(doc(db, 'users', uid)));

  await commitOperationsInChunks(ops);
  await deleteUser(user);
}
