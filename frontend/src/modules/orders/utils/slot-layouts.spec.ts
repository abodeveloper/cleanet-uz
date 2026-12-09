import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import {
  isExpressSlot,
  isKnownSlot,
  isLinearLayout,
  isSlotLayoutConfigured,
  slotCode,
  slotCodes,
  slotList,
  slotRows,
  suggestExpressSlot,
  type SlotMap,
} from './slot-layouts';

const map = (over: Partial<SlotMap> = {}): SlotMap => ({
  mode: 'grid',
  rows: 3,
  columns: 4,
  slots: [],
  outside: [],
  ...over,
});

const linearMap = (over: Partial<SlotMap> = {}): SlotMap =>
  map({ mode: 'linear', rows: 5, columns: 1, ...over });

describe('matritsa javon (frontend oynasi)', () => {
  it('3×4 — 12 joy, A1 dan C4 gacha', () => {
    const codes = slotCodes(map());
    expect(codes).toHaveLength(12);
    expect(codes[0]).toBe('A1');
    expect(codes.at(-1)).toBe('C4');
    expect(slotCode(map(), 2, 3)).toBe('C4');
  });

  it('sozlanmagan sxema joy bermaydi (javon erkin matn bo‘lib qoladi)', () => {
    expect(isSlotLayoutConfigured(map({ rows: 0 }))).toBe(false);
    expect(slotRows(map({ rows: 0 }))).toEqual([]);
  });

  it('qatorlar bandlik soni bilan chiziladi, bo‘sh joy 0 bo‘ladi', () => {
    const rows = slotRows(map({ slots: [{ code: 'B2', itemCount: 3 }] }));
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveLength(4);
    // Bitta joyda bir nechta buyum turishi mumkin — son ko'rsatiladi.
    expect(rows[1][1]).toEqual({ code: 'B2', itemCount: 3 });
    expect(rows[0][0]).toEqual({ code: 'A1', itemCount: 0 });
  });

  it('sxemadan tashqaridagi eski joy «noma’lum» deb belgilanadi', () => {
    // Javon kichraytirilsa buyum baribir o'sha yerda turibdi — qiymat
    // jimgina tashlanmaydi, foydalanuvchiga ko'rsatiladi.
    expect(isKnownSlot(map(), 'a1')).toBe(true);
    expect(isKnownSlot(map(), 'D1')).toBe(false);
    expect(isKnownSlot(map(), '2-qator')).toBe(false);
    expect(isKnownSlot(map({ rows: 0 }), 'A1')).toBe(false);
  });
});

describe('chiziqli javon (frontend oynasi)', () => {
  it('kodda RAQAM yo‘q va QATOR ham yo‘q', () => {
    expect(slotCodes(linearMap())).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(isLinearLayout(linearMap())).toBe(true);
    // Qatorlarga bo'lish chiziqli javonda ma'nosiz — ro'yxat bilan
    // chiziladi, aks holda ekranda yolg'on tuzilma paydo bo'lardi.
    expect(slotRows(linearMap())).toEqual([]);
  });

  it('ro‘yxat bandlik soni bilan keladi', () => {
    const slots = slotList(
      linearMap({ slots: [{ code: 'C', itemCount: 2 }] }),
    );
    expect(slots).toHaveLength(5);
    expect(slots[2]).toEqual({ code: 'C', itemCount: 2 });
    expect(slots[0]).toEqual({ code: 'A', itemCount: 0 });
  });

  it('matritsa kodi chiziqli javonda mavjud emas', () => {
    expect(isKnownSlot(linearMap(), 'b')).toBe(true);
    expect(isKnownSlot(linearMap(), 'A1')).toBe(false);
    expect(isKnownSlot(linearMap(), 'F')).toBe(false);
  });
});

/**
 * DRIFT-GUARD: javon kiritiladigan joylar `RackPicker` orqali ishlasin.
 *
 * Xom `Input`/`TextField` qo'yilsa to'r sozlangan korxonada odam yana
 * erkin matn yozib yuboradi (aynan shu tarqoqlik uchun to'r kiritilgan),
 * backend esa uni rad etadi — foydalanuvchi sababini tushunmaydi.
 */
