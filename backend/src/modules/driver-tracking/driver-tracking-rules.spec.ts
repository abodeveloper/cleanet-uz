import { readFileSync } from 'fs';
import { join } from 'path';
import {
  DRIVER_TRACK_CONTINUATION_MS,
  DRIVER_TRACK_MAX_BATCH,
  FREE_DRIVER_FRESH_MS,
  acceptTrackBatch,
  rankFreeDrivers,
  sanitizeTrackPoints,
  trackDistanceKm,
} from './driver-tracking-rules';

const NOW = new Date('2026-10-21T10:00:00Z');
const at = (min: number) => new Date(NOW.getTime() + min * 60_000).toISOString();

describe('sanitizeTrackPoints', () => {
  it('yaroqsiz koordinata, (0,0), eski va kelajakdagi nuqta tashlanadi', () => {
    const out = sanitizeTrackPoints(
      [
        { lat: 41.3, lng: 69.2, recordedAt: at(-1) },
        { lat: 95, lng: 69.2, recordedAt: at(-1) },
        { lat: 0, lng: 0, recordedAt: at(-1) },
        { lat: 41.3, lng: 69.2, recordedAt: at(-13 * 60) },
        { lat: 41.3, lng: 69.2, recordedAt: at(10) },
        { lat: 41.3, lng: 69.2, recordedAt: 'emas' },
      ],
      NOW,
    );
    expect(out).toHaveLength(1);
  });

  it('juda noaniq nuqta yozilmaydi, manfiy aniqlik va tezlik bo‘shatiladi', () => {
    const out = sanitizeTrackPoints(
      [
        { lat: 41.3, lng: 69.2, accuracy: 1500, recordedAt: at(-2) },
        { lat: 41.3, lng: 69.2, accuracy: -1, speed: -3, recordedAt: at(-1) },
      ],
      NOW,
    );
    expect(out).toEqual([
      { lat: 41.3, lng: 69.2, accuracy: null, speed: null, recordedAt: new Date(at(-1)) },
    ]);
  });

  it('vaqt bo‘yicha tartiblanadi va takror tashlanadi', () => {
    const out = sanitizeTrackPoints(
      [
        { lat: 41.31, lng: 69.2, recordedAt: at(-1) },
        { lat: 41.3, lng: 69.2, recordedAt: at(-2) },
        { lat: 41.31, lng: 69.2, recordedAt: at(-1) },
      ],
      NOW,
    );
    expect(out.map((p) => p.lat)).toEqual([41.3, 41.31]);
  });

  it('chegaradan ortig‘i qabul qilinmaydi', () => {
    const raw = Array.from({ length: DRIVER_TRACK_MAX_BATCH + 50 }, (_, i) => ({
      lat: 41.3,
      lng: 69.2,
      recordedAt: new Date(NOW.getTime() - (i + 1) * 1000).toISOString(),
    }));
    expect(sanitizeTrackPoints(raw, NOW)).toHaveLength(DRIVER_TRACK_MAX_BATCH);
  });
});

describe('acceptTrackBatch — shaxsiy vaqt yozilmaydi', () => {
  it('yo‘lda bo‘lsa — qabul', () => {
    expect(acceptTrackBatch({ onRoad: true, lastStoredAt: null, firstPointAt: null })).toBe(true);
  });
  it('yo‘lda emas va oldingi safar yo‘q — rad', () => {
    expect(
      acceptTrackBatch({ onRoad: false, lastStoredAt: null, firstPointAt: new Date(at(-1)) }),
    ).toBe(false);
  });
  it('safarning kechikib kelgan oxiri — qabul', () => {
    const last = new Date(at(-10));
    const first = new Date(last.getTime() + DRIVER_TRACK_CONTINUATION_MS - 1000);
    expect(acceptTrackBatch({ onRoad: false, lastStoredAt: last, firstPointAt: first })).toBe(true);
  });
  it('safardan ancha keyin — rad', () => {
    const last = new Date(at(-120));
    const first = new Date(last.getTime() + DRIVER_TRACK_CONTINUATION_MS + 1000);
    expect(acceptTrackBatch({ onRoad: false, lastStoredAt: last, firstPointAt: first })).toBe(false);
  });
});

