import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sortPickupStops } from './pickup-route';

const row = (
  id: string,
  extra: Partial<Parameters<typeof sortPickupStops>[0][number]> = {},
) => ({
  id,
  pickupStopRank: null,
  pickupScheduledAt: null,
  createdAt: new Date('2026-10-27T08:00:00Z'),
  isUrgent: false,
  orderType: 'standard',
  ...extra,
});

describe('olib kelish reysi tartibi', () => {
  it('haydovchi tartibi birinchi, tartiblanmaganlar navbat bo‘yicha', () => {
    const out = sortPickupStops([
      row('a'),
      row('b', { isUrgent: true }),
      row('c', { pickupStopRank: 2 }),
      row('d', { pickupStopRank: 1 }),
      row('e', { orderType: 'express' }),
    ]);
    expect(out.map((r) => r.id)).toEqual(['d', 'c', 'b', 'e', 'a']);
  });

  it('teng navbatda kelishilgan vaqt, keyin yaratilgan', () => {
    const out = sortPickupStops([
      row('late', { createdAt: new Date('2026-10-27T09:00:00Z') }),
      row('timed', { pickupScheduledAt: new Date('2026-10-27T12:00:00Z') }),
      row('early'),
    ]);
    expect(out.map((r) => r.id)).toEqual(['timed', 'early', 'late']);
  });

  it('ro‘yxat so‘rovi ham shu tartibda (rank → navbat → vaqt)', () => {
    const src = readFileSync(join(__dirname, 'order-query.service.ts'), 'utf8');
    const block = src.slice(src.indexOf("=== 'assigned') {\n        qb.addSelect"));
    expect(block.indexOf("'order.pickupStopRank'")).toBeLessThan(
      block.indexOf("'queue_rank'", block.indexOf("'order.pickupStopRank'")),
    );
  });

  it('haydovchi almashsa yoki voz kechsa tartib tozalanadi', () => {
    const src = readFileSync(join(__dirname, 'order-intake.service.ts'), 'utf8');
    expect(src).toContain('order.pickupStopRank = null');
    const release = src.slice(src.indexOf('async releaseClaim('));
    expect(release.slice(0, 1500)).toContain('order.pickupStopRank = null');
  });
});
