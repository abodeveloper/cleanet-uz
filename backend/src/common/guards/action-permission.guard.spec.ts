import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { UserRole } from '../enums';
import {
  MANAGER_GATE_KEY,
  REQUIRES_ACTION_KEY,
} from '../decorators/requires-action.decorator';
import { COMPANY_ACTIONS } from '../permissions/action-permissions';
import type { CompanyPermissionsService } from '../services/company-permissions.service';
import { ActionPermissionGuard } from './action-permission.guard';

function run(
  role: UserRole,
  meta: Record<string, string | undefined>,
  allowed: boolean,
) {
  const can = jest.fn().mockResolvedValue(allowed);
  const guard = new ActionPermissionGuard(
    {
      getAllAndOverride: (key: string) => meta[key],
    } as unknown as Reflector,
    { can } as unknown as CompanyPermissionsService,
  );
  const ctx = {
    getHandler: () => null,
    getClass: () => null,
    switchToHttp: () => ({
      getRequest: () => ({ user: { role, companyId: 'c1', userId: 'u1' } }),
    }),
  } as unknown as ExecutionContext;
  return { result: guard.canActivate(ctx), can };
}

describe('ActionPermissionGuard — @ManagerGate', () => {
  const gate = { [MANAGER_GATE_KEY]: COMPANY_ACTIONS.MANAGER_ORDERS };

  it('o‘chiq bo‘lsa menejer 403 oladi', async () => {
    await expect(run(UserRole.MANAGER, gate, false).result).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('rahbar yoqqan bo‘lsa menejer o‘tadi', async () => {
    await expect(run(UserRole.MANAGER, gate, true).result).resolves.toBe(true);
  });

  it('operator va haydovchi sozlamaga umuman qaramaydi', async () => {
    for (const role of [UserRole.OPERATOR, UserRole.DRIVER]) {
      const { result, can } = run(role, gate, false);
      await expect(result).resolves.toBe(true);
      expect(can).not.toHaveBeenCalled();
    }
  });

  it('@RequiresAction hamma rolda avvalgidek', async () => {
    const meta = { [REQUIRES_ACTION_KEY]: COMPANY_ACTIONS.LOSS_RESOLVE };
    await expect(run(UserRole.OPERATOR, meta, false).result).rejects.toThrow(
      ForbiddenException,
    );
  });
});
