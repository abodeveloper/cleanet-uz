import { readFileSync } from 'fs';
import { join } from 'path';
import {
  VISIT_MIN_DWELL_MS,
  boardVisit,
  detectVisit,
  distanceM,
  liveVisitStep,
  pointAt,
  suggestStop,
  type VisitPoint,
  learnedSpot,
} from './order-visit-rules';

const home = { lat: 41.3, lng: 69.25 };
/** Shimolga `m` metr siljigan nuqta (1° ≈ 111 km). */
const north = (m: number) => ({ lat: home.lat + m / 111_000, lng: home.lng });
const t0 = new Date('2026-10-24T09:00:00Z').getTime();
const at = (sec: number) => new Date(t0 + sec * 1000);
const pt = (sec: number, m: number, kmh = 0): VisitPoint => ({ ...north(m), speed: kmh / 3.6, recordedAt: at(sec) });

describe('distanceM', () => {
  it('haversine — 100 m', () => {
    expect(Math.round(distanceM(home, north(100)))).toBeGreaterThanOrEqual(99);
    expect(Math.round(distanceM(home, north(100)))).toBeLessThanOrEqual(101);
  });
});

describe('detectVisit', () => {
  it('radius ichida 2 daqiqadan ko‘p turdi — tashrif, vaqtlari bilan', () => {
    const v = detectVisit([pt(0, 2000, 40), pt(60, 120), pt(120, 30), pt(240, 20), pt(300, 900, 30)], home);
    expect(v).toEqual({ arrivedAt: at(60), leftAt: at(300), minDistanceM: 20 });
  });

  it('yonidan o‘tib ketdi (1 daqiqa) — tashrif emas', () => {
    expect(detectVisit([pt(0, 100, 30), pt(60, 80, 30), pt(90, 700, 40)], home)).toBeNull();
  });

  it('hali mijoz oldida — `leftAt` bo‘sh; ikki tashrifdan uzunrog‘i', () => {
    const v = detectVisit(
      [pt(0, 50), pt(150, 50), pt(200, 800), pt(300, 40), pt(400, 40), pt(800, 30)],
      home,
    );
    expect(v?.arrivedAt).toEqual(at(300));
    expect(v?.leftAt).toBeNull();
  });
});

describe('amal paytidagi joy va taklif', () => {
  it('eng yaqin nuqta ± 3 daqiqa ichida, aks holda yo‘q', () => {
    const pts = [pt(0, 50), pt(30, 60), pt(60, 70)];
    expect(pointAt(pts, at(40))?.recordedAt).toEqual(at(30));
    expect(pointAt(pts, at(600))).toBeNull();
  });

  it('to‘xtagan joy taklif qilinadi, harakatda — yo‘q', () => {
    expect(suggestStop([pt(0, 10), pt(30, 12), pt(60, 14)], at(30))).not.toBeNull();
    expect(suggestStop([pt(0, 10, 40), pt(30, 300, 40)], at(30))).toBeNull();
  });
});

describe('liveVisitStep', () => {
  const now = at(1000);
  it('kirdi → 2 daqiqa → tasdiq → chiqdi', () => {
    expect(liveVisitStep({ inside: true, arrivedAt: null, confirmedAt: null, leftAt: null, at: now })).toBe('arrive');
    expect(
      liveVisitStep({ inside: true, arrivedAt: new Date(now.getTime() - 60_000), confirmedAt: null, leftAt: null, at: now }),
    ).toBe('none');
    expect(
      liveVisitStep({
        inside: true,
        arrivedAt: new Date(now.getTime() - VISIT_MIN_DWELL_MS),
        confirmedAt: null,
        leftAt: null,
        at: now,
      }),
    ).toBe('confirm');
    expect(liveVisitStep({ inside: false, arrivedAt: at(0), confirmedAt: at(200), leftAt: null, at: now })).toBe('leave');
  });

  it('tasdiqlanmasdan chiqib ketdi — qayta boshlanadi', () => {
    expect(liveVisitStep({ inside: false, arrivedAt: at(900), confirmedAt: null, leftAt: null, at: now })).toBe('reset');
  });
});

