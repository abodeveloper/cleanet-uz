import { readFileSync } from 'fs';
import { join } from 'path';
import {
  capacitySkip,
  DISPATCH_LOAD_GRACE_MINUTES,
  effectiveAssignSource,
  leftAtWorkshop,
  loadingBatch,
  pickLooseDriver,
  rebalanceWorth,
  reclaimDue,
  sweepOrder,
  recheckDue,
  handBackBlock,
  isDispatchHour,
  dispatchScore,
  hasFixedHours,
  isBeforeOffers,
  isOffHoursOrder,
  offHoursNoticeDue,
  lastOrdersFrom,
  visitHoursOver,
  visitWindow,
  windowWithinShift,
  isNearDeadline,
  ON_ROUTE_PICKUP_DETOUR_MINUTES,
  onRoutePickupFit,
  pickDriver,
  rankDriverOptions,
  resolveDispatchRules,
  suggestionAtLimit,
  type DriverOption,
} from './dispatch-rules';
import { normalizeTimeWindow, routeDayOf } from '../utils/time-window.util';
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
      offersFrom: '07:00',
      from: '09:00',
      to: '19:00',
      pickupAhead: 4,
      deliveryPerTrip: 5,
    });
  });

  it('noto‘g‘ri qiymatlar tozalanadi, teskari oraliq tuzatiladi', () => {
    const r = resolveDispatchRules({ mode: 'x', from: '20:00', to: '08:00', pickupAhead: -3 });
    expect(r.mode).toBe('manual');
    expect(r.pickupAhead).toBe(4);
    expect(r.to > r.from).toBe(true);
    expect(resolveDispatchRules({ pickupAhead: 500 }).pickupAhead).toBe(20);
    expect(resolveDispatchRules({ deliveryPerTrip: 0 }).deliveryPerTrip).toBe(5);
  });

  it('eski «bir vaqtda ko‘pi bilan» — «oldinda» bo‘lib o‘qiladi', () => {
    expect(resolveDispatchRules({ maxOpen: 6 }).pickupAhead).toBe(6);
    expect(resolveDispatchRules({ maxOpen: 6, pickupAhead: 3 }).pickupAhead).toBe(3);
    expect(resolveDispatchRules({ maxOpen: 0 }).pickupAhead).toBe(4);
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
    expect(pickDriver([opt({ driverId: 'a', skip: 'pickup_full' })], true)).toEqual({ block: 'busy' });
    expect(pickDriver([opt({ driverId: 'a', newLate: 1 })], true)).toEqual({ block: 'late' });
    expect(pickDriver([opt({ driverId: 'a' })], false)).toEqual({ block: 'no_location' });
  });

  it('olib kelish — yetkazish yo‘lidagi haydovchi ±N daqiqada ustuvor', () => {
    const onTrip = new Set(['a']);
    // a: yetkazishda, +8 daqiqa; b: bo‘sh, +2 daqiqa — yo‘lsiz bo‘lsa b yutardi.
    const pick = pickDriver(
      [
        opt({ driverId: 'a', extraMinutes: 8, open: 3 }),
        opt({ driverId: 'b', extraMinutes: 2, open: 0 }),
      ],
      true,
      onTrip,
    );
    expect(pick).toEqual({ driverId: 'a' });
    // Detour chegaradan oshsa — odatiy ball (bo‘sh haydovchi).
    const far = pickDriver(
      [
        opt({ driverId: 'a', extraMinutes: ON_ROUTE_PICKUP_DETOUR_MINUTES + 1, open: 1 }),
        opt({ driverId: 'b', extraMinutes: 5, open: 0 }),
      ],
      true,
      onTrip,
    );
    expect(far).toEqual({ driverId: 'b' });
  });
});

