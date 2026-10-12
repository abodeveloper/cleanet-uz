import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * «Maosh berish» ro'yxati xodim QOLDIG'IDAN tuziladi, shuning uchun
 * qoldiqni o'zgartiradigan har amal uni ham yangilashi shart.
 *
 * Ilgari to'lov/mukofot/jarima mutatsiyalari faqat `accounts` va `account`
 * kalitlarini yangilardi: «Pul berish» bosilgach xodim ro'yxatda eski
 * summa bilan turaverar va kassir unga ikkinchi marta pul berishi mumkin
 * edi — sahifa qayta yuklanmaguncha.
 */
describe('«Maosh berish» qoldiq o‘zgarganda yangilanadi', () => {
  const src = readFileSync(join(__dirname, 'hooks.ts'), 'utf8');
  // Har `onSuccess` bloki — keyingi `onError` gacha.
  const blocks = src
    .split('onSuccess:')
    .slice(1)
    .map((b) => b.split('onError')[0]);
  const balanceBlocks = blocks.filter((b) => b.includes("[KEY, 'accounts']"));

  it('qoldiqni yangilaydigan mutatsiyalar topildi', () => {
    expect(balanceBlocks.length).toBeGreaterThanOrEqual(6);
  });

  it('ularning har biri `payday` ni ham yangilaydi', () => {
    for (const b of balanceBlocks) {
      expect(b).toContain("[KEY, 'payday']");
    }
  });

  // Qoldiq payroll modulidan TASHQARIDA ham o'zgaradi.
  const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

  it('chiqim (cho‘ntak chiqimi) payroll keshini yangilaydi', () => {
    const fn = read('expenses/hooks/useExpenses.ts')
      .split('function invalidateExpenses')[1]
      .split('\n}')[0];
    expect(fn).toContain("['payroll']");
  });

  it('javobgarlikni ish haqidan undirish payroll keshini yangilaydi', () => {
    const fn = read('payments/hooks/usePayments.ts')
      .split('export function useSettleStaffLiability')[1]
      .split('export function')[0];
    expect(fn).toContain("['payroll']");
  });
});
