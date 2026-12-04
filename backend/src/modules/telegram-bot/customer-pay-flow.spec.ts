import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  OrderLifecycleStatus,
  PaymentStatus,
} from '../../common/enums';
import { TelegramApiService } from './telegram-api.service';
import {
  PAY_ALL_CALLBACK_PREFIX,
  TelegramCustomerFlowService,
} from './telegram-customer-flow.service';

/**
 * Buyurtmada BITTA to'lov so'rovi — mijoz uni AYNAN oladi.
 *
 * Holat: haydovchi mijoz bilan «20 000 Click, qolgani naqd» kelishib havola
 * yaratdi, mijoz esa botda «Hisobim → To'lash» ni bosdi. Ilgari bot shu
 * havolani butun qoldiqqa (268 000) qayta yozardi: haydovchining QR'i
 * Click'da summa mos kelmay rad etilar, kelishuv jimgina buzilardi.
 */
const ORDER = 'o1';
const customer = { id: 'cu1', companyId: 'c1' } as never;

function setup(over: {
  pending?: Record<string, unknown>[];
  status?: OrderLifecycleStatus;
  checkoutAmount?: string;
  /** Rahbar tasdig'idagi kechish (waiver_requests, pending). */
  pendingWaiver?: number;
} = {}) {
  const sent: { text: string; opts?: Record<string, unknown> }[] = [];
  const api = {
    sendMessage: jest.fn(async (_c: string, text: string, opts?: Record<string, unknown>) => {
      sent.push({ text, opts });
      return true;
    }),
    inlineKeyboard: TelegramApiService.prototype.inlineKeyboard,
  };
  const payments = {
    createOrderClickCheckout: jest.fn(async () => ({
      paymentId: 'p1',
      orderId: ORDER,
      amount: over.checkoutAmount ?? '20000.00',
      paymentUrl: 'https://my.click.uz/pay?id=p1',
    })),
  };
  const order = {
    id: ORDER,
    status: over.status ?? OrderLifecycleStatus.OUT_FOR_DELIVERY,
    totalAmount: '288000',
    paidAmount: '20000',
    waivedAmount: '0',
  };
  const orderRepo = {
    findOne: async () => order,
    manager: {
      find: async () => over.pending ?? [],
      getRepository: () => ({
        createQueryBuilder: () => {
          const qb = {
            select: () => qb,
            addSelect: () => qb,
            where: () => qb,
            groupBy: () => qb,
            getRawMany: async () =>
              over.pendingWaiver ? [{ orderId: ORDER, total: String(over.pendingWaiver) }] : [],
          };
          return qb;
        },
      }),
    },
  };
  const flow = new TelegramCustomerFlowService(
    api as never,
    {} as never,
    {} as never,
    {} as never,
    payments as never,
    {} as never,
    {} as never, // geocode
    { list: async () => [] } as never, // saqlangan manzillar
    {} as never,
    {} as never,
    orderRepo as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never, // aksiyalar
    { customerChannels: async () => ({ serve: true, newWork: true }) } as never,
    { has: async () => true, withPlan: async (_c: string, s: unknown) => s, assert: async () => undefined } as never,
  );
  return { flow, sent, payments };
}

const openLink = {
  id: 'p1',
  amount: '20000.00',
  status: PaymentStatus.PENDING,
  externalProvider: 'click',
  externalPrepareId: null,
};

