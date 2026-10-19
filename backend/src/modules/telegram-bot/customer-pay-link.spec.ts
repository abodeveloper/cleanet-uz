import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { PaymentStatus, PaymentType, UserRole } from '../../common/enums';
import {
  CustomerPayLinkService,
  PAY_REQUEST_CALLBACK_PREFIX,
} from './customer-pay-link.service';
import { TelegramApiService } from './telegram-api.service';

/**
 * Xodim yaratgan Click havolasini mijozga korxona botida yuborish.
 *
 * Asosiy qoida: xabardagi tugma havolaning O'ZINI emas, BUYURTMANI olib
 * yuradi. Summani o'zgartirish yangi to'lov yozuvi yaratadi — URL tugmasi
 * eski summaga olib borardi. Bosilganda bot AMALDAGI havolani beradi.
 */
const COMPANY = 'c1';
const ORDER = '11111111-1111-1111-1111-111111111111';

function setup(over: {
  payment?: Record<string, unknown> | null;
  order?: Record<string, unknown>;
  company?: Record<string, unknown>;
  pending?: Record<string, unknown> | null;
} = {}) {
  const sent: { chatId: string; text: string; opts?: Record<string, unknown> }[] = [];
  const api = {
    sendMessage: jest.fn(async (chatId: string, text: string, opts?: Record<string, unknown>) => {
      sent.push({ chatId, text, opts });
      return true;
    }),
    inlineKeyboard: TelegramApiService.prototype.inlineKeyboard,
  };
  const payment =
    over.payment === undefined
      ? {
          id: 'p1',
          orderId: ORDER,
          amount: '100000.00',
          status: PaymentStatus.PENDING,
          externalProvider: 'click',
          type: PaymentType.ADVANCE,
        }
      : over.payment;
  const order = {
    id: ORDER,
    orderNumber: 25,
    customerId: 'cu1',
    driverId: 'driver-1',
    deliveryDriverId: null,
    onSiteWasherId: null,
    totalAmount: '0',
    paidAmount: '0',
    waivedAmount: '0',
    customer: { telegramChatId: '555' },
    ...over.order,
  };
  const company = {
    id: COMPANY,
    telegramBotToken: 'tok',
    telegramBotUsername: 'shop_bot',
    ...over.company,
  };
  const paymentRepo = {
    findOne: jest.fn(async ({ where }: { where: Record<string, unknown> }) =>
      'id' in where ? payment : (over.pending === undefined ? payment : over.pending),
    ),
  };
  const flow = {
    storedLocale: async () => null,
    sendPayLink: jest.fn(async () => undefined),
  };
  const svc = new CustomerPayLinkService(
    { requireCompanyId: () => COMPANY } as never,
    api as never,
    flow as never,
    paymentRepo as never,
    { findOne: async () => order } as never,
    { findOne: async () => company } as never,
  );
  return { svc, sent, api, flow };
}

const driver = (userId: string) =>
  ({ userId, role: UserRole.DRIVER, fullName: 'Bekzod' }) as never;

describe('Click havolasini botga yuborish — xodim', () => {
  it('callback buyurtmani olib yuradi, URL emas; tugma yashil', async () => {
    const { svc, sent } = setup();
    await svc.send('p1', driver('driver-1'));
    expect(sent).toHaveLength(1);
    expect(sent[0].chatId).toBe('555');
    expect(sent[0].opts?.token).toBe('tok');
    const kb = sent[0].opts?.replyMarkup as {
      inline_keyboard: { callback_data?: string; url?: string; style?: string }[][];
    };
    const btn = kb.inline_keyboard[0][0];
    expect(btn.callback_data).toBe(`${PAY_REQUEST_CALLBACK_PREFIX}${ORDER}`);
    expect(btn.url).toBeUndefined();
    expect(btn.style).toBe('success');
    expect(Buffer.byteLength(btn.callback_data!)).toBeLessThanOrEqual(64);
    expect(sent[0].text).toContain('100 000 so‘m');
  });

  it('haydovchi faqat o‘ziga tayinlangan buyurtmada', async () => {
    const { svc } = setup();
    await expect(svc.send('p1', driver('boshqa'))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('tugma faqat yuborib bo‘ladigan holatda (sababi bilan)', async () => {
    expect(await setup().svc.status('p1', driver('driver-1'))).toEqual({
      available: true,
      reason: null,
    });
    expect(
      (await setup({ company: { telegramBotToken: null } }).svc.status('p1', driver('driver-1'))).reason,
    ).toBe('no_bot');
    expect(
      (await setup({ order: { customer: { telegramChatId: null } } }).svc.status('p1', driver('driver-1'))).reason,
    ).toBe('not_linked');
    expect(
      (
        await setup({
          payment: { id: 'p1', orderId: ORDER, status: PaymentStatus.FAILED, externalProvider: 'click' },
        }).svc.status('p1', driver('driver-1'))
      ).reason,
    ).toBe('not_pending');
  });

  it('ulanmagan mijozga yuborish aniq sabab bilan rad etiladi', async () => {
    const { svc, sent } = setup({ order: { customer: { telegramChatId: null } } });
    await expect(svc.send('p1', driver('driver-1'))).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(sent).toHaveLength(0);
  });
});

describe('Click havolasini botga yuborish — mijoz bosdi', () => {
  // Mijoz tomoni botdagi «To'lash» bilan BIR XIL yo'ldan o'tadi
  // (`sendPayLink`, tafsiloti `customer-pay-flow.spec.ts` da).
  it('`cpay:` va «To‘lash» bitta funksiyaga tushadi', async () => {
    const { svc, flow } = setup();
    const customer = { id: 'cu1', companyId: COMPANY } as never;
    await svc.handleCustomerTap('555', ORDER, customer, COMPANY);
    expect(flow.sendPayLink).toHaveBeenCalledWith('555', ORDER, customer);
  });

  it('boshqa korxona mijozi buyurtmani ocha olmaydi', async () => {
    const { svc, flow } = setup();
    await svc.handleCustomerTap(
      '555',
      ORDER,
      { id: 'cu1', companyId: 'boshqa' } as never,
      COMPANY,
    );
    expect(flow.sendPayLink).toHaveBeenCalledWith('555', ORDER, null);
  });
});
