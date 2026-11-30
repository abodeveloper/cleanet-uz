import { readFileSync } from 'fs';
import { join } from 'path';
import { canReceivePromoSms } from './promo-sms-rules';

const src = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');

describe('aksiya SMS roziligi', () => {
  const base = {
    phoneNumber: '+998901234567',
    smsOptOut: false,
    promoSmsConsentAt: new Date(),
  };

  it('rozi, voz kechmagan, mobil raqam — oladi', () => {
    expect(canReceivePromoSms(base)).toBe(true);
  });

  it('rozilik yo‘q — olmaydi (buyurtma berish rozilik emas)', () => {
    expect(canReceivePromoSms({ ...base, promoSmsConsentAt: null })).toBe(
      false,
    );
  });

  it('SMS’dan voz kechgan — rozilik bo‘lsa ham olmaydi', () => {
    expect(canReceivePromoSms({ ...base, smsOptOut: true })).toBe(false);
  });

  it('qora ro‘yxatda — rozilik bo‘lsa ham olmaydi', () => {
    expect(canReceivePromoSms({ ...base, isBlacklisted: true })).toBe(false);
  });

  it('o‘chirilgan (faol emas) karta — olmaydi (SQL nusxasi bilan bir xil)', () => {
    expect(canReceivePromoSms({ ...base, isActive: false })).toBe(false);
  });

  it('o‘zbek mobil raqami bo‘lmasa — olmaydi', () => {
    expect(
      canReceivePromoSms({ ...base, phoneNumber: '+7 900 123 45 67' }),
    ).toBe(false);
    expect(canReceivePromoSms({ ...base, phoneNumber: null })).toBe(false);
  });

  it('asosiy raqam almashsa rozilik tozalanadi (xodim va Kabinet yo‘li)', () => {
    const customers = src('customers/customers.service.ts');
    const update = customers.slice(
      customers.indexOf('if (dto.phoneNumber !== undefined) {'),
    );
    expect(update.slice(0, 600)).toContain('PROMO_SMS_CONSENT_CLEARED');
    const profile = src('telegram-bot/customer-profile.service.ts');
    const change = profile.slice(profile.indexOf('async changePhone('));
    expect(change.slice(0, 2200)).toContain('PROMO_SMS_CONSENT_CLEARED');
  });

  it('«SMS yubormaslik» rozilikni ham oladi', () => {
    const customers = src('customers/customers.service.ts');
    const optOut = customers.slice(customers.indexOf('async setSmsOptOut('));
    expect(optOut.slice(0, 900)).toContain('PROMO_SMS_CONSENT_CLEARED');
  });

  it('birlashtirishda rozilik ikkinchi kartadan ko‘chmaydi', () => {
    const customers = src('customers/customers.service.ts');
    // Faqat `merge` funksiyasining o'zi — keyingi metodgacha.
    const start = customers.indexOf('async merge(');
    const next = customers
      .slice(start + 1)
      .search(/\n  (?:private )?async \w+\(/);
    const merge = customers.slice(
      start,
      next < 0 ? undefined : start + 1 + next,
    );
    expect(merge).not.toContain('promoSmsConsent');
  });
});

it('Kabinet bosh ma’lumoti rozilikni select qiladi (aks holda o‘chirgich doim «yo‘q»)', () => {
  const app = src('customer-app/customer-app.service.ts');
  const overview = app.slice(
    app.indexOf('async overview('),
    app.indexOf('async overview(') + 2500,
  );
  expect(overview).toContain("'promoSmsConsentAt'");
  expect(overview).toContain("'smsOptOut'");
});
