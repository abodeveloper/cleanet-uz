import { promoAudienceSql, sanitizePromoAudience } from './promo-sms-audience';

describe('SMS xabarnoma — kimga', () => {
  it('noma’lum tanlov — hamma rozilar; kun chegarasi qisiladi', () => {
    expect(sanitizePromoAudience({ kind: 'x' })).toEqual({ kind: 'all' });
    expect(sanitizePromoAudience({ kind: 'customers', days: 9 })).toEqual({ kind: 'customers' });
    expect(sanitizePromoAudience({ kind: 'inactive' })).toEqual({ kind: 'inactive', days: 60 });
    expect(sanitizePromoAudience({ kind: 'inactive', days: 2 })).toEqual({ kind: 'inactive', days: 7 });
    expect(sanitizePromoAudience({ kind: 'inactive', days: 9999 })).toEqual({ kind: 'inactive', days: 730 });
  });

  it('yo‘qotilganlar — faqat tekshirilgan id, bo‘sh bo‘lsa hech kim', () => {
    expect(promoAudienceSql({ kind: 'lapsed' }, 'c', [])).toBe('FALSE');
    expect(promoAudienceSql({ kind: 'lapsed' }, 'c', ["x'); DROP TABLE x;--"])).toBe('FALSE');
    const id = '11111111-2222-4333-8444-555555555555';
    expect(promoAudienceSql({ kind: 'lapsed' }, 'c', [id])).toBe(`c.id IN ('${id}')`);
  });

  it('oxirgi buyurtmadan beri kun — SQL ichida faqat raqam', () => {
    expect(promoAudienceSql({ kind: 'inactive', days: 90 }, 'c')).toContain("interval '90 days'");
  });
});

describe('chiqarib tashlanganlar', () => {
  const ID = '11111111-2222-4333-8444-555555555555';
  it('faqat UUID, takrorsiz, vergulli satr ham', () => {
    expect(sanitizePromoAudience({ kind: 'all', exclude: `${ID},bad,${ID.toUpperCase()}` })).toEqual({
      kind: 'all',
      exclude: [ID],
    });
    expect(sanitizePromoAudience({ kind: 'all', exclude: [] })).toEqual({ kind: 'all' });
  });
  it('har qanday tanlovga NOT IN qo‘shiladi', () => {
    expect(promoAudienceSql({ kind: 'all', exclude: [ID] }, 'c')).toBe(`(TRUE) AND c.id NOT IN ('${ID}')`);
    expect(promoAudienceSql({ kind: 'all', exclude: ["x') OR TRUE --"] }, 'c')).toBe('TRUE');
  });
});
