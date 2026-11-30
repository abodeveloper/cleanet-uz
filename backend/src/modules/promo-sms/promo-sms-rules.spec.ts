import { readFileSync } from 'fs';
import { join } from 'path';
import { smsSegments } from '../sms/customer-sms';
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
          { user_sms_id: '42', status: 'DELIVERED' },
          { user_sms_id: null, status: 'X' },
        ],
      },
    });
    expect(r).toEqual({
      rows: [{ userSmsId: '42', status: 'DELIVERED' }],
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
