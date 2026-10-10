import { readFileSync } from 'fs';
import { join } from 'path';
import { RewashPenaltyMode } from '../../entities/payroll-settings.entity';
import { buildRewashOverview, type RewashLogRow } from './rewash-overview';
import {
  defaultRule,
  nextMonthStart,
  rewashEffectiveFrom,
  rewashCountFrom,
  ruleAtFrom,
  type ResolvedRewashRule,
} from './rewash-rule.service';

/**
 * Qayta yuvish qoidasi VERSIYALANADI. Oy o'rtasidagi o'zgarish ilgari limit
 * sanog'ini va o'tgan oylar talqinini chalkashtirardi.
 */
const rule = (over: Partial<ResolvedRewashRule> = {}): ResolvedRewashRule => ({
  ...defaultRule(),
  enabled: true,
  amount: 30_000,
  ...over,
});

describe('qayta yuvish qoidasi — qachondan kuchga kiradi', () => {
  const now = new Date('2026-10-15T07:00:00Z'); // 15-oktabr, Toshkent 12:00

  it('xodimga og‘irroq o‘zgarish — KEYINGI OY boshidan (Toshkent)', () => {
    const r = rewashEffectiveFrom(rule(), { ...rule(), amount: 50_000 }, now);
    expect(r.immediate).toBe(false);
    // 1-noyabr 00:00 Toshkent = 31-oktabr 19:00 UTC.
    expect(r.from.toISOString()).toBe('2026-10-31T19:00:00.000Z');
  });

  it('o‘chirish va o‘chiqdan yoqish — darhol', () => {
    expect(rewashEffectiveFrom(rule(), { ...rule(), enabled: false }, now)).toMatchObject({
      from: now,
      immediate: true,
    });
    expect(rewashEffectiveFrom(rule({ enabled: false }), rule(), now).immediate).toBe(true);
  });

  it('joriy qoida bo‘yicha hali qaytish bo‘lmagan — darhol (yangi korxona sozlayapti)', () => {
    const r = rewashEffectiveFrom(rule(), { ...rule(), amount: 40_000 }, now, false);
    expect(r).toMatchObject({ from: now, immediate: true, reason: 'fresh' });
    // Qaytish bo'lgan — keyingi oydan.
    expect(rewashEffectiveFrom(rule(), { ...rule(), amount: 40_000 }, now, true).immediate).toBe(false);
  });

  it('xodim foydasiga — darhol, zarariga — keyingi oydan', () => {
    const base = rule({ mode: RewashPenaltyMode.FREE_QUOTA, freeQuota: 3, amount: 30_000 });
    const eff = (patch: Partial<ResolvedRewashRule>) =>
      rewashEffectiveFrom(base, { ...base, ...patch }, now, true).reason;
    expect(eff({ amount: 20_000 })).toBe('favourable');
    expect(eff({ freeQuota: 5 })).toBe('favourable');
    expect(eff({ amount: 20_000, freeQuota: 5 })).toBe('favourable');
    // Oyna: kichraysa — yengilroq, kattalashsa — og'irroq (ko'proq qaytish to'planadi).
    expect(eff({ windowSize: 50 })).toBe('favourable');
    expect(eff({ windowSize: 200 })).toBe('scheduled');
    expect(eff({ amount: 50_000 })).toBe('scheduled');
    expect(eff({ freeQuota: 2 })).toBe('scheduled');
    // Biri foydali, biri zararli — hammasi keyingi oydan.
    expect(eff({ amount: 20_000, freeQuota: 2 })).toBe('scheduled');
    expect(eff({ mode: RewashPenaltyMode.PER_RETURN })).toBe('scheduled');
    expect(eff({ internalWasherPercent: 80 })).toBe('scheduled');
    // «Har biriga» da limit ta'sir qilmaydi.
    const each = rule({ mode: RewashPenaltyMode.PER_RETURN, freeQuota: 3 });
    expect(rewashEffectiveFrom(each, { ...each, amount: 20_000, freeQuota: 0 }, now, true).reason).toBe(
      'favourable',
    );
  });

  it('dekabr → yanvar ham to‘g‘ri', () => {
    expect(nextMonthStart(new Date('2026-12-20T10:00:00Z')).toISOString()).toBe(
      '2026-12-31T19:00:00.000Z',
    );
  });

  it('versiya — o‘sha paytdagisi; limit sanog‘i qoida kuchga kirgan paytdan', () => {
    const v1 = rule({ versionId: 'a', effectiveFrom: new Date(0), mode: RewashPenaltyMode.PER_RETURN });
    const v2 = rule({ versionId: 'b', effectiveFrom: new Date('2026-10-10T05:00:00Z') });
    expect(ruleAtFrom([v1, v2], new Date('2026-10-05T00:00:00Z')).versionId).toBe('a');
    expect(ruleAtFrom([v1, v2], new Date('2026-10-12T00:00:00Z')).versionId).toBe('b');
    // Oy boshi EMAS — limit ishga bog'langan, oy chegarasi yo'q.
    expect(rewashCountFrom(v2)).toEqual(v2.effectiveFrom);
    expect(rewashCountFrom(v1)).toEqual(v1.effectiveFrom);
  });
});

