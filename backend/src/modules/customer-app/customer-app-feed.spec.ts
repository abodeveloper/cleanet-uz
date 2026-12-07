import { CustomerAppService, feedTitleEn } from './customer-app.service';

/** Kabinet «Xabarlar»: birinchi kirish va yuborilgan so'rov ham lentada (2026-12-02). */
function service(recorded: unknown[]) {
  const svc = Object.create(CustomerAppService.prototype) as Record<
    string,
    unknown
  >;
  svc.access = { customerChannels: async () => ({ serve: true, newWork: true }) };
  svc.features = { has: async () => true, withPlan: async (_c: string, s: unknown) => s };
  svc.feed = {
    record: (_c: string, d: unknown) => Promise.resolve(void recorded.push(d)),
  };
  svc.profile = {
    setPrivacyConsent: () => Promise.resolve('ok'),
    setPromoSmsConsent: () => Promise.resolve('ok'),
  };
  return svc as unknown as CustomerAppService;
}

const ctx = {
  companyId: 'co',
  customerId: 'c1',
  selfId: 'c1',
  chatId: null,
  sessionId: 's',
};

it('maxfiylik roziligi — bir martalik «Xush kelibsiz» yozuvi', async () => {
  const recorded: { kind: string; customerId: string; dedupeKey: string }[] =
    [];
  await service(recorded).acceptPrivacy(ctx as never, false);
  expect(recorded).toHaveLength(1);
  expect(recorded[0]).toMatchObject({
    kind: 'welcome',
    customerId: 'c1',
    dedupeKey: 'welcome:co:c1',
  });
});

it('yuborilgan so‘rov — «qabul qilindi» yozuvi, so‘rov kaliti bilan', async () => {
  const recorded: { kind: string; dedupeKey: string }[] = [];
  const svc = service(recorded) as unknown as Record<string, unknown>;
  svc.companyRepo = {
    findOne: () =>
      Promise.resolve({ id: 'co', customerBotSettings: { ordering: true } }),
  };
  svc.customerRepo = {
    findOne: () =>
      Promise.resolve({
        id: 'c1',
        fullName: 'Aziza',
        phoneNumber: '+998901234567',
      }),
  };
  svc.requestServices = () => Promise.resolve({ services: [], orderType: null });
  svc.requests = {
    submit: () => Promise.resolve({ ok: true, requestId: 'r9' }),
  };
  await (svc as unknown as CustomerAppService).submitRequest(
    ctx as never,
    {
      fulfillmentMode: 'pickup',
      when: null,
    } as never,
  );
  expect(recorded).toEqual([
    expect.objectContaining({
      kind: 'received',
      customerId: 'c1',
      dedupeKey: 'req:r9:received',
    }),
  ]);
});

it('yangi turlarning inglizcha sarlavhasi bor', () => {
  expect(feedTitleEn('received', null)).toBe('Your request has been received');
  expect(feedTitleEn('welcome', null)).toBe('Welcome!');
});
