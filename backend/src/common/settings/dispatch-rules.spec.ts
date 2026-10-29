import { readFileSync } from 'fs';
import { join } from 'path';
import {
  effectiveAssignSource,
  handBackBlock,
  isDispatchHour,
  isNearDeadline,
  pickDriver,
  rankDriverOptions,
  resolveDispatchRules,
  type DriverOption,
} from './dispatch-rules';
import { isDispatchDay, routeWindow, sortForDispatch } from '../../modules/dispatch/order-dispatch.service';

const opt = (o: Partial<DriverOption> & { driverId: string }): DriverOption => ({
  skip: null,
  open: 0,
  extraMinutes: 10,
  extraKm: 3,
  newLate: 0,
  newLateMinutes: 0,
  ...o,
});

/** Toshkent vaqti bo'yicha Date (UTC+5). */
const tsh = (iso: string) => new Date(`${iso}+05:00`);

describe('taqsimlash sozlamasi', () => {
  it('standart — qo‘lda (bugungi xatti-harakat)', () => {
    expect(resolveDispatchRules(undefined)).toEqual({
      mode: 'manual',
      from: '09:00',
      to: '19:00',
      maxOpen: 0,
    });
  });

  it('noto‘g‘ri qiymatlar tozalanadi, teskari oraliq tuzatiladi', () => {
    const r = resolveDispatchRules({ mode: 'x', from: '20:00', to: '08:00', maxOpen: -3 });
    expect(r.mode).toBe('manual');
    expect(r.maxOpen).toBe(0);
    expect(r.to > r.from).toBe(true);
    expect(resolveDispatchRules({ maxOpen: 500 }).maxOpen).toBe(50);
  });

  it('soatlar Toshkent bo‘yicha', () => {
    const r = resolveDispatchRules({ mode: 'auto', from: '09:00', to: '19:00' });
    expect(isDispatchHour(r, tsh('2026-10-29T08:59:00'))).toBe(false);
    expect(isDispatchHour(r, tsh('2026-10-29T09:00:00'))).toBe(true);
    expect(isDispatchHour(r, tsh('2026-10-29T19:00:00'))).toBe(false);
  });
});

describe('kim bergan', () => {
  it('haydovchisiz — yo‘q; yozilmagan — dispetcherniki (shubhada tegilmaydi)', () => {
    expect(effectiveAssignSource(null, 'auto')).toBeNull();
    expect(effectiveAssignSource('d1', null)).toBe('manual');
    expect(effectiveAssignSource('d1', 'claim')).toBe('claim');
    expect(effectiveAssignSource('d1', 'nonsense')).toBe('manual');
  });

  it('qaytarish / berish: gilam qo‘lda — yo‘q, dispetcher biriktirgan — so‘rov', () => {
    expect(handBackBlock({ leg: 'pickup', pickupPending: false, source: 'auto' })).toBe('moving');
    expect(handBackBlock({ leg: 'delivery', deliveryOnShelf: false, source: 'claim' })).toBe('moving');
    expect(handBackBlock({ leg: 'pickup', pickupPending: true, source: 'manual' })).toBe('pinned');
    expect(handBackBlock({ leg: 'pickup', pickupPending: true, source: 'auto' })).toBeNull();
    expect(handBackBlock({ leg: 'delivery', deliveryOnShelf: true, source: 'claim' })).toBeNull();
  });

  it('vaqt yaqin — bir soatdan kam', () => {
    const now = new Date('2026-10-29T10:00:00Z');
    expect(isNearDeadline(new Date('2026-10-29T10:59:00Z'), now)).toBe(true);
    expect(isNearDeadline(new Date('2026-10-29T11:01:00Z'), now)).toBe(false);
    expect(isNearDeadline(null, now)).toBe(false);
  });
});

