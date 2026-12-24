import { describe, expect, it } from 'vitest';
import { announcementDiscount } from './announcement-discount';

const of = (title: string, body = '', kind = 'promo') => announcementDiscount({ kind, title, body });

describe('aksiya stikeri', () => {
  it('chegirma foizi — har alifbo va tilda', () => {
    expect(of("Ko'rpa yuvishga 20% chegirma")).toBe('−20%');
    expect(of('Körpa yuvişga 20% çegirma')).toBe('−20%');
    expect(of('Кўрпа ювишга 15 фоиз чегирма')).toBe('−15%');
    expect(of('Скидка 20%')).toBe('−20%');
    expect(of('20% off')).toBe('−20%');
    expect(of('Yangi yil sovg‘asi', 'QISH25 kodi bilan 25% chegirma.')).toBe('−25%');
  });
  it('chegirma bo‘lmagan foiz stiker bo‘lmaydi', () => {
    expect(of("Gilamingiz 100% toza qaytadi")).toBeNull();
    expect(of("Paxtasi 50% bo'lgan ko'rpa")).toBeNull();
    expect(of('100% toza yuvamiz', '20% chegirma')).toBe('−20%');
    expect(of('100% chegirma')).toBeNull();
    expect(of('20% chegirma', '', 'news')).toBeNull();
  });
});
