import { readFileSync } from 'fs';
import { join } from 'path';
import { smsSegments } from '../sms/customer-sms';
import {
  eskizCoversPromo,
  isPromoSmsQuietHour,
  promoSmsSendTime,
} from './promo-sms-rules';
import {
  checkPromoSmsText,
  composePromoSms,
  deliveryStatusOf,
  parseDispatchMessages,
} from './promo-sms-rules';

describe('e’lon SMS matni', () => {
  const base = { senderName: 'EcoWash Navoiy' };

  it('nom + matn, «Rad etish» qatorisiz, faqat lotin (1 qism tarifi)', () => {
    const full = composePromoSms({
      ...base,
      text: 'Bu hafta gilam yuvishga 20% chegirma — «Kabinet»dan buyurtma bering',
    });
    expect(full).toBe(
      'EcoWash Navoiy: Bu hafta gilam yuvishga 20% chegirma - "Kabinet"dan buyurtma bering',
    );
    expect(smsSegments(full!)).toBe(1);
    expect(full).not.toMatch(/Rad etish/);
  });

  it('nom matn ichida bo‘lsa — boshiga qayta qo‘shilmaydi', () => {
    expect(
      composePromoSms({
        ...base,
        text: 'Hurmatli mijoz, ecowash navoiy da bu hafta 20% chegirma',
      }),
    ).toBe('Hurmatli mijoz, ecowash navoiy da bu hafta 20% chegirma');
    // Nomning bir qismi yetmaydi — to'liq nom kerak.
    expect(composePromoSms({ ...base, text: 'EcoWash da chegirma' })).toBe(
      'EcoWash Navoiy: EcoWash da chegirma',
    );
  });

  it('matn yo‘q / juda uzun — sabab bilan', () => {
    expect(checkPromoSmsText({ ...base, text: '  ' }).problem).toBe('empty');
    expect(checkPromoSmsText({ ...base, text: 'a'.repeat(400) }).problem).toBe(
      'too_long',
    );
    expect(checkPromoSmsText({ ...base, text: 'a'.repeat(150) }).parts).toBe(2);
  });

  it('reklama yo‘li xizmat SMS yo‘lidan o‘tmaydi (claim, SmsChannel, notifyCustomer yo‘q)', () => {
    const dir = join(__dirname);
    for (const f of [
      'promo-sms.service.ts',
      'promo-sms.controller.ts',
      'promo-sms-sender.service.ts',
    ]) {
      // Izohlar olib tashlanadi — ularda bu nomlar ataylab tilga olingan.
      const src = readFileSync(join(dir, f), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      expect(src).not.toMatch(
        /\.claim\(|SmsChannel|notifyCustomer|sms_messages/,
      );
    }
  });
});

describe('Eskiz jo‘natma SMS’lari ro‘yxati', () => {
  it('hujjatdagi shakl: data.result[] + sahifa', () => {
    const r = parseDispatchMessages({
      data: {
        current_page: 1,
        last_page: 3,
        result: [
          {
            user_sms_id: '42',
            status: 'DELIVERED',
            price: 160,
            parts_count: 2,
          },
          { user_sms_id: '43', status: 'WAITING', price: 160, parts_count: 1 },
          { user_sms_id: null, status: 'X' },
        ],
      },
    });
    // Narx faqat yakuniy holatda (hujjatdagi `price` × `parts_count`).
    expect(r).toEqual({
      rows: [
        { userSmsId: '42', status: 'DELIVERED', price: 320 },
        { userSmsId: '43', status: 'WAITING', price: null },
      ],
      hasMore: true,
    });
  });

  it('tanilmagan javob — bo‘sh, davom yo‘q', () => {
    expect(
      parseDispatchMessages({ result: 'Одинокий с детализацией' }),
    ).toEqual({ rows: [], hasMore: false });
    expect(parseDispatchMessages(null)).toEqual({ rows: [], hasMore: false });
  });

  it('holatlar: DELIVERED → yetdi, UNDELIVERED → yetmadi, oraliq → o‘zgarmaydi', () => {
    expect(deliveryStatusOf('DELIVERED')).toBe('delivered');
    expect(deliveryStatusOf('UNDELIVERED')).toBe('failed');
    expect(deliveryStatusOf('TRANSMTD')).toBeNull();
  });
});

describe('aksiya SMS soatlari (qonun: 18:00–09:00 taqiqlangan)', () => {
  // Toshkent = UTC+5
  const tk = (iso: string) => new Date(`${iso}+05:00`);
  it('17:59 — mumkin, 18:00 va 08:59 — yo‘q', () => {
    expect(isPromoSmsQuietHour(tk('2026-12-01T17:59:00'))).toBe(false);
    expect(isPromoSmsQuietHour(tk('2026-12-01T18:00:00'))).toBe(true);
    expect(isPromoSmsQuietHour(tk('2026-12-01T20:30:00'))).toBe(true);
    expect(isPromoSmsQuietHour(tk('2026-12-01T08:59:00'))).toBe(true);
    expect(isPromoSmsQuietHour(tk('2026-12-01T09:00:00'))).toBe(false);
  });
  it('kechqurun — ertasi 09:00, tongda — shu kuni 09:00, kunduz — o‘zgarmaydi', () => {
    expect(promoSmsSendTime(tk('2026-12-01T19:00:00')).toISOString()).toBe(
      tk('2026-12-02T09:00:00').toISOString(),
    );
    expect(promoSmsSendTime(tk('2026-12-31T23:30:00')).toISOString()).toBe(
      tk('2027-01-01T09:00:00').toISOString(),
    );
    expect(promoSmsSendTime(tk('2026-12-01T06:00:00')).toISOString()).toBe(
      tk('2026-12-01T09:00:00').toISOString(),
    );
    expect(promoSmsSendTime(tk('2026-12-01T12:00:00')).toISOString()).toBe(
      tk('2026-12-01T12:00:00').toISOString(),
    );
  });
});

describe('narx chet valyutasida — taqiqlangan (O‘RQ-776, 16-modda)', () => {
  const p = (text: string) =>
    checkPromoSmsText({ senderName: 'Toza', text }).problem;
  it('$, USD, dollar, евро — `currency`; so‘m va oddiy matn — yo‘q', () => {
    expect(p('Gilam yuvish 5$ dan')).toBe('currency');
    expect(p('Narx 10 USD')).toBe('currency');
    expect(p('atigi 3 dollar')).toBe('currency');
    expect(p('Gilam yuvish 30 000 so‘mdan, 20% chegirma')).toBeNull();
    expect(p('Bepul olib ketamiz, tel 901234567')).toBeNull();
  });
});

describe('eskizCoversPromo', () => {
  it('zaxira qolsa qoplaydi; boshqa ketayotgani hisobga olinadi; noma’lum — yo‘q', () => {
    const base = { inflightCost: 0, cost: 100_000, reserve: 300_000 };
    expect(eskizCoversPromo({ ...base, eskiz: 400_000 })).toBe(true);
    expect(eskizCoversPromo({ ...base, eskiz: 399_999 })).toBe(false);
    expect(
      eskizCoversPromo({ ...base, eskiz: 500_000, inflightCost: 150_000 }),
    ).toBe(false);
    expect(eskizCoversPromo({ ...base, eskiz: null })).toBe(false);
  });
});
