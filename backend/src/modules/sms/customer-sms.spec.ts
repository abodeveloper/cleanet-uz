import { readFileSync } from 'fs';
import { join } from 'path';
import {
  customerSmsTemplateSamples,
  isCustomerSmsKind,
  smsAmount,
  smsCompanyName,
  smsDebt,
  smsOnWay,
  smsSegments,
  tashkentMonthStart,
} from './customer-sms';
import { passwordResetSmsText } from './eskiz-sms.util';

describe('customer-sms', () => {
  it('Eskiz shartnomasi: faqat xizmat SMS — reklama so‘zlari yo‘q (4.1.5, 4.1.9)', () => {
    const AD = /chegirma|aksiya|bonus|sovg|skidka|akciya|%|yangilik|taklif/i;
    for (const { text } of customerSmsTemplateSamples()) {
      expect(text).not.toMatch(AD);
    }
    expect(passwordResetSmsText('1234')).not.toMatch(AD);
  });

  it('shartnoma qoidalari hujjati bor va SMS kodi unga ishora qiladi', () => {
    const doc = readFileSync(
      join(__dirname, '../../../../docs/agents/eskiz-sms-rules.md'),
      'utf8',
    );
    expect(doc).toContain('3096-2026');
    expect(doc).toContain('sms_opt_out');
  });

  it('SMS matnida NBSP yo‘q (Eskiz shablon bilan mos kelsin)', () => {
    for (const { text } of customerSmsTemplateSamples()) {
      expect(text.includes('\u00a0')).toBe(false);
    }
  });

  it('shablonlar lotin, kirillsiz, tipografik tutuqsiz (Eskiz moderatsiyasi)', () => {
    for (const { text } of customerSmsTemplateSamples()) {
      expect(/[а-яА-ЯёЁўқғҳ]/u.test(text)).toBe(false);
      expect(/[‘’ʻʼ—]/u.test(text)).toBe(false);
      expect(text).toMatch(/^Navoiy Gilam: /);
      expect(smsSegments(text)).toBeLessThanOrEqual(2);
    }
  });

  it('buyurtma raqami «№ 12» shaklida', () => {
    expect(
      smsOnWay({ company: 'A', orderNumber: 12, onSite: false }),
    ).toContain('№ 12');
  });

  it('korxona nomi qisqartiriladi va tutuq ASCII ga keltiriladi', () => {
    expect(smsCompanyName('O‘zbek gilam yuvish markazi va boshqalar')).toBe(
      "O'zbek gilam yuvish mark",
    );
    expect(smsCompanyName(null)).toBe('Cleanet');
  });

  it('summa — oddiy bo‘shliq bilan, tiyinsiz', () => {
    expect(smsAmount('150000.00')).toBe('150 000');
    expect(
      smsDebt({ company: 'A', amount: smsAmount(1234567), stage: 'today' }),
    ).toBe("A: qarzingiz 1 234 567 so'm, to'lash muddati bugun.");
  });

  it('segmentlar: GSM 160, Unicode 70', () => {
    expect(smsSegments('a'.repeat(160))).toBe(1);
    expect(smsSegments('a'.repeat(161))).toBe(2);
    expect(smsSegments('№'.repeat(70))).toBe(1);
    expect(smsSegments('№'.repeat(71))).toBe(2);
  });

  it('Toshkent oyi boshi', () => {
    // 2026-11-30 21:00 UTC = 2026-12-01 02:00 Toshkent → dekabr boshi.
    expect(
      tashkentMonthStart(new Date('2026-11-30T21:00:00Z')).toISOString(),
    ).toBe('2026-11-30T19:00:00.000Z');
  });

  it('noma’lum tur SMS emas', () => {
    expect(isCustomerSmsKind('ready')).toBe(true);
    expect(isCustomerSmsKind('done')).toBe(false);
    expect(isCustomerSmsKind(undefined)).toBe(false);
  });

  it('router va scheduler SMS ni faqat shablon va smsKind bilan yuboradi', () => {
    const dir = join(__dirname, '../notifications');
    for (const file of [
      'notification-router.service.ts',
      'notification-scheduler.service.ts',
    ]) {
      const src = readFileSync(join(dir, file), 'utf8');
      const blocks = src.split('channel: NotificationChannel.SMS').slice(1);
      expect(blocks.length).toBeGreaterThan(0);
      for (const b of blocks) {
        expect(b.slice(0, 600)).toMatch(/smsKind/);
      }
    }
  });
});