describe('trackDistanceKm', () => {
  const p = (lat: number, min: number, accuracy: number | null = 10) => ({
    lat,
    lng: 69.2,
    accuracy,
    recordedAt: new Date(at(min)),
  });
  it('oddiy yo‘l ~1.1 km', () => {
    expect(trackDistanceKm([p(41.3, 0), p(41.31, 2)])).toBeCloseTo(1.1, 1);
  });
  it('noaniq nuqta va mumkin bo‘lmagan sakrash qo‘shilmaydi', () => {
    expect(
      trackDistanceKm([p(41.3, 0), p(41.5, 0.1), p(41.4, 1, 500), p(41.3, 2)]),
    ).toBe(0);
  });
});

/**
 * Guard: kuzatuv QACHON yoqilishi haydovchi vazifalari ro'yxati bilan BIR
 * filtrdan kelsin. Ikkinchi qoida yozilsa «Yo'lda» turgan buyurtma xaritada
 * ko'rinmay qolardi.
 */
describe('kuzatuv chegarasi — bitta manba', () => {
  const read = (p: string) => readFileSync(join(__dirname, p), 'utf8');
  it('driverRoadOrders vazifa filtridan foydalanadi', () => {
    const src = read('../orders/order-query.service.ts');
    const body = src.slice(src.indexOf('async driverRoadOrders('));
    expect(body.slice(0, 2500)).toContain('this.applyDriverTasksPhaseFilter(');
  });
  it('sexga topshirilgan / qaytarilgan buyurtma yo‘lda EMAS — kuzatuv to‘xtaydi', () => {
    const src = read('../orders/order-query.service.ts');
    const fn = src.slice(
      src.indexOf('async driverRoadOrders('),
      src.indexOf('async driverMapOrders('),
    );
    expect(fn).toContain('OrderIntakeReason.PICKUP');
    expect(fn).toContain('order.returnHandedAt IS NULL');
  });
  it('servis qabul qarorini sof funksiyaga beradi', () => {
    const src = read('driver-tracking.service.ts');
    expect(src).toContain('acceptTrackBatch(');
    expect(src).toContain('sanitizeTrackPoints(');
    expect(src).toContain('driverRoadOrders(');
  });
});

describe('rankFreeDrivers — eng yaqin bo‘sh haydovchi', () => {
  const fix = (minAgo: number) => new Date(NOW.getTime() - minAgo * 60_000);
  const eta = (minutes: number) => ({ minutes, km: minutes / 2 });

  it('joyi yangi haydovchilar eski joydagilardan oldin, ichida yo‘l vaqti bo‘yicha', () => {
    const ranked = rankFreeDrivers(
      [
        { id: 'eski-yaqin', fixAt: fix(120), eta: eta(3) },
        { id: 'yangi-uzoq', fixAt: fix(5), eta: eta(15) },
        { id: 'yangi-yaqin', fixAt: fix(1), eta: eta(7) },
      ],
      NOW,
    );
    expect(ranked.map((r) => r.id)).toEqual([
      'yangi-yaqin',
      'yangi-uzoq',
      'eski-yaqin',
    ]);
    expect(ranked.map((r) => r.stale)).toEqual([false, false, true]);
  });

  it('chegara: aynan 30 daqiqalik joy hali yangi', () => {
    const [r] = rankFreeDrivers(
      [{ fixAt: new Date(NOW.getTime() - FREE_DRIVER_FRESH_MS), eta: eta(5) }],
      NOW,
    );
    expect(r.stale).toBe(false);
  });

  it('servis: ketganlar chiqariladi, yuk va joy yoshi qaytadi, butun xarita qayta hisoblanmaydi', () => {
    const src = readFileSync(
      join(__dirname, 'driver-tracking.service.ts'),
      'utf8',
    );
    const fn = src.slice(
      src.indexOf('async nearestFree('),
      src.indexOf('private async leftWorkToday('),
    );
    expect(fn).toContain('leftToday.has(');
    expect(fn).toContain("countDriverTasks(d.id, 'pickup', 'assigned')");
    expect(fn).toContain("countDriverTasks(d.id, 'delivery', 'assigned')");
    expect(fn).toContain('rankFreeDrivers(');
    expect(fn).not.toContain('this.live()');
    expect(src).toContain('check_out_at IS NOT NULL');
  });
});
