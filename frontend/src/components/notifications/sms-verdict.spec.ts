import { describe, expect, it } from 'vitest';
import { freshUnconfirmed, smsCount, smsVerdict } from './sms-verdict';

const sms = (p: Partial<Parameters<typeof smsVerdict>[0]> = {}) => ({
  off: null,
  platformReady: true,
  billing: 'included' as const,
  limit: 300,
  used: 38,
  noBalance: 0,
  ...p,
});
const money = (balance: number) => ({ balance, serviceSmsPrice: 204, lowThreshold: 20_000 });
const key = (p: Parameters<typeof sms>[0], balance = 100_000, on = true) =>
  smsVerdict(sms(p), money(balance), on).key;

describe('«SMS → Hisob» xulosasi', () => {
  it('tekin SMS bor — balansga qaramaydi', () => {
    expect(key({}, 0)).toBe('quota');
    expect(key({ limit: 0 }, 0)).toBe('unlimited');
  });

  it('to‘ldirilgandan keyin «ketmayapti» demaydi, ketmaganlar soni alohida aytiladi', () => {
    const v = smsVerdict(sms({ used: 300, noBalance: 4 }), money(100_000), true);
    expect(v).toEqual({ key: 'fromBalance', tone: 'ok', missed: 4 });
    expect(key({ used: 300, noBalance: 4 }, 0)).toBe('empty');
  });

  it('bitta SMS’ga ham yetmaydigan pul — tugagan', () => {
    expect(key({ used: 300 }, 203)).toBe('empty');
    expect(key({ billing: 'at_cost', limit: 0 }, 203)).toBe('empty');
    expect(key({ used: 300 }, 204)).toBe('low');
    expect(smsCount(203, 204)).toBe(0);
  });

  it('balansdan ketayotganda kam qolsa — ogohlantiradi', () => {
    expect(key({ billing: 'at_cost', limit: 0 }, 19_999)).toBe('low');
    expect(key({ billing: 'at_cost', limit: 0 }, 20_000)).toBe('atCost');
    expect(key({}, 19_999)).toBe('quota');
  });

  it('o‘chiq va yopiq holatlar birinchi', () => {
    expect(key({ used: 300 }, 0, false)).toBe('off');
    expect(key({ off: 'platform' }, 0, false)).toBe('blockedPlatform');
    expect(key({ off: 'not_allowed' }, 0, false)).toBe('blockedNotAllowed');
    expect(key({ platformReady: false })).toBe('notReady');
  });

  it('tasdiqlanmagan to‘lov: faqat yangilari, eski urinish chiqmaydi', () => {
    const now = Date.UTC(2026, 11, 23, 12);
    const row = (hours: number, amount: number) => ({
      id: String(hours),
      amount,
      clickTransId: null,
      at: new Date(now - hours * 3_600_000).toISOString(),
    });
    expect(freshUnconfirmed([row(1, 100_000), row(71, 50_000), row(73, 200_000)], now)).toBe(150_000);
    expect(freshUnconfirmed(undefined, now)).toBe(0);
  });
});
