import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveItemWhereabouts, type ItemWhereaboutsInput } from './item-whereabouts';

type Where = NonNullable<ItemWhereaboutsInput['whereabouts']>;
const W: Where = {
  fulfillmentMode: 'workshop',
  pickupMode: 'driver',
  pickupInVanAt: null,
  workshopReleasedAt: null,
  storedAt: null,
  warehouseLocation: null,
  deliveredAt: null,
  completedAt: null,
  driverName: 'Bekzod',
  deliveryDriverName: 'Sardor',
  onSiteWasherName: 'Aziz',
};
const at = (itemStatus: string, extra: Partial<ItemWhereaboutsInput> = {}, w: Partial<Where> = {}) =>
  resolveItemWhereabouts({ itemStatus, whereabouts: { ...W, ...w }, ...extra });

describe('resolveItemWhereabouts — buyum hozir qayerda', () => {
  it('olinmagan buyum mijozda, mashinaga olingani haydovchida', () => {
    expect(at('pending').kind).toBe('customer');
    expect(at('pending', {}, { pickupMode: 'customer' }).person).toBeNull();
    const van = at('pending', {}, { pickupInVanAt: '2026-11-10T09:00:00Z' });
    expect(van.kind).toBe('van');
    expect(van.person?.name).toBe('Bekzod');
  });

  it('sexda — joriy joy va ishlayotgan odam', () => {
    const v = at('washing', { intakeLocation: 'A', dryingLocation: 'B', workerName: 'Ali' });
    expect(v.kind).toBe('workshop');
    expect(v.person?.name).toBe('Ali');
    expect(v.places.map((p) => p.value)).toEqual(['A']);
    expect(at('washed', { intakeLocation: 'A', dryingLocation: 'B' }).places.map((p) => p.value)).toEqual(['B']);
  });

  it('qadoqlangan: javon, ombor, sexdan chiqqan — status emas, jismoniy belgi', () => {
    expect(at('packaged', { rackNumber: 'A1' }).places[0].value).toBe('A1');
    const wh = at('ready_for_delivery', { rackNumber: 'A1' }, { storedAt: '2026-11-01', warehouseLocation: 'C' });
    expect(wh.kind).toBe('warehouse');
    expect(wh.places[0].value).toBe('C');
    const out = at('ready_for_delivery', { rackNumber: 'A1' }, { workshopReleasedAt: '2026-11-10' });
    expect(out.kind).toBe('delivery');
    expect(out.person?.name).toBe('Sardor');
  });

  it('chiqib ketgan buyum va topshirilgan buyum', () => {
    const lost = at('lost', { lostFromStatus: 'packaged', lostReason: 'topilmadi' });
    expect(lost.kind).toBe('removed');
    expect(lost.tone).toBe('danger');
    expect(lost.reason).toBe('topilmadi');
    expect(at('cancelled').tone).toBe('muted');
    expect(at('completed', {}, { deliveredAt: '2026-11-09' }).at?.value).toBe('2026-11-09');
  });

  it('bekor qilingan buyurtmaning buyumi «mijozda» deyilmaydi', () => {
    const v = resolveItemWhereabouts({ itemStatus: 'pending', orderStatus: 'cancelled', whereabouts: W });
    expect(v.kind).toBe('removed');
    expect(v.titleKey).toBe('itemLabels.whereabouts.place.orderCancelled');
  });

  it('joyida yuvish — mijozning uyida', () => {
    expect(at('washing', {}, { fulfillmentMode: 'on_site' }).kind).toBe('on_site');
  });

  it('har kalit to‘rt tilda bor', () => {
    const keys = [
      'title', 'now', 'reason', 'order', 'call', 'scanAgain', 'openOrder', 'openItem',
      ...['orderCancelled', 'removed', 'customer', 'van', 'handover', 'workshop', 'rack', 'warehouse', 'delivery', 'delivered', 'on_site'],
      ...['van', 'customerPickup', 'customerBrings', 'handover', 'delivery', 'deliveryPlanned', 'pendingStorage'],
      ...['driver', 'washer', 'packager', 'onSiteWasher'],
    ];
    for (const loc of ['uz-latn', 'uz-cyrl', 'ru', 'en']) {
      const src = readFileSync(resolve(__dirname, `../../i18n/locales/${loc}.ts`), 'utf8');
      const block = src.slice(src.indexOf('    whereabouts: {'));
      for (const k of keys) expect(block, `${loc}: ${k}`).toMatch(new RegExp(`\\b${k}: "`));
    }
  });

  it('sarlavhadagi skaner buyurtmaga otmaydi — avval natija oynasi', () => {
    const src = readFileSync(resolve(__dirname, '../../components/item-labels/ItemScanButton.tsx'), 'utf8');
    expect(src).toContain('ItemFoundDialog');
    // Yagona istisno — to'liq ma'lumot yopiq rollar: ularga buyumning tsex sahifasi, buyurtma emas.
    expect(src.match(/navigate\([^)]*/g)).toEqual(['navigate(`/workshop/items/${found.itemId}`']);
    expect(src).toContain('if (toWorkshopPage) navigate(');
  });
});
