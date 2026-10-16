import { readFileSync } from 'fs';
import { join } from 'path';
import {
  OrderLifecycleStatus,
  PaymentStatus,
  PaymentType,
} from '../../common/enums';
import { CLICK_PREPARE_STUCK_DAYS, PaymentsService } from './payments.service';

/**
 * «BUYURTMADA DOIM BITTA TO'G'RI HAVOLA» — Click havolasining MUDDATI YO'Q,
 * u buyurtma hayoti bilan yashaydi va buyurtma o'zgarishiga moslanadi.
 *
 * Tarix: avval 60 daqiqa (korxona sozlamasi) — botga/SMS'ga yuborilgan havola
 * bir soatda o'lardi; keyin 7 kun — gilam sexda uzoq tursa avans havolasi
 * sababsiz ishlamay qolardi. Yetkazishda esa ochiq avans havolasi yakuniy
 * havolani qoldiqdan kam qilar va mijoz IKKITA havolani to'lardi.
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
    type: PaymentType.ADVANCE,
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
  const changes: { id: string; target: number | null; orderClosed: boolean }[] = [];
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
    applyClickLinkChange: async (id: string, target: number | null, orderClosed: boolean) => {
      changes.push({ id, target, orderClosed });
      return target == null ? 'closed' : 'shrunk';
    },
  });
  return { svc, changes };
}

describe('Click havola buyurtma holatiga moslanadi', () => {
  it('qoldiq havoladan kam (naqd olingan) — havola QOLDIQQA kamaytiriladi', async () => {
    const { svc, changes } = harness({ order: { paidAmount: '50000' } });
    expect(await svc.reconcileClickLink('p1')).toBe('shrunk');
    expect(changes).toEqual([{ id: 'p1', target: 50000, orderClosed: false }]);
  });

  it('qoldiq qolmadi — yopiladi', async () => {
    const { svc, changes } = harness({ order: { paidAmount: '100000' } });
    expect(await svc.reconcileClickLink('p1')).toBe('closed');
    expect(changes[0].target).toBeNull();
  });

  it('o‘lchovda narx kamaydi — kamaytiriladi', async () => {
    const { svc, changes } = harness({ order: { totalAmount: '60000' } });
    expect(await svc.reconcileClickLink('p1')).toBe('shrunk');
    expect(changes[0].target).toBe(60000);
  });

  it('buyurtma bekor — yopiladi', async () => {
    const { svc, changes } = harness({ order: { status: OrderLifecycleStatus.CANCELLED } });
    expect(await svc.reconcileClickLink('p1')).toBe('closed');
    expect(changes[0].orderClosed).toBe(true);
  });

  it('buyurtma yopildi — AVANS havolasi yopiladi', async () => {
    const { svc, changes } = harness({
      order: { status: OrderLifecycleStatus.COMPLETED, paidAmount: '20000' },
    });
    expect(await svc.reconcileClickLink('p1')).toBe('closed');
    expect(changes[0].orderClosed).toBe(true);
  });

  it('yopilgan buyurtmaning QARZ havolasi (botdan) — qarzga sig\'sa ishlayveradi', async () => {
    const { svc, changes } = harness({
      payment: { type: PaymentType.ORDER, amount: '30000.00' },
      order: { status: OrderLifecycleStatus.COMPLETED, paidAmount: '70000' },
    });
    expect(await svc.reconcileClickLink('p1')).toBe('ok');
    expect(changes).toEqual([]);
  });

  it('qoldiq yetarli — havola ishlayveradi, necha kun o‘tsa ham (muddat yo‘q)', async () => {
    const { svc, changes } = harness({
      payment: { createdAt: new Date(Date.now() - 60 * 86_400_000) },
    });
    expect(await svc.reconcileClickLink('p1')).toBe('ok');
    const res = await svc.expireStaleClickPayments();
    expect(res.cancelled).toBe(0);
    expect(changes).toEqual([]);
  });

  it('narx hali noma\'lum (o\'lchanmagan gilam) — avans erkin', async () => {
    const { svc } = harness({
      payment: { amount: '300000.00' },
      order: { totalAmount: '0', items: [{ service: { unitType: 'sq_meter' }, area: null }] },
    });
    expect(await svc.reconcileClickLink('p1')).toBe('ok');
  });

  it('Prepare bor — tegilmaydi (pul olinayotgan bo\'lishi mumkin)', async () => {
    const row = { id: 'p1', companyId: 'c1', externalPrepareId: '21', createdAt: new Date(Date.now() - (CLICK_PREPARE_STUCK_DAYS + 1) * 86_400_000) };
    const { svc, changes } = harness({ candidates: [row], order: { paidAmount: '100000' } });
    const res = await svc.expireStaleClickPayments();
    expect(res).toEqual({ cancelled: 0, unresolved: 1 });
    expect(changes).toEqual([]);
  });

  it('Click Prepare ham shu tekshiruvdan o\'tadi; har daqiqa; muddat sozlamasi yo\'q', () => {
    const webhook = readFileSync(join(__dirname, '..', 'click', 'click-webhook.service.ts'), 'utf8');
    const prepare = webhook.slice(webhook.indexOf('private async preparePayment('), webhook.indexOf('private async completePayment('));
    expect(prepare).toMatch(/reconcileClickLink[\s\S]*?TRANSACTION_CANCELLED/);
    const timings = readFileSync(join(__dirname, '..', '..', 'common', 'settings', 'timing-rules.ts'), 'utf8');
    expect(timings).not.toContain('click_link_minutes');
    const scheduler = readFileSync(join(__dirname, 'payment-scheduler.service.ts'), 'utf8');
    expect(scheduler).toMatch(/EVERY_MINUTE\)\s*async expireClickLinks/);
    const src = readFileSync(join(__dirname, 'payments.service.ts'), 'utf8');
    expect(src).not.toContain('CLICK_LINK_MAX_AGE_DAYS');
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

  it('buyurtma yopilganda (qarz bilan ham, to‘lov bilan ham) BARCHA ochilmagan havola yopiladi', () => {
    // Aks holda: yopilgan buyurtma + ishlaydigan havola — «ikkinchi yo'l».
    // Ilgari faqat qarzga yopishda va faqat YAKUNIY havola yopilardi —
    // avans havolasi yopilgan buyurtmada ochiq qolardi.
    const service = readFileSync(join(__dirname, 'payments.service.ts'), 'utf8');
    const helper = service.slice(
      service.indexOf('private async cancelUnpreparedOnlineOrderClicks('),
      service.indexOf('async confirmClickPayment'),
    );
    expect(helper).toContain('externalPrepareId != null');
    expect(helper).not.toMatch(/type:\s*PaymentType\.ORDER/);
    // Uchala yopish yo'li: qarz bilan ('debt') va to'lov bilan ('closed').
    for (const fn of ['async collectFromCustomer(', 'async collectAtCounter(', 'async completeOrder(']) {
      const start = service.indexOf(fn);
      const body = service.slice(start, service.indexOf('\n  async ', start + 10));
      expect(body).toMatch(/cancelUnpreparedOnlineOrderClicks\([\s\S]*?'debt'/);
      expect(body).toMatch(/cancelUnpreparedOnlineOrderClicks\([\s\S]*?'closed'/);
      expect(body).toContain('assertPreparedClickFits(');
    }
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

/**
 * BITTA HAVOLA: yangi havola (avans yoki yakuniy) Prepare-siz eskisini
 * ALMASHTIRADI va to'liq qoldiqqa yaratiladi; faqat mijoz HOZIR to'layotgani
 * band. Mijoz to'layotgan paytda olingan naqd u bilan birga qoldiqdan oshmaydi.
 */
