import { describe, expect, it } from 'vitest';
import { requestState } from './request-state';

const NOW = Date.parse('2026-11-20T12:00:00Z');
const base = {
  status: 'pending' as const,
  callbackAt: null,
  stage: 'new' as const,
  createdAt: '2026-11-20T10:00:00Z',
  firstContactAt: null,
  instagram: null,
};
// Qayta qo'ng'iroq faqat gaplashilgandan keyin bo'ladi.
const talked = { ...base, firstContactAt: '2026-11-20T10:30:00Z' };

describe('murojaat holati — bitta jumla', () => {
  it('qayta qo‘ng‘iroq vaqti o‘tgan — kechikkan (rang faqat shu yerda)', () => {
    expect(
      requestState({ ...talked, callbackAt: '2026-11-20T05:00:00Z' }, { now: NOW }),
    ).toMatchObject({ key: 'callbackOverdue', late: true });
    expect(
      requestState({ ...talked, callbackAt: '2026-11-20T15:00:00Z' }, { now: NOW }),
    ).toMatchObject({ key: 'callbackLater', late: false });
  });

  it('«Keyinroq» dan keyin mijoz chatda yozdi — birinchi gap «javob kutmoqda»', () => {
    expect(
      requestState(
        { ...talked, callbackAt: '2026-11-20T15:00:00Z', source: 'instagram' },
        { now: NOW, waitingSince: '2026-11-20T11:50:00Z' },
      ),
    ).toMatchObject({ key: 'waiting', since: '2026-11-20T11:50:00Z' });
  });

  it('AI chegaraga yetib to‘xtagan — «AI javob beryapti» emas', () => {
    expect(
      requestState(
        {
          ...base,
          stage: 'ai',
          instagram: {
            username: 'x',
            aiHandoffAt: '2026-11-20T11:00:00Z',
            aiHandoffReason: 'limit',
          },
        },
        { now: NOW, waitingSince: '2026-11-19T13:00:00Z', replyBy: '2026-11-19T13:30:00Z' },
      ),
    ).toMatchObject({ key: 'aiStopped', late: true });
  });

  it('javob muddati sozlanmagan — kutish rangsiz', () => {
    expect(requestState(base, { now: NOW })).toMatchObject({
      key: 'waiting',
      late: false,
      since: base.createdAt,
    });
  });

  it('gaplashilgan — «natija yozilmagan», yopilgan — jumla yo‘q', () => {
    expect(
      requestState({ ...base, firstContactAt: '2026-11-20T11:00:00Z' }, { now: NOW }),
    ).toMatchObject({ key: 'working' });
    expect(requestState({ ...base, status: 'converted' }, { now: NOW })).toBeNull();
  });
});

describe('qo‘ng‘iroqda «mijoz javob kutmoqda» deyilmaydi', () => {
  it('gaplashilgan, natija yozilmagan qo‘ng‘iroq', () => {
    expect(
      requestState({ ...base, source: 'call', stage: 'working' }, { now: NOW })?.key,
    ).toBe('callUnrecorded');
  });
  it('javobsiz qo‘ng‘iroq', () => {
    expect(
      requestState({ ...base, source: 'missed_call' }, { now: NOW })?.key,
    ).toBe('missedCall');
  });
  it('yozishmada — oddiy «javob kutmoqda»', () => {
    expect(requestState({ ...base, source: 'telegram' }, { now: NOW })?.key).toBe('waiting');
  });
});
