import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { payPeriodLabel, payPeriodToDate } from './period-range';

const read = (rel: string) => readFileSync(resolve(__dirname, rel), 'utf8');

/**
 * «Mening statistikam» — korxonaning JORIY TO'LOV DAVRI bo'yicha (haftada
 * to'lansa to'lov haftasi, aks holda oy). Ilgari hamma joyda kalendar oyga
 * qotirilgan edi («Mening statistikam (shu oy)»).
 */
describe('mening statistikam — joriy to‘lov davri', () => {
  it('oraliq: davr boshidan BUGUNGACHA, davr oxiridan oshmaydi', () => {
    expect(
      payPeriodToDate({ kind: 'week', from: '2026-10-05', to: '2026-10-11', today: '2026-10-07' }),
    ).toEqual({ from: '2026-10-05', to: '2026-10-07' });
    // To'lov kuni: ko'rsatilayotgan davr — o'tgan hafta (bugun undan keyin).
    expect(
      payPeriodToDate({ kind: 'week', from: '2026-09-28', to: '2026-10-04', today: '2026-10-05' }),
    ).toEqual({ from: '2026-09-28', to: '2026-10-04' });
  });

  it('davr nomi IXCHAM: yil va oy takrorlanmaydi', () => {
    const months = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
    const week = (from: string, to: string) =>
      payPeriodLabel({ kind: 'week', from, to, today: to }, months);
    expect(week('2026-10-05', '2026-10-11')).toBe('5–11 oktabr');
    expect(week('2026-09-28', '2026-10-04')).toBe('28 sentabr – 4 oktabr');
    expect(
      payPeriodLabel({ kind: 'month', from: '2026-10-01', to: '2026-10-31', today: '2026-10-07' }, months),
    ).toBe('Oktabr');
  });

  it('davrni SERVER aytadi — hisob sahifasi bilan bir xil qoida', () => {
    const svc = read('../../../../backend/src/modules/payroll/payroll.service.ts');
    expect(svc).toMatch(/async getCurrentPayPeriod\(\)[\s\S]{0,300}this\.resolveViewPeriod\(undefined/);
    expect(read('../../../../backend/src/modules/payroll/payroll.controller.ts')).toContain(
      "@Get('me/pay-period')",
    );
  });

  it('statistika ekranlari kalendar oyni o‘zi hisoblamaydi (web va mobil)', () => {
    for (const rel of [
      '../../pages/dashboard/_components/MyPayCard.tsx',
      '../../pages/dashboard/_components/MyEarningsCards.tsx',
      '../../pages/me/MyWorkStatsPanel.tsx',
      '../../../../mobile/src/features/dashboard/MyStatsSection.tsx',
      '../../../../mobile/src/features/payroll/MyStatsView.tsx',
    ]) {
      const src = read(rel);
      expect(src, rel).toContain('useMyPayPeriod(');
      expect(src, rel).not.toContain('monthToDateRange(');
    }
  });

  it('sarlavhada «(shu oy)» qotirilmagan — davr alohida aytiladi', () => {
    for (const lang of ['uz-latn', 'uz-cyrl', 'ru', 'en']) {
      const src = read(`../../i18n/locales/${lang}.ts`);
      const block = src.slice(src.indexOf('\n    myStats: {'), src.indexOf('\n    myStats: {') + 400);
      expect(block, lang).toContain('periodWeek:');
      expect(block, lang).not.toMatch(/title: '[^']*\(/);
    }
  });
});

/**
 * Kassirga korxonaning «Sof foyda»si ko'rsatilmaydi — tushuncha rahbar
 * sahifasidan ham olib tashlangan; kassirning raqami — bugungi kassa.
 */
describe('kassir bosh sahifasi — «Sof foyda» yo‘q', () => {
  it('web, mobil va mobil «Moliya» tabi', () => {
    for (const rel of [
      '../../pages/dashboard/CashierDashboard.tsx',
      '../../pages/dashboard/AdminDashboard.tsx',
      '../../../../mobile/src/features/dashboard/CashierDashboard.tsx',
      '../../../../mobile/app/(tabs)/finance.tsx',
    ]) {
      expect(read(rel), rel).not.toContain('netProfit');
    }
  });
});
