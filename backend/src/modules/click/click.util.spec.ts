import { createHash } from 'crypto';
import {
  amountsMatch,
  buildClickPaymentUrl,
  buildClickSignString,
  ClickError,
  CLICK_TRANS_PARAM_MAX,
  decodeClickTransParam,
  encodeClickTransParam,
  isInvoiceTransId,
  nextClickPrepareId,
  verifyClickSign,
} from './click.util';

describe('click.util', () => {
  const secret = 'test_secret';

  it('prepare imzosini to‘g‘ri hisoblaydi (prepare_id yo‘q)', () => {
    const sign = buildClickSignString({
      clickTransId: '100',
      serviceId: '10',
      secretKey: secret,
      merchantTransId: 'inv-1',
      amount: '50000.00',
      action: 0,
      signTime: '2026-01-01 12:00:00',
    });
    const expected = createHash('md5')
      .update('10010test_secretinv-150000.0002026-01-01 12:00:00')
      .digest('hex');
    expect(sign).toBe(expected);
    expect(
      verifyClickSign(
        {
          clickTransId: '100',
          serviceId: '10',
          secretKey: secret,
          merchantTransId: 'inv-1',
          amount: '50000.00',
          action: 0,
          signTime: '2026-01-01 12:00:00',
        },
        sign,
      ),
    ).toBe(true);
  });

  it('complete imzosiga prepare_id qo‘shadi', () => {
    const sign = buildClickSignString({
      clickTransId: '100',
      serviceId: '10',
      secretKey: secret,
      merchantTransId: 'inv-1',
      merchantPrepareId: 42,
      amount: '50000.00',
      action: 1,
      signTime: '2026-01-01 12:01:00',
    });
    const expected = createHash('md5')
      .update('10010test_secretinv-14250000.0012026-01-01 12:01:00')
      .digest('hex');
    expect(sign).toBe(expected);
  });

  it('noto‘g‘ri imzoni rad etadi', () => {
    expect(
      verifyClickSign(
        {
          clickTransId: '1',
          serviceId: '1',
          secretKey: secret,
          merchantTransId: 'x',
          amount: '1',
          action: 0,
          signTime: 't',
        },
        'deadbeef',
      ),
    ).toBe(false);
  });

  const INV = '257777d1-f5b3-4b73-aebc-2e131b9a4c70';

  it('payment URL yasaydi', () => {
    const url = buildClickPaymentUrl({
      serviceId: '99',
      merchantId: '88',
      amount: 120000,
      merchantTransId: INV,
      returnUrl: 'https://app.example/settings?tab=subscription',
    });
    expect(url).toContain('https://my.click.uz/services/pay?');
    expect(url).toContain('service_id=99');
    expect(url).toContain('merchant_id=88');
    expect(url).toContain('amount=120000.00');
    expect(url).toContain(`transaction_param=${encodeClickTransParam(INV)}`);
    expect(url).toContain('return_url=');
  });

  /**
   * Production xatosi: 36 belgilik UUID Click tomonida 30 belgiga kesilib,
   * Prepare bizga topib bo'lmaydigan qiymat bilan kelardi — pul karta
   * tasdiqlangandan keyin «-1907» bilan qaytib ketardi.
   */
  describe('transaction_param', () => {
    it('havoladagi kalit chegaradan qisqa', () => {
      const url = buildClickPaymentUrl({
        serviceId: '99',
        merchantId: '88',
        amount: 1000,
        merchantTransId: INV,
      });
      const param = new URL(url).searchParams.get('transaction_param') ?? '';
      expect(param.length).toBeLessThanOrEqual(CLICK_TRANS_PARAM_MAX);
      expect(param).not.toContain('-');
    });

    it('eng yomon UUID ham 25 belgidan oshmaydi', () => {
      const max = encodeClickTransParam('ffffffff-ffff-ffff-ffff-ffffffffffff');
      expect(max.length).toBeLessThanOrEqual(25);
      expect(max.length).toBeLessThanOrEqual(CLICK_TRANS_PARAM_MAX);
    });

    it('kodlash teskari o‘giriladi — bazaga ustun kerak emas', () => {
      for (const id of [
        INV,
        '00000000-0000-4000-8000-000000000001',
        'ffffffff-ffff-ffff-ffff-ffffffffffff',
        '0f8e7d6c-5b4a-4938-8271-605f4e3d2c1b',
      ]) {
        expect(decodeClickTransParam(encodeClickTransParam(id))).toBe(id);
      }
    });

    it('eski to‘liq UUID ham tushuniladi (deploydan oldingi havolalar)', () => {
      expect(decodeClickTransParam(INV)).toBe(INV);
      expect(decodeClickTransParam(INV.toUpperCase())).toBe(INV);
    });

    it('KESILGAN UUID tanilmaydi — taxmin qilinmaydi', () => {
      expect(decodeClickTransParam(INV.slice(0, 30))).toBeNull();
    });

    it('axlat qiymat null qaytaradi, otmaydi', () => {
      for (const bad of ['', '   ', 'salom dunyo', 'ABC-123!', 'z'.repeat(40)]) {
        expect(decodeClickTransParam(bad)).toBeNull();
      }
    });

    it('UUID bo‘lmagan id kodlanmaydi — jimgina buzilmasin', () => {
      expect(() => encodeClickTransParam('abc')).toThrow();
    });
  });

  it('summalarni 2 xona bilan solishtiradi', () => {
    expect(amountsMatch('1000.00', 1000)).toBe(true);
    expect(amountsMatch('1000.00', '1000.01')).toBe(false);
  });

  it('ClickError SUCCESS = 0', () => {
    expect(ClickError.SUCCESS).toBe(0);
  });

  it('uzunligi boshqa imzoni yiqilmasdan rad etadi', () => {
    // `timingSafeEqual` teng bo'lmagan buferda otib yuboradi.
    expect(() =>
      verifyClickSign(
        {
          clickTransId: '1',
          serviceId: '1',
          secretKey: secret,
          merchantTransId: 'x',
          amount: '1',
          action: 0,
          signTime: 't',
        },
        'abc',
      ),
    ).not.toThrow();
  });

  it('merchant_trans_id faqat UUID bo‘lsa qabul qilinadi', () => {
    expect(isInvoiceTransId('11111111-2222-4333-8444-555555555555')).toBe(true);
    expect(isInvoiceTransId('abc')).toBe(false);
    expect(isInvoiceTransId('')).toBe(false);
    // SQL urinishi ham shu yerda to'siladi.
    expect(isInvoiceTransId("1' OR '1'='1")).toBe(false);
  });

  it('prepare_id int32 ichida qoladi', () => {
    // Ilgari `Date.now()` (1.7e12) yozilardi — Click hujjatida bu maydon INT.
    const id = Number(nextClickPrepareId());
    expect(id).toBeGreaterThan(0);
    expect(id).toBeLessThan(2_147_483_647);
  });

  it('prepare_id vaqt bilan o‘sadi', () => {
    const early = Number(nextClickPrepareId(new Date('2026-01-01T00:00:00Z')));
    const later = Number(nextClickPrepareId(new Date('2026-01-01T00:01:00Z')));
    expect(later).toBeGreaterThan(early);
  });
});