describe('Botdagi to‘lov — bitta so‘rov', () => {
  it('haydovchi ochgan havola o‘zgarmay beriladi, qoldiq ham aytiladi', async () => {
    const { flow, sent, payments } = setup({ pending: [openLink] });
    await flow.sendPayLink('555', ORDER, customer);
    // Server qarori: aktor yo'q → mavjud havola AYNAN qaytadi.
    expect(payments.createOrderClickCheckout).toHaveBeenCalledWith(
      ORDER,
      {},
      null,
      expect.anything(),
    );
    expect(sent[0].text).toContain('20 000');
    expect(sent[0].text).toContain('268 000'); // buyurtma qoldig'i
  });

  it('qismli havolada IKKI tugma: kelishilgan summa va «Hammasini to‘lash»', async () => {
    const { flow, sent } = setup({ pending: [openLink] });
    await flow.sendPayLink('555', ORDER, customer);
    const kb = sent[0].opts?.replyMarkup as {
      inline_keyboard: { text: string; url?: string; callback_data?: string }[][];
    };
    expect(kb.inline_keyboard).toHaveLength(2);
    expect(kb.inline_keyboard[0][0].url).toContain('id=p1');
    expect(kb.inline_keyboard[0][0].text).toContain('20 000');
    expect(kb.inline_keyboard[1][0].callback_data).toBe(
      `${PAY_ALL_CALLBACK_PREFIX}${ORDER}`,
    );
    expect(kb.inline_keyboard[1][0].text).toContain('268 000');
  });

  it('«Hammasini to‘lash» — server havolani butun qoldiqqa almashtiradi', async () => {
    const { flow, sent, payments } = setup({
      pending: [openLink],
      checkoutAmount: '268000.00',
    });
    await flow.sendPayLink('555', ORDER, customer, { fullBalance: true });
    expect(payments.createOrderClickCheckout).toHaveBeenCalledWith(
      ORDER,
      {},
      null,
      expect.objectContaining({ customerFullBalance: true }),
    );
    const kb = sent[0].opts?.replyMarkup as {
      inline_keyboard: unknown[][];
    };
    // Endi havola butun qoldiq — ikkinchi tugma kerak emas.
    expect(kb.inline_keyboard).toHaveLength(1);
  });

  it('mijoz hozir to‘layotgan bo‘lsa — yangi havola YO‘Q', async () => {
    const { flow, sent, payments } = setup({
      pending: [{ ...openLink, externalPrepareId: '777' }],
    });
    await flow.sendPayLink('555', ORDER, customer);
    expect(payments.createOrderClickCheckout).not.toHaveBeenCalled();
    expect(sent[0].text).toContain('jarayonda');
  });

  it('havola yo‘q va summa yakuniy emas — «amalda emas»', async () => {
    const { flow, sent, payments } = setup({
      status: OrderLifecycleStatus.WASHING,
    });
    await flow.sendPayLink('555', ORDER, customer);
    expect(payments.createOrderClickCheckout).not.toHaveBeenCalled();
    expect(sent[0].text).toContain('amalda emas');
  });

  it('server: mijoz ochiq havolani O‘ZGARTIRMAYDI', () => {
    const src = readFileSync(
      resolve(__dirname, '../payments/payments.service.ts'),
      'utf8',
    );
    const fn = src.slice(src.indexOf('async createOrderClickCheckout('));
    const guard = fn.indexOf(
      'if (!actor && !opts.customerFullBalance && replaceable.length > 0)',
    );
    // Qaror summa hisoblanishidan va havola tahriridan OLDIN turishi shart.
    expect(guard).toBeGreaterThan(0);
    expect(guard).toBeLessThan(fn.indexOf('const amount = dto.amount ?? available'));
    expect(guard).toBeLessThan(fn.indexOf('reusable.amount = amountStr'));
  });
});

describe('Kutilayotgan kechish — mijoz server bilan bir raqamni ko‘radi', () => {
  // Xodim yopishda 8 000 kechish qildi (limitdan oshdi — rahbar tasdig'ida),
  // havola 260 000 ga ochildi. Server qoldig'i 288 000 − 20 000 − 8 000 =
  // 260 000; ilgari bot 268 000 deb hisoblab, havolani «qisman» deb o'ylar
  // va ortiqcha «Hammasini to'lash · 268 000» tugmasini chiqarardi.
  it('havola butun qoldiqqa teng — «Hammasini to‘lash» YO‘Q', async () => {
    const { flow, sent } = setup({
      pending: [{ ...openLink, amount: '260000.00' }],
      checkoutAmount: '260000.00',
      pendingWaiver: 8000,
      status: OrderLifecycleStatus.COMPLETED,
    });
    await flow.sendPayLink('555', ORDER, customer);
    const kb = JSON.stringify(sent[0].opts?.replyMarkup);
    expect(kb).not.toContain(PAY_ALL_CALLBACK_PREFIX);
    expect(sent[0].text).not.toContain('268');
  });

  it('mijoz ekranlari qoldiqni kutilayotgan kechishsiz hisoblamaydi', () => {
    const read = (f: string) => readFileSync(resolve(__dirname, f), 'utf8');
    const flowSrc = read('telegram-customer-flow.service.ts');
    const botSrc = read('telegram-customer-bot.service.ts');
    const appSrc = read('../customer-app/customer-app.service.ts');
    const fn = flowSrc.slice(flowSrc.indexOf('async resolvePayLink('), flowSrc.indexOf('async sendPayLink('));
    expect(fn).toContain('withPendingWaiver(');
    const buttons = flowSrc.slice(flowSrc.indexOf('async payButtons('), flowSrc.indexOf('async handlePayCallback('));
    expect(buttons).toContain('PENDING_WAIVER_SUM_SQL');
    expect(buttons).toContain('withPendingWaivers(');
    // Bot: «Hisobim» va buyurtma kartasi.
    expect((botSrc.match(/withPendingWaivers?\(/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect(botSrc).not.toMatch(/formatCustomerOrderDetail\((orders\[0\]|order)\)/);
    // Mini App: bosh ekran va tafsilot.
    expect(appSrc).toContain('withPendingWaivers(this.orderRepo.manager, rawOrders)');
    expect(appSrc).toContain('withPendingWaiver(this.orderRepo.manager, rawOrder)');
  });
});
