import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { canCorrectToday } from '@/modules/incentives/progress';

/**
 * Pasaytirishda «Hozirdan / Bugundan» — faqat bugun kiritilgan tarifni
 * tuzatishda. Ilgari tanlagich variantni ochiq qoldirar, sariq ogohlantirish
 * chiqarar va saqlashda server rad etardi (foydalanuvchi xato oynasiga
 * tushgan). Endi tanlagich serverning o'z javobini oladi (`correctable`) va
 * taqiqlangan variantni o'chiradi (mobilda — ko'rsatmaydi).
 */
const root = resolve(__dirname, '../../..');
const read = (f: string) => readFileSync(resolve(root, f), 'utf8');

describe('pasaytirish — «Hozirdan» faqat tuzatishda', () => {
  it('tanlagich taqiqlangan variantni o‘chiradi va «Ertadan» ga qaytaradi', () => {
    const web = read('src/components/payroll/RateEffectivePicker.tsx');
    expect(web).toContain('const nowBlocked = reduction && !correctable;');
    expect(web).toContain("disabled={mode === 'now' && nowBlocked}");
    expect(web).toContain("mode: 'tomorrow'");
    const mobile = read('../mobile/src/components/payroll/RateEffectivePicker.tsx');
    expect(mobile).toContain('const nowBlocked = reduction && !correctable;');
  });

  it('har bir tanlagich `correctable` ni uzatadi', () => {
    for (const f of [
      'src/components/payroll/CompensationPlanDialog.tsx',
      'src/components/payroll/PayrollRatesTab.tsx',
      'src/components/services/ServiceTypeDialog.tsx',
      'src/components/incentives/IncentiveRuleDialog.tsx',
      'src/components/incentives/IncentiveToggleDialog.tsx',
      '../mobile/app/settings/payroll-rates.tsx',
    ]) {
      const src = read(f);
      const pickers = src.match(/<RateEffectivePicker\b[\s\S]*?\/>/g) ?? [];
      expect(pickers.length, f).toBeGreaterThan(0);
      for (const p of pickers) {
        if (p.includes('reduction=')) expect(p, f).toContain('correctable=');
      }
    }
  });

  it('rag‘bat: bugun yozilgan, bugundan amal qiladigan versiya — tuzatish', () => {
    const now = new Date(2026, 8, 26, 14, 0);
    const v = (effectiveFrom: string, createdAt: Date) => ({
      current: {
        id: 'v',
        rewardMode: 'flat' as const,
        effectiveFrom,
        active: true,
        tiers: [],
        minMeasure: 30,
        createdAt: createdAt.toISOString(),
      },
    });
    expect(canCorrectToday(v('2026-09-26', new Date(2026, 8, 26, 9)), now)).toBe(true);
    expect(canCorrectToday(v('2026-09-26', new Date(2026, 8, 25, 18)), now)).toBe(false);
    expect(canCorrectToday(v('2026-09-20', new Date(2026, 8, 26, 9)), now)).toBe(false);
    expect(canCorrectToday({ current: null }, now)).toBe(false);
  });
});
