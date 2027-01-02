import { createHash } from 'crypto';
import {
  buildRahmatInvoiceId,
  buildRahmatSign,
  parseRahmatInvoiceId,
  toTiyin,
  verifyRahmatSign,
} from './rahmat.util';
import { isInvoiceUsable } from './rahmat-pay.service';
import { pickOnlineProvider } from './company-online-pay.service';
import type { Company } from '../../entities/company.entity';

const ID = '257777d1-f5b3-4b73-aebc-2e131b0a9c11';

describe('Rahmat yordamchilari', () => {
  it('summa tiyinda butun son', () => {
    expect(toTiyin('150000.00')).toBe(15_000_000);
    expect(toTiyin(0.29)).toBe(29);
    expect(toTiyin('1234567.89')).toBe(123_456_789);
  });

  it('hisob raqami har safar yangi, lekin to‘lovga qaytadi', () => {
    const a = buildRahmatInvoiceId(ID, new Date(1_000));
    const b = buildRahmatInvoiceId(ID, new Date(2_000));
    expect(a).not.toBe(b);
    expect(parseRahmatInvoiceId(a)).toBe(ID);
    expect(parseRahmatInvoiceId(b)).toBe(ID);
  });

  it('begona raqam tanilmaydi', () => {
    for (const v of ['', '123', 'a-b-c', `${ID}`, null, undefined, {}, ['x']]) {
      expect(parseRahmatInvoiceId(v)).toBeNull();
    }
  });

  it('imzo hujjatdagi formula: store_id + invoice_id + amount + secret', () => {
    const body = { store_id: 6, invoice_id: '123', amount: 20000 };
    const sign = createHash('md5').update('612320000kalit').digest('hex');
    expect(buildRahmatSign(body, 'kalit')).toBe(sign);
    expect(verifyRahmatSign({ ...body, sign }, 'kalit')).toBe(true);
    expect(
      verifyRahmatSign({ ...body, sign: sign.toUpperCase() }, 'kalit'),
    ).toBe(true);
    expect(verifyRahmatSign({ ...body, amount: 20001, sign }, 'kalit')).toBe(
      false,
    );
    expect(verifyRahmatSign({ ...body, sign }, 'boshqa')).toBe(false);
    expect(verifyRahmatSign({ ...body, sign: '' }, 'kalit')).toBe(false);
    expect(verifyRahmatSign(body, 'kalit')).toBe(false);
  });

  it('hisob faqat shu summaga va muddati yetganda qayta ishlatiladi', () => {
    const now = Date.now();
    const p = {
      externalUrl: 'https://x',
      externalAmount: '100.00',
      amount: '100',
      externalExpiresAt: new Date(now + 3_600_000),
    };
    expect(isInvoiceUsable(p, now)).toBe(true);
    expect(isInvoiceUsable({ ...p, amount: '90' }, now)).toBe(false);
    expect(
      isInvoiceUsable({ ...p, externalExpiresAt: new Date(now + 60_000) }, now),
    ).toBe(false);
    expect(isInvoiceUsable({ ...p, externalUrl: null }, now)).toBe(false);
  });
});

describe('pickOnlineProvider — mijozga bitta tugma', () => {
  const click = {
    clickOnlineEnabled: true,
    clickMerchantId: '1',
    clickServiceId: '2',
    clickSecretKey: 's',
  };
  const rahmat = {
    rahmatOnlineEnabled: true,
    rahmatApplicationId: 'a',
    rahmatSecretKey: 's',
    rahmatStoreId: '6',
    rahmatMxik: '1',
    rahmatPackageCode: '1',
    rahmatVatPercent: 0,
  };
  const pick = (c: object, base: string | null = 'https://api') =>
    pickOnlineProvider(c as Company, base);

  it('Rahmat yoqilgan — Click yashirinadi', () => {
    expect(pick({ ...click, ...rahmat })).toBe('rahmat');
  });
  it('faqat Click — hech narsa o‘zgarmaydi', () => {
    expect(pick(click)).toBe('click');
    expect(pick(click, null)).toBe('click');
  });
  it('Rahmat chala yoki server manzili yo‘q — Click ishlayveradi', () => {
    expect(pick({ ...click, ...rahmat, rahmatMxik: ' ' })).toBe('click');
    expect(pick({ ...click, ...rahmat }, null)).toBe('click');
  });
  it('hech biri — yo‘q', () => {
    expect(pick({})).toBeNull();
  });
});
