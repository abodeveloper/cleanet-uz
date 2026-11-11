import { readFileSync } from 'fs';
import { join } from 'path';
import {
  clampPauseMinutes,
  isTripOpenToday,
  pauseMinutesLeft,
  pauseMoveCheckFrom,
  pauseStatus,
  PAUSE_OVERRUN_GRACE_MINUTES,
  tripMode,
} from './trip-rules';

const at = (iso: string) => new Date(iso);

describe('haydovchi safari — qoidalar', () => {
  it('safar faqat BUGUN ochiq: kechagi yopilmagan safar reja bo‘ladi', () => {
    const now = at('2026-10-29T09:00:00+05:00');
    expect(isTripOpenToday(at('2026-10-29T08:10:00+05:00'), now)).toBe(true);
    expect(isTripOpenToday(at('2026-10-28T22:00:00+05:00'), now)).toBe(false);
  });

  it('holat: yo‘q → reja, to‘xtash, sexga qaytish ustun', () => {
    const base = { startedAt: at('2026-10-29T08:00:00Z'), returningAt: null, pause: null };
    const pause = { reason: 'fuel', plannedMinutes: 15, startedAt: at('2026-10-29T09:00:00Z') };
    expect(tripMode(null)).toBe('plan');
    expect(tripMode(base)).toBe('live');
    expect(tripMode({ ...base, pause })).toBe('paused');
    expect(tripMode({ ...base, pause, returningAt: at('2026-10-29T09:05:00Z') })).toBe('returning');
  });

  it('to‘xtashdan qolgan vaqt — rejadan oshsa 0 (cheksiz o‘smaydi)', () => {
    const pause = { plannedMinutes: 15, startedAt: at('2026-10-29T09:00:00Z') };
    expect(pauseMinutesLeft(pause, at('2026-10-29T09:05:00Z'))).toBe(10);
    expect(pauseMinutesLeft(pause, at('2026-10-29T09:40:00Z'))).toBe(0);
    expect(pauseMinutesLeft(null)).toBe(0);
  });

  it('to‘xtash rejadan 15 daqiqa oshgandagina «oshdi» — kichik kechikish signal emas', () => {
    const pause = { plannedMinutes: 15, startedAt: at('2026-10-29T09:00:00Z') };
    expect(pauseStatus(pause, at('2026-10-29T09:20:00Z'))).toEqual({ status: 'active', elapsed: 20 });
    const limit = 15 + PAUSE_OVERRUN_GRACE_MINUTES;
    expect(pauseStatus(pause, at(`2026-10-29T09:${limit + 1}:00Z`)).status).toBe('overrun');
  });

  it('to‘xtash ish amali va «Ishdan ketdim»/«Topshirish» bilan yopiladi (manba matnidan)', () => {
    const read = (f: string) => readFileSync(join(__dirname, f), 'utf8');
    const intake = read('order-intake.service.ts');
    const between = (src: string, x: string, y: string) => src.slice(src.indexOf(x), src.indexOf(y, src.indexOf(x)));
    expect(between(intake, 'async confirmPickupInVan(', '\n  async ')).toContain('endOpenPause(');
    expect(read('../driver-tracking/order-visit.service.ts')).toContain('endOpenPause(');
    expect(read('../driver-tracking/vehicle-shift.ts')).toContain('endTripForDay(');
    expect(read('driver-trip.service.ts')).toMatch(/async ensureStarted\([\s\S]*?closePause|endOpenPause/);
  });

  it('rejalangan to‘xtash ichidagi harakat uni yopmaydi — shoxobchaga haydash ham to‘xtash', () => {
    const startedAt = at('2026-10-29T09:00:00Z');
    expect(pauseMoveCheckFrom({ plannedMinutes: 15, startedAt })).toEqual(at('2026-10-29T09:15:00Z'));
    // Qisqa to'xtashda eng kam 3 daqiqa saqlanadi.
    expect(pauseMoveCheckFrom({ plannedMinutes: 2, startedAt })).toEqual(at('2026-10-29T09:03:00Z'));
  });

  it('safarsiz to‘xtash mumkin, yuksiz safar to‘xtash tugagach yopiladi (manba matnidan)', () => {
    const read = (f: string) => readFileSync(join(__dirname, f), 'utf8');
    const service = read('driver-trip.service.ts');
    const pause = service.slice(service.indexOf('async pause('), service.indexOf('async extendPause('));
    expect(pause).toContain('openForPause(');
    expect(pause).not.toContain('requireTrip(');
    expect(service.slice(service.indexOf('async resume('))).toContain('closeEmptyTrip(');
    const query = read('trip-state.query.ts');
    expect(query.match(/closeEmptyTrip\(manager/g)?.length).toBeGreaterThanOrEqual(1);
    // Sexga qaytish davom etsa safar yopilmaydi.
    expect(query).toContain('returning_at IS NULL');
  });

  it('sexda yuklangan gilam safar emas: tiklash faqat yo‘lga chiqqan yetkazishdan', () => {
    const query = readFileSync(join(__dirname, 'trip-state.query.ts'), 'utf8');
    const infer = query.slice(query.indexOf('export async function loadOrInferTripState('), query.indexOf('async function settlePauseByMovement('));
    expect(infer).toContain("status = 'out_for_delivery'");
    expect(infer).not.toContain('workshop_released_at IS NOT NULL');
  });

  it('«Mashina to‘ldi»: sexda qolgani reysdan chiqadi, yangi ish berilmaydi, mashina bo‘shasa tozalanadi', () => {
    const read = (f: string) => readFileSync(join(__dirname, f), 'utf8');
    const route = read('driver-route.service.ts');
    expect(route).toContain('const held = full ? [] : waiting;');
    expect(route).toContain("throw new BadRequestException(\"Mashinada hali gilam yo'q\")");
    expect(route).toContain('releaseAutoHeldDeliveries');
    expect(read('order-intake.service.ts')).toContain('releaseAutoPickupsAhead');
    expect(read('driver-trip.service.ts')).toContain("driver_route - 'vanFull'");
    const dispatch = read('../dispatch/order-dispatch.service.ts');
    expect(dispatch).toContain('ctx.loadFull.has(driverId)');
    expect(dispatch).toContain('ctx.loading.has');
    expect(dispatch).toContain('ctx.loadDone.has');
  });

  it('yo‘lga chiqish bekor qilinsa safar qolib ketmaydi, oldindan yozilgan buyum to‘smaydi', () => {
    const read = (f: string) => readFileSync(join(__dirname, f), 'utf8');
    const intake = read('order-intake.service.ts');
    const undo = intake.slice(intake.indexOf('async undoEnRoute('), intake.indexOf('async confirmPickupInVan('));
    expect(undo).toContain('trips.closeIfNotDeparted(');
    expect(undo).not.toContain('itemRepo.count');
    const delivery = read('order-delivery.service.ts');
    expect(delivery.slice(delivery.indexOf('async undoDeliveryEnRoute('))).toContain('trips.closeIfNotDeparted(');
  });

  it('to‘xtash 5–180 daqiqa ichida', () => {
    expect(clampPauseMinutes(1)).toBe(5);
    expect(clampPauseMinutes(500)).toBe(180);
    expect(clampPauseMinutes(Number.NaN)).toBe(15);
  });

  it('safar O‘ZI boshlanadi va mashina bo‘shaganda yopiladi (manba matnidan)', () => {
    const read = (f: string) => readFileSync(join(__dirname, f), 'utf8');
    const intake = read('order-intake.service.ts');
    const delivery = read('order-delivery.service.ts');
    const between = (src: string, a: string, b: string) => src.slice(src.indexOf(a), src.indexOf(b, src.indexOf(a)));
    expect(between(intake, 'async confirmEnRoute(', 'async releaseClaim(')).toContain('trips.ensureStarted(');
    expect(between(delivery, 'async startDelivery(', 'async completeDelivery(')).toContain('trips.ensureStarted(');
    expect(between(intake, 'async completePickup(', 'async completePickupAll(')).toContain('trips.endIfVanEmpty(');
    expect(delivery.slice(delivery.indexOf('async completeDelivery('))).toContain('trips.endIfVanEmpty(');
    // Reys taxmini safar holatini o'qiydi.
    expect(read('order-stop-route.service.ts')).toContain('loadOrInferTripState(');
  });
});

describe('kechasi — safar 04:00 gacha davom etadi', () => {
  it('kechqurun boshlangan safar 02:00 da ochiq, ertalab emas', () => {
    const started = new Date('2026-11-02T21:00:00+05:00');
    expect(isTripOpenToday(started, new Date('2026-11-03T02:00:00+05:00'))).toBe(true);
    expect(isTripOpenToday(started, new Date('2026-11-03T09:00:00+05:00'))).toBe(false);
  });
});
