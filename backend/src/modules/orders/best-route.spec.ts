import { bestRoute } from './order-stop-route.service';

/**
 * «Optimal tartib» va taxmindagi tavsiya BITTA javob beradi: tavsiya
 * qilingan tartibdan qayta hisoblansa — o'sha tartib, «eng qulayi emas»
 * chiqmaydi (foydalanuvchi «Avval yetkazish» dan keyin ko'rgan xato).
 */
describe('bestRoute — barqaror tavsiya', () => {
  // Psevdo-tasodifiy, lekin har safar bir xil manzillar (o'rni, oraliqlari, turi).
  let seed = 7;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const n = 9;
  const pts = Array.from({ length: n }, () => ({ x: rnd() * 30, y: rnd() * 30 }));
  const dist = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    Math.round(Math.hypot(a.x - b.x, a.y - b.y) * 2);
  const base = {
    cost: pts.map((a) => pts.map((b) => dist(a, b))),
    startCost: pts.map((p) => dist({ x: 0, y: 0 }, p)),
    windows: pts.map((_, i) =>
      i % 3 === 0 ? { open: 0, close: 60 + i * 15, exact: false } : i % 3 === 1 ? null : { open: 90, close: 150, exact: true },
    ),
    svc: pts.map((_, i) => (i % 2 ? 12 : 8)),
    withPin: pts.map((_, i) => ({ leg: (i % 2 ? 'pickup' : 'delivery') as 'pickup' | 'delivery' })),
  };
  const permute = (order: number[]) => ({
    cost: order.map((a) => order.map((b) => base.cost[a][b])),
    startCost: order.map((i) => base.startCost[i]),
    windows: order.map((i) => base.windows[i]),
    svc: order.map((i) => base.svc[i]),
    withPin: order.map((i) => base.withPin[i]),
  });

  for (const mode of ['delivery_first', 'mixed', 'pickup_first'] as const) {
    it(`${mode}: tavsiyadan qayta hisoblansa — o'sha tartib`, () => {
      const first = bestRoute(base, mode).order;
      const again = bestRoute(permute(first), mode).order;
      expect(again).toEqual(first.map((_, k) => k));
    });
  }

  it('avval yetkazish — guruh tartibi saqlanadi', () => {
    const order = bestRoute(base, 'delivery_first').order;
    const legs = order.map((i) => base.withPin[i].leg);
    expect(legs.indexOf('pickup')).toBeGreaterThan(legs.lastIndexOf('delivery'));
  });

  it('allaqachon eng qulay tartibga tegilmaydi', () => {
    const first = bestRoute(base, 'mixed').order;
    const ctx = permute(first);
    expect(bestRoute(ctx, 'mixed').order).toEqual(first.map((_, k) => k));
  });

  it('bitta tashrif: bir joydagi yetkazish va olib kelish ketma-ket, avval yetkazish', () => {
    // 0 — yetkazish, 3 — olib kelish, IKKALASI bir uyda; 1, 2 — boshqa joylar.
    const P = [
      { lat: 41.3, lng: 69.2 },
      { lat: 41.35, lng: 69.3 },
      { lat: 41.36, lng: 69.31 },
      { lat: 41.3002, lng: 69.2001 },
    ];
    const legs = ['delivery', 'delivery', 'pickup', 'pickup'] as const;
    const d = (a: number, b: number) =>
      Math.round(Math.hypot(P[a].lat - P[b].lat, P[a].lng - P[b].lng) * 600);
    const ctx = {
      cost: P.map((_, a) => P.map((__, b) => d(a, b))),
      startCost: P.map((_, i) => 10 + i),
      windows: P.map(() => null),
      svc: [8, 8, 12, 12],
      withPin: P.map((point, i) => ({ leg: legs[i], point })),
    };
    for (const mode of ['delivery_first', 'mixed', 'pickup_first'] as const) {
      const order = bestRoute(ctx, mode).order;
      const at0 = order.indexOf(0);
      const at3 = order.indexOf(3);
      expect(Math.abs(at0 - at3)).toBe(1);
      // To'xtash ichida tanlangan tartib turi birinchi.
      expect(at0 < at3).toBe(mode !== 'pickup_first');
    }
  });

  it('«bir joy» masofasi backend va web/mobilda bir xil', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('fs') as typeof import('fs');
    const path = require('path') as typeof import('path');
    const read = (p: string) => fs.readFileSync(path.join(__dirname, p), 'utf8');
    const num = (src: string) => src.match(/SAME_SPOT_METERS = (\d+)/)?.[1];
    expect(num(read('same-spot.ts'))).toBeDefined();
    expect(num(read('../../../../frontend/src/modules/orders/utils/same-spot.ts'))).toBe(
      num(read('same-spot.ts')),
    );
    // To'siq bir joydagi ikkinchi ishni o'tkazadi.
    expect(read('order-support.service.ts')).toMatch(/actives\.every\(\(x\) => sameSpot\(x, target\[0\]\)\)/);
  });
});
