import { describe, expect, it } from 'vitest';
import { fillPromoExample, PROMO_SMS_EXAMPLES, promoSmsParts, promoUntilLabel, suggestPromoComment } from './index';

describe('SMS xabarnoma namunalari', () => {
  it('eng uzun nom (24 belgi), eng uzun oy va telefon bilan ham 1 SMS', () => {
    const name = 'A'.repeat(24);
    for (const { text } of PROMO_SMS_EXAMPLES) {
      const full = `${name}: ${fillPromoExample(text, name, '+998935221776', '30-sentabr')}`;
      expect(promoSmsParts(full), full).toBe(1);
    }
  });

  it('o‘rinbosar qolmaydi; telefon yo‘q bo‘lsa raqamli gap tushadi', () => {
    for (const { text } of PROMO_SMS_EXAMPLES) {
      expect(fillPromoExample(text, 'EcoWash', '+998935221776', '31-dekabr')).not.toMatch(/[{}]/);
      expect(fillPromoExample(text, 'EcoWash', null, '31-dekabr')).not.toMatch(/[{}]|Buyurtma uchun:|Buyurtma:/);
    }
  });

  it('marketing qoidasi: bosim, isbotsiz «eng», ko‘p undov va emoji yo‘q', () => {
    for (const { text } of PROMO_SMS_EXAMPLES) {
      expect(text).not.toMatch(/eng (yaxshi|arzon|sifatli)|shoshiling|sog'indik|!{1}.*!/i);
      expect(text).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
    }
  });

  it('muddat — oy oxiri, oz qolsa keyingi oy', () => {
    expect(promoUntilLabel(new Date('2026-11-10T07:00:00Z'))).toBe('30-noyabr');
    expect(promoUntilLabel(new Date('2026-11-28T07:00:00Z'))).toBe('31-dekabr');
    expect(promoUntilLabel(new Date('2026-12-29T07:00:00Z'))).toBe('31-yanvar');
  });
});

describe('moderatorga izoh taklifi', () => {
  it('foiz va sanani o‘zgaruvchan deb aytadi, ularsiz — taklif yo‘q', () => {
    const c = suggestPromoComment('Gilam yuvishga 20% chegirma. Aksiya 31-dekabrgacha amal qiladi.');
    expect(c).toContain('chegirma foizi (20%)');
    expect(c).toContain('aksiya muddati (31-dekabr)');
    expect(suggestPromoComment('Gilamingizni uyingizdan olib ketamiz.')).toBeNull();
  });
});