describe('onRoutePickupFit — yo‘lga yopishtirish', () => {
  it('yetkazish safari + kechiktirmaydi + ±N', () => {
    expect(onRoutePickupFit(opt({ driverId: 'a', extraMinutes: 12 }), true)).toBe(true);
    expect(onRoutePickupFit(opt({ driverId: 'a', extraMinutes: 13 }), true)).toBe(false);
    expect(onRoutePickupFit(opt({ driverId: 'a', extraMinutes: 5 }), false)).toBe(false);
    expect(onRoutePickupFit(opt({ driverId: 'a', extraMinutes: 5, newLate: 1 }), true)).toBe(false);
    expect(onRoutePickupFit(opt({ driverId: 'a', skip: 'van_full', extraMinutes: 2 }), true)).toBe(
      false,
    );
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
    const base = { leg: 'pickup' as const, customerName: null, lat: null, lng: null, driverId: null, source: null, free: true, block: null, checkedAt: null, approxPin: false };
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

describe('avtomatik taqsimlash chegaralari', () => {
  const rules = { pickupAhead: 4, deliveryPerTrip: 5 };

  it('olib kelish — oldinda N ta; yetkazish — bir safarga M ta (sig‘im emas)', () => {
    expect(capacitySkip('pickup', { pickupsAhead: 3, deliveriesHeld: 9 }, rules)).toBeNull();
    expect(capacitySkip('pickup', { pickupsAhead: 4, deliveriesHeld: 0 }, rules)).toBe('pickup_full');
    expect(capacitySkip('delivery', { pickupsAhead: 9, deliveriesHeld: 4 }, rules)).toBeNull();
    expect(capacitySkip('delivery', { pickupsAhead: 0, deliveriesHeld: 5 }, rules)).toBe('trip_full');
  });

  it('sexda yuklanmagan yetkazish — partiya bronlangan (keyingi tikda qo‘shilmaydi)', () => {
    expect(loadingBatch({ deliveriesHeld: 0 })).toBe(false);
    expect(loadingBatch({ deliveriesHeld: 1 })).toBe(true);
    expect(loadingBatch({ deliveriesHeld: 5 })).toBe(true);
  });

  it('tavsiyadagi soft limmit — avto bermas edi, dispetcher baribir biriktiradi', () => {
    expect(suggestionAtLimit('pickup', { pickupsAhead: 3, deliveriesHeld: 0 }, rules)).toBe(false);
    expect(suggestionAtLimit('pickup', { pickupsAhead: 4, deliveriesHeld: 0 }, rules)).toBe(true);
    // Yetkazish: partiya bronlangan (1 ta sexda) — soft limmit.
    expect(suggestionAtLimit('delivery', { pickupsAhead: 0, deliveriesHeld: 1 }, rules)).toBe(true);
    expect(suggestionAtLimit('delivery', { pickupsAhead: 0, deliveriesHeld: 0 }, rules)).toBe(false);
    expect(suggestionAtLimit('delivery', { pickupsAhead: 0, deliveriesHeld: 5 }, rules)).toBe(true);
  });

  it('suggestions API soft limmitni uzatadi', () => {
    const src = readFileSync(
      join(__dirname, '../../modules/dispatch/order-dispatch.service.ts'),
      'utf8',
    );
    expect(src).toMatch(/atLimit:\s*suggestionAtLimit\(/);
  });

  it('sexda yuklanmadi — berilgandan KEYIN yuklash bo‘lgan va muhlat o‘tgan', () => {
    const assigned = tsh('2026-10-29T09:00:00');
    const loaded = tsh('2026-10-29T09:20:00');
    const after = (min: number) => new Date(loaded.getTime() + min * 60_000);
    expect(leftAtWorkshop(assigned, loaded, after(DISPATCH_LOAD_GRACE_MINUTES))).toBe(true);
    // Yuklash davom etmoqda — birin-ketin topshirib oladi.
    expect(leftAtWorkshop(assigned, loaded, after(3))).toBe(false);
    // Yuklash buyurtma berilishidan OLDIN bo'lgan — u hali sexga bormagan.
    expect(leftAtWorkshop(tsh('2026-10-29T09:30:00'), loaded, after(30))).toBe(false);
    expect(leftAtWorkshop(assigned, null, after(30))).toBe(false);
  });

  it('yangi haydovchiga faqat sezilarli yutuqda o‘tkaziladi', () => {
    const holder = opt({ driverId: 'a', extraMinutes: 20, open: 3 });
    expect(rebalanceWorth(holder, opt({ driverId: 'b', extraMinutes: 10, open: 0 }))).toBe(true);
    expect(rebalanceWorth(holder, opt({ driverId: 'b', extraMinutes: 30, open: 0 }))).toBe(false);
    expect(rebalanceWorth(holder, opt({ driverId: 'b', extraMinutes: 5, newLate: 1 }))).toBe(false);
    expect(rebalanceWorth(opt({ driverId: 'a', skip: 'off' }), opt({ driverId: 'b' }))).toBe(true);
  });
});

describe('ish kuni — ishlayotgan haydovchi «boshlanmagan» bo‘lib turmaydi', () => {
  const read = (p: string) => readFileSync(join(__dirname, '../../modules', p), 'utf8');
  it('yo‘lga chiqish va mashinani o‘zi olish ish kunini ochadi', () => {
    expect(read('orders/driver-trip.service.ts')).toMatch(
      /ensureStarted[\s\S]{0,400}startDriverDuty\([^;]{0,80}'trip'\)/,
    );
    const vehicles = read('driver-tracking/vehicle-assignment.service.ts');
    expect(vehicles.match(/startDriverDuty\([^;]{0,80}'vehicle'\)/g)?.length).toBe(2);
  });

  it('safarda turib yozuvi yo‘q ish kuni o‘qishda tiklanadi', () => {
    const src = read('dispatch/driver-duty.service.ts');
    expect(src).toMatch(/loadOrInferTripState\(/);
    expect(src).toMatch(/trip && \(!found \|\| found\.endedAt\)/);
  });
});

describe('haydovchi vaqti va mijozlarga borish vaqti', () => {
  const rules = { from: '08:00', to: '21:00' };
  const at = (hhmm: string, day = '2026-11-02') => new Date(`${day}T${hhmm}:00+05:00`);

  it('vaqti kelishilmagan buyurtma borish vaqtiga siqiladi', () => {
    const w = visitWindow({ at: at('00:00'), end: at('23:59'), kind: 'day' }, rules, at('06:30'));
    expect(w).toEqual({ at: at('08:00'), end: at('21:00'), kind: 'range' });
  });

  it('kelishilgan vaqtga tegilmaydi', () => {
    const agreed = { at: at('07:30'), end: null, kind: 'exact' as const };
    expect(visitWindow(agreed, rules, at('06:30'))).toBe(agreed);
  });

  it('borish vaqtidan keyin kelishilgani kechki buyurtma', () => {
    expect(isOffHoursOrder({ at: at('22:00'), end: at('23:00'), kind: 'range' }, rules)).toBe(true);
    expect(isOffHoursOrder({ at: at('20:00'), end: at('23:00'), kind: 'range' }, rules)).toBe(false);
    expect(isOffHoursOrder({ at: at('00:00'), end: at('23:00'), kind: 'until' }, rules)).toBe(false);
    expect(isOffHoursOrder({ at: at('00:00'), end: at('23:59'), kind: 'day' }, rules)).toBe(false);
  });

  it('borish vaqti tugagach faqat vaqtsiz buyurtma to‘xtaydi', () => {
    expect(visitHoursOver({ at: null, end: null, kind: null }, rules, at('21:10'))).toBe(true);
    expect(visitHoursOver({ at: at('21:30'), end: null, kind: 'exact' }, rules, at('21:10'))).toBe(false);
    expect(visitHoursOver({ at: null, end: null, kind: null }, rules, at('20:50'))).toBe(false);
  });

  it('ish vaqti maoshdan chiqadi', () => {
    expect(hasFixedHours('none', true)).toBe(false);
    expect(hasFixedHours('daily', false)).toBe(false);
    expect(hasFixedHours('daily', true)).toBe(true);
    expect(hasFixedHours('monthly', true)).toBe(true);
  });

  it('jadvalli haydovchiga ish vaqtidan keyingi buyurtma berilmaydi', () => {
    const end = at('18:00');
    const w = { at: at('14:00'), end: at('20:00'), kind: 'range' as const };
    expect(windowWithinShift(w, end, at('15:00'))?.end).toEqual(end);
    expect(windowWithinShift({ at: at('18:30'), end: null, kind: 'exact' }, end, at('15:00'))).toBeNull();
    expect(windowWithinShift(w, end, at('18:10'))).toBeNull();
    expect(windowWithinShift(w, null, at('19:00'))).toBe(w);
  });

  it('«Oxirgi buyurtmalar» oylikda bir soat oldin ochiladi', () => {
    expect(lastOrdersFrom(at('18:00'))).toEqual(at('17:00'));
    expect(lastOrdersFrom(null)).toBeNull();
  });

  it('yo‘l teng bo‘lsa bugun kam bajargan oldin oladi', () => {
    const o = { open: 1, extraMinutes: 10 };
    expect(dispatchScore({ ...o, doneToday: 2 })).toBeLessThan(dispatchScore({ ...o, doneToday: 5 }));
  });
});

describe('kechasi — reys kuni 04:00 da almashadi', () => {
  const rules = { from: '08:00', to: '21:00' };
  const at = (hhmm: string, day = '2026-11-02') => new Date(`${day}T${hhmm}:00+05:00`);

  it('yarim tundan keyingi kelishilgan vaqt kechki buyurtma', () => {
    expect(isOffHoursOrder({ at: at('01:00', '2026-11-03'), end: null, kind: 'exact' }, rules)).toBe(true);
  });

  it('01:00 kechqurun «bugungi» reys', () => {
    const w = { at: at('01:00', '2026-11-03'), end: null, kind: 'exact' as const };
    expect(routeDayOf(w, at('22:00'))).toBe('today');
    expect(routeDayOf(w, at('00:30', '2026-11-03'))).toBe('today');
  });

  it('kun davomida buyurtma o‘z kunida qoladi', () => {
    const w = { at: at('00:00', '2026-11-03'), end: at('23:59', '2026-11-03'), kind: 'day' as const };
    expect(routeDayOf(w, at('10:00'))).toBe('tomorrow');
    expect(routeDayOf(w, at('10:00', '2026-11-03'))).toBe('today');
  });

  it('oraliq yarim tundan o‘tadi, lekin 04:00 dan emas', () => {
    expect(
      normalizeTimeWindow({ at: at('22:00'), end: at('01:00', '2026-11-03'), kind: 'range' }).kind,
    ).toBe('range');
    expect(() =>
      normalizeTimeWindow({ at: at('22:00'), end: at('05:00', '2026-11-03'), kind: 'range' }),
    ).toThrow();
  });

  it('yarim tundan keyin vaqtsiz buyurtma berilmaydi', () => {
    expect(visitHoursOver({ at: null, end: null, kind: null }, rules, at('01:00'))).toBe(true);
  });
});

describe('buyurtma berish boshlanishi', () => {
  const at = (hhmm: string) => new Date(`2026-11-02T${hhmm}:00+05:00`);
  const rules = { offersFrom: '07:00' };

  it('ertalab bermaydi, tunda kechki ish davom etadi', () => {
    expect(isBeforeOffers(rules, at('06:30'))).toBe(true);
    expect(isBeforeOffers(rules, at('07:00'))).toBe(false);
    expect(isBeforeOffers(rules, at('01:00'))).toBe(false);
  });

  it('borish vaqtidan keyin bo‘lolmaydi', () => {
    expect(resolveDispatchRules({ offersFrom: '10:00', from: '09:00' }).offersFrom).toBe('09:00');
    expect(resolveDispatchRules({}).offersFrom).toBe('07:00');
  });
});

describe('vaqtdan tashqari buyurtma', () => {
  const rules = { from: '08:00', to: '21:00' };
  const at = (hhmm: string, day = '2026-11-02') => new Date(`${day}T${hhmm}:00+05:00`);

  it('06:00 ga kelishilgani ham, oraliq borish vaqtiga tegsa — yo‘q', () => {
    expect(isOffHoursOrder({ at: at('06:00'), end: null, kind: 'exact' }, rules)).toBe(true);
    expect(isOffHoursOrder({ at: at('06:00'), end: at('07:30'), kind: 'range' }, rules)).toBe(true);
    expect(isOffHoursOrder({ at: at('07:00'), end: at('10:00'), kind: 'range' }, rules)).toBe(false);
    expect(isOffHoursOrder({ at: at('08:00'), end: null, kind: 'exact' }, rules)).toBe(false);
  });

  it('ertalabkisi oldingi kechqurun aytiladi, 04:00 da emas', () => {
    const w = { at: at('06:00', '2026-11-03'), end: null, kind: 'exact' as const };
    expect(offHoursNoticeDue(w, rules, at('18:00')).alert).toBe(true);
    expect(offHoursNoticeDue(w, rules, at('12:00', '2026-11-01')).alert).toBe(false);
    const evening = { at: at('22:00'), end: null, kind: 'exact' as const };
    expect(offHoursNoticeDue(evening, rules, at('17:00')).alert).toBe(false);
    expect(offHoursNoticeDue(evening, rules, at('20:00')).alert).toBe(true);
    expect(offHoursNoticeDue(evening, rules, at('18:30')).offer).toBe(true);
  });
});

describe('borish vaqti oxiri — 00:00', () => {
  const at = (hhmm: string) => new Date(`2026-11-02T${hhmm}:00+05:00`);

  it('yarim tun oxir sifatida saqlanadi', () => {
    const r = resolveDispatchRules({ from: '08:00', to: '00:00' });
    expect(r.to).toBe('00:00');
    expect(isDispatchHour(r, at('23:30'))).toBe(true);
    expect(isOffHoursOrder({ at: at('23:30'), end: null, kind: 'exact' }, r)).toBe(false);
    expect(isOffHoursOrder({ at: at('01:00'), end: null, kind: 'exact' }, r)).toBe(true);
    expect(visitHoursOver({ at: null, end: null, kind: null }, r, at('23:30'))).toBe(false);
  });

  it('navbatdan o‘zi olish to‘silmaydi', () => {
    const src = readFileSync(join(__dirname, '../../modules/orders/order-intake.service.ts'), 'utf8');
    expect(src).not.toContain('assertOffersOpen');
  });
});

describe('bajarilmadi — mijoz topilmadi', () => {
  it('haq yozuvi va navbat qoidasi joyida', () => {
    const src = readFileSync(join(__dirname, '../../modules/orders/order-intake.service.ts'), 'utf8');
    const block = src.slice(src.indexOf('async failPickupVisit'), src.indexOf('async undoEnRoute'));
    expect(block).toContain('order.visitFailedAt = new Date()');
    expect(block).not.toContain('CustomerFollowUp');
    expect(block).not.toMatch(/workLog|WorkLog|Payroll/);
    const query = readFileSync(join(__dirname, '../../modules/orders/order-query.service.ts'), 'utf8');
    expect(query).toContain("order.visitFailedAt IS NULL");
  });
});

describe('taxminiy yo‘l bilan tizim bermaydi', () => {
  it('yo‘l xizmati javob bermagan bo‘lsa — no_route, aniq hisoblisi bo‘lsa o‘sha', () => {
    expect(pickDriver([opt({ driverId: 'a', approx: true })], true)).toEqual({ block: 'no_route' });
    expect(
      pickDriver([opt({ driverId: 'a', approx: true, extraMinutes: 1 }), opt({ driverId: 'b' })], true),
    ).toEqual({ driverId: 'b' });
  });

  it('kechikish taxminiylikdan ustun sabab', () => {
    expect(pickDriver([opt({ driverId: 'a', approx: true, newLate: 1 })], true)).toEqual({ block: 'late' });
  });
});

describe('tik navbati', () => {
  const at = (m: number) => new Date(Date.UTC(2026, 10, 12, 5, m));
  it('tekshirilmaganlar avval, bera olinmaganlar eng eski tekshiruvdan', () => {
    const pool = [
      { id: 'b1', block: 'late', checkedAt: at(10) },
      { id: 'f1', block: null, checkedAt: null },
      { id: 'b2', block: 'no_location', checkedAt: at(5) },
      { id: 'f2', block: null, checkedAt: at(1) },
    ];
    expect(sweepOrder(pool).map((c) => c.id)).toEqual(['f1', 'f2', 'b2', 'b1']);
  });

  it('bloklangan buyurtma 3 daqiqada bir marta qayta hisoblanadi, yangisi darhol', () => {
    const now = new Date('2026-11-12T08:00:00Z');
    const ago = (m: number) => new Date(now.getTime() - m * 60_000);
    expect(recheckDue({ block: null, checkedAt: ago(0) }, now)).toBe(true);
    expect(recheckDue({ block: 'no_driver', checkedAt: null }, now)).toBe(true);
    expect(recheckDue({ block: 'no_driver', checkedAt: ago(1) }, now)).toBe(false);
    expect(recheckDue({ block: 'no_driver', checkedAt: ago(3) }, now)).toBe(true);
  });

  it('bloklangan 20 ta buyurtma yangi buyurtmani to‘smaydi', () => {
    const pool = [
      ...Array.from({ length: 20 }, (_, i) => ({ id: `b${i}`, block: 'no_location', checkedAt: at(i) })),
      { id: 'new', block: null, checkedAt: null },
    ];
    expect(sweepOrder(pool)[0].id).toBe('new');
  });
});

describe('ishda yo‘q haydovchidan qaytarib olish', () => {
  const now = new Date('2026-11-12T05:30:00Z');
  const before = new Date('2026-11-12T06:00:00Z');
  const after = new Date('2026-11-12T05:00:00Z');
  const base = { left: false, onDuty: false, source: 'auto' as const, fixedHours: true, now, absentFrom: after };

  it('ketgan — har doim; ishda — hech qachon', () => {
    expect(reclaimDue({ ...base, left: true, onDuty: true })).toBe(true);
    expect(reclaimDue({ ...base, onDuty: true })).toBe(false);
  });

  it('o‘z ish boshlanishidan kutish vaqti o‘tmaguncha olinmaydi', () => {
    expect(reclaimDue({ ...base, absentFrom: before })).toBe(false);
    expect(reclaimDue(base)).toBe(true);
  });

  it('vaqtini o‘zi tanlaydigan haydovchi O‘ZI olgani olinmaydi, tizim bergani olinadi', () => {
    expect(reclaimDue({ ...base, source: 'claim', fixedHours: false })).toBe(false);
    expect(reclaimDue({ ...base, source: 'auto', fixedHours: false })).toBe(true);
    expect(reclaimDue({ ...base, source: 'claim', fixedHours: true })).toBe(true);
    expect(reclaimDue({ ...base, source: 'claim', fixedHours: false, left: true })).toBe(true);
  });
});

describe('taxminiy nuqtali olib kelish — ish yuki bo‘yicha', () => {
  it('yo‘l emas, ochig‘i kam haydovchi; teng bo‘lsa bugun kam bajargani', () => {
    expect(
      pickLooseDriver([
        opt({ driverId: 'a', open: 3, extraMinutes: 1 }),
        opt({ driverId: 'b', open: 1, extraMinutes: 50 }),
      ]),
    ).toEqual({ driverId: 'b' });
    expect(
      pickLooseDriver([opt({ driverId: 'a', open: 1, doneToday: 5 }), opt({ driverId: 'b', open: 1, doneToday: 2 })]),
    ).toEqual({ driverId: 'b' });
  });

  it('nomzod bo‘lmasa sababi — pickDriver bilan bir xil', () => {
    expect(pickLooseDriver([opt({ driverId: 'a', skip: 'off' })])).toEqual({ block: 'no_driver' });
    expect(pickLooseDriver([opt({ driverId: 'a', skip: 'pickup_full' })])).toEqual({ block: 'busy' });
  });
});
