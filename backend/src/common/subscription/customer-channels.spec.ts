import { NotFoundException } from '@nestjs/common';
import { SubscriptionAccessMode } from '../enums';
import { CompanyAccessService } from '../services/company-access.service';
import {
  customerChannelAccess,
  withCustomerChannels,
} from './customer-channels';

describe('customerChannelAccess — mijoz kanallari obunaga bo‘ysunadi', () => {
  it('FULL: hammasi ochiq', () => {
    expect(customerChannelAccess(SubscriptionAccessMode.FULL)).toEqual({
      serve: true,
      newWork: true,
    });
  });

  it('READ_ONLY (muddat tugagan / to‘xtatilgan): boshlangan ish davom etadi, yangi ish yo‘q', () => {
    expect(customerChannelAccess(SubscriptionAccessMode.READ_ONLY)).toEqual({
      serve: true,
      newWork: false,
    });
  });

  it('BLOCKED (arxiv / bekor): kanallar jim', () => {
    expect(customerChannelAccess(SubscriptionAccessMode.BLOCKED)).toEqual({
      serve: false,
      newWork: false,
    });
  });
});

describe('withCustomerChannels', () => {
  const settings = {
    ordering: true,
    rating: true,
    ai: { enabled: true, faq: [] },
  };

  it('yangi ish yopiq — buyurtma va AI o‘chiq, qolgani va saqlangan qiymat o‘zgarmaydi', () => {
    const out = withCustomerChannels(settings, { serve: true, newWork: false });
    expect(out).toEqual({
      ordering: false,
      rating: true,
      ai: { enabled: false, faq: [] },
    });
    expect(settings.ordering).toBe(true);
    expect(settings.ai.enabled).toBe(true);
  });

  it('obuna to‘liq — sozlama o‘zicha', () => {
    expect(withCustomerChannels(settings, { serve: true, newWork: true })).toBe(
      settings,
    );
  });
});

describe('CompanyAccessService.customerChannels', () => {
  const make = (opts: {
    platform?: boolean;
    mode?: SubscriptionAccessMode;
    missing?: boolean;
  }) => {
    const svc = new CompanyAccessService(
      {} as never,
      {} as never,
      { isPlatform: async () => opts.platform === true } as never,
    );
    jest.spyOn(svc, 'getSnapshot').mockImplementation(async () => {
      if (opts.missing) throw new NotFoundException();
      return { mode: opts.mode } as never;
    });
    return svc;
  };

  it('platformaning o‘z korxonasi obunasiz ochiq', async () => {
    const svc = make({ platform: true, mode: SubscriptionAccessMode.BLOCKED });
    expect(await svc.customerChannels('p')).toEqual({
      serve: true,
      newWork: true,
    });
  });

  it('muddati tugagan korxona — yangi ish yopiq', async () => {
    const svc = make({ mode: SubscriptionAccessMode.READ_ONLY });
    expect(await svc.customerChannels('c')).toEqual({
      serve: true,
      newWork: false,
    });
  });

  it('yo‘q korxona — yopiq', async () => {
    const svc = make({ missing: true });
    expect(await svc.customerChannels('x')).toEqual({
      serve: false,
      newWork: false,
    });
  });
});
