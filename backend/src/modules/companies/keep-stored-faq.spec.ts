import { keepStoredFaq } from './companies.service';

describe('mijoz boti sozlamasi — eski mijoz savol-javobni o‘chirmaydi', () => {
  const stored = { ai: { enabled: true, faq: [{ q: 'Q', a: 'A' }] } };
  it('`faq` kalitsiz kelsa — saqlangani qoladi', () => {
    expect(keepStoredFaq({ ai: { enabled: false } }, stored)).toEqual({
      ai: { enabled: false, faq: [{ q: 'Q', a: 'A' }] },
    });
  });
  it('`faq` berilgan bo‘lsa (bo‘sh ham) — o‘sha yoziladi', () => {
    expect(keepStoredFaq({ ai: { faq: [] } }, stored)).toEqual({
      ai: { faq: [] },
    });
  });
});

describe('AI bilim maydonlari — eski forma ochilgan yil va mo‘ljalni o‘chirmaydi', () => {
  const stored = {
    ai: { enabled: true, faq: [], foundedYear: 2015, landmark: 'Bozor yonida' },
  };
  it('kalitlarsiz kelsa — saqlangani qoladi', () => {
    expect(keepStoredFaq({ ai: { enabled: true } }, stored)).toEqual({
      ai: { enabled: true, faq: [], foundedYear: 2015, landmark: 'Bozor yonida' },
    });
  });
  it('`null` bilan kelsa — tozalanadi (rahbar o‘chirdi)', () => {
    expect(
      keepStoredFaq({ ai: { faq: [], foundedYear: null, landmark: null } }, stored),
    ).toEqual({ ai: { faq: [], foundedYear: null, landmark: null } });
  });
});
