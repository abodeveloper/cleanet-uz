import { PRIVACY_POLICY_VERSION } from './privacy-consent';
import {
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { CustomerAppService } from './customer-app.service';

/**
 * «Oila a'zosi» tokeni: `sub` — ko'rilayotgan karta, `self` — o'z kartasi.
 * Begona kartaga o'tib bo'lmaydi, bog'lanish yopilsa eski token o'ladi,
 * oila a'zosining kartasida profil va manzil o'zgarmaydi.
 */
describe('Kabinet: oila a‘zosi kartasi', () => {
  const svc = Object.create(
    CustomerAppService.prototype,
  ) as CustomerAppService & Record<string, unknown>;
  const jwt = new JwtService({});
  // Aziz (self) — Zuhra (mom) kartasini kuzatadi; begona kartani emas.
  let following = new Set(['mom']);
  let consented = true;
  Object.assign(svc, {
    jwt,
    access: { customerChannels: async () => ({ serve: true, newWork: true }) },
    features: { has: async () => true, withPlan: async (_c: string, s: unknown) => s },
    secret: 'sir:customer-app',
    guestSecret: 'sir:customer-app-guest',
    customerRepo: {
      count: async ({
        where,
      }: {
        where: { id: string; telegramChatId: string };
      }) => (where.id === 'self' && where.telegramChatId === '42' ? 1 : 0),
      // Shaxsiy ma'lumot roziligi — `self` uchun bor (`consented` o'chirsa yo'q).
      findOne: async ({ where }: { where: { id: string } }) =>
        where.id === 'self' ? { id: 'self', pdConsentVersion: consented ? PRIVACY_POLICY_VERSION : null } : null,
    },
    family: {
      canFollow: async (_co: string, self: string, id: string) =>
        self === id || following.has(id),
    },
  });
  const sign = (sub: string, self?: string) =>
    jwt.signAsync(
      { sub, cid: 'co', chat: '42', ...(self ? { self } : {}) },
      { secret: 'sir:customer-app', audience: 'customer-app' },
    );

  it('o‘z tokeni — oddiy karta; eski token (`self` yo‘q) ham ishlaydi', async () => {
    const ctx = await svc.resolve(`Bearer ${await sign('self')}`);
    expect(ctx).toMatchObject({
      customerId: 'self',
      selfId: 'self',
      family: false,
    });
  });

  it('rozilik yo‘q — shaxsiy endpoint yopiq (`CONSENT_REQUIRED`), `me`/rozilik yo‘li ochiq; oila kartasida ham O‘Z roziligi', async () => {
    consented = false;
    try {
      const token = `Bearer ${await sign('self')}`;
      await expect(svc.resolve(token)).rejects.toMatchObject({
        response: { code: 'CONSENT_REQUIRED' },
      });
      await expect(svc.resolve(token, { consentFree: true })).resolves.toMatchObject({ selfId: 'self' });
      // Onaning kartasi ko'rilsa ham — tekshiriladigan rozilik o'zining.
      await expect(svc.resolve(`Bearer ${await sign('mom', 'self')}`)).rejects.toMatchObject({
        response: { code: 'CONSENT_REQUIRED' },
      });
    } finally {
      consented = true;
    }
  });

  it('kuzatayotgan kartaga o‘tish — yangi token o‘sha kartani ochadi', async () => {
    const own = await svc.resolve(`Bearer ${await sign('self', 'self')}`);
    const { token } = await svc.switchCard(own, 'mom');
    const ctx = await svc.resolve(`Bearer ${token}`);
    expect(ctx).toMatchObject({
      customerId: 'mom',
      selfId: 'self',
      family: true,
      chatId: '42',
    });
    // Qaytish — o'z kartasi.
    const back = await svc.resolve(
      `Bearer ${(await svc.switchCard(ctx, 'self')).token}`,
    );
    expect(back.family).toBe(false);
  });

  it('begona kartaga o‘tib bo‘lmaydi', async () => {
    const own = await svc.resolve(`Bearer ${await sign('self', 'self')}`);
    await expect(svc.switchCard(own, 'stranger')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('soxta token (`sub` begona, `self` o‘ziniki) — 401', async () => {
    await expect(
      svc.resolve(`Bearer ${await sign('stranger', 'self')}`),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('bog‘lanish yopilsa — eski token o‘ladi', async () => {
    const token = await sign('mom', 'self');
    await svc.resolve(`Bearer ${token}`);
    following = new Set();
    await expect(svc.resolve(`Bearer ${token}`)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    following = new Set(['mom']);
  });

  it('oila a‘zosi kartasida profil va raqam o‘zgarmaydi', async () => {
    const ctx = await svc.resolve(`Bearer ${await sign('mom', 'self')}`);
    await expect(
      svc.updateProfile(ctx, { fullName: 'Boshqa' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(() => svc.startPhoneChange(ctx)).toThrow(ForbiddenException);
    expect(() => svc.assertOwnCard(ctx)).toThrow(ForbiddenException);
  });
});
