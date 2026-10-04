import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * «Ishlangan kunlar» kalendarida PUL HOLATI yo'q.
 *
 * Ilgari kun «To'langan / Hali to'lanmagan» deb bo'yalar va tepada
 * «Hali to'lanmagani ≈ X» turardi — lekin belgi pulga emas, oyning
 * MUHRLANGANIGA (`isBusinessDayCovered`) qarardi. Qoldiq jonli va pul
 * muhrdan qat'i nazar istalgan kuni beriladi, ya'ni belgi yolg'on edi
 * (foydalanuvchi: «to'langan yoki to'lanmagan degan tushunchani qayerdan
 * olyapsan?»). Kalendar faqat qaysi kunlari ishlaganini aytadi; pul
 * holati — xodim hisobida (qoldiq, hisob tarixi).
 */
const root = resolve(__dirname, '../../../..');
const read = (f: string) => readFileSync(resolve(root, f), 'utf8');

describe('ish kunlari kalendari — pul holati yo‘q', () => {
  it('ekran «to‘langan» belgisini chizmaydi', () => {
    const card = read('frontend/src/components/payroll/WorkerActivityDaysCard.tsx');
    expect(card).not.toMatch(/\.closed\b|openDayCount|legendOpen|legendClosed|dailyEstimate/);
  });

  it('server kun uchun muhr holatini qaytarmaydi', () => {
    const service = read('backend/src/modules/payroll/payroll.service.ts');
    const start = service.indexOf('async getWorkerActivityDays(');
    const body = service.slice(start, service.indexOf('\n  }\n', start));
    expect(body).not.toContain('this.isBusinessDayCovered(');
    expect(body).not.toContain('openDayCount');
  });
});
