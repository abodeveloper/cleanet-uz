import { describe, expect, it } from 'vitest';
import { myLeadVerdict, weeklySpeedVerdict } from './my-lead-verdict';

const k = (contacted: number, converted: number, median: number | null) => ({
  took: contacted,
  contacted,
  converted,
  medianFirstContactMin: median,
  revenue: 0,
  orders: converted,
  missedCallbacks: 0,
  slowReplies: 0,
  slowConverted: 0,
});
const team = (contacted: number, converted: number, median: number) => ({
  contacted,
  converted,
  medianFirstContactMin: median,
  people: 3,
});
const week = (mine: number | null) => ({ week: '2026-12-01', mine, team: null });

describe('operatorning o‘z xulosasi', () => {
  it('tezlashdi, lekin jamoadan sekin', () => {
    expect(myLeadVerdict({ kpi: k(40, 16, 55), previous: k(41, 15, 70), team: team(90, 35, 41) })).toEqual({
      title: 'fasterBehind',
      behind: true,
      lowRate: null,
    });
  });

  it('sekinlashdi; kichik farq — o‘zgarmagan; jamoadan tez', () => {
    expect(myLeadVerdict({ kpi: k(20, 8, 40), previous: k(20, 8, 20), team: null }).title).toBe('slower');
    expect(myLeadVerdict({ kpi: k(20, 8, 12), previous: k(20, 8, 10), team: team(60, 24, 13) }).title).toBe('steady');
    expect(myLeadVerdict({ kpi: k(20, 8, 10), previous: k(20, 8, 10), team: team(60, 24, 30) }).title).toBe('ahead');
  });

  it('murojaat kam bo‘lsa hukm yo‘q; oldingi davr kam bo‘lsa u bilan solishtirilmaydi', () => {
    expect(myLeadVerdict({ kpi: k(4, 4, 5), previous: k(40, 1, 90), team: team(60, 24, 30) }).title).toBe('few');
    expect(myLeadVerdict({ kpi: k(20, 8, 10), previous: k(2, 0, 200), team: null }).title).toBe('steady');
  });

  it('buyurtmaga aylanishi past — foizlari bilan', () => {
    expect(myLeadVerdict({ kpi: k(20, 4, 10), previous: k(0, 0, null), team: team(60, 24, 10) }).lowRate).toEqual({
      mine: 20,
      team: 40,
    });
    expect(myLeadVerdict({ kpi: k(20, 7, 10), previous: k(0, 0, null), team: team(60, 24, 10) }).lowRate).toBeNull();
  });

  it('haftalar: bo‘sh haftalar sanalmaydi', () => {
    expect(weeklySpeedVerdict([week(82), week(null), week(40)])).toEqual({ type: 'down', from: 82, to: 40 });
    expect(weeklySpeedVerdict([week(20), week(22)])?.type).toBe('same');
    expect(weeklySpeedVerdict([week(null), week(22)])).toBeNull();
  });
});
