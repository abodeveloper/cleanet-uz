import { nudgeDue, nudgeText, refusedIn } from './lead-silence';

/** Toshkent vaqti (UTC+5) bilan. */
const at = (day: number, time: string) =>
  new Date(`2026-12-${String(day).padStart(2, '0')}T${time}:00+05:00`);
/** Eslatma ketadigan birinchi payt — har 10 daqiqada tekshiriladi. */
const firstDue = (lastIn: Date): Date | null => {
  for (let m = 0; m <= 48 * 60; m += 10) {
    const now = new Date(lastIn.getTime() + m * 60_000);
    if (nudgeDue(lastIn, now)) return now;
  }
  return null;
};

describe('jim qolgan mijozga eslatma — payti', () => {
  it('kunduzgi xabar — ertasi kuni ertalab, kechki xabar — ertasi kechqurun', () => {
    expect(firstDue(at(10, '14:00'))).toEqual(at(11, '10:00'));
    expect(firstDue(at(10, '12:00'))).toEqual(at(11, '09:00'));
    expect(firstDue(at(10, '22:30'))).toEqual(at(11, '18:30'));
  });

  it('qaysi soatda yozilmasin: faqat kunduzi va 24 soatdan oldin, albatta bir marta topiladi', () => {
    for (let h = 0; h < 24; h++)
      for (const min of ['00', '20', '40']) {
        const lastIn = at(10, `${String(h).padStart(2, '0')}:${min}`);
        const due = firstDue(lastIn);
        expect(due).not.toBeNull();
        const age = (due!.getTime() - lastIn.getTime()) / 3_600_000;
        expect(age).toBeLessThan(23.5);
        expect(age).toBeGreaterThanOrEqual(9);
        const hour = (due!.getUTCHours() + 5) % 24;
        expect(hour).toBeGreaterThanOrEqual(9);
        expect(hour).toBeLessThan(20);
      }
  });
});

describe('jim qolgan mijozga eslatma — matni', () => {
  const base = {
    lang: 'uz' as const,
    items: ['gilam'],
    onSite: false,
    free: true,
    hasAddress: false,
  };

  it('bitta savol, bitta oson qadam, ogohlantirish yo‘q', () => {
    expect(nudgeText(base)).toBe(
      'Assalomu alaykum! Gilam yuvdirish bo‘yicha qaror qildingizmi? Manzilingizni yozsangiz, o‘zimiz kelib olib ketamiz va tozalab qaytarib beramiz, olib ketish va yetkazish bepul.',
    );
    expect(nudgeText({ ...base, free: false })).not.toContain('bepul');
    expect(nudgeText({ ...base, hasAddress: true })).toContain('Qaysi kun');
    expect(nudgeText({ ...base, items: ['divan'], onSite: true })).toContain(
      'yuvuvchimiz uyingizga boradi, kelishi bepul',
    );
    expect(nudgeText({ ...base, lang: 'ru', items: ['ковёр'] })).toContain(
      'ковёр',
    );
    for (const lang of ['uz', 'ru'] as const)
      expect(nudgeText({ ...base, lang })).not.toMatch(/yopil|закро/i);
  });

  it('rad etgan odamga yuborilmaydi, ikkilangan odamga yuboriladi', () => {
    for (const t of [
      'kerak emas',
      'yo‘q, rahmat',
      'boshqa joyga berdim',
      'yozmang iltimos',
      'керак эмас',
      'не надо',
      'уже сдал в другую',
    ])
      expect(refusedIn([t])).toBe(true);
    for (const t of [
      'o‘ylab ko‘raman',
      'qimmat ekan',
      'rahmat',
      'подумаю',
      'manzilni keyin yozaman',
      '3x4 gilam qancha',
    ])
      expect(refusedIn([t])).toBe(false);
  });
});
