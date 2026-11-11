import { SetMetadata } from '@nestjs/common';
import type { CompanyActionCode } from '../permissions/action-permissions';

export const REQUIRES_ACTION_KEY = 'requiresAction';

/**
 * Endpointni korxona sozlaydigan amalga bog'laydi (`@Roles` o'rniga).
 * Ruxsat statik emas — `ActionPermissionGuard` uni korxona sozlamasidan o'qiydi.
 */
export const RequiresAction = (action: CompanyActionCode) =>
  SetMetadata(REQUIRES_ACTION_KEY, action);

export const MANAGER_GATE_KEY = 'managerGate';

/**
 * FAQAT menejerni korxonaning «Menejer huquqlari» sozlamasi bilan cheklaydi.
 * Boshqa rollar uchun endpoint `@Roles` bo'yicha ishlayveradi — shuning uchun
 * bir xil amal operator, haydovchi va boshqalarda buzilmaydi.
 */
export const ManagerGate = (action: CompanyActionCode) =>
  SetMetadata(MANAGER_GATE_KEY, action);
