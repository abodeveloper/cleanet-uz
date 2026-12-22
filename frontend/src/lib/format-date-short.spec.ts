import { describe, expect, it } from 'vitest';
import { formatDateTimeRangeShort, formatDateTimeShort } from './format-date';

describe('formatDateTimeShort — zich jadval sanasi', () => {
  const now = new Date('2026-12-18T11:00:00.000Z');

  it('yaqin kun so‘z bilan, uzog‘i qisqa oy bilan', () => {
    expect(formatDateTimeShort('2026-12-18T13:00:00.000Z', 'uz-Latn', now)).toMatch(/^Bugun 18:00$/i);
    expect(formatDateTimeShort('2026-12-15T13:00:00.000Z', 'uz-Latn', now)).toBe('15-dek, 18:00');
    expect(formatDateTimeShort('2026-12-15T13:00:00.000Z', 'ru', now)).toBe('15 дек, 18:00');
  });

  it('iyun va iyul adashmaydi', () => {
    expect(formatDateTimeShort('2026-06-15T13:00:00.000Z', 'uz-Latn', now)).toBe('15-iyun, 18:00');
    expect(formatDateTimeShort('2026-07-15T13:00:00.000Z', 'uz-Latn', now)).toBe('15-iyul, 18:00');
  });

  it('boshqa yil bo‘lsa yili yoziladi', () => {
    expect(formatDateTimeShort('2025-12-15T13:00:00.000Z', 'uz-Latn', now)).toBe('15-dek 2025, 18:00');
  });

  it('oraliq: shu kunning o‘zida ikkinchi sana takrorlanmaydi', () => {
    const range = (a: string, b: string) => formatDateTimeRangeShort(a, b, 'uz-Latn', now);
    expect(range('2026-12-15T04:30:00.000Z', '2026-12-15T13:00:00.000Z')).toBe('15-dek, 09:30 → 18:00');
    expect(range('2026-12-15T13:00:00.000Z', '2026-12-16T04:30:00.000Z')).toBe('15-dek, 18:00 → 16-dek, 09:30');
  });
});
