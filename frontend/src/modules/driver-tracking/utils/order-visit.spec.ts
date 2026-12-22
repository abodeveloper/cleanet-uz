import { describe, expect, it } from 'vitest';
import { uzLatn } from '@/i18n/locales/uz-latn';
import { boardVisitLabel, visitDistanceText } from './order-visit';

const t = (key: string, params?: Record<string, string | number>) => {
  const raw = key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], uzLatn) as string;
  return raw.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(params?.[k] ?? ''));
};

describe('boardVisitLabel', () => {
  const now = Date.parse('2026-10-24T10:12:00Z');
  it('mijoz oldida — necha daqiqadan beri', () => {
    expect(boardVisitLabel(t, { atCustomerSince: '2026-10-24T10:05:00Z', mismatchM: null }, now)).toEqual({
      tone: 'ok',
      text: 'Mijoz oldida, 7 daqiqa',
    });
  });
  it('joy mos emas — masofa bilan', () => {
    expect(boardVisitLabel(t, { atCustomerSince: null, mismatchM: 2340 }, now)?.text).toBe('Joy mos emas: 2,3 km uzoqda');
    expect(visitDistanceText(850)).toBe('850 m');
  });
  it('tashrif yo‘q — belgi yo‘q', () => {
    expect(boardVisitLabel(t, null, now)).toBeNull();
  });
});
