import { describe, expect, it } from 'vitest';
import { resources } from '@/i18n';

/**
 * Xodim puli — AVANS tushunchasi YO'Q. Oklad olib tashlangach (hammada
 * kunlik stavka) hamma pul ishlab topilgan; oldinroq berilgani shunchaki
 * qoldiqdan ayiriladi. Ilgari hisob tepasida «to'lov kunigacha berilgan
 * pul avans bo'lib, shundan ushlab qolinadi» qolib ketgan, boshqa joyda
 * esa «avans emas» deyilardi — foydalanuvchi: «qaysi biri to'g'ri?».
 *
 * Mijoz avansi (buyurtma oldindan to'lovi) — boshqa tushuncha, unga
 * tegilmaydi; bu test faqat xodim hisobi matnlarini tekshiradi.
 */
const WORD = /avans|аванс|advance/i;

describe('xodim hisobi matnlarida «avans» yo‘q', () => {
  for (const [loc, res] of Object.entries(resources)) {
    it(loc, () => {
      const r = res as unknown as {
        payroll: {
          statement: { balanceHintScheduled: string; forecast: { advanceHint: string } };
          paidAdvance: string;
        };
        compensationPlan: Record<string, unknown>;
      };
      expect(r.payroll.statement.balanceHintScheduled).not.toMatch(WORD);
      expect(r.payroll.statement.forecast.advanceHint).not.toMatch(WORD);
      expect(JSON.stringify(r.compensationPlan)).not.toMatch(WORD);
    });
  }
});
