import type {ReminderNotificationItem} from '../types/debt';
import type {SavingsReminderPrefs} from '../types/savings';

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!isNotificationSupported()) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export async function sendLocalReminderNotification(
  title: string,
  body: string,
  tag?: string
): Promise<boolean> {
  if (!isNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: tag || 'lunasku-reminder',
        });
        return true;
      }
    }

    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag: tag || 'lunasku-reminder',
    });
    return true;
  } catch {
    return false;
  }
}

export async function dispatchDueRemindersOncePerDay(
  reminders: ReminderNotificationItem[],
  todayIso: string
): Promise<number> {
  if (!isNotificationSupported() || Notification.permission !== 'granted') return 0;
  const sentKey = `lunasku_notif_sent_${todayIso}`;
  try {
    const alreadySent = new Set<string>(JSON.parse(localStorage.getItem(sentKey) || '[]'));
    let count = 0;

    for (const r of reminders) {
      if (alreadySent.has(r.id)) continue;
      const ok = await sendLocalReminderNotification(r.title, r.body, r.id);
      if (ok) {
        alreadySent.add(r.id);
        count++;
      }
    }

    localStorage.setItem(sentKey, JSON.stringify(Array.from(alreadySent)));
    return count;
  } catch {
    return 0;
  }
}

export async function dispatchSavingsDailyReminderIfDue(
  prefs: SavingsReminderPrefs,
  hasDepositToday: boolean,
  todayIso: string,
  nowTimeHHmm?: string
): Promise<boolean> {
  if (!prefs.enabled || hasDepositToday) return false;
  if (!isNotificationSupported() || Notification.permission !== 'granted') return false;

  const now = new Date();
  const currentHHmm =
    nowTimeHHmm ||
    `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  if (currentHHmm < (prefs.time || '19:00')) return false;

  const sentKey = `lunasku_savings_notif_sent_${todayIso}`;
  try {
    if (localStorage.getItem(sentKey) === 'true') return false;
    const ok = await sendLocalReminderNotification(
      'Pengingat Tabungan Harian',
      'Sudah catat tabungan hari ini? Sisihkan sedikit hari ini agar target lebih cepat tercapai.',
      `lunasku-savings-${todayIso}`
    );
    if (ok) {
      localStorage.setItem(sentKey, 'true');
    }
    return ok;
  } catch {
    return false;
  }
}

