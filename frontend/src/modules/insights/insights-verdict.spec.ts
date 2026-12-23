import { describe, expect, it } from 'vitest';
import {
  findingAgeDays,
  insightsVerdict,
  metricChange,
} from './insights-verdict';
import type { InsightFinding } from './types';

const f = (severity: InsightFinding['severity']) =>
  ({ severity }) as InsightFinding;

describe('Tahlil xulosasi', () => {
  it('muammo yo‘q — «hammasi joyida», ma’lumot muammo emas', () => {
    expect(insightsVerdict([]).tone).toBe('ok');
    expect(insightsVerdict([f('info')]).tone).toBe('ok');
  });

  it('jiddiy bo‘lsa — jiddiy ohang, sonlar alohida', () => {
    expect(insightsVerdict([f('critical'), f('warning'), f('info')])).toEqual({
      tone: 'critical',
      key: 'insights.verdict.problems',
      critical: 1,
      warning: 1,
    });
  });
});

describe('o‘tgan davrga nisbatan o‘zgarish', () => {
  it('nisbiy foiz va yaxshi/yomon yo‘nalish', () => {
    expect(metricChange(120, 100, true)).toEqual({ pct: 20, good: true });
    expect(metricChange(120, 100, false)).toEqual({ pct: 20, good: false });
  });

  it('foizdagi ko‘rsatkich — punkt farqi', () => {
    expect(metricChange(8, 5, false, 'points')).toEqual({ pct: 3, good: false });
  });

  it('o‘tgan davr nol yoki noma’lum — taqqoslanmaydi', () => {
    expect(metricChange(10, 0, true)).toEqual({ pct: null, good: null });
    expect(metricChange(null, 5, true)).toEqual({ pct: null, good: null });
  });

  it('kichik o‘zgarish rangsiz: soni aytiladi, hukm yo‘q', () => {
    expect(metricChange(97, 100, true)).toEqual({ pct: -3, good: null });
    expect(metricChange(6, 5, false, 'points')).toEqual({ pct: 1, good: null });
  });

  it('o‘zgarmagan — neytral', () => {
    expect(metricChange(5, 5, true)).toEqual({ pct: 0, good: null });
  });
});

describe('muammo yoshi', () => {
  it('to‘liq sutkalar', () => {
    expect(
      findingAgeDays('2026-10-24T10:00:00Z', new Date('2026-10-27T09:00:00Z')),
    ).toBe(2);
  });
});
