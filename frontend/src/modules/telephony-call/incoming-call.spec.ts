import { describe, expect, it } from 'vitest';
import { incomingCallActionHref, incomingCallVisible, type IncomingCallEvent } from './incoming-call';

const ev = (over: Partial<IncomingCallEvent>): IncomingCallEvent => ({
  kind: 'call',
  callId: 'c1',
  phase: 'ringing',
  status: 'ringing',
  operatorId: null,
  ...over,
});
const op = { id: 'u1', role: 'operator' };

describe('kiruvchi qo‘ng‘iroq kartasi', () => {
  it('chalinayotganda — mijoz bilan ishlaydiganlarga, haydovchiga emas', () => {
    expect(incomingCallVisible(ev({}), op)).toBe(true);
    expect(incomingCallVisible(ev({}), { id: 'd', role: 'driver' })).toBe(false);
    expect(incomingCallVisible(ev({}), null)).toBe(false);
  });

  it('javob berilgach — faqat javob bergan xodim', () => {
    expect(incomingCallVisible(ev({ phase: 'answered', operatorId: 'u1' }), op)).toBe(true);
    expect(incomingCallVisible(ev({ phase: 'answered', operatorId: 'u2' }), op)).toBe(false);
  });

  it('tugaganda — gaplashgan xodimga «natijani yozing»; javobsiz — hech kimga', () => {
    expect(incomingCallVisible(ev({ phase: 'ended', status: 'answered', operatorId: 'u1' }), op)).toBe(true);
    expect(incomingCallVisible(ev({ phase: 'ended', status: 'missed' }), op)).toBe(false);
  });

  it('tugma: har doim «Murojaatlar» → «Qo‘ng‘iroq keldi» raqam bilan', () => {
    expect(
      incomingCallActionHref({ phone: '+998901112233', customer: null, openRequest: { id: 'r1' } }),
    ).toBe('/order-requests?call=%2B998901112233&auto=1');
    expect(
      incomingCallActionHref({ phone: '+998901112233', customer: { id: 'k1' }, openRequest: null }),
    ).toBe('/order-requests?call=%2B998901112233&auto=1');
  });
});
