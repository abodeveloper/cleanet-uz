import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '../enums';
import { COMPANY_ACTIONS } from '../permissions/action-permissions';
import { REQUIRES_ACTION_KEY } from '../decorators/requires-action.decorator';
import { CompanyPermissionsService } from '../services/company-permissions.service';
import { ActionPermissionGuard } from './action-permission.guard';

function contextFor(user: unknown): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
    getHandler: () => undefined,
    getClass: () => undefined,
  } as unknown as ExecutionContext;
}

describe('ActionPermissionGuard', () => {
  const admin = {
    userId: 'u1',
    role: UserRole.COMPANY_ADMIN,
    companyId: 'c1',
  };
  const washer = { userId: 'u2', role: UserRole.WASHER, companyId: 'c1' };

  function build(action: string | undefined, allowed: boolean) {
    const reflector = {
      getAllAndOverride: (key: string) =>
        key === REQUIRES_ACTION_KEY ? action : undefined,
    } as unknown as Reflector;
    const permissions = {
      can: jest.fn().mockResolvedValue(allowed),
    } as unknown as CompanyPermissionsService;
    return {
      guard: new ActionPermissionGuard(reflector, permissions),
      permissions,
    };
  }

  it('amal belgilanmagan endpointga aralashmaydi', async () => {
    const { guard, permissions } = build(undefined, false);
    await expect(guard.canActivate(contextFor(washer))).resolves.toBe(true);
    expect(permissions.can).not.toHaveBeenCalled();
  });

  it('ruxsat bo‘lsa o‘tkazadi', async () => {
    const { guard } = build(COMPANY_ACTIONS.INTAKE_CONFIRM, true);
    await expect(guard.canActivate(contextFor(washer))).resolves.toBe(true);
  });

  it('ruxsat bo‘lmasa 403 beradi', async () => {
    const { guard } = build(COMPANY_ACTIONS.INTAKE_CONFIRM, false);
    await expect(guard.canActivate(contextFor(washer))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('korxona sozlamasini aynan foydalanuvchi korxonasi bo‘yicha so‘raydi', async () => {
    const { guard, permissions } = build(COMPANY_ACTIONS.INTAKE_CONFIRM, true);
    await guard.canActivate(contextFor(admin));
    expect(permissions.can).toHaveBeenCalledWith(
      'c1',
      'u1',
      UserRole.COMPANY_ADMIN,
      COMPANY_ACTIONS.INTAKE_CONFIRM,
    );
  });

  it('korxona konteksti yo‘q bo‘lsa o‘tkazmaydi', async () => {
    const { guard } = build(COMPANY_ACTIONS.INTAKE_CONFIRM, true);
    await expect(
      guard.canActivate(contextFor({ userId: 'u3', role: UserRole.WASHER })),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
