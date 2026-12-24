import { describe, expect, it } from 'vitest';
import { addPromoPhone, promoTextChecks } from './index';

const levels = (text: string) =>
  Object.fromEntries(promoTextChecks(text, `Toza: ${text}`).map((c) => [c.key, c.level]));

describe('promoTextChecks', () => {
  it('yaxshi matn — hammasi joyida', () => {
    expect(levels('Gilam yuvishga 20% chegirma 15-dekabrgacha. Tel: 90 123 45 67')).toEqual({
      latin: 'ok',
      parts: 'ok',
      deadline: 'ok',
      phone: 'ok',
    });
  });
  it('kirill, muddatsiz, telefonsiz — ogohlantirish', () => {
    expect(levels('Гилам ювишга чегирма')).toMatchObject({ latin: 'warn', deadline: 'warn', phone: 'warn' });
  });
  it('«eng arzon» — da’vo; $ — xato; sovg‘a — eslatma', () => {
    const c = promoTextChecks('Eng arzon narx 5$! Sovg‘a bor', 'Toza: Eng arzon narx 5$! Sovg‘a bor');
    expect(c.find((x) => x.key === 'claim')).toMatchObject({ level: 'warn', word: 'Eng arzon' });
    expect(c.find((x) => x.key === 'currency')?.level).toBe('error');
    expect(c.find((x) => x.key === 'prize')?.level).toBe('info');
  });
  it('chegirmasiz matndan muddat so‘ralmaydi', () => {
    expect(levels('Gilamingizni uyingizdan olib ketamiz. Tel: +998 90 123 45 67')).toEqual({ latin: 'ok', parts: 'ok', phone: 'ok' });
  });
  it('narx telefon emas', () => {
    expect(levels('Yuvish narxi 1 200 000 so‘m').phone).toBe('warn');
    expect(levels('Tel: 71 200-11-22').phone).toBe('ok');
  });
  it('2 SMS dan uzun — xato', () => {
    const long = 'a'.repeat(330);
    expect(levels(long).parts).toBe('error');
  });
});

describe('addPromoPhone', () => {
  it('oxiriga bitta nuqta bilan qo‘shiladi; savol va undov qoladi', () => {
    expect(addPromoPhone('Gilam yuvamiz. ', '+998901112233')).toBe('Gilam yuvamiz. Buyurtma uchun: +998901112233.');
    expect(addPromoPhone('Kuting!', '+998901112233')).toBe('Kuting! Buyurtma uchun: +998901112233.');
    expect(addPromoPhone('', '+998901112233')).toBe('Buyurtma uchun: +998901112233.');
  });
});
