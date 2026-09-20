import { describe, expect, it } from 'vitest';
import { uzLatn } from './locales/uz-latn';
import { uzCyrl } from './locales/uz-cyrl';
import { ru } from './locales/ru';
import { en } from './locales/en';

/**
 * Guard: ish haqi matnlarida «yetkazish» so'zi ishlatilmasin.
 *
 * Ish bo'yicha haq buyurtma YAKUNLANGANDA hisoblanadi
 * (`ord.status = COMPLETED`), yetkazilganda emas. Buyurtma yetkazilmay ham
 * yakunlanadi: mijoz o'zi olib ketadi yoki joyida yuvish bo'ladi.
 *
 * Bu matnlar uch marta xato yozilgan edi — «hali yetkazilmagan», «faqat
 * yetkazilgan buyurtmalar», «yetkazishni kutmaydi» — shuning uchun qoida
 * testga qulflandi.
 *
 * DIQQAT: bu yerga faqat YAKUNLANISH qoidasini tushuntiradigan kalitlar
 * kiradi. Haydovchi amali haqidagi matnlar («olib kelish/yetkazish foizi»,
 * «yetkazish: {{deliveries}}») bu ro'yxatga QO'SHILMAYDI — u yerda
 * «yetkazish» to'g'ri so'z.
 */
const KEY_PATHS = [
  'payBreakdown.ruleVariable',
  'payBreakdown.completedOnlyNote',
  'payBreakdown.modelIntro',
  'payBreakdown.variableHint',
  'payBreakdown.baseDailyHint',
  'payroll.completedOnlyRule',
  'payroll.close.ruleVariable',
  'payroll.close.pendingCompletion',
  'payroll.close.leftoverHint',
  'payroll.summary.totalHint',
  'compensationPlan.dailyHint',
  'compensationPlan.dailyBaseNote',
  'compensationPlan.completedOnlyNote',
  'myReports.completedOnlyPayHint',
  'myReports.dailyEarnedSub',
  'myReports.operatorDayOrdersSub',
  'myReports.operatorDayOpenedHint',
  'reports.finance.structureBase',
  'reports.finance.structureBaseHint',
];

/** Har tilda «yetkazish» ildizi. */
const FORBIDDEN: Record<string, string> = {
  'uz-Latn': 'yetkaz',
  'uz-Cyrl': 'етказ',
  ru: 'достав',
  en: 'deliver',
};

const LOCALES: Record<string, unknown> = {
  'uz-Latn': uzLatn,
  'uz-Cyrl': uzCyrl,
  ru,
  en,
};

function read(obj: unknown, path: string): string | undefined {
  let cur: unknown = obj;
  for (const part of path.split('.')) {
    if (typeof cur !== 'object' || cur === null) return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return typeof cur === 'string' ? cur : undefined;
}

describe('ish haqi matnlari — «yakunlangan», «yetkazilgan» emas', () => {
  it('barcha kalitlar to‘rtala tilda mavjud', () => {
    const missing: string[] = [];
    for (const [loc, dict] of Object.entries(LOCALES)) {
      for (const path of KEY_PATHS) {
        if (!read(dict, path)) missing.push(`${loc}: ${path}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('hech birida «yetkazish» so‘zi yo‘q', () => {
    const hits: string[] = [];
    for (const [loc, dict] of Object.entries(LOCALES)) {
      const bad = FORBIDDEN[loc]!;
      for (const path of KEY_PATHS) {
        const value = read(dict, path);
        if (value && value.toLowerCase().includes(bad)) {
          hits.push(`${loc} · ${path}: ${value}`);
        }
      }
    }
    expect(hits).toEqual([]);
  });
});
