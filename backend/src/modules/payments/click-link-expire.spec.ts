import { readFileSync } from 'fs';
import { join } from 'path';
import { OrderLifecycleStatus, PaymentStatus } from '../../common/enums';
import { CLICK_LINK_MAX_AGE_DAYS, PaymentsService } from './payments.service';

/**
 * Onlayn Click havolasi SOAT bo'yicha emas, KERAK BO'LMAY QOLGANDA yopiladi.
 *
 * Ilgari korxona sozlamasi (60 daqiqa) bilan yopilardi: botga/SMS'ga
 * yuborilgan havola 61-daqiqada Click'da «to'lov topilmadi» bo'lardi, joyida
 * esa naqd olingandan keyin ham bir soat ishlab, ikki marta to'lovga yo'l
 * qo'yardi (Prepare faqat «summa havoladagiga tengmi» ni tekshirardi).
 */
function harness(over: {
  payment?: Record<string, unknown>;
  order?: Record<string, unknown>;
  candidates?: Record<string, unknown>[];
}) {
  const payment = {
    id: 'p1',
    orderId: 'o1',
    companyId: 'c1',
    amount: '100000.00',
    status: PaymentStatus.PENDING,
    externalProvider: 'click',
    externalPrepareId: null,
    createdAt: new Date(),
    ...over.payment,
  };
  const order = {
    id: 'o1',
    status: OrderLifecycleStatus.PACKAGED,
    totalAmount: '100000',
    paidAmount: '0',
    waivedAmount: '0',
    items: [{ service: { unitType: 'piece' }, area: null }],
    ...over.order,
  };
  const svc = Object.create(PaymentsService.prototype) as PaymentsService;
  const expired: { id: string; reason: string }[] = [];
  Object.assign(svc, {
    paymentRepo: {
      findOne: async () => payment,
      find: async () => over.candidates ?? [payment],
    },
    orderRepo: { findOne: async () => order },
    waiverRequests: {
      orderRemainingBalance: (o: typeof order) =>
        Math.max(0, Number(o.totalAmount) - Number(o.paidAmount) - Number(o.waivedAmount)),
    },
    withPaymentTenant: (_c: string, fn: () => Promise<unknown>) => fn(),
    expireOneClickPayment: async (id: string, reason: string) => {
      expired.push({ id, reason });
      return true;
    },
  });
  return { svc, expired };
}

