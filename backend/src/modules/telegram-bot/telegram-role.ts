import { UserRole } from '../../common/enums';

export type StaffBotCaps = {
  location: boolean;
  status: boolean;
  search: boolean;
  /** Joyida yuvuvchi: ochiq navbat / mening vazifalarim */
  onSiteTasks: boolean;
};

/** Role bo‘yicha bot imkoniyatlari. */
export function staffBotCaps(role: UserRole): StaffBotCaps {
  switch (role) {
    case UserRole.SUPER_ADMIN:
      return { location: false, status: true, search: false, onSiteTasks: false };
    case UserRole.COMPANY_ADMIN:
    case UserRole.OPERATOR:
      return { location: true, status: true, search: true, onSiteTasks: false };
    case UserRole.DRIVER:
      return { location: true, status: true, search: true, onSiteTasks: false };
    case UserRole.CASHIER:
      return { location: false, status: true, search: true, onSiteTasks: false };
    case UserRole.WASHER:
    case UserRole.PACKAGER:
      return { location: false, status: true, search: false, onSiteTasks: false };
    case UserRole.ON_SITE_WASHER:
      return { location: true, status: true, search: false, onSiteTasks: true };
    default:
      return { location: false, status: true, search: false, onSiteTasks: false };
  }
}

export const ROLE_LABEL_UZ: Record<UserRole, string> = {
  [UserRole.SUPER_ADMIN]: 'Super admin',
  [UserRole.COMPANY_ADMIN]: 'Korxona admini',
  [UserRole.OPERATOR]: 'Operator',
  [UserRole.CASHIER]: 'Kassir',
  [UserRole.DRIVER]: 'Haydovchi',
  [UserRole.WASHER]: 'Yuvuvchi',
  [UserRole.PACKAGER]: 'Qadoqlovchi',
  [UserRole.ON_SITE_WASHER]: 'Joyida yuvuvchi',
};

export const STAFF_LOCATION_ROLES: UserRole[] = [
  UserRole.COMPANY_ADMIN,
  UserRole.OPERATOR,
  UserRole.DRIVER,
  UserRole.ON_SITE_WASHER,
];