describe('boardVisit', () => {
  const base = { arrivedAt: null, confirmedAt: null, leftAt: null, finalizedAt: null, actionDistanceM: null };
  it('tasdiqlangan va chiqmagan — «mijoz oldida»; chiqib ketgach — belgi yo‘q', () => {
    expect(boardVisit({ ...base, arrivedAt: at(0), confirmedAt: at(120) })).toEqual({
      atCustomerSince: at(0).toISOString(),
      mismatchM: null,
    });
    expect(boardVisit({ ...base, arrivedAt: at(0), confirmedAt: at(120), leftAt: at(600) })).toBeNull();
  });

  it('tasdiqlanmagan kirish (o‘tib ketdi) — belgi emas', () => {
    expect(boardVisit({ ...base, arrivedAt: at(0) })).toBeNull();
  });

  it('«Joy mos emas» faqat yakunlangan, tashrifsiz va 500 m dan uzoq', () => {
    expect(boardVisit({ ...base, finalizedAt: at(0), actionDistanceM: 2340.4 })?.mismatchM).toBe(2340);
    expect(boardVisit({ ...base, finalizedAt: at(0), actionDistanceM: 300 })).toBeNull();
    expect(boardVisit({ ...base, actionDistanceM: 2340 })).toBeNull();
  });
});

describe('«Yetib keldim» tugmasi', () => {
  const src = readFileSync(join(__dirname, 'order-visit.service.ts'), 'utf8');
  const fn = src.slice(
    src.indexOf('async markArrived('),
    src.indexOf("// ── Ko'rinish (buyurtma sahifasi)"),
  );

  it('faqat haydovchining O‘Z yo‘ldagi buyurtmasida', () => {
    expect(fn).toContain("o.status = 'in_transit' AND o.pickup_in_van_at IS NULL AND o.driver_id = $3");
    expect(fn).toContain("o.status = 'out_for_delivery' AND o.delivered_at IS NULL AND o.delivery_driver_id = $3");
  });

  it('bir marta — ikki bosish ikki xabar bermaydi; joy dalil, to‘siq emas', () => {
    expect(fn).toContain('button_at IS NULL');
    expect(fn).toContain("'button'");
    expect(fn).toContain('far:');
    // Tasdiqlanmagan (haydovchi qo'ygan) nuqta masofa uchun ham olinmaydi.
    expect(fn).toContain('${PIN_LAT}');
  });

  it('tugmadan keyin joydan aniqlash mijozga ikkinchi xabar yubormaydi', () => {
    expect(src).toContain('if (res.affected && !visit?.buttonAt)');
    expect(src).toContain('!existing?.confirmedAt && !existing?.buttonAt');
  });
});

describe('tashrifdan o‘rganish (learnedSpot)', () => {
  const PIN = { lat: 40.1, lng: 65.37 };
  // Pindan ~1,1 km shimolda — haqiqiy uy.
  const HOME = { lat: 40.11, lng: 65.37 };
  const near = (dLat: number) => ({ lat: HOME.lat + dLat, lng: HOME.lng });

  it('bitta tashrif — dalil emas', () => {
    expect(learnedSpot([{ orderId: 'a', ...HOME }], PIN)).toBeNull();
  });

  it('bitta buyurtmaning ikki tashrifi ham yetmaydi', () => {
    expect(
      learnedSpot([{ orderId: 'a', ...HOME }, { orderId: 'a', ...near(0.0002) }], PIN),
    ).toBeNull();
  });

  it('ikki turli buyurtma bir joyda — taklif, markazi o‘rtacha', () => {
    const got = learnedSpot(
      [{ orderId: 'a', ...HOME }, { orderId: 'b', ...near(0.0004) }],
      PIN,
    );
    expect(got?.orders).toBe(2);
    expect(got!.lat).toBeCloseTo(40.1102, 4);
  });

  it('har safar boshqa joyda — taklif yo‘q', () => {
    expect(
      learnedSpot(
        [{ orderId: 'a', ...HOME }, { orderId: 'b', lat: 40.13, lng: 65.4 }],
        PIN,
      ),
    ).toBeNull();
  });

  it('nuqta allaqachon shu joyda — taklif o‘zi tushadi', () => {
    expect(
      learnedSpot([{ orderId: 'a', ...HOME }, { orderId: 'b', ...near(0.0003) }], HOME),
    ).toBeNull();
  });

  it('yakuniy hisob «mos emas» tashrifda ham turgan joyni yozadi', () => {
    const svc = readFileSync(join(__dirname, 'order-visit.service.ts'), 'utf8');
    expect(svc).toContain('!leg.target || mismatchHere ? suggestStop(');
    expect(svc).toContain('relocate,');
  });
});