describe('Click havola — kerak bo\'lmay qolganda yopiladi', () => {
  it('qoldiq havoladan kam (naqd olingan) — yopiladi, ortiqcha to\'lov yo\'q', async () => {
    const { svc, expired } = harness({ order: { paidAmount: '50000' } });
    expect(await svc.voidUnpayableClick('p1')).toBe(true);
    expect(expired).toEqual([{ id: 'p1', reason: 'not_payable' }]);
  });

  it('buyurtma bekor — yopiladi', async () => {
    const { svc } = harness({ order: { status: OrderLifecycleStatus.CANCELLED } });
    expect(await svc.voidUnpayableClick('p1')).toBe(true);
  });

  it('qoldiq yetarli — havola ishlayveradi (soat o\'tsa ham)', async () => {
    const { svc, expired } = harness({
      payment: { createdAt: new Date(Date.now() - 5 * 3600_000) },
    });
    expect(await svc.voidUnpayableClick('p1')).toBe(false);
    expect(expired).toEqual([]);
  });

  it('narx hali noma\'lum (o\'lchanmagan gilam) — avans erkin', async () => {
    const { svc } = harness({
      payment: { amount: '300000.00' },
      order: { totalAmount: '0', items: [{ service: { unitType: 'sq_meter' }, area: null }] },
    });
    expect(await svc.voidUnpayableClick('p1')).toBe(false);
  });

  it(`${CLICK_LINK_MAX_AGE_DAYS} kundan eski — axlat sifatida yopiladi`, async () => {
    const old = { createdAt: new Date(Date.now() - (CLICK_LINK_MAX_AGE_DAYS + 1) * 86_400_000) };
    const { svc, expired } = harness({ payment: old, candidates: [{ id: 'p1', companyId: 'c1', externalPrepareId: null, ...old }] });
    const res = await svc.expireStaleClickPayments();
    expect(res.cancelled).toBe(1);
    expect(expired[0].reason).toBe('expired');
  });

  it('Prepare bor — tegilmaydi (pul olingan bo\'lishi mumkin)', async () => {
    const row = { id: 'p1', companyId: 'c1', externalPrepareId: '21', createdAt: new Date(Date.now() - 10 * 86_400_000) };
    const { svc, expired } = harness({ candidates: [row] });
    const res = await svc.expireStaleClickPayments();
    expect(res).toEqual({ cancelled: 0, unresolved: 1 });
    expect(expired).toEqual([]);
  });

  it('Click Prepare ham shu tekshiruvdan o\'tadi; korxona sozlamasi yo\'q', () => {
    const webhook = readFileSync(join(__dirname, '..', 'click', 'click-webhook.service.ts'), 'utf8');
    const prepare = webhook.slice(webhook.indexOf('private async preparePayment('), webhook.indexOf('private async completePayment('));
    expect(prepare).toMatch(/voidUnpayableClick[\s\S]*?TRANSACTION_CANCELLED/);
    const timings = readFileSync(join(__dirname, '..', '..', 'common', 'settings', 'timing-rules.ts'), 'utf8');
    expect(timings).not.toContain('click_link_minutes');
    const scheduler = readFileSync(join(__dirname, 'payment-scheduler.service.ts'), 'utf8');
    expect(scheduler).toContain('EVERY_10_MINUTES');
    expect(scheduler).toContain('expireStaleClickPayments');
  });

  it('yakuniy Click (ORDER) havolasini ham bekor qilish mumkin', () => {
    // Ilgari cancelAdvance faqat ADVANCE ni qabul qilardi — yetkazishda
    // ochilgan havolani o‘chirish «Bu to‘lov avans emas» deb yiqilardi.
    const service = readFileSync(
      join(__dirname, 'payments.service.ts'),
      'utf8',
    );
    const loadFn = service.slice(
      service.indexOf('private async loadEditableAdvance'),
      service.indexOf('async updateAdvance('),
    );
    expect(loadFn).toContain('PaymentType.ORDER');
    expect(loadFn).toContain('allowOnlineCancel');
    expect(loadFn).toMatch(/cancelOnlineOrder|isOnlineOrder/);

    const cancelFn = service.slice(
      service.indexOf('async cancelAdvance('),
      service.indexOf('private async sumCollectedPaymentAmounts'),
    );
    expect(cancelFn).toContain('payment.type === PaymentType.ADVANCE');
    expect(cancelFn).not.toMatch(/advance:\s*true/);
  });

  it('qarzga yopishda Prepare-siz yakuniy Click havolasi yopiladi', () => {
    // Aks holda: qarz + ishlaydigan havola — mijoz to‘lasa chalkashlik.
    const service = readFileSync(
      join(__dirname, 'payments.service.ts'),
      'utf8',
    );
    expect(service).toContain('cancelUnpreparedOnlineOrderClicks');
    expect(service).toContain('closedAsDebt: true');
    // Prepare bor — tegilmasin (mijoz Click’da to‘layotgan bo‘lishi mumkin).
    const helper = service.slice(
      service.indexOf('cancelUnpreparedOnlineOrderClicks'),
      service.indexOf('async confirmClickPayment'),
    );
    expect(helper).toContain('externalPrepareId != null');
    expect(helper).toContain('PaymentType.ORDER');
  });
});

/**
 * Naqd avans yozilgach ochiq havola QOLDIQQA MOSLANADI — jimgina yopilib
 * qolmaydi. Aralash avans ketma-ket to'lovlar: avval havola, keyin naqd.
 */
