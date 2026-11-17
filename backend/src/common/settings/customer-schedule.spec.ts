import {
  closedReasonText,
  customerSchedule,
  dayText,
  feasibleWhen,
  nextOpenText,
  operatorCallText,
  pickupLimitText,
} from './customer-schedule';
import {
  sanitizeCustomerBotSettings,
  type CustomerBotHours,
} from './customer-bot';

// 2026-11-22 — yakshanba, 2026-11-23 — dushanba.
const at = (iso: string) => new Date(`${iso}+05:00`);
const HOURS: CustomerBotHours = {
  days: [1, 2, 3, 4, 5, 6],
  open: 9 * 60,
  close: 18 * 60,
};

describe('mijozga ish jadvali — dam olish kuni ham so‘rov olinadi', () => {
  it('yakshanba (dam olish): bugun yo‘q, ertaga bor, operator dushanba 09:00 dan', () => {
    const s = customerSchedule({
      hours: HOURS,
      calendar: null,
      at: at('2026-11-22T11:00:00'),
    });
    expect(s.openNow).toBe(false);
    expect(s.canToday).toBe(false);
    expect(s.canTomorrow).toBe(true);
    expect(closedReasonText(s, 'uz')).toBe('Bugun yakshanba — dam olish kuni');
    expect(nextOpenText(s.next!, 'uz')).toBe('ertaga (dushanba) 09:00');
    expect(operatorCallText(s.next!, 'uz')).toBe(
      'Operator ertaga (dushanba) 09:00 dan keyin qo‘ng‘iroq qiladi.',
    );
  });

  it('ish kuni, ish vaqti tugagan: bugun yo‘q, keyingi — ertaga', () => {
    const s = customerSchedule({
      hours: HOURS,
      calendar: null,
      at: at('2026-11-23T20:00:00'),
    });
    expect(s.today.phase).toBe('after');
    expect(s.canToday).toBe(false);
    expect(closedReasonText(s, 'uz')).toBe('Bugungi ish vaqti tugagan');
    expect(s.next?.offset).toBe(1);
  });

  it('ertalab ochilishdan oldin: bugun MUMKIN, operator bugun 09:00 dan', () => {
    const s = customerSchedule({
      hours: HOURS,
      calendar: null,
      at: at('2026-11-23T07:30:00'),
    });
    expect(s.openNow).toBe(false);
    expect(s.canToday).toBe(true);
    expect(nextOpenText(s.next!, 'uz')).toBe('bugun 09:00');
  });

  it('sex kalendaridagi bayram — nomi bilan, keyingi ish kuni undan keyin', () => {
    const s = customerSchedule({
      hours: HOURS,
      calendar: { workDays: [1, 2, 3, 4, 5, 6], holidays: ['2026-11-23'] },
      holidayNames: { '2026-11-23': 'Korxona bayrami' },
      at: at('2026-11-23T10:00:00'),
    });
    expect(s.openNow).toBe(false);
    expect(closedReasonText(s, 'uz')).toBe('Bugun bayram — Korxona bayrami');
    expect(s.next?.date).toBe('2026-11-24');
  });

  it('shanba: ertaga (yakshanba) ham dam — «Ertaga» taklif qilinmaydi, keyingi — dushanba', () => {
    const s = customerSchedule({
      hours: HOURS,
      calendar: null,
      at: at('2026-11-21T19:00:00'),
    });
    expect(s.canToday).toBe(false);
    expect(s.canTomorrow).toBe(false);
    expect(nextOpenText(s.next!, 'uz')).toBe('dushanba, 23-noyabr, 09:00');
    expect(operatorCallText(s.next!, 'uz')).toBe(
      'Operator dushanba, 23-noyabr, 09:00 dan keyin qo‘ng‘iroq qiladi.',
    );
    expect(operatorCallText(s.next!, 'ru')).toBe(
      'Оператор позвонит в понедельник, 23 ноября с 09:00.',
    );
  });

  it('ish vaqti ham, kalendar ham kiritilmagan — hech narsa taqiqlanmaydi', () => {
    const s = customerSchedule({ hours: null, calendar: null });
    expect(s.known).toBe(false);
    expect(s.openNow).toBeNull();
    expect(s.canToday && s.canTomorrow).toBe(true);
    expect(closedReasonText(s, 'uz')).toBeNull();
  });

  it('faqat kalendar (soatsiz): kun bo‘yicha, soat aytilmaydi', () => {
    const s = customerSchedule({
      hours: null,
      calendar: { workDays: [1, 2, 3, 4, 5], holidays: [] },
      at: at('2026-11-22T12:00:00'),
    });
    expect(s.openNow).toBe(false);
    expect(s.next?.minute).toBeNull();
    expect(dayText(s.next!, 'uz')).toBe('ertaga (dushanba)');
    // Soatsiz ham grammatik jumla («… keyin» qolib ketmaydi).
    expect(operatorCallText(s.next!, 'uz')).toBe(
      'Operator ertaga (dushanba) qo‘ng‘iroq qiladi.',
    );
  });
});

