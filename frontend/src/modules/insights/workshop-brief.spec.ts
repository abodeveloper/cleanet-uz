import { describe, expect, it } from 'vitest';
import { translateIn } from '@/i18n';
import type { Locale } from '@/i18n/types';
import type { WorkshopAnalysis } from './types';
import { workshopBriefText } from './workshop-brief';

const queue: WorkshopAnalysis = {
  status: 'queue',
  days: 30,
  workHoursOnly: true,
  main: { kindName: 'Parda', count: 24, totalMinutes: 540, dryingMinutes: 90 },
  queue: { job: { type: 'work', workName: 'Dazmol' }, waitMinutes: 300 },
  absence: { worker: 'Zulfiya', awayMinutes: 360, otherMinutes: 150 },
  advice: { type: 'grant', only: 'Zulfiya', worker: 'Nodira' },
};
const text = (a: WorkshopAnalysis, locale: Locale = 'uz-Latn') =>
  workshopBriefText(a, (key, params) => translateIn(locale, key, params));

describe('bo‘lim xulosasi matni', () => {
  it('qayerda → qancha → nega → nima qilish kerak', () => {
    expect(text(queue)).toBe(
      'Parda ko‘proq dazmol navbatida kutyapti. ' +
        'So‘nggi 30 kunda 24 ta parda sexda o‘rtacha 9 soat turgan, shundan 5 soat shu navbatda o‘tgan. ' +
        'Tun hisobga kirmagan. ' +
        'Zulfiya ishda bo‘lmagan kunlari navbatda 6 soat kutilgan, boshqa kunlari 2 soat 30 daqiqa. ' +
        'Bu ishga faqat Zulfiya ruxsatli. Nodiraga ham ruxsat berish yordam berishi mumkin.',
    );
  });

  it('navbat yo‘q: quritish ko‘p bo‘lsa shu aytiladi; tarix kam', () => {
    const ok: WorkshopAnalysis = { ...queue, status: 'ok', workHoursOnly: false, queue: null, absence: null, advice: null };
    expect(text(ok)).toBe('Uzoq navbat yo‘q. So‘nggi 30 kunda 24 ta parda sexda o‘rtacha 9 soat turgan.');
    expect(text({ ...ok, main: { ...ok.main, dryingMinutes: 300 } })).toContain('shundan 5 soat qurishga ketgan');
    expect(text({ status: 'thin' })).toContain('ma’lumot hali kam');
  });

  it('to‘rt tilda ham to‘ldirilmagan joy yo‘q', () => {
    for (const locale of ['uz-Latn', 'uz-Cyrl', 'ru', 'en'] as const) {
      for (const type of ['wash', 'pack', 'work'] as const) {
        const a = { ...queue, queue: { job: { type, workName: 'Dazmol' }, waitMinutes: 300 } };
        expect(text(a, locale)).not.toMatch(/\{\{|workshopBrief/);
      }
    }
  });
});
