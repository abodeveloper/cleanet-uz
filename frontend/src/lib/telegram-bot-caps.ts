import type { UserRole } from '@/stores/auth-store';

/** Telegram bot imkoniyatlari — backend telegram-role.ts bilan mos. */
export type TelegramBotCaps = {
  notify: boolean;
  location: boolean;
  status: boolean;
  search: boolean;
  platform: boolean;
};

export function telegramBotCaps(role: UserRole | undefined | null): TelegramBotCaps {
  switch (role) {
    case 'super_admin':
      return {
        notify: true,
        location: false,
        status: true,
        search: false,
        platform: true,
      };
    case 'company_admin':
    case 'operator':
      return {
        notify: true,
        location: true,
        status: true,
        search: true,
        platform: false,
      };
    case 'driver':
      return {
        notify: true,
        location: true,
        status: true,
        search: true,
        platform: false,
      };
    case 'cashier':
      return {
        notify: true,
        location: false,
        status: true,
        search: true,
        platform: false,
      };
    case 'washer':
    case 'packager':
      return {
        notify: true,
        location: false,
        status: true,
        search: false,
        platform: false,
      };
    default:
      return {
        notify: true,
        location: false,
        status: false,
        search: false,
        platform: false,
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
> {
  const caps = telegramBotCaps(role);
  const keys: ReturnType<typeof telegramBenefitKeys> = [];
  if (caps.notify) keys.push('settings.telegram.benefitNotify');
  if (caps.location) keys.push('settings.telegram.benefitLocation');
  if (caps.status) keys.push('settings.telegram.benefitStatus');
  if (caps.search) keys.push('settings.telegram.benefitSearch');
  if (caps.platform) keys.push('settings.telegram.benefitPlatform');
  return keys;
}
