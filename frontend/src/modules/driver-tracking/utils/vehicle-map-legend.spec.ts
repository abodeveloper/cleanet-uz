import { describe, expect, it } from 'vitest';
import {
  mapLegendSections,
  resolveMapLegendKind,
} from './vehicle-map-legend';

describe('mapLegendSections', () => {
  it('fleet — to‘liq park izohi', () => {
    const s = mapLegendSections('fleet');
    expect(s.route).toBe(true);
    expect(s.tripMarks).toBe(true);
    expect(s.orders).toBeNull();
    expect(s.person).toBe(false);
  });

  it('logistics — buyurtma + mashina, to‘xtash/hodisasiz', () => {
    const s = mapLegendSections('logistics');
    expect(s.orders).toBe('ops');
    expect(s.person).toBe(true);
    expect(s.tripMarks).toBe(false);
    expect(s.route).toBe(true);
    expect(s.workshop).toBe(true);
  });

  it('driver — faqat olish/berish + mashina + sex', () => {
    const s = mapLegendSections('driver');
    expect(s.orders).toBe('driver');
    expect(s.route).toBe(false);
    expect(s.tripMarks).toBe(false);
    expect(s.zone).toBe(false);
    expect(s.person).toBe(false);
  });
});

describe('resolveMapLegendKind', () => {
  it('dispatch yo‘q → fleet', () => {
    expect(resolveMapLegendKind(false)).toBe('fleet');
  });
  it('haydovchi o‘z xaritası', () => {
    expect(resolveMapLegendKind(true, 'driver')).toBe('driver');
  });
  it('logistika ops', () => {
    expect(resolveMapLegendKind(true, 'ops')).toBe('logistics');
    expect(resolveMapLegendKind(true)).toBe('logistics');
  });
});
