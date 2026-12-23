import { describe, expect, it } from 'vitest';
import { translateIn } from '@/i18n';
import type { Locale } from '@/i18n/types';
import type { WorkshopAnalysis } from './types';
import { workshopBriefText } from './workshop-brief';

const queue: WorkshopAnalysis = {
  status: 'queue',
  days: 30,
  workHoursOnly: true,
  main: { kindName: 'Parda', count: 24, totalMinutes: 540, dryingMinutes: 90, dryingUnknown: false },
  queue: { job: { type: 'work', workName: 'Dazmol' }, waitMinutes: 300, few: null },
  absence: { worker: 'Zulfiya', awayMinutes: 360, otherMinutes: 150 },
  advice: { type: 'grant', only: 'Zulfiya', worker: 'Nodira' },
};
const text = (a: WorkshopAnalysis, locale: Locale = 'uz-Latn') =>
  workshopBriefText(a, (key, params) => translateIn(locale, key, params));

describe('bo‘lim xulosasi matni', () => {
  it('qayerda → qancha → nega → nima qilish kerak', () => {
    expect(text(queue)).toBe(
      'Parda ko‘proq dazmol navbatida kutyapti. ' +
        'So‘nggi 30 kunda 24 ta parda tsexda o‘rtacha 9 soat turgan, shundan 5 soat shu navbatda o‘tgan. ' +
        'Tun hisobga kirmagan. ' +
        'Zulfiya ishda bo‘lmagan kunlari navbatda 6 soat kutilgan, boshqa kunlari 2 soat 30 daqiqa. ' +
        'Bu ishga faqat Zulfiya ruxsatli. Nodiraga ham ruxsat berish yordam berishi mumkin.',
    );
  });

  it('bir necha buyum turib qolgan: hammasi kutyapti demaydi', () => {
    const a: WorkshopAnalysis = {
      ...queue,
      main: { ...queue.main, kindName: 'Gilam', count: 155 },
      queue: {
        job: { type: 'pack', workName: null },
        waitMinutes: 100,
        few: { count: 13, waitMinutes: 780, usualMinutes: 40 },
      },
      absence: null,
      advice: null,
    };
    expect(text(a)).toBe(
      'Gilam qadoqlash navbatida odatda uzoq kutmaydi, lekin ayrimlari turib qolgan. ' +
        'So‘nggi 30 kunda 155 ta buyumdan 13 tasi shu navbatda o‘rtacha 13 soat kutgan, qolganlari odatda 40 daqiqa. ' +
        'Tun hisobga kirmagan.',
    );
  });

  it('navbat yo‘q: quritish ko‘p bo‘lsa shu aytiladi; tarix kam', () => {
    const ok: WorkshopAnalysis = { ...queue, status: 'ok', workHoursOnly: false, queue: null, absence: null, advice: null };
    expect(text(ok)).toBe('Uzoq navbat yo‘q. So‘nggi 30 kunda 24 ta parda tsexda o‘rtacha 9 soat turgan.');
    expect(text({ ...ok, main: { ...ok.main, dryingMinutes: 300 } })).toContain('shundan 5 soat qurishga ketgan');
    expect(text({ status: 'thin' })).toContain('ma’lumot hali kam');
  });

  it('quritish vaqti kiritilmagan — navbat ham, «navbat yo‘q» ham demaydi', () => {
    const a: WorkshopAnalysis = {
      ...queue,
      status: 'unclear',
      main: { ...queue.main, dryingMinutes: 300, dryingUnknown: true },
      queue: null,
      absence: null,
      advice: { type: 'set_drying' },
    };
    expect(text(a)).toBe(
      'So‘nggi 30 kunda 24 ta parda tsexda o‘rtacha 9 soat turgan. Shundan 5 soat yuvilgandan keyin o‘tgan. ' +
        'Bu turga quritish vaqti kiritilmagan, shuning uchun qanchasi qurish, qanchasi navbat ekani noma’lum. ' +
        'Tun hisobga kirmagan. Quritish vaqti kiritilsa, navbat aniq ko‘rinadi.',
    );
    for (const locale of ['uz-Cyrl', 'ru', 'en'] as const) expect(text(a, locale)).not.toMatch(/\{\{|workshopBrief/);
  });

  it('to‘rt tilda ham to‘ldirilmagan joy yo‘q', () => {
    for (const locale of ['uz-Latn', 'uz-Cyrl', 'ru', 'en'] as const) {
      for (const type of ['wash', 'pack', 'work'] as const) {
        const a = { ...queue, queue: { job: { type, workName: 'Dazmol' }, waitMinutes: 300, few: null } };
        expect(text(a, locale)).not.toMatch(/\{\{|workshopBrief/);
        const few = { count: 3, waitMinutes: 1200, usualMinutes: 40 };
        expect(text({ ...a, queue: { ...a.queue, few } }, locale)).not.toMatch(/\{\{|workshopBrief/);
      }
    }
  });
});
