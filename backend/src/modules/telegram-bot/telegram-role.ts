import { UserRole } from '../../common/enums';

export type StaffBotCaps = {
  /** Ishga oid bildirishnomalar shu chatga keladimi */
  notify: boolean;
  location: boolean;
  status: boolean;
  search: boolean;
  /** Joyida yuvuvchi: ochiq navbat / mening vazifalarim */
  onSiteTasks: boolean;
  /** Platforma boshqaruvchisi: test xabar va bot sog‘ligi */
  platform: boolean;
};

/**
 * Role bo‘yicha bot imkoniyatlari.
 *
 * Super admin korxonaga tegishli emas: unga buyurtma/mijoz so‘rovlari ham,
 * ishga oid bildirishnomalar ham bormaydi (ikkalasi ham company_id bo‘yicha
 * ishlaydi). Unga faqat platforma test xabari keladi.
 */
export function staffBotCaps(role: UserRole): StaffBotCaps {
  switch (role) {
    case UserRole.SUPER_ADMIN:
      return {
        notify: false,
        location: false,
        status: false,
        search: false,
        onSiteTasks: false,
        platform: true,
      };
    case UserRole.COMPANY_ADMIN:
    case UserRole.MANAGER:
    case UserRole.OPERATOR:
      return {
        notify: true,
        location: true,
        status: true,
        search: true,
        onSiteTasks: false,
        platform: false,
      };
    case UserRole.DRIVER:
      return {
        notify: true,
        location: true,
        status: true,
        search: true,
        onSiteTasks: false,
        platform: false,
      };
    case UserRole.CASHIER:
      return {
        notify: true,
        location: false,
        status: true,
        search: true,
        onSiteTasks: false,
        platform: false,
      };
    case UserRole.WASHER:
    case UserRole.PACKAGER:
      return {
        notify: true,
        location: false,
        status: true,
        search: false,
        onSiteTasks: false,
        platform: false,
      };
    case UserRole.ON_SITE_WASHER:
      return {
        notify: true,
        location: true,
        status: true,
        search: false,
        onSiteTasks: true,
        platform: false,
      };
    default:
      return {
        notify: true,
        location: false,
        status: true,
        search: false,
        onSiteTasks: false,
        platform: false,
      };
  }
}

export const ROLE_LABEL_UZ: Record<UserRole, string> = {
  [UserRole.SUPER_ADMIN]: 'Super admin',
  [UserRole.COMPANY_ADMIN]: 'Korxona admini',
  [UserRole.MANAGER]: 'Menejer',
  [UserRole.OPERATOR]: 'Operator',
  [UserRole.CASHIER]: 'Kassir',
  [UserRole.DRIVER]: 'Haydovchi',
  [UserRole.WASHER]: 'Yuvuvchi',
  [UserRole.PACKAGER]: 'Qadoqlovchi',
  [UserRole.ON_SITE_WASHER]: 'Joyida yuvuvchi',
};

export const STAFF_LOCATION_ROLES: UserRole[] = [
  UserRole.COMPANY_ADMIN,
  UserRole.MANAGER,
  UserRole.OPERATOR,
  UserRole.DRIVER,
  UserRole.ON_SITE_WASHER,
];
