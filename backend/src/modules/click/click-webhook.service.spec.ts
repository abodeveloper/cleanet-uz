import { SubscriptionInvoiceStatus } from '../../common/enums';
import {
  ClickWebhookService,
  type ClickWebhookBody,
} from './click-webhook.service';
import {
  buildClickSignString,
  ClickError,
  encodeClickTransParam,
} from './click.util';

/**
 * Webhook — pul o'tadigan yagona yo'l.
 *
 * Ilgari bu yerda birorta test yo'q edi: `click.util.spec.ts` faqat MD5 va
 * havolani tekshirardi, Prepare/Complete holat mashinasi esa (imzo, summa,
 * prepare_id, takror, bekor) tekshirilmasdan turardi. Regressiya shu yerda
 * jimgina yuzaga chiqardi va u BEVOSITA pul yo'qotish degani.
 */

const SERVICE_ID = '12345';
const SECRET = 'super_secret';
const INVOICE_ID = '11111111-2222-4333-8444-555555555555';

function makeDeps(
  invoice: Record<string, unknown> | null = {
    id: INVOICE_ID,
    status: SubscriptionInvoiceStatus.PENDING,
    amount: '500000.00',
    externalPrepareId: null,
  },
) {
  const platform = {
    getClickConfig: jest.fn().mockResolvedValue({
      enabled: true,
      merchantId: 'm1',
      serviceId: SERVICE_ID,
      merchantUserId: null,
      secretKey: SECRET,
    }),
  };
  const subscriptions = {
    findClickPendingInvoice: jest.fn().mockResolvedValue(
      invoice && invoice.status === SubscriptionInvoiceStatus.PENDING
        ? invoice
        : null,
    ),
    findClickInvoice: jest.fn().mockResolvedValue(invoice),
    markClickPrepared: jest.fn().mockResolvedValue('210000000'),
    cancelClickPending: jest.fn().mockResolvedValue(undefined),
    confirmClickPayment: jest.fn().mockResolvedValue(invoice),
  };
  const payments = {
    findClickPayment: jest.fn().mockResolvedValue(null),
    findClickPendingPayment: jest.fn().mockResolvedValue(null),
    markClickPrepared: jest.fn().mockResolvedValue('210000000'),
    cancelClickPending: jest.fn().mockResolvedValue(undefined),
    confirmClickPayment: jest.fn().mockResolvedValue(undefined),
  };
  const companyClick = {
    getConfigForCompany: jest.fn(),
    findByServiceId: jest.fn(),
  };
  const smsBalance = {
    findTopup: jest.fn().mockResolvedValue(null),
    markClickPrepared: jest.fn().mockResolvedValue('310000000'),
    cancelClickPending: jest.fn().mockResolvedValue(undefined),
    confirmClickTopup: jest.fn().mockResolvedValue(undefined),
  };
  const service = new ClickWebhookService(
    platform as never,
    subscriptions as never,
    payments as never,
    companyClick as never,
    smsBalance as never,
  );
  // Test chiqishini toza saqlash — servis xatolarni ataylab loglaydi.
  jest.spyOn(service['logger'], 'warn').mockImplementation(() => undefined);
  jest.spyOn(service['logger'], 'error').mockImplementation(() => undefined);
  return { service, platform, subscriptions, invoice, smsBalance };
}

/** Click yuboradigan haqiqiy so'rov — imzo bilan. */
function signedBody(
  over: Partial<ClickWebhookBody> & { action: 0 | 1 },
): ClickWebhookBody {
  const body: ClickWebhookBody = {
    click_trans_id: '900900',
    service_id: SERVICE_ID,
    merchant_trans_id: INVOICE_ID,
    amount: '500000.00',
    sign_time: '2026-09-14 10:00:00',
    ...over,
  };
  body.sign_string = buildClickSignString({
    clickTransId: String(body.click_trans_id),
    serviceId: SERVICE_ID,
    secretKey: SECRET,
    merchantTransId: String(body.merchant_trans_id),
    amount: String(body.amount),
    action: over.action,
    signTime: String(body.sign_time),
    merchantPrepareId:
      over.action === 1 ? body.merchant_prepare_id : undefined,
  });
  return body;
}