describe('tezkor uchun ajratilgan quritish joylari', () => {
  const dry = (express: string[], slots: SlotMap['slots'] = []) =>
    linearMap({ express, slots });

  it('taklif — tezkor joylardan ENG BO‘SHI', () => {
    // Birinchisini berish hamma buyumni A ga yig'ib, B–C ni bo'sh
    // qoldirardi; taklif javonni tekis to'ldirishi kerak.
    const layout = dry(['A', 'B', 'C'], [
      { code: 'A', itemCount: 3 },
      { code: 'B', itemCount: 1 },
      { code: 'C', itemCount: 2 },
    ]);
    expect(suggestExpressSlot(layout)).toBe('B');
  });

  it('teng bo‘lganda kod tartibi — taklif sakramaydi', () => {
    expect(suggestExpressSlot(dry(['B', 'C']))).toBe('B');
  });

  it('tezkor joy belgilanmagan bo‘lsa taklif yo‘q', () => {
    expect(suggestExpressSlot(dry([]))).toBe('');
    expect(suggestExpressSlot(undefined)).toBe('');
  });

  it('tezkor joy TAQIQ emas — oddiy joy kabi tanlanaveradi', () => {
    const layout = dry(['A']);
    expect(isExpressSlot(layout, 'a')).toBe(true);
    expect(isExpressSlot(layout, 'B')).toBe(false);
    // Belgilangani ham, belgilanmagani ham sxemada mavjud joy.
    expect(isKnownSlot(layout, 'A')).toBe(true);
    expect(isKnownSlot(layout, 'B')).toBe(true);
  });
});

describe('javon kiritiladigan barcha ekranlar', () => {
  const read = (rel: string) =>
    readFileSync(join(__dirname, '../../..', rel), 'utf8');
  const mobile = (rel: string) =>
    readFileSync(join(__dirname, '../../../../../mobile', rel), 'utf8');

  const screens: Array<[string, string]> = [
    ['web: sex navbati', read('pages/tasks/QueueItemCard.tsx')],
    ['web: qabul (qayta yetkazish)', read('pages/tasks/IntakeCards.tsx')],
    ['web: admin tuzatishi', read('components/orders/OrderItemRackDialog.tsx')],
    ['mobil: sex navbati', mobile('src/features/tasks/QueueItemCard.tsx')],
    ['mobil: qabul', mobile('app/intake.tsx')],
    ['mobil: admin tuzatishi', mobile('src/features/orders/OrderItemActionsSheet.tsx')],
  ];

  it.each(screens)('%s — SlotPicker qobig‘ini ishlatadi', (_name, source) => {
    // `AreaSlotPicker` — bo'limning bir nechta joyi uchun; ichida o'sha qobiqlar.
    expect(source).toMatch(/RackPicker|DryingLocationPicker|AreaSlotPicker/);
  });

  it('sexdagi joy ham tanlov bo‘lsin (tezkor taklifi bilan)', () => {
    // Sexga qabul joyi buyurtma darajasida — «boshqa buyum» taklifi
    // yo'q, shuning uchun yagona taklif tezkor joydan keladi.
    for (const source of [
      read('pages/tasks/IntakeCards.tsx'),
      mobile('app/intake.tsx'),
    ]) {
      expect(source).toContain('IntakeLocationPicker');
      expect(source).toContain('suggestExpressSlot');
      expect(source).toContain('isUrgent');
    }
  });

  it('ombor joyi ham tanlov bo‘lsin (tezkor belgisisiz)', () => {
    for (const source of [
      read('pages/tasks/WarehouseCards.tsx'),
      read('pages/tasks/IntakeCards.tsx'),
      mobile('app/warehouse.tsx'),
      mobile('app/intake.tsx'),
    ]) {
      expect(source).toContain('WarehouseLocationPicker');
    }
  });

  it('quritish joyi ham tanlov bo‘lsin (xom matn maydoni emas)', () => {
    // Xom `Input`/`TextField` qolsa, sxema sozlangan korxonada odam yana
    // erkin matn yozib yuborardi va backend uni rad etardi.
    for (const source of [
      read('pages/tasks/QueueItemCard.tsx'),
      mobile('src/features/tasks/QueueItemCard.tsx'),
    ]) {
      expect(source).toMatch(/DryingLocationPicker|kind="drying"/);
      expect(source).toContain('item.orderDryingSlots');
      // Tezkor va shoshilinch — ikkalasi ham tezkor joyni oladi.
      expect(source).toContain('item.orderIsUrgent');
      expect(source).toContain('suggestExpressSlot');
    }
  });

  it('taklif — buyurtmaning oxirgi qo‘yilgan javoni', () => {
    // Bir buyurtmaning gilamlari bir joyda tursa ularni yig'ish oson,
    // lekin MAJBURIY emas: javon to'lib qolgan bo'lishi mumkin.
    for (const source of [
      read('pages/tasks/QueueItemCard.tsx'),
      mobile('src/features/tasks/QueueItemCard.tsx'),
    ]) {
      expect(source).toContain('item.orderRackNumber');
      // Katta buyurtma bir javonga sig'maydi — HAMMA javoni belgilansin,
      // aks holda buyurtmaning yarmi qayerdaligi ko'rinmay qolardi.
      expect(source).toContain('item.orderRacks');
    }
  });
});
