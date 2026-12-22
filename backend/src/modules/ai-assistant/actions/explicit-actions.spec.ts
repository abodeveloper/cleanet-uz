import { restoreScript } from './action-text.util';
import { parseWhen } from './action-when';
import {
  isSingleRequest,
  parseCallRequest,
  parseNoteRequest,
  parseReminderRequest,
  parseStaffMessage,
} from './explicit-actions';

/** 2026-12-22 seshanba, 13:00 Toshkent. */
const now = new Date('2026-12-22T08:00:00Z');

describe('aniq so‘rovni modelsiz o‘qish', () => {
  it.each<[string, object]>([
    [
      '25-dekabr soat 10 da soliq to‘lashni eslat',
      { time: '10:00', dayOffset: 3, note: 'soliq to‘lash' },
    ],
    [
      '31.12 kuni yil hisobotini eslat',
      { time: '09:00', dayOffset: 9, note: 'yil hisoboti' },
    ],
    [
      'ertaga ertalab hisobotni eslat',
      { time: '09:00', dayOffset: 1, note: 'hisobot' },
    ],
    [
      'dushanba kuni eslat hisobot topshirishni',
      { time: '09:00', dayOffset: 6, note: 'hisobot topshirish' },
    ],
    ['soat 3 da Umidni chaqirishni eslat', { time: '15:00' }],
    ['bir soatdan keyin mashinani tekshirishni eslat', { minutes: 60 }],
    ['yarim soatdan keyin eslat', { minutes: 30, note: '' }],
    [
      'напомни завтра в 10 позвонить Азизу',
      { time: '10:00', dayOffset: 1, note: 'позвонить Азизу' },
    ],
  ])('eslatma: %s', (q, want) => {
    expect(parseReminderRequest(q, now)).toMatchObject(want);
  });

  it('kirillcha eslatma matni kirillcha qoladi', () => {
    expect(
      parseReminderRequest('соат 18:00 да кассани ёпишни эслат', now),
    ).toEqual({ time: '18:00', note: 'кассани ёпиш' });
  });

  it.each(['31-fevral eslat hisobot', '01.12.2026 eslat hisobot', 'eslat'])(
    'noto‘g‘ri, o‘tgan yoki aytilmagan vaqt jimgina almashtirilmaydi: %s',
    (q) => {
      expect(parseReminderRequest(q, now)).toBeNull();
    },
  );

  it('yil oxirida keyingi yilning sanasi', () => {
    expect(parseWhen('5-yanvar', now).when).toEqual({
      time: '09:00',
      dayOffset: 14,
    });
  });

  it('izoh: № va # ikkalasi ham, xodimga xabar bilan adashmaydi', () => {
    for (const q of [
      '№ 9 izohiga yoz: eshik kodi 45',
      '#9 izohiga yoz: eshik kodi 45',
      '9-buyurtma izohiga yoz: eshik kodi 45',
    ]) {
      expect(parseNoteRequest(q)).toEqual({
        orderRef: '9',
        note: 'eshik kodi 45',
      });
      expect(parseStaffMessage(q)).toBeNull();
    }
    expect(parseNoteRequest('№ 9 изоҳига ёз: эшик коди 45')?.note).toBe(
      'эшик коди 45',
    );
  });

  it('xodimga xabar: ikki nuqtasiz bo‘lsa `loose`', () => {
    expect(parseStaffMessage('Umidga ayt: ertaga erta kelsin')).toEqual({
      name: 'Umid',
      text: 'ertaga erta kelsin',
    });
    expect(
      parseStaffMessage('Umidga xabar yubor ertaga erta kelsin'),
    ).toMatchObject({ name: 'Umid', loose: true });
  });

  it('qo‘ng‘iroq: aytilgan soat olinadi, aytilmasa bo‘sh', () => {
    expect(
      parseCallRequest('Kamolaga ertaga soat 11 ga qo‘ng‘iroq qo‘y', now),
    ).toMatchObject({ time: '11:00', dayOffset: 1 });
    expect(
      parseCallRequest('Kamolaga ertaga qo‘ng‘iroq rejalashtir', now),
    ).not.toHaveProperty('time');
    expect(
      parseCallRequest('rejalashtirilgan qo‘ng‘iroqlar nechta', now),
    ).toBeNull();
  });

  it('bir nechta ish yoki savol — modelga qoladi', () => {
    expect(isSingleRequest('№ 9 ni shoshilinch qil')).toBe(true);
    expect(isSingleRequest('№ 9 ni shoshilinch qil va Umidga ayt')).toBe(false);
    expect(isSingleRequest('№ 9 shoshilinchmi?')).toBe(false);
  });

  it('asl yozuv topilmasa lotinchasi qoladi', () => {
    expect(restoreScript('boshqa', 'касса')).toBe('boshqa');
  });
});
