import { UserRole } from '../../common/enums';

/** AI yordamchidan foydalana oladigan rollar (chat, ovoz, ovozli suhbat). */
export const ASSISTANT_ROLES = [
  UserRole.SUPER_ADMIN,
  UserRole.COMPANY_ADMIN,
  UserRole.MANAGER,
  UserRole.OPERATOR,
  UserRole.CASHIER,
  UserRole.DRIVER,
  UserRole.WASHER,
  UserRole.PACKAGER,
  UserRole.ON_SITE_WASHER,
] as const;
