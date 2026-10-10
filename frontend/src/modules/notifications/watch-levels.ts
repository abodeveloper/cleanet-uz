import type {
  MyNotificationPreferences,
  WatchLevelKey,
  WatchLevelSetting,
} from './types/notification.types';

/**
 * Shaxsiy bildirishnoma sozlamasi — web va mobil ulashadigan sof mantiq.
 *
 * Ekranda ikki o'chirgich emas, BITTA tanlov: «O'chiq / Faqat ilovada /
 * Telefonga ham». Ikki o'chirgich «ilovada o'chiq, telefonga yoniq» degan
 * ma'nosiz holatni tanlashga yo'l qo'yardi (server uni baribir o'chiradi).
 */
export type WatchMode = 'off' | 'app' | 'phone';

export const WATCH_MODES: readonly WatchMode[] = ['off', 'app', 'phone'];

export const WATCH_LEVEL_ORDER: readonly WatchLevelKey[] = [
  'problem',
  'workshop',
  'routine',
];

export function watchMode(value: { inApp: boolean; phone: boolean }): WatchMode {
  if (!value.inApp) return 'off';
  return value.phone ? 'phone' : 'app';
}

export function watchModeToPref(mode: WatchMode): {
  inApp: boolean;
  phone: boolean;
} {
  return { inApp: mode !== 'off', phone: mode === 'phone' };
}

/** Daraja rol defaultidan farq qiladimi («Odatiy holga qaytarish» uchun). */
export function isWatchLevelCustomized(level: WatchLevelSetting): boolean {
  return (
    level.inApp !== level.defaultInApp || level.phone !== level.defaultPhone
  );
}

/** Bitta daraja o'zgargandan keyin serverga yuboriladigan TO'LIQ holat. */
export function nextWatchPreferences(
  levels: WatchLevelSetting[],
  key: WatchLevelKey,
  mode: WatchMode,
): MyNotificationPreferences {
  const out: MyNotificationPreferences = {};
  for (const level of levels) {
    out[level.key] =
      level.key === key
        ? watchModeToPref(mode)
        : { inApp: level.inApp, phone: level.phone };
  }
  return out;
}

/** Hamma daraja — rol defaultiga. */
export function defaultWatchPreferences(
  levels: WatchLevelSetting[],
): MyNotificationPreferences {
  const out: MyNotificationPreferences = {};
  for (const level of levels) {
    out[level.key] = { inApp: level.defaultInApp, phone: level.defaultPhone };
  }
  return out;
}

/**
 * Sozlama kimga ko'rsatiladi: kuzatuvchi xabar oladigan rollar. Haydovchi,
 * yuvuvchi, qadoqlovchi faqat O'Z vazifasi haqida xabar oladi — u
 * o'chirilmaydi, ya'ni ularga bu ekran hech narsa bermasdi.
 */
const WATCHER_ROLES: readonly string[] = [
  'company_admin',
  'manager',
  'operator',
  'cashier',
];

export function canTuneWatchNotifications(
  role: string | null | undefined,
): boolean {
  return !!role && WATCHER_ROLES.includes(role);
}