describe('ClickWebhookService', () => {
  describe('umumiy tekshiruvlar', () => {
    it('noma’lum action rad etiladi', async () => {
      const { service } = makeDeps();
      const res = await service.handle({ action: 7 });
      expect(res.error).toBe(ClickError.ACTION_NOT_FOUND);
    });

    it('Click o‘chirilgan bo‘lsa hech narsa qilinmaydi', async () => {
      const { service, platform, subscriptions } = makeDeps();
      platform.getClickConfig.mockResolvedValue({
        enabled: false,
        merchantId: null,
        serviceId: null,
        merchantUserId: null,
        secretKey: null,
      });
      const res = await service.handle(signedBody({ action: 0 }));
      // Invoice topiladi, lekin platforma sozlanmagan → target yo‘q.
      expect(res.error).toBe(ClickError.USER_NOT_FOUND);
      expect(subscriptions.markClickPrepared).not.toHaveBeenCalled();
    });

    it('boshqa service_id rad etiladi', async () => {
      const { service } = makeDeps();
      const body = signedBody({ action: 0 });
      body.service_id = '999';
      const res = await service.handle(body);
      expect(res.error).toBe(ClickError.REQUEST_ERROR);
    });

    it('noto‘g‘ri imzo — bazaga umuman borilmaydi', async () => {
      const { service, subscriptions } = makeDeps();
      const body = signedBody({ action: 0 });
      body.sign_string = 'f'.repeat(32);
      const res = await service.handle(body);
      expect(res.error).toBe(ClickError.SIGN_CHECK_FAILED);
      expect(subscriptions.findClickPendingInvoice).not.toHaveBeenCalled();
    });

    it('imzosi bor, lekin UUID bo‘lmagan merchant_trans_id — 500 emas, -5', async () => {
      // uuid ustuniga bunday qiymat berilsa Postgres otadi va Click javob
      // o'rniga 500 oladi; u buni «server ishlamayapti» deb o'qiydi.
      const { service, subscriptions } = makeDeps();
      const res = await service.handle(
        signedBody({ action: 0, merchant_trans_id: 'salom-dunyo!' }),
      );
      expect(res.error).toBe(ClickError.USER_NOT_FOUND);
      expect(subscriptions.findClickPendingInvoice).not.toHaveBeenCalled();
    });

    it('qisqa kalit bilan kelgan Prepare invoice’ni topadi', async () => {
      // Production xatosining o'zagi: havolada UUID emas, qisqa kalit ketadi.
      const { service, subscriptions } = makeDeps();
      const key = encodeClickTransParam(INVOICE_ID);
      const res = await service.handle(
        signedBody({ action: 0, merchant_trans_id: key }),
      );
      expect(res.error).toBe(ClickError.SUCCESS);
      expect(subscriptions.findClickPendingInvoice).toHaveBeenCalledWith(
        INVOICE_ID,
      );
      // Javobda Click AYNAN o'zi yuborgan qiymatni ko'rishi kerak.
      expect(res.merchant_trans_id).toBe(key);
    });

    it('KESILGAN UUID rad etiladi — taxmin qilinmaydi', async () => {
      // Click `merchant_trans_id` ni 30 belgiga kesadi. Qolgan 6 belgini
      // to'ldirib ko'rish boshqa buyurtmaning pulini yopib qo'yishi mumkin.
      const { service, subscriptions } = makeDeps();
      const res = await service.handle(
        signedBody({ action: 0, merchant_trans_id: INVOICE_ID.slice(0, 30) }),
      );
      expect(res.error).toBe(ClickError.USER_NOT_FOUND);
      expect(subscriptions.findClickPendingInvoice).not.toHaveBeenCalled();
    });
  });

  describe('Prepare (action=0)', () => {
    it('topilmagan invoice — -5', async () => {
      const { service } = makeDeps(null);
      const res = await service.handle(signedBody({ action: 0 }));
      expect(res.error).toBe(ClickError.USER_NOT_FOUND);
    });

    it('summa mos kelmasa -2 va prepare yozilmaydi', async () => {
      const { service, subscriptions } = makeDeps();
      const res = await service.handle(
        signedBody({ action: 0, amount: '400000.00' }),
      );
      expect(res.error).toBe(ClickError.INVALID_AMOUNT);
      expect(subscriptions.markClickPrepared).not.toHaveBeenCalled();
    });

    it('muvaffaqiyat — prepare_id qaytadi', async () => {
      const { service, subscriptions } = makeDeps();
      const res = await service.handle(signedBody({ action: 0 }));
      expect(res.error).toBe(ClickError.SUCCESS);
      expect(res.merchant_prepare_id).toBe('210000000');
      expect(subscriptions.markClickPrepared).toHaveBeenCalledWith(
        INVOICE_ID,
        '900900',
      );
    });
  });

  describe('Complete (action=1)', () => {
    const PREPARE_ID = '210000000';

    function prepared(over: Record<string, unknown> = {}) {
      return makeDeps({
        id: INVOICE_ID,
        status: SubscriptionInvoiceStatus.PENDING,
        amount: '500000.00',
        externalPrepareId: PREPARE_ID,
        ...over,
      });
    }

    it('muvaffaqiyat — to‘lov tasdiqlanadi', async () => {
      const { service, subscriptions } = prepared();
      const res = await service.handle(
        signedBody({ action: 1, merchant_prepare_id: PREPARE_ID }),
      );
      expect(res.error).toBe(ClickError.SUCCESS);
      expect(subscriptions.confirmClickPayment).toHaveBeenCalledWith(
        INVOICE_ID,
        '900900',
      );
    });

    it('Click xatosi bilan kelsa PENDING bekor qilinadi', async () => {
      const { service, subscriptions } = prepared();
      const res = await service.handle(
        signedBody({
          action: 1,
          merchant_prepare_id: PREPARE_ID,
          error: -5017,
        }),
      );
      expect(res.error).toBe(-5017);
      expect(subscriptions.cancelClickPending).toHaveBeenCalled();
      expect(subscriptions.confirmClickPayment).not.toHaveBeenCalled();
    });

    it('allaqachon to‘langan — idempotent SUCCESS, ikkinchi marta yozilmaydi', async () => {
      const { service, subscriptions } = prepared({
        status: SubscriptionInvoiceStatus.PAID,
      });
      const res = await service.handle(
        signedBody({ action: 1, merchant_prepare_id: PREPARE_ID }),
      );
      expect(res.error).toBe(ClickError.SUCCESS);
      expect(subscriptions.confirmClickPayment).not.toHaveBeenCalled();
    });

    it('bekor qilingan invoice — -6', async () => {
      const { service, subscriptions } = prepared({
        status: SubscriptionInvoiceStatus.CANCELLED,
      });
      const res = await service.handle(
        signedBody({ action: 1, merchant_prepare_id: PREPARE_ID }),
      );
      expect(res.error).toBe(ClickError.TRANSACTION_NOT_FOUND);
      expect(subscriptions.confirmClickPayment).not.toHaveBeenCalled();
    });

    it('Prepare qilinmagan invoice to‘lanmaydi', async () => {
      // Complete har doim Prepare dan keyin keladi. Ilgari prepare_id null
      // bo'lsa tekshiruv o'tkazib yuborilar va to'lov qabul qilinardi.
      const { service, subscriptions } = prepared({ externalPrepareId: null });
      const res = await service.handle(
        signedBody({ action: 1, merchant_prepare_id: PREPARE_ID }),
      );
      expect(res.error).toBe(ClickError.TRANSACTION_NOT_FOUND);
      expect(subscriptions.confirmClickPayment).not.toHaveBeenCalled();
    });

    it('boshqa prepare_id bilan kelsa rad etiladi', async () => {
      const { service, subscriptions } = prepared();
      const res = await service.handle(
        signedBody({ action: 1, merchant_prepare_id: '111' }),
      );
      expect(res.error).toBe(ClickError.TRANSACTION_NOT_FOUND);
      expect(subscriptions.confirmClickPayment).not.toHaveBeenCalled();
    });

    it('summa o‘zgartirilgan bo‘lsa rad etiladi', async () => {
      const { service, subscriptions } = prepared();
      const res = await service.handle(
        signedBody({
          action: 1,
          merchant_prepare_id: PREPARE_ID,
          amount: '100.00',
        }),
      );
      expect(res.error).toBe(ClickError.INVALID_AMOUNT);
      expect(subscriptions.confirmClickPayment).not.toHaveBeenCalled();
    });

    it('baza yiqilsa -7 qaytadi — Click qayta uradi', async () => {
      const { service, subscriptions } = prepared();
      subscriptions.confirmClickPayment.mockRejectedValue(new Error('db down'));
      const res = await service.handle(
        signedBody({ action: 1, merchant_prepare_id: PREPARE_ID }),
      );
      expect(res.error).toBe(ClickError.UPDATE_FAILED);
    });
  });
});