describe('bitta havola va to‘layotgan mijoz', () => {
  const service = readFileSync(join(__dirname, 'payments.service.ts'), 'utf8');
  const checkout = service.slice(
    service.indexOf('async createOrderClickCheckout('),
    service.indexOf('const frontendUrl =', service.indexOf('async createOrderClickCheckout(')),
  );

  it('band summa — faqat Prepare bo‘lgan havolalar (turi muhim emas)', () => {
    expect(checkout).toMatch(/reserved = onlinePending\s*\.filter\(\(p\) => p\.externalPrepareId != null\)/);
    expect(checkout).not.toMatch(/p\.type === paymentType && p\.externalPrepareId == null\) return s/);
  });

  it('Prepare-siz havolalar (boshqa turdagisi ham) yopiladi va jurnalga «almashtirildi»', () => {
    expect(checkout).toMatch(/for \(const row of replaceable\)[\s\S]*?REJECTED[\s\S]*?replaced: true/);
    expect(checkout).not.toMatch(/if \(row\.type !== paymentType\) continue/);
  });

  it('mijoz to‘layotgan Click + naqd qoldiqdan oshsa — rad', async () => {
    const svc = Object.create(PaymentsService.prototype) as PaymentsService;
    const manager = { find: async () => [{ amount: '10000.00', externalPrepareId: '7' }] };
    const run = (room: number) =>
      (svc as unknown as {
        assertPreparedClickFits: (m: unknown, o: string, c: string, r: number) => Promise<void>;
      }).assertPreparedClickFits(manager, 'o1', 'c1', room);
    await expect(run(0)).rejects.toThrow(/Click orqali/);
    await expect(run(10000)).resolves.toBeUndefined();
  });

  it('kassada qarz to‘langanda botdagi qarz havolasi moslanadi', () => {
    const repay = service.slice(service.indexOf('async repayDebt('), service.indexOf('private assertValidTenderLines('));
    expect(repay).toContain('fitClickLinksToBalance(');
  });
});
