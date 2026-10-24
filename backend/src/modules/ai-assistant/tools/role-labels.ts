import { UserRole } from '../../../common/enums';

/** Prompt va ma'lumot matnidagi lavozim nomlari (o‘zbekcha). */
export const ROLE_LABELS: Record<UserRole, string> = {
  [UserRole.SUPER_ADMIN]: 'Platforma super admini',
  [UserRole.COMPANY_ADMIN]: 'Korxona administratori',
  [UserRole.MANAGER]: 'Menejer',
  [UserRole.OPERATOR]: 'Operator',
  [UserRole.CASHIER]: 'Kassir',
  [UserRole.DRIVER]: 'Haydovchi',
  [UserRole.WASHER]: 'Yuvuvchi',
  [UserRole.PACKAGER]: 'Qadoqlovchi',
  [UserRole.ON_SITE_WASHER]: 'Joyida yuvuvchi',
};