describe('naqd olingach Click havolasi qoldiqqa moslanadi', () => {
  function fit(links: Record<string, unknown>[], order: Record<string, unknown> = {}) {
    const svc = Object.create(PaymentsService.prototype) as PaymentsService;
    const saved: Record<string, unknown>[] = [];
    const logs: Record<string, unknown>[] = [];
    Object.assign(svc, {
      waiverRequests: {
        sumPendingForOrder: async () => 0,
        orderRemainingBalance: (o: { totalAmount: string; paidAmount: string }) =>
          Math.max(0, Number(o.totalAmount) - Number(o.paidAmount)),
      },
      activityLogService: { log: async (e: Record<string, unknown>) => logs.push(e) },
    });
    const manager = {
      find: async () => links,
      save: async (row: Record<string, unknown>) => saved.push({ ...row }),
    };
    const fullOrder = {
      id: 'o1',
      companyId: 'c1',
      totalAmount: '300000',
      paidAmount: '150000',
      items: [{ service: { unitType: 'piece' }, area: null }],
      ...order,
    };
    const run = () =>
      (svc as unknown as {
        fitClickLinksToBalance: (m: unknown, o: unknown, a: unknown) => Promise<unknown>;
      }).fitClickLinksToBalance(manager, fullOrder, { userId: 'u1', role: 'driver' });
    return { run, saved, logs };
  }
  const link = (over: Record<string, unknown> = {}) => ({
    id: 'p1',
    amount: '200000.00',
    type: 'advance',
    status: PaymentStatus.PENDING,
    externalPrepareId: null,
    ...over,
  });

  it('havola qoldiqdan katta — summasi qoldiqqa kamaytiriladi, yopilmaydi', async () => {
    const { run, saved, logs } = fit([link()]);
    expect(await run()).toEqual([{ paymentId: 'p1', from: '200000.00', to: '150000.00' }]);
    expect(saved[0]).toMatchObject({ amount: '150000.00', status: PaymentStatus.PENDING });
    expect((logs[0] as { metadata: Record<string, unknown> }).metadata).toMatchObject({
      fittedToCash: true,
      edited: true,
      oldAmount: '200000.00',
    });
  });

  it('qoldiq qolmadi — havola yopiladi', async () => {
    const { run, saved } = fit([link()], { paidAmount: '300000' });
    expect(await run()).toEqual([{ paymentId: 'p1', from: '200000.00', to: null }]);
    expect(saved[0]).toMatchObject({ status: PaymentStatus.REJECTED });
  });

  it('havola sig‘adi — tegilmaydi', async () => {
    const { run, saved } = fit([link({ amount: '100000.00' })]);
    expect(await run()).toEqual([]);
    expect(saved).toEqual([]);
  });

  it('mijoz havolani ochgan (Prepare) — naqd qoldiqdan oshsa rad etiladi', async () => {
    const { run } = fit([link({ externalPrepareId: '42' })]);
    await expect(run()).rejects.toThrow(/Click havolasini ochgan/);
  });

  it('narx noma‘lum avans — havolaga tegilmaydi', async () => {
    const { run, saved } = fit([link()], {
      totalAmount: '0',
      items: [{ service: { unitType: 'sq_meter' }, area: null }],
    });
    expect(await run()).toEqual([]);
    expect(saved).toEqual([]);
  });

  it('naqd avans va uning tahriri moslashni chaqiradi', () => {
    const src = readFileSync(join(__dirname, 'payments.service.ts'), 'utf8');
    const collect = src.slice(src.indexOf('  async collectAdvance('), src.indexOf('  private async assertAdvanceCollectionWindow('));
    expect(collect).toContain('fitClickLinksToBalance(');
    const update = src.slice(src.indexOf('  async updateAdvance('), src.indexOf('  async cancelAdvance('));
    expect(update).toContain('fitClickLinksToBalance(');
  });
});
