import { describe, expect, it } from 'vitest';
import type { WorkshopItemRow, WorkshopPlaceMap } from './api/operations.api';
import { itemDueText, itemPlaceText, itemStateText, itemWhoText, matchesItem, type ItemFormat } from './workshop-items';
import { buildPlaceStage, itemsInSlot, placedCount, usesPlaces } from './workshop-places';

const t = (key: string, p?: Record<string, string | number>) =>
  `${key.split('.').pop()}${p ? `(${Object.values(p).join('|')})` : ''}`;
const now = new Date('2026-12-23T10:00:00Z');
const f: ItemFormat = {
  dateTime: (iso) => `Kun ${iso.slice(8, 10)}`,
  time: (iso) => iso.slice(11, 16),
  isToday: (iso) => iso.startsWith('2026-12-23'),
  now,
};
const row = (extra: Partial<WorkshopItemRow> = {}) =>
  ({
    itemId: 'i',
    shortId: '418-2',
    customerName: 'Dilnoza Rahimova',
    kindName: 'Ko‘rpa',
    lineId: 'l1',
    group: 'waiting',
    step: 'wash_queue',
    started: false,
    dryUntil: null,
    placeStage: 'intake',
    place: null,
    askPlace: null,
    who: null,
    waitingSince: null,
    deadlineAt: null,
    due: null,
    ...extra,
  }) as WorkshopItemRow;
const at = (stage: 'intake' | 'drying' | 'rack' | 'warehouse', code: string, areaId = 'default') => ({
  place: { stage, areaId, areaName: null, code },
});

describe('«Buyumlar»', () => {
  it('raqam, mijoz va tur bo‘yicha topiladi; apostrof turi farq qilmaydi', () => {
    const find = (search: string, line = '', kind = '') => matchesItem(row(), { search, line, kind });
    expect(['418-2', '№ 418-2', 'dilnoza', "ko'rpa", 'korpa 418', ' '].every((s) => find(s))).toBe(true);
    expect([find('419'), find('', 'l2'), find('', '', 'Gilam')]).toEqual([false, false, false]);
  });

  it('joyi: yozilgani, yozilmagani, so‘ralmagani va qo‘ldagisi', () => {
    expect(itemPlaceText(row(at('drying', 'B')), t)).toEqual({ text: 'drying, B', missing: false });
    expect(itemPlaceText(row(at('warehouse', 'B')), t)?.text).toBe('warehousePlace(B)');
    expect(itemPlaceText(row({ askPlace: [{ id: 'default', name: 'x', mode: 'required' }] }), t)?.missing).toBe(true);
    expect(itemPlaceText(row(), t)).toBeNull();
    expect(itemPlaceText(row({ group: 'active' }), t)?.text).toBe('inHand');
  });

  it('quriyotgani soati bilan, tayyori joyi bilan aytiladi', () => {
    expect(itemStateText(row({ step: 'drying', dryUntil: '2026-12-23T17:20:00Z' }), f, t)).toContain('17:20');
    expect(itemStateText(row({ step: null, placeStage: 'warehouse' }), f, t)).toBe('warehouse');
    expect(itemStateText(row({ step: null, placeStage: 'rack' }), f, t)).toBe('rack');
  });

  it('kimda: hech kim, hamkasb (vaqtsiz) va oxirgi ishlagan odam', () => {
    expect(itemWhoText(row({ waitingSince: '2026-12-23T07:20:00Z' }), f, t)).toMatchObject({
      name: 'nobody',
      detail: 'waitingFor(hours(2))',
    });
    const who = (kind: 'active' | 'washed', since: string | null) =>
      itemWhoText(row({ who: { kind, since, people: [{ name: 'Umid', avatarUrl: null }] } }), f, t).detail;
    expect(who('active', null)).toBeNull();
    expect(who('washed', '2026-12-23T09:20:00Z')).toBe('washedToday(09:20)');
    expect(who('washed', '2026-12-21T09:20:00Z')).toBe('washed(kun 21)');
  });

  it('muddati o‘tgani qizil, tayyorida esa qizil emas', () => {
    const late = { deadlineAt: '2026-12-22T13:00:00Z', due: 'overdue' as const };
    expect(itemDueText(row(late), f, t)?.late).toBe(true);
    expect(itemDueText(row({ ...late, group: 'ready' }), f, t)?.late).toBe(false);
  });
});

describe('«Joylar»: son ro‘yxatga teng', () => {
  const layout = { mode: 'linear' as const, rows: 2, columns: 1, names: [], express: [] };
  const places: WorkshopPlaceMap = {
    stages: [
      {
        stage: 'drying',
        areas: [
          { id: 'default', name: null, mode: 'off', active: true, layout, lines: [] },
          { id: 'x', name: 'Nozik', mode: 'required', active: true, layout, lines: ['Nozik'] },
          { id: 'old', name: 'Qishki', mode: 'required', active: false, layout, lines: [] },
        ],
      },
    ],
  };
  const items = [
    row(at('drying', 'a', 'x')),
    row(at('drying', 'A', 'x')),
    row(at('drying', 'Hovli', 'x')),
    row(at('drying', 'B', 'gone')),
    row({ askPlace: [] }),
  ];

  it('yorliq = hududlar yig‘indisi = kataklar yig‘indisi = ochilgan ro‘yxat', () => {
    const areas = buildPlaceStage(places, items, 'drying');
    expect(placedCount(items, 'drying')).toBe(4);
    expect(areas.reduce((n, a) => n + a.itemCount, 0)).toBe(4);
    for (const area of areas) {
      const slots = [...area.map.slots, ...area.map.outside];
      expect(slots.reduce((n, s) => n + s.itemCount, 0)).toBe(area.itemCount);
      for (const slot of slots) {
        expect(itemsInSlot(places, items, { stage: 'drying', areaId: area.id, code: slot.code })).toHaveLength(slot.itemCount);
      }
    }
  });

  it('o‘chirilgan bo‘sh joy chizilmaydi; joyi o‘chirib tashlangan buyum yo‘qolmaydi', () => {
    expect(buildPlaceStage(places, items, 'drying').map((a) => [a.id, a.itemCount])).toEqual([
      ['default', 1],
      ['x', 3],
    ]);
    expect(buildPlaceStage(places, [], 'drying').map((a) => a.id)).toEqual(['x']);
  });

  it('joylardan foydalanmaydigan korxonada «joyi yozilgan» deyilmaydi (ombor hisobga kirmaydi)', () => {
    const only = (stage: string, mode: string, active = true) =>
      ({ stages: [{ stage, areas: [{ ...places.stages[0].areas[0], mode, active }] }] }) as WorkshopPlaceMap;
    expect(usesPlaces(only('drying', 'required'))).toBe(true);
    expect(usesPlaces(only('rack', 'optional'))).toBe(true);
    expect(usesPlaces(only('intake', 'off'))).toBe(false);
    expect(usesPlaces(only('intake', 'required', false))).toBe(false);
    expect(usesPlaces(only('warehouse', 'required'))).toBe(false);
  });
});
