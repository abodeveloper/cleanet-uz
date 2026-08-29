import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  SubscriptionAccessMode,
  SubscriptionSeverity,
  SubscriptionState,
  UserRole,
} from '../enums';
import { SubscriptionBlockedException } from '../exceptions/subscription-blocked.exception';
import { CompanyAccessService } from '../services/company-access.service';
import { SubscriptionSnapshot } from '../subscription/subscription-access';
import { CompanySubscriptionGuard } from './company-subscription.guard';

function snapshot(mode: SubscriptionAccessMode): SubscriptionSnapshot {
  return {
    state:
      mode === SubscriptionAccessMode.FULL
        ? SubscriptionState.ACTIVE
        : SubscriptionState.EXPIRED,
    mode,
    severity:
      mode === SubscriptionAccessMode.FULL
        ? SubscriptionSeverity.NONE
        : SubscriptionSeverity.CRITICAL,
    expiresAt: null,
    graceEndsAt: null,
    daysLeft: null,
    message: 'test',
    isUnlimited: false,
    frozenDaysLeft: null,
  };
}

function context(
  method: string,
  user: { role: UserRole; companyId: string | null } | undefined,
): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ method, user }) }),
    getHandler: () => () => undefined,
    getClass: () => class {},
  } as unknown as ExecutionContext;
}

describe('CompanySubscriptionGuard', () => {
  let access: jest.Mocked<Pick<CompanyAccessService, 'getSnapshot' | 'getSupportContacts'>>;
  let metadata: Record<string, boolean>;
  let guard: CompanySubscriptionGuard;

  const admin = { role: UserRole.COMPANY_ADMIN, companyId: 'c1' };

  beforeEach(() => {
    metadata = {};
    access = {
      getSnapshot: jest.fn(),
      getSupportContacts: jest.fn().mockResolvedValue({
        supportPhone: null,
        salesPhone: null,
        contactTelegram: null,
      }),
    };
    const reflector = {
      getAllAndOverride: (key: string) => metadata[key],
    } as unknown as Reflector;
    guard = new CompanySubscriptionGuard(
      reflector,
      access as unknown as CompanyAccessService,
    );
  });

  it('to‘liq ruxsatda hamma so‘rovni o‘tkazadi', async () => {
    access.getSnapshot.mockResolvedValue(snapshot(SubscriptionAccessMode.FULL));

    await expect(guard.canActivate(context('POST', admin))).resolves.toBe(true);
  });

  describe('faqat ko‘rish rejimi', () => {
    beforeEach(() => {
      access.getSnapshot.mockResolvedValue(
        snapshot(SubscriptionAccessMode.READ_ONLY),
      );
    });

    it('GET o‘tadi — ma‘lumot ko‘rinib turishi kerak', async () => {
      await expect(guard.canActivate(context('GET', admin))).resolves.toBe(
        true,
      );
    });

    it.each(['POST', 'PATCH', 'PUT', 'DELETE'])(
      '%s 402 bilan to‘xtaydi',
      async (method) => {
        await expect(guard.canActivate(context(method, admin))).rejects.toThrow(
          SubscriptionBlockedException,
        );
      },
    );
  });

  it('to‘liq blokda GET ham to‘xtaydi', async () => {
    access.getSnapshot.mockResolvedValue(
      snapshot(SubscriptionAccessMode.BLOCKED),
    );

    await expect(guard.canActivate(context('GET', admin))).rejects.toThrow(
      SubscriptionBlockedException,
    );
  });

  it('super admin hech qachon bloklanmaydi', async () => {
    await expect(
      guard.canActivate(
        context('POST', { role: UserRole.SUPER_ADMIN, companyId: null }),
      ),
    ).resolves.toBe(true);
    expect(access.getSnapshot).not.toHaveBeenCalled();
  });

  it('ochiq (public) yo‘l tekshirilmaydi', async () => {
    metadata.isPublic = true;

    await expect(guard.canActivate(context('POST', admin))).resolves.toBe(true);
    expect(access.getSnapshot).not.toHaveBeenCalled();
  });

  it('@AllowWhenLocked qo‘yilgan yo‘l blokda ham ishlaydi', async () => {
    metadata.allowWhenLocked = true;

    await expect(guard.canActivate(context('POST', admin))).resolves.toBe(true);
    expect(access.getSnapshot).not.toHaveBeenCalled();
  });
});
