import { readFileSync } from 'fs';
import { join } from 'path';
import { RewashPenaltyMode } from '../../entities/payroll-settings.entity';
import {
  buildRewashOverview,
  type RewashLogRow,
  type RewashRule,
} from './rewash-overview';
import { latestReturn } from './rewash-penalty.rules';

const rule = (over: Partial<RewashRule> = {}): RewashRule => ({
  enabled: true,
  mode: RewashPenaltyMode.PER_RETURN,
  amount: 30_000,
  freeQuota: 0,
  windowSize: 100,
  internalWasherPercent: 100,
  clientWasherPercent: 60,
  ...over,
});

const at = new Date('2026-09-10T08:00:00Z');
const row = (over: Partial<RewashLogRow>): RewashLogRow => ({
  logId: Math.random().toString(36),
  orderItemId: 'item-1',
  orderId: 'order-1',
  orderNumber: 25,
  shortId: 'A1B2',
  serviceName: 'Gilam',
  itemStatus: 'queued',
  workerId: 'w1',
  workerName: 'Aziz',
  workerRole: 'washer',
  role: 'washer',
  returnedAt: at,
  returnedByRole: 'operator',
  returnedByName: 'Operator',
  reason: 'Dog‘ qoldi',
  category: null,
  penalty: 0,
  penaltyCancelled: false,
  payBack: 0,
  ...over,
});

