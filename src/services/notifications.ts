import { getMessaging, getToken, isSupported, MessagePayload, onMessage } from 'firebase/messaging';
import { getStoredLanguage, Language, translations } from '../i18n/translations';
import { Appointment, ArtistProfile } from '../types/booking';
import { formatDateLocalized } from '../utils/yerevanTime';
import { app } from './firebase';

export const OWNER_VAPID_KEY =
  'BHUg_ViCe37Yd5ODmEf-zkfXTHXnddW-v569OZqfkLwKYHiqoIhfSHXAsNp8F3vKAeSG4CykNgAls-yoeB3JZg8';

export type BrowserNotificationPermission = NotificationPermission | 'unsupported';

export function getBrowserNotificationPermission(): BrowserNotificationPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function showNativeNotification(
  title: string,
  options: NotificationOptions
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  try {
    new Notification(title, options);
    return true;
  } catch {
    // Some mobile browsers require notifications to be shown via an active ServiceWorker registration
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.showNotification(title, options);
          return true;
        }
      }
    } catch {
      // ignore fallback errors
    }
    return false;
  }
}

export async function notifyCustomerBookingConfirmed(
  appointment: Appointment,
  profile: ArtistProfile,
  lang: Language = getStoredLanguage()
): Promise<void> {
  const t = translations[lang].notifications;
  const serviceNames = appointment.services.map((s) => s.name).join(', ');
  const formattedDate = formatDateLocalized(appointment.date, lang);

  await showNativeNotification(t.customerConfirmedTitle(profile.name), {
    body: t.customerConfirmedBody(formattedDate, appointment.time, serviceNames),
    tag: `booking-confirmed-${appointment.id}`,
  });
}

export function playGentleChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const notes = [
      { freq: 880, start: now, duration: 0.22 },
      { freq: 1174.66, start: now + 0.14, duration: 0.34 },
    ];

    notes.forEach(({ freq, start, duration }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.11, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    });

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Ignore audio context autoplay errors
  }
}

export async function notifyOwnerNewAppointment(
  appointment: Appointment,
  lang: Language = getStoredLanguage()
): Promise<void> {
  playGentleChime();

  const t = translations[lang].notifications;
  const serviceNames = appointment.services.map((s) => s.name).join(', ');
  const formattedDate = formatDateLocalized(appointment.date, lang);

  await showNativeNotification(t.ownerNewTitle(appointment.customerName), {
    body: t.ownerNewBody(formattedDate, appointment.time, serviceNames),
    tag: `owner-appointment-${appointment.id}`,
  });
}

export interface EnablePushResult {
  ok: boolean;
  token?: string;
  error?: string;
}

export async function enableOwnerWebPushToken(
  lang: Language = getStoredLanguage()
): Promise<EnablePushResult> {
  const t = translations[lang].notifications;

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      ok: false,
      error: t.unsupportedBrowser,
    };
  }

  const supported = await isSupported().catch(() => false);
  if (!supported || !('serviceWorker' in navigator)) {
    return {
      ok: false,
      error: t.unsupportedPush,
    };
  }

  const permission = await requestBrowserNotificationPermission();
  if (permission !== 'granted') {
    return {
      ok: false,
      error: t.permissionDenied,
    };
  }

  try {
    const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    await navigator.serviceWorker.ready;

    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey: OWNER_VAPID_KEY,
      serviceWorkerRegistration: registration,
    });

    if (!token) {
      return {
        ok: false,
        error: t.tokenError,
      };
    }

    return { ok: true, token };
  } catch {
    return {
      ok: false,
      error: t.pushSetupError,
    };
  }
}

export async function subscribeForegroundPushMessages(
  onPayload: (payload: MessagePayload) => void
): Promise<() => void> {
  const supported = await isSupported().catch(() => false);
  if (!supported) return () => {};
  try {
    const messaging = getMessaging(app);
    return onMessage(messaging, onPayload);
  } catch {
    return () => {};
  }
}
