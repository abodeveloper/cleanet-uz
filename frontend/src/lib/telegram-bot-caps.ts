import type { UserRole } from '@/stores/auth-store';

/** Telegram bot imkoniyatlari — backend telegram-role.ts bilan mos. */
export type TelegramBotCaps = {
  notify: boolean;
  location: boolean;
  status: boolean;
  search: boolean;
  platform: boolean;
  onSiteTasks: boolean;
};

export function telegramBotCaps(role: UserRole | undefined | null): TelegramBotCaps {
  switch (role) {
    // Super admin korxonaga tegishli emas: buyurtma/mijoz so‘rovlari ham,
    // ishga oid bildirishnomalar ham company_id bo‘yicha ishlaydi. Unga
    // faqat platforma test xabari keladi.
    case 'super_admin':
      return {
        notify: false,
        location: false,
        status: false,
        search: false,
        platform: true,
        onSiteTasks: false,
      };
    case 'company_admin':
    case 'manager':
    case 'operator':
      return {
        notify: true,
        location: true,
        status: true,
        search: true,
        platform: false,
        onSiteTasks: false,
      };
    case 'driver':
      return {
        notify: true,
        location: true,
        status: true,
        search: true,
        platform: false,
        onSiteTasks: false,
      };
    case 'cashier':
      return {
        notify: true,
        location: false,
        status: true,
        search: true,
        platform: false,
        onSiteTasks: false,
      };
    case 'washer':
    case 'packager':
      return {
        notify: true,
        location: false,
        status: true,
        search: false,
        platform: false,
        onSiteTasks: false,
      };
    case 'on_site_washer':
      return {
        notify: true,
        location: true,
        status: true,
        search: false,
        platform: false,
        onSiteTasks: true,
      };
    default:
      return {
        notify: true,
        location: false,
        status: false,
        search: false,
        platform: false,
        onSiteTasks: false,
      };
  }
}

export function telegramBenefitKeys(
  role: UserRole | undefined | null,
): Array<
  | 'settings.telegram.benefitNotify'
  | 'settings.telegram.benefitLocation'
  | 'settings.telegram.benefitStatus'
  | 'settings.telegram.benefitSearch'
  | 'settings.telegram.benefitPlatform'
  | 'settings.telegram.benefitBotHealth'
  | 'settings.telegram.benefitOnSiteTasks'
> {
  const caps = telegramBotCaps(role);
  const keys: ReturnType<typeof telegramBenefitKeys> = [];
  if (caps.notify) keys.push('settings.telegram.benefitNotify');
  if (caps.location) keys.push('settings.telegram.benefitLocation');
  if (caps.status) keys.push('settings.telegram.benefitStatus');
  if (caps.search) keys.push('settings.telegram.benefitSearch');
  if (caps.platform) {
    keys.push('settings.telegram.benefitPlatform');
    keys.push('settings.telegram.benefitBotHealth');
  }
  if (caps.onSiteTasks) keys.push('settings.telegram.benefitOnSiteTasks');
  return keys;
}