describe('«Qayta yuvish» sahifasi — oylik yig‘indi', () => {
  it('bitta qaytarish = buyum + payt; ikki xodim — ikki ushlanma', () => {
    const o = buildRewashOverview('2026-09', rule(), [
      row({ workerId: 'w1', penalty: 18_000, payBack: 30_000 }),
      row({
        workerId: 'w2',
        workerName: 'Bobur',
        workerRole: 'packager',
        role: 'packager',
        penalty: 12_000,
        payBack: 8_000,
      }),
    ]);
    expect(o.totals).toEqual({
      returns: 1,
      client: 1,
      shop: 0,
      handled: 0,
      rate: null,
      penalty: 30_000,
      payBack: 38_000,
      total: 68_000,
    });
    expect(o.events).toHaveLength(1);
    expect(o.events[0].charges).toHaveLength(2);
    // Eng ko'p ushlangan tepada.
    expect(o.workers.map((w) => w.workerId)).toEqual(['w1', 'w2']);
    expect(o.workers[0].total).toBe(48_000);
  });

  it('sex ichidagi qaytarish alohida sanaladi', () => {
    const o = buildRewashOverview('2026-09', rule(), [
      row({ returnedByRole: 'packager' }),
      row({ orderItemId: 'item-2', returnedAt: new Date('2026-09-11T08:00:00Z') }),
    ]);
    expect(o.totals.shop).toBe(1);
    expect(o.totals.client).toBe(1);
    expect(o.workers[0].returns).toBe(2);
  });

  it('sabablar sanaladi, eng ko‘pi tepada; kategoriyasiz — «other»', () => {
    const o = buildRewashOverview('2026-09', rule(), [
      row({ category: 'odor' }),
      row({ orderItemId: 'item-2', category: 'stain' }),
      row({ orderItemId: 'item-3', category: 'stain' }),
      row({ orderItemId: 'item-4', category: null }),
    ]);
    expect(o.reasons).toEqual([
      { category: 'stain', count: 2 },
      { category: 'odor', count: 1 },
      { category: 'other', count: 1 },
    ]);
  });

  it('bir buyum bir oyda ikki marta qaytsa — ikki qaytarish', () => {
    const o = buildRewashOverview('2026-09', rule(), [
      row({}),
      row({ returnedAt: new Date('2026-09-20T08:00:00Z') }),
    ]);
    expect(o.totals.returns).toBe(2);
  });

  it('limit — oxirgi N ta ish oynasidagi HOZIRGI qaytishlar; «Har biriga» da yo‘q', () => {
    const rows = [row({}), row({ orderItemId: 'item-2' })];
    expect(buildRewashOverview('2026-09', rule(), rows).workers[0].limit).toBeNull();
    // Limit oydagi qaytishlardan emas, servis hisoblagan oynadan.
    expect(
      buildRewashOverview(
        '2026-09',
        rule({ mode: RewashPenaltyMode.FREE_QUOTA, freeQuota: 2, windowSize: 50 }),
        rows,
        undefined,
        { windowUsed: new Map([['w1', 3]]) },
      ).workers[0].limit,
    ).toEqual({ kind: 'window', quota: 2, window: 50, used: 3, remaining: 0 });
  });

  it('«limit ichida» — qaytish paytida MUHRLANGAN raqamdan', () => {
    const quota = rule({ mode: RewashPenaltyMode.FREE_QUOTA, freeQuota: 2 });
    // Oyda birinchi qaytish, lekin oynada 3-chi edi (o'tgan oy qaytganlari) —
    // «limit ichida» deyilmaydi.
    const o = buildRewashOverview('2026-09', quota, [row({ windowOrdinal: 3 })]);
    expect(o.events[0].charges[0].status).toBe('none');
    const o2 = buildRewashOverview('2026-09', quota, [row({ windowOrdinal: 2 })]);
    expect(o2.events[0].charges[0].status).toBe('free');
  });

  it('jarimasiz qatorning sababi aytiladi', () => {
    const quota = rule({ mode: RewashPenaltyMode.FREE_QUOTA, freeQuota: 3 });
    // Limit ichida — bepul.
    expect(buildRewashOverview('2026-09', quota, [row({ payBack: 9_000 })]).events[0].charges[0].status).toBe('free');
    // Sex ichida yuvuvchi 100% — qadoqlovchining ulushi yo'q.
    const shop = buildRewashOverview('2026-09', rule(), [
      row({ returnedByRole: 'packager', penalty: 30_000 }),
      row({ workerId: 'w2', role: 'packager', workerRole: 'packager', returnedByRole: 'packager' }),
    ]);
    expect(shop.events[0].charges.map((c) => c.status)).toEqual(['charged', 'no_share']);
    // Bekor qilingan jarima — izsiz yo'qolmaydi.
    expect(
      buildRewashOverview('2026-09', rule(), [row({ penaltyCancelled: true })]).events[0].charges[0]
        .status,
    ).toBe('cancelled');
    // Jarima o'chiq.
    expect(
      buildRewashOverview('2026-09', rule({ enabled: false }), [row({})]).events[0].charges[0].status,
    ).toBe('off');
  });

  it('qaytish ulushi — ishlagan gilamlar bo‘yicha; 100% dan oshmaydi', () => {
    const o = buildRewashOverview('2026-09', rule(), [row({}), row({ orderItemId: 'item-2' })], {
      total: 40,
      byWorker: new Map([['w1', 10]]),
    });
    expect(o.workers[0]).toMatchObject({ handled: 10, rate: 20 });
    expect(o.totals.rate).toBe(5);
    // O'tgan oy ishlagani shu oy qaytgan — ulush ko'rsatilmaydi.
    const o2 = buildRewashOverview('2026-09', rule(), [row({}), row({ orderItemId: 'item-2' })], {
      total: 1,
      byWorker: new Map([['w1', 1]]),
    });
    expect(o2.workers[0].rate).toBeNull();
  });

  it('limitdan oshgan, lekin jarimasiz qaytarishga «limit ichida» yozilmaydi', () => {
    const quota = rule({ mode: RewashPenaltyMode.FREE_QUOTA, freeQuota: 1 });
    const o = buildRewashOverview('2026-09', quota, [
      row({ returnedAt: new Date('2026-09-01T08:00:00Z') }),
      row({ orderItemId: 'item-2', returnedAt: new Date('2026-09-02T08:00:00Z') }),
    ]);
    const byItem = Object.fromEntries(o.events.map((e) => [e.orderItemId, e.charges[0].status]));
    expect(byItem).toEqual({ 'item-1': 'free', 'item-2': 'none' });
  });

  it('jarima sanog‘i: bir gilam ikki marta qaytsa — ikki qaytarish', () => {
    const src = readFileSync(join(__dirname, 'rewash-penalty.service.ts'), 'utf8');
    // Ilgari buyum bo'yicha sanalar va joriy buyum chiqarilardi — qayta
    // qaytgan gilamning birinchi qaytishi sanoqdan tushib qolardi.
    expect(src).not.toContain('order_item_id <> :currentItemId');
    expect(src).toContain('excludeLogIds: currentIds');
    const win = readFileSync(join(__dirname, 'rewash-window.ts'), 'utf8');
    expect(win).toContain("date_trunc('second', w.returned_at)");
    expect(win).toContain('NOT (w.id = ANY(');
  });

  it('jarima faqat SHU qaytarishga — oldingi bepul qaytarish ilashmaydi', () => {
    const old = { id: 'old', returnedAt: new Date('2026-09-01T08:00:00.200Z') };
    const now1 = { id: 'w', returnedAt: new Date('2026-09-05T08:00:00.100Z') };
    const now2 = { id: 'p', returnedAt: new Date('2026-09-05T08:00:00.700Z') };
    expect(latestReturn([old, now1, now2]).map((l) => l.id)).toEqual(['w', 'p']);
  });

  it('summa hisob yozuvlaridan, bekor qilingani kirmaydi (SQL sharti)', () => {
    const src = readFileSync(join(__dirname, 'rewash-overview.service.ts'), 'utf8');
    expect(src).toContain('r.penalty_cancelled_at ? 0');
    expect(src).toContain("'back.cancelled_at IS NULL'");
    expect(src).toContain('WorkLogStatus.RETURNED');
    // Hisobot oynasi — kalendar oyi; limit esa ish oynasidan.
    expect(src).toContain('businessMonthStartUtc');
    expect(src).toContain('windowReturnCounts(');
  });
});
