import { UserRole } from '../../common/enums';

export type StaffBotCaps = {
  location: boolean;
  status: boolean;
  search: boolean;
};

/** Role bo‘yicha bot imkoniyatlari. */
export function staffBotCaps(role: UserRole): StaffBotCaps {
  switch (role) {
    case UserRole.SUPER_ADMIN:
      return { location: false, status: true, search: false };
    case UserRole.COMPANY_ADMIN:
    case UserRole.OPERATOR:
      return { location: true, status: true, search: true };
    case UserRole.DRIVER:
      return { location: true, status: true, search: true };
    case UserRole.CASHIER:
      return { location: false, status: true, search: true };
    case UserRole.WASHER:
    case UserRole.PACKAGER:
      return { location: false, status: true, search: false };
    default:
      return { location: false, status: true, search: false };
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
};

export const STAFF_LOCATION_ROLES: UserRole[] = [
  UserRole.COMPANY_ADMIN,
  UserRole.OPERATOR,
  UserRole.DRIVER,
];
