import { readFileSync } from 'fs';
import { join } from 'path';
import {
  clampPauseMinutes,
  isTripOpenToday,
  pauseMinutesLeft,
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