describe('SMS balansini to‘ldirish (uchinchi tur)', () => {
  const TOPUP_ID = '22222222-3333-4444-8555-666666666666';
  const topup = (over: Record<string, unknown> = {}) => ({
    id: TOPUP_ID,
    status: 'pending',
    amount: '100000.00',
    externalPrepareId: null,
    ...over,
  });

  it('Prepare: summa mos — prepare_id beriladi', async () => {
    const { service, smsBalance } = makeDeps(null);
    smsBalance.findTopup.mockResolvedValue(topup());
    const res = await service.handle(
      signedBody({ action: 0, merchant_trans_id: TOPUP_ID, amount: '100000.00' }),
    );
    expect(res.error).toBe(ClickError.SUCCESS);
    expect(res.merchant_prepare_id).toBe('310000000');
    expect(smsBalance.markClickPrepared).toHaveBeenCalledWith(TOPUP_ID, '900900');
  });

  it('Prepare: summa boshqa — rad', async () => {
    const { service, smsBalance } = makeDeps(null);
    smsBalance.findTopup.mockResolvedValue(topup());
    const res = await service.handle(
      signedBody({ action: 0, merchant_trans_id: TOPUP_ID, amount: '5000.00' }),
    );
    expect(res.error).toBe(ClickError.INVALID_AMOUNT);
    expect(smsBalance.markClickPrepared).not.toHaveBeenCalled();
  });

  it('Complete: prepare_id mos — balansga kirim', async () => {
    const { service, smsBalance } = makeDeps(null);
    smsBalance.findTopup.mockResolvedValue(topup({ externalPrepareId: '310000000' }));
    const res = await service.handle(
      signedBody({
        action: 1,
        merchant_trans_id: TOPUP_ID,
        amount: '100000.00',
        merchant_prepare_id: '310000000',
      }),
    );
    expect(res.error).toBe(ClickError.SUCCESS);
    expect(smsBalance.confirmClickTopup).toHaveBeenCalledWith(TOPUP_ID, '900900');
  });

  it('Complete takror (allaqachon to‘langan) — muvaffaqiyat, ikkinchi kirim yo‘q', async () => {
    const { service, smsBalance } = makeDeps(null);
    smsBalance.findTopup.mockResolvedValue(topup({ status: 'paid', externalPrepareId: '310000000' }));
    const res = await service.handle(
      signedBody({
        action: 1,
        merchant_trans_id: TOPUP_ID,
        amount: '100000.00',
        merchant_prepare_id: '310000000',
      }),
    );
    expect(res.error).toBe(ClickError.SUCCESS);
    expect(smsBalance.confirmClickTopup).not.toHaveBeenCalled();
  });
});