describe('mijoz boti savol-javoblari (sozlama)', () => {
  it('bo‘sh qator tashlanadi, uzunlik va soni cheklanadi', () => {
    const faq = sanitizeCustomerBotSettings({
      ai: {
        faq: [
          { q: '  Dog‘ ketadimi? ', a: 'Ha' },
          { q: 'javobsiz', a: '' },
          { q: 'x'.repeat(300), a: 'y'.repeat(900) },
          ...Array.from({ length: 40 }, (_, i) => ({ q: `q${i}`, a: 'a' })),
        ],
      },
    }).ai.faq;
    expect(faq[0]).toEqual({ q: 'Dog‘ ketadimi?', a: 'Ha' });
    expect(faq[1].q.length).toBe(200);
    expect(faq[1].a.length).toBe(600);
    expect(faq).toHaveLength(30);
    expect(sanitizeCustomerBotSettings(null).ai.faq).toEqual([]);
  });
});

describe('operator va sex — ikki alohida savol', () => {
  it('operator har kuni ishlaydi, sex yakshanba dam: hozir OCHIQ, lekin bugun olib ketish yo‘q', () => {
    const s = customerSchedule({
      hours: { days: [1, 2, 3, 4, 5, 6, 7], open: 540, close: 1080 },
      calendar: { workDays: [1, 2, 3, 4, 5, 6], holidays: [] },
      at: at('2026-11-22T11:00:00'),
    });
    expect(s.openNow).toBe(true);
    expect(closedReasonText(s, 'uz')).toBeNull();
    expect(s.canToday).toBe(false);
    expect(pickupLimitText(s, 'uz')).toBe(
      'Bugun yakshanba — dam olish kuni. Eng erta — ertaga (dushanba).',
    );
  });

  it('bugun mumkin, ertaga sex dam — «Ertaga» yo‘qligi tushuntiriladi', () => {
    const s = customerSchedule({
      hours: HOURS,
      calendar: null,
      at: at('2026-11-21T10:00:00'),
    });
    expect(s.canToday).toBe(true);
    expect(s.canTomorrow).toBe(false);
    expect(pickupLimitText(s, 'uz')).toBe(
      'Ertaga (yakshanba) — dam olish kuni.',
    );
  });

  it('bo‘lmaydigan kun so‘rovda «kelishiladi» ga tushadi', () => {
    const sunday = customerSchedule({
      hours: HOURS,
      calendar: null,
      at: at('2026-11-22T11:00:00'),
    });
    expect(feasibleWhen('today', sunday)).toBe('agree');
    expect(feasibleWhen('tomorrow', sunday)).toBe('tomorrow');
    const unknown = customerSchedule({ hours: null, calendar: null });
    expect(feasibleWhen('today', unknown)).toBe('today');
  });
});
