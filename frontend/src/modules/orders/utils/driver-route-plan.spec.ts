import { describe, expect, it } from 'vitest';
import { uzLatn } from '@/i18n/locales/uz-latn';
import {
  routeOptimizeResult,
  routeOrderFact,
  type RouteEstimate,
} from './driver-route-plan';

/** Haqiqiy o'zbekcha matn — haydovchi aynan shuni o'qiydi. */
const t = (key: string, p: Record<string, string | number> = {}) => {
  const raw = key.split('.').reduce<unknown>(
    (o, k) => (o as Record<string, unknown> | undefined)?.[k],
    uzLatn,
  );
  if (typeof raw !== 'string') return key;
  return raw.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(p[k] ?? `{{${k}}}`));
};

const summary = (
  over: Partial<RouteEstimate['summary']> = {},
): RouteEstimate['summary'] => ({
  count: 8,
  totalKm: 60.4,
  stopMinutes: 10,
  stopMinutesFromData: false,
  finishAt: '2026-10-28T20:07:00.000Z',
  lateCount: 1,
  approx: false,
  recommended: null,
  ...over,
});
const plan = (s: RouteEstimate['summary']): RouteEstimate => ({ from: null, stops: [], summary: s });

describe('«Optimal tartib» natijasi', () => {
  const rec = (over: object = {}) =>
    summary({
      recommended: { better: true, kmSaved: 0, minutesSaved: 0, lateFewer: 0, lateMinutesSaved: 0, ...over },
    });
  it('faqat yutilgani, sarlavha tilida — «oxirgisiga: 01:07 → 01:07» yo‘q', () => {
    const text = routeOptimizeResult(t, rec({ kmSaved: 0.5, minutesSaved: 2 }));
    expect(text).toBe('0,5 km kam yurasiz, 2 daqiqa erta tugatasiz');
    expect(text).not.toMatch(/oxirgisiga|→/);
  });
  it('kechikish daqiqasi kamaysa — birinchi aytiladi', () => {
    expect(routeOptimizeResult(t, rec({ kmSaved: 0.6, lateMinutesSaved: 55 }))).toBe(
      'kechikish 55 daqiqa kamayadi, 0,6 km kam yurasiz',
    );
  });
  it('BIR paytdagi solishtiruvdan — eski taxmin «kech tugatasiz» bermaydi', () => {
    // Ikki taxminni solishtirsa o'tgan vaqt «kech» bo'lib chiqardi.
    expect(routeOptimizeResult(t, rec({ kmSaved: 0.5 }))).not.toMatch(/kech/);
  });
  it('yutuq yo‘q — «allaqachon eng qulay edi»', () => {
    expect(routeOptimizeResult(t, rec())).toBe(uzLatn.tasks.driver.routeOptimizedSame);
    expect(routeOptimizeResult(t, summary())).toBe(uzLatn.tasks.driver.routeOptimizedSame);
  });
});

describe('navbat qatori ↔ tizim tavsiyasi', () => {
  it('eng qulay bo‘lsa — shuni aytadi', () => {
    const rec = { better: false, kmSaved: 0, minutesSaved: 0, lateFewer: 0, lateMinutesSaved: 0 };
    expect(routeOrderFact(t, plan(summary({ recommended: rec })), 'custom')).toEqual({
      kind: 'order',
      tone: 'best',
      text: uzLatn.tasks.driver.routeOrderBest,
    });
  });
  it('tavsiya yaxshiroq bo‘lsa — nima yutishini aytadi', () => {
    const rec = { better: true, kmSaved: 14.8, minutesSaved: 35, lateFewer: 0, lateMinutesSaved: 0 };
    const f = routeOrderFact(t, plan(summary({ recommended: rec })), 'custom');
    expect(f.tone).toBe('worse');
    expect(f.text).toContain('14,8 km kam yurasiz, 35 daqiqa erta tugatasiz');
  });
  it('solishtirib bo‘lmasa — faqat navbat, hukmsiz', () => {
    expect(routeOrderFact(t, plan(summary()), 'default').tone).toBeUndefined();
  });
});