describe('sahifa — har qaytarish o‘z paytidagi qoida bilan', () => {
  const row = (at: string, over: Partial<RewashLogRow> = {}): RewashLogRow => ({
    logId: at,
    orderItemId: `item-${at}`,
    orderId: 'o',
    orderNumber: 1,
    shortId: '1-1',
    serviceName: 'Gilam',
    itemStatus: 'queued',
    workerId: 'w1',
    workerName: 'Aziz',
    workerRole: 'washer',
    role: 'washer',
    returnedAt: new Date(at),
    returnedByRole: 'operator',
    returnedByName: null,
    reason: null,
    category: null,
    penalty: 0,
    penaltyCancelled: false,
    payBack: 1_000,
    ...over,
  });

  it('oy o‘rtasida yoqilgan limit — oldingi qaytarishlar «jarima o‘chiq»', () => {
    const off = rule({ versionId: 'off', effectiveFrom: new Date(0), enabled: false });
    const on = rule({
      versionId: 'on',
      effectiveFrom: new Date('2026-10-10T00:00:00Z'),
      mode: RewashPenaltyMode.FREE_QUOTA,
      freeQuota: 1,
    });
    const o = buildRewashOverview(
      '2026-10',
      on,
      [
        row('2026-10-02T08:00:00Z'),
        row('2026-10-03T08:00:00Z'),
        row('2026-10-11T08:00:00Z', { windowOrdinal: 1 }),
      ],
      undefined,
      { ruleAt: (at) => ruleAtFrom([off, on], at), windowUsed: new Map([['w1', 1]]) },
    );
    const byDay = Object.fromEntries(o.events.map((e) => [e.returnedAt.slice(0, 10), e.charges[0].status]));
    // Yoqilishidan oldingilari — «jarima o'chiq», yoqilgandan keyingi birinchisi — limit ichida.
    expect(byDay).toEqual({ '2026-10-02': 'off', '2026-10-03': 'off', '2026-10-11': 'free' });
    // Limit — servis hisoblagan oyna (yoqilgan paytdan): 1/1, oshmagan.
    expect(o.workers[0].limit).toEqual({ kind: 'window', quota: 1, window: 100, used: 1, remaining: 0 });
  });

  it('eski `PUT /payroll/settings` qoidani yozmaydi — manba versiyalar', () => {
    const svc = readFileSync(join(__dirname, 'payroll.service.ts'), 'utf8');
    const apply = svc.slice(svc.indexOf('  applySettingsDto('), svc.indexOf('// ─── Kompensatsiya rejalari'));
    expect(apply).not.toMatch(/settings\.rewash\w+ =/);
    const penalty = readFileSync(join(__dirname, 'rewash-penalty.service.ts'), 'utf8');
    expect(penalty).toContain('this.rules.ruleAt(');
    expect(penalty).not.toContain('settings.rewashPenalty');
  });
});
