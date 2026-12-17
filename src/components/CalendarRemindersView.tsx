import React, {useMemo, useState} from 'react';
import {
  AlertCircle,
  Bell,
  BellRing,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
} from 'lucide-react';
import type {Debt, ReminderPreferences} from '../types/debt';
import {
  calculateDebtSummary,
  clampDueDate,
  daysInMonth,
  getBillingStatus,
} from '../utils/debtMath';
import {formatDateID, formatRupiah} from '../utils/formatters';
import {buildActiveReminders, DEFAULT_REMINDER_PREFS} from '../utils/reminders';
import {
  isNotificationSupported,
  requestNotificationPermission,
  sendLocalReminderNotification,
} from '../utils/notifications';

interface CalendarRemindersViewProps {
  debts: Debt[];
  todayIso: string;
  notifEnabled: boolean;
  reminderPrefs?: ReminderPreferences;
  onToggleNotif: (enabled: boolean) => void;
  onOpenPay: (debt: Debt) => void;
  onOpenDetail: (debtId: string) => void;
  onCreateReminderDoc: (debt: Debt) => void;
  onCreateMonthlyReminderDoc: (viewYear: number, viewMonth: number) => void;
}

const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const WEEKDAYS_ID = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

export const CalendarRemindersView: React.FC<CalendarRemindersViewProps> = ({
  debts,
  todayIso,
  notifEnabled,
  reminderPrefs = DEFAULT_REMINDER_PREFS,
  onToggleNotif,
  onOpenPay,
  onOpenDetail,
  onCreateReminderDoc,
  onCreateMonthlyReminderDoc,
}) => {
  const [initY, initM, initD] = todayIso.split('-').map(Number);
  const [viewYear, setViewYear] = useState(initY);
  const [viewMonth, setViewMonth] = useState(initM); // 1..12
  const [selectedDay, setSelectedDay] = useState<number>(initD);
  const [notifFeedback, setNotifFeedback] = useState<string>('');

  const reminders = useMemo(
    () => buildActiveReminders(debts, todayIso, reminderPrefs),
    [debts, todayIso, reminderPrefs]
  );

  const activeDebts = useMemo(
    () => debts.filter((d) => d.remainingBalance > 0),
    [debts]
  );

  const billsByDay = useMemo(() => {
    const map = new Map<
      number,
      {
        debt: Debt;
        amount: number;
        paidInViewedMonth: boolean;
        isOverdueNow: boolean;
        isUrgentNow: boolean;
      }[]
    >();
    const viewedYm = `${viewYear}-${String(viewMonth).padStart(2, '0')}`;

    for (const debt of activeDebts) {
      const clampedIso = clampDueDate(viewYear, viewMonth, debt.dueDay);
      const dayNum = Number(clampedIso.split('-')[2]);
      const summary = calculateDebtSummary(debt, todayIso);
      const billing = getBillingStatus(debt, todayIso);
      const paidInViewedMonth = debt.payments.some((p) =>
        p.date.startsWith(viewedYm)
      );
      const isCurrentMonthView = viewYear === initY && viewMonth === initM;

      const list = map.get(dayNum) || [];
      list.push({
        debt,
        amount: Math.min(
          debt.remainingBalance + summary.currentInterest,
          summary.effectiveMonthlyPayment
        ),
        paidInViewedMonth,
        isOverdueNow:
          isCurrentMonthView && !paidInViewedMonth && billing.status === 'telat',
        isUrgentNow:
          isCurrentMonthView &&
          !paidInViewedMonth &&
          (billing.status === 'jatuh_tempo' || billing.status === 'h_minus'),
      });
      map.set(dayNum, list);
    }

    return map;
  }, [activeDebts, viewYear, viewMonth, todayIso, initY, initM]);

  const calendarCells = useMemo(() => {
    const totalDays = daysInMonth(viewYear, viewMonth);
    const firstDayJs = new Date(viewYear, viewMonth - 1, 1).getDay(); // 0=Sun
    const mondayOffset = firstDayJs === 0 ? 6 : firstDayJs - 1;
    const cells: (number | null)[] = [];
    for (let i = 0; i < mondayOffset; i++) cells.push(null);
    for (let d = 1; d <= totalDays; d++) cells.push(d);
    return cells;
  }, [viewYear, viewMonth]);

  const handlePrevMonth = () => {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
    setSelectedDay(1);
  };

  const handleNextMonth = () => {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
    setSelectedDay(1);
  };

  const handleEnableNotifications = async () => {
    if (!isNotificationSupported()) {
      setNotifFeedback(
        'Browser ini tidak mendukung notifikasi sistem, namun pengingat tetap tampil di aplikasi.'
      );
      onToggleNotif(true);
      return;
    }

    const perm = await requestNotificationPermission();
    if (perm === 'granted') {
      onToggleNotif(true);
      setNotifFeedback(
        'Notifikasi pengingat H-7, H-3, H-1, dan hari jatuh tempo telah aktif.'
      );
      await sendLocalReminderNotification(
        'LunasKu — Pengingat Tagihan Aktif',
        'Anda akan menerima pengingat otomatis H-7, H-3, H-1, dan di hari jatuh tempo.',
        'lunasku-welcome'
      );
    } else {
      onToggleNotif(false);
      setNotifFeedback(
        'Izin notifikasi ditolak di browser. Pengingat tetap tampil di halaman ini.'
      );
    }
  };

  const handleTestNotification = async () => {
    if (!isNotificationSupported()) {
      setNotifFeedback('Browser ini tidak mendukung Web Notifications.');
      return;
    }
    if (Notification.permission !== 'granted') {
      await handleEnableNotifications();
      return;
    }
    const first = reminders[0];
    const ok = await sendLocalReminderNotification(
      first ? first.title : 'Pengingat Tagihan LunasKu',
      first
        ? first.body
        : 'Contoh pengingat H-3: Jangan lupa bayar cicilan tepat waktu agar bebas denda.',
      'lunasku-test'
    );
    setNotifFeedback(
      ok
        ? 'Notifikasi uji coba berhasil dikirim ke perangkat Anda.'
        : 'Gagal memicu notifikasi browser.'
    );
  };

  const selectedDateBills = billsByDay.get(selectedDay) || [];
  const selectedIso = clampDueDate(viewYear, viewMonth, selectedDay);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            Kalender & Pengingat Tagihan
          </h1>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            Pantau jadwal jatuh tempo bulanan dan pengingat otomatis H-7, H-3, H-1, dan hari H.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onCreateMonthlyReminderDoc(viewYear, viewMonth)}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-900/60"
          >
            <FileText className="h-4 w-4" />
            <span>Pengingat Bulanan</span>
          </button>
          <button
            type="button"
            onClick={handleEnableNotifications}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              notifEnabled
                ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'bg-sky-700 text-white hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500'
            }`}
          >
            <BellRing className="h-4 w-4" />
            <span>
              {notifEnabled ? 'Pengingat Browser Aktif' : 'Aktifkan Notifikasi HP'}
            </span>
          </button>
          <button
            type="button"
            onClick={handleTestNotification}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Bell className="h-4 w-4 text-sky-700 dark:text-sky-400" />
            <span>Uji Notifikasi</span>
          </button>
        </div>
      </div>

      {notifFeedback && (
        <p
          role="status"
          className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs font-medium text-sky-900 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-200"
        >
          {notifFeedback}
        </p>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Monthly Calendar Grid */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              <CalendarIcon className="h-5 w-5 text-sky-700 dark:text-sky-400" />
              <span>
                {MONTH_NAMES_ID[viewMonth - 1]} {viewYear}
              </span>
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Bulan sebelumnya"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Bulan berikutnya"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
            {WEEKDAYS_ID.map((wd) => (
              <div key={wd} className="py-2">
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {calendarCells.map((dayNum, idx) => {
              if (dayNum === null) {
                return <div key={`empty-${idx}`} className="min-h-[52px]" />;
              }

              const dayBills = billsByDay.get(dayNum) || [];
              const isToday =
                viewYear === initY && viewMonth === initM && dayNum === initD;
              const isSelected = selectedDay === dayNum;
              const hasOverdue = dayBills.some((b) => b.isOverdueNow);
              const hasUrgent = dayBills.some((b) => b.isUrgentNow);
              const allPaid =
                dayBills.length > 0 && dayBills.every((b) => b.paidInViewedMonth);

              return (
                <button
                  key={dayNum}
                  type="button"
                  onClick={() => setSelectedDay(dayNum)}
                  aria-label={`Tanggal ${dayNum} ${MONTH_NAMES_ID[viewMonth - 1]}, ${dayBills.length} tagihan`}
                  className={`flex min-h-[52px] flex-col items-center justify-between rounded-xl border p-1.5 transition-colors ${
                    isSelected
                      ? 'border-sky-700 bg-sky-50 text-sky-900 dark:border-sky-500 dark:bg-sky-950/60 dark:text-sky-200'
                      : isToday
                        ? 'border-sky-300 bg-white text-slate-900 dark:border-sky-700 dark:bg-slate-800/80 dark:text-slate-100'
                        : 'border-slate-100 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <span
                    className={`font-mono text-xs font-semibold ${
                      isToday ? 'text-sky-700 underline underline-offset-4 dark:text-sky-400' : ''
                    }`}
                  >
                    {dayNum}
                  </span>

                  {dayBills.length > 0 ? (
                    <span
                      className={`w-full truncate rounded-md px-1 py-0.5 text-[10px] font-semibold ${
                        hasOverdue
                          ? 'bg-red-100 text-red-700 dark:bg-red-950/80 dark:text-red-300'
                          : allPaid
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
                            : hasUrgent
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
                              : 'bg-sky-100 text-sky-800 dark:bg-sky-950/80 dark:text-sky-300'
                      }`}
                    >
                      {dayBills.length} tagihan
                    </span>
                  ) : (
                    <span className="h-3" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Selected Day Details */}
          <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              Tagihan Tanggal {formatDateID(selectedIso)}
            </h3>
            {selectedDateBills.length === 0 ? (
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                Tidak ada tagihan jatuh tempo pada tanggal ini.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {selectedDateBills.map((item) => (
                  <div
                    key={item.debt.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700 dark:bg-slate-800/50"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenDetail(item.debt.id)}
                      className="text-left"
                    >
                      <p className="text-sm font-semibold text-slate-900 hover:text-sky-700 dark:text-slate-100 dark:hover:text-sky-400">
                        {item.debt.lenderName}
                      </p>
                      <p className="font-mono text-xs text-slate-600 tabular-nums dark:text-slate-300">
                        {formatRupiah(item.amount)} ·{' '}
                        {item.paidInViewedMonth
                          ? 'Sudah dibayar bulan ini'
                          : item.isOverdueNow
                            ? 'Terlambat'
                            : 'Menunggu pembayaran'}
                      </p>
                    </button>
                    {!item.paidInViewedMonth && (
                      <button
                        type="button"
                        onClick={() => onOpenPay(item.debt)}
                        className="min-h-[44px] rounded-xl bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500"
                      >
                        Bayar
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Active Reminders Panel (H-7, H-3, H-1, H-0, Telat) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            Pengingat Aktif (H-7 s/d Jatuh Tempo)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {reminderPrefs.enabled
              ? 'Memantau hari jatuh tempo, tagihan telat, serta jadwal H-7/H-3/H-1 sesuai Pengaturan.'
              : 'Pengingat otomatis sedang dinonaktifkan di halaman Pengaturan.'}
          </p>

          {reminders.length === 0 ? (
            <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-center dark:border-emerald-900 dark:bg-emerald-950/40">
              <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-700 dark:text-emerald-400" />
              <p className="mt-2 text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                Semua Aman Terkendali
              </p>
              <p className="mt-0.5 text-xs text-emerald-800 dark:text-emerald-300">
                Tidak ada tagihan yang memerlukan pengingat aktif saat ini.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {reminders.map((r) => {
                const debt = debts.find((d) => d.id === r.debtId);
                const isRed = r.bucket === 'TELAT' || r.bucket === 'H-0';

                return (
                  <div
                    key={r.id}
                    className={`rounded-xl border p-3.5 ${
                      isRed
                        ? 'border-red-200 bg-red-50/60 dark:border-red-900/70 dark:bg-red-950/35'
                        : 'border-sky-200 bg-sky-50/50 dark:border-sky-800/70 dark:bg-sky-950/35'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5">
                        {isRed ? (
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                        ) : (
                          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-sky-700 dark:text-sky-400" />
                        )}
                        <div>
                          <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            {r.title}
                          </p>
                          <p className="mt-0.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                            {r.body}
                          </p>
                        </div>
                      </div>
                    </div>

                    {debt && (
                      <div className="mt-3 flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => onCreateReminderDoc(debt)}
                          className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>Unduh Pengingat PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenDetail(debt.id)}
                          className="min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-white/80 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          Lihat Detail
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenPay(debt)}
                          className={`min-h-[40px] rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white ${
                            isRed
                              ? 'bg-red-600 hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500'
                              : 'bg-sky-700 hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500'
                          }`}
                        >
                          Bayar Sekarang
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