describe('eng mos haydovchi', () => {
  it('kechiktirmaydigani birinchi, keyin qo‘shimcha yo‘l + ish yuki', () => {
    const ranked = rankDriverOptions([
      opt({ driverId: 'late', extraMinutes: 2, newLate: 1 }),
      opt({ driverId: 'busy', extraMinutes: 5, open: 4 }),
      opt({ driverId: 'near', extraMinutes: 12, open: 0 }),
      opt({ driverId: 'off', skip: 'off' }),
    ]);
    expect(ranked.map((o) => o.driverId)).toEqual(['near', 'busy', 'late', 'off']);
  });

  it('bo‘sh haydovchi ish yuki tufayli band haydovchidan oldin (muvozanat)', () => {
    const pick = pickDriver(
      [opt({ driverId: 'a', extraMinutes: 6, open: 3 }), opt({ driverId: 'b', extraMinutes: 15, open: 0 })],
      true,
    );
    expect(pick).toEqual({ driverId: 'b' });
  });

  it('hech kim yo‘q / hammasi kechikadi / manzil yo‘q — sababi bilan', () => {
    expect(pickDriver([opt({ driverId: 'a', skip: 'off' })], true)).toEqual({ block: 'no_driver' });
    expect(pickDriver([opt({ driverId: 'a', skip: 'max_open' })], true)).toEqual({ block: 'busy' });
    expect(pickDriver([opt({ driverId: 'a', newLate: 1 })], true)).toEqual({ block: 'late' });
    expect(pickDriver([opt({ driverId: 'a' })], false)).toEqual({ block: 'no_location' });
  });
});

describe('taqsimlash kuni', () => {
  const now = tsh('2026-10-29T10:00:00');
  it('bugungi va o‘tib ketgani — ha, ertangisi — yo‘q, vaqtsiz — ha', () => {
    expect(isDispatchDay({ at: tsh('2026-10-29T15:00:00'), end: null, kind: 'exact' }, now)).toBe(true);
    expect(isDispatchDay({ at: tsh('2026-10-28T15:00:00'), end: null, kind: 'exact' }, now)).toBe(true);
    expect(isDispatchDay({ at: tsh('2026-10-30T09:00:00'), end: null, kind: 'exact' }, now)).toBe(false);
    expect(isDispatchDay({ at: null, end: null, kind: null }, now)).toBe(true);
  });

  it('vaqtsiz buyurtma reysda «bugun, kun davomida»', () => {
    const w = routeWindow({ at: null, end: null, kind: null }, now);
    expect(w.kind).toBe('day');
    expect(w.at!.getTime()).toBeLessThan(now.getTime());
    expect(w.end!.getTime()).toBeGreaterThan(now.getTime());
  });

  it('ish tartibi: shoshilinch → tezkor → chegara', () => {
    const base = { leg: 'pickup' as const, customerName: null, lat: null, lng: null, driverId: null, source: null, free: true };
    const list = sortForDispatch([
      { ...base, id: '1', orderNumber: 1, isUrgent: false, orderType: 'standard', window: { at: tsh('2026-10-29T11:00:00'), end: null, kind: 'exact' } },
      { ...base, id: '2', orderNumber: 2, isUrgent: false, orderType: 'express', window: { at: tsh('2026-10-29T16:00:00'), end: null, kind: 'exact' } },
      { ...base, id: '3', orderNumber: 3, isUrgent: true, orderType: 'standard', window: { at: null, end: null, kind: null } },
    ]);
    expect(list.map((c) => c.id)).toEqual(['3', '2', '1']);
  });
});

describe('manba matni — kim bergan har yo‘lda yoziladi', () => {
  const read = (p: string) => readFileSync(join(__dirname, '../../modules', p), 'utf8');
  it('o‘zi olish «claim», tayinlash «manual» / opts.source', () => {
    const intake = read('orders/order-intake.service.ts');
    const delivery = read('orders/order-delivery.service.ts');
    expect(intake).toMatch(/pickupAssignSource: 'claim'/);
    expect(intake).toMatch(/pickupAssignSource = order\.driverId \? \(opts\.source \?\? 'manual'\)/);
    expect(delivery).toMatch(/deliveryAssignSource: 'claim'/);
    expect(delivery).toMatch(/deliveryAssignSource = order\.deliveryDriverId \? \(opts\.source \?\? 'manual'\)/);
  });

  it('haydovchi qaytarishi qoida va iz bilan', () => {
    for (const f of ['orders/order-intake.service.ts', 'orders/order-delivery.service.ts']) {
      const src = read(f);
      expect(src).toMatch(/assertDriverCanHandBack\(/);
      expect(src).toMatch(/recordDriverReturn\(/);
    }
  });

  it('avtomatik taqsimlash oddiy tayinlash yo‘lidan (`assignDriver`) o‘tadi', () => {
    const src = read('dispatch/order-dispatch.service.ts');
    expect(src).toMatch(/intake\.assignDriver\(/);
    expect(src).toMatch(/delivery\.assignDeliveryDriver\(/);
    expect(src).not.toMatch(/UPDATE orders SET driver_id/);
  });
});
