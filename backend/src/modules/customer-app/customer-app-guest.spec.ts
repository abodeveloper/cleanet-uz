import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { CustomerAppService } from './customer-app.service';

/**
 * Mehmon (raqamini ulashmagan) tokeni — faqat ochiq ma'lumot. U bilan
 * shaxsiy endpoint (`resolve`) ochilmasligi SHART: aks holda raqamsiz odam
 * birovning buyurtmasi, qarzi yoki manzilini ko'rardi.
 */
describe('Kabinet: mehmon tokeni', () => {
  const svc = Object.create(CustomerAppService.prototype) as CustomerAppService & Record<string, unknown>;
  const jwt = new JwtService({});
  Object.assign(svc, {
    jwt,
    access: { customerChannels: async () => ({ serve: true, newWork: true }) },
    features: { has: async () => true, withPlan: async (_c: string, s: unknown) => s },
    secret: 'sir:customer-app',
    guestSecret: 'sir:customer-app-guest',
    customerRepo: { count: async () => 1 },
  });
  const guest = () =>
    jwt.signAsync({ cid: 'co', chat: '42', guest: true }, { secret: 'sir:customer-app-guest', audience: 'customer-app-guest' });
  const customer = () =>
    jwt.signAsync({ sub: 'cu', cid: 'co', chat: '42' }, { secret: 'sir:customer-app', audience: 'customer-app' });

  it('mehmon tokeni shaxsiy endpointni ochmaydi', async () => {
    await expect(svc.resolve(`Bearer ${await guest()}`)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('ochiq endpoint uni mehmon deb taniydi', async () => {
    expect(await svc.resolveViewer(`Bearer ${await guest()}`)).toEqual({ kind: 'guest', companyId: 'co', chatId: '42' });
  });

  it('mijoz tokeni ochiq endpointda — mijoz', async () => {
    const v = await svc.resolveViewer(`Bearer ${await customer()}`);
    expect(v).toEqual({ kind: 'customer', ctx: { customerId: 'cu', companyId: 'co', chatId: '42', sessionId: null, selfId: 'cu', family: false } });
  });

  it('mijoz siri bilan imzolangan «mehmon» — mehmon emas (soxtalashtirib bo‘lmaydi)', async () => {
    const fake = await jwt.signAsync({ cid: 'co', chat: '42', guest: true }, { secret: 'sir:customer-app', audience: 'customer-app-guest' });
    await expect(svc.resolveViewer(`Bearer ${fake}`)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('arxivlangan / bekor qilingan korxona — mehmon ham, mijoz ham 401', async () => {
    const closed = Object.create(svc) as typeof svc;
    Object.assign(closed, { access: { customerChannels: async () => ({ serve: false, newWork: false }) } });
    await expect(closed.resolveViewer(`Bearer ${await guest()}`)).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(closed.resolveViewer(`Bearer ${await customer()}`)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('tokensiz — 401', async () => {
    await expect(svc.resolveViewer(undefined)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('AI suhbati: mehmon faqat yoqilganini biladi, suhbatning o‘zi yopiq', async () => {
    const home = (on: boolean) => {
      const s = Object.create(svc) as typeof svc;
      Object.assign(s, {
        companyRepo: { findOne: async () => ({ id: 'co', name: 'K', customerBotSettings: {} }) },
        companyClick: { isCheckoutReady: async () => false },
        smsGate: { promoOff: async () => true },
        ratingSummary: async () => null,
        aiChat: { isOn: async () => on },
      });
      return s.guestOverview('co', null, 'uz');
    };
    expect((await home(true)).aiChat).toBe(true);
    expect((await home(false)).aiChat).toBe(false);
    // `ai/chat` — `resolve` orqali: mehmon tokeni 401.
    await expect(svc.resolve(`Bearer ${await guest()}`)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
