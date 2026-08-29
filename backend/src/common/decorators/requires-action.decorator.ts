import { SetMetadata } from '@nestjs/common';
import type { CompanyActionCode } from '../permissions/action-permissions';

export const REQUIRES_ACTION_KEY = 'requiresAction';

/**
 * Endpointni korxona sozlaydigan amalga bog'laydi (`@Roles` o'rniga).
 * Ruxsat statik emas — `ActionPermissionGuard` uni korxona sozlamasidan o'qiydi.
 */
export const RequiresAction = (action: CompanyActionCode) =>
  SetMetadata(REQUIRES_ACTION_KEY, action);
