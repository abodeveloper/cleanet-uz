import { customerSchedule } from '../../common/settings/customer-schedule';
import type { CustomerBotHours } from '../../common/settings/customer-bot';
import { CUSTOMER_COPY } from './telegram-customer-copy';
import { withBotLocale } from './telegram-locale';

/**
 * Dam olish kuni / ish vaqtidan keyin mijozga chiqadigan MATN — chizib
 * o'qiladi (foydalanuvchi: «yakshanba yozsa ham buyurtma olinsin, bugun
 * emas, ertaga deb aytilsin»).
 */
const at = (iso: string) => new Date(`${iso}+05:00`);
const HOURS: CustomerBotHours = {
  days: [1, 2, 3, 4, 5, 6],
  open: 540,
  close: 1080,
};
const plain = (html: string) => html.replace(/<[^>]+>/g, '');

const STATES = {
  sunday: at('2026-11-22T11:00:00'),
  afterClose: at('2026-11-23T20:00:00'),
  beforeOpen: at('2026-11-23T07:30:00'),
};

describe('mijoz botida jadval matni', () => {
  it.each(Object.entries(STATES))('%s — uz va ru', (_, when) => {
    const s = customerSchedule({ hours: HOURS, calendar: null, at: when });
    for (const locale of ['uz', 'ru'] as const) {
      const sent = withBotLocale(locale, () =>
        plain(CUSTOMER_COPY.orderSent(s)),
      );
      const ask = withBotLocale(locale, () =>
        plain(CUSTOMER_COPY.orderAskWhen('workshop', s)),
      );
      expect(sent).not.toMatch(/undefined|null|\{\{/);
      expect(ask).not.toMatch(/undefined|null|\{\{/);
    }
  });

  it('yakshanba: sabab, operator qachon, eng erta kun', () => {
    const s = customerSchedule({
      hours: HOURS,
      calendar: null,
      at: STATES.sunday,
    });
    const sent = withBotLocale('uz', () => plain(CUSTOMER_COPY.orderSent(s)));
    expect(sent).toContain('Bugun yakshanba — dam olish kuni.');
    expect(sent).toContain(
      'Operator ertaga (dushanba) 09:00 dan keyin qo‘ng‘iroq qiladi.',
    );
    const ask = withBotLocale('uz', () =>
      plain(CUSTOMER_COPY.orderAskWhen('workshop', s)),
    );
    expect(ask).toContain('Eng erta — ertaga (dushanba).');
    expect(withBotLocale('uz', () => CUSTOMER_COPY.whenTomorrow(s))).toBe(
      'Ertaga (dushanba)',
    );
    const ru = withBotLocale('ru', () => plain(CUSTOMER_COPY.orderSent(s)));
    expect(ru).toContain('Сегодня воскресенье — выходной.');
    expect(ru).toContain('Оператор позвонит завтра (понедельник) с 09:00.');
  });

  it('ertalab ochilishdan oldin: bugun 09:00 dan, «Bugun» taklif qilinadi', () => {
    const s = customerSchedule({
      hours: HOURS,
      calendar: null,
      at: STATES.beforeOpen,
    });
    const sent = withBotLocale('uz', () => plain(CUSTOMER_COPY.orderSent(s)));
    expect(sent).toContain('Operator bugun 09:00 dan keyin qo‘ng‘iroq qiladi.');
    expect(s.canToday).toBe(true);
  });

  it('jadval kiritilmagan — odatiy matn, izoh yo‘q', () => {
    const s = customerSchedule({ hours: null, calendar: null });
    const sent = withBotLocale('uz', () => plain(CUSTOMER_COPY.orderSent(s)));
    expect(sent).toContain('Operator tez orada');
    const ask = withBotLocale('uz', () =>
      plain(CUSTOMER_COPY.orderAskWhen('workshop', s)),
    );
    expect(ask).not.toContain('Eng erta');
  });
});
