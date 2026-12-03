import { CustomerBotRequestService } from './customer-bot-request.service';

/**
 * Bekor qilingan so'rov Kabinet «Xabarlar» iga tushadi — botdan ham,
 * Kabinetdan ham (ikkalasi `cancelByCustomer` orqali), 2026-12-03.
 */
function service(affected: number, recorded: unknown[]) {
  const svc = Object.create(CustomerBotRequestService.prototype) as Record<
    string,
    unknown
  >;
  svc.requestRepo = { update: () => Promise.resolve({ affected }) };
  svc.feed = {
    record: (_c: string, d: unknown) => Promise.resolve(void recorded.push(d)),
  };
  return svc as unknown as CustomerBotRequestService;
}

it('bekor qilingan so‘rov — lentada «bekor qilindi» yozuvi', async () => {
  const recorded: unknown[] = [];
  const ok = await service(1, recorded).cancelByCustomer('co', 'c1', 'r9');
  expect(ok).toBe(true);
  expect(recorded).toEqual([
    expect.objectContaining({
      kind: 'request',
      customerId: 'c1',
      dedupeKey: 'req:r9:cancelled',
    }),
  ]);
});

it('so‘rov topilmasa — lentaga hech narsa yozilmaydi', async () => {
  const recorded: unknown[] = [];
  const ok = await service(0, recorded).cancelByCustomer('co', 'c1', 'r9');
  expect(ok).toBe(false);
  expect(recorded).toHaveLength(0);
});
