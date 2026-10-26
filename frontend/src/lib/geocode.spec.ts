import { describe, expect, it } from 'vitest';
import { hasMapCoordinates, parseMapCoordinate } from './geocode';

describe('hasMapCoordinates', () => {
  it('ikkala koordinata bo‘lsa true', () => {
    expect(hasMapCoordinates(41.3, 69.2)).toBe(true);
    expect(hasMapCoordinates('41.3', '69.2')).toBe(true);
  });

  it('bittasi yo‘q yoki noto‘g‘ri bo‘lsa false', () => {
    expect(hasMapCoordinates(41.3, null)).toBe(false);
    expect(hasMapCoordinates(undefined, 69.2)).toBe(false);
    expect(hasMapCoordinates('', '')).toBe(false);
    expect(hasMapCoordinates('x', 'y')).toBe(false);
  });
});

describe('parseMapCoordinate', () => {
  it('raqamni o‘qiydi', () => {
    expect(parseMapCoordinate('41.2995')).toBe(41.2995);
    expect(parseMapCoordinate(69.24)).toBe(69.24);
  });

  it('bo‘sh yoki noto‘g‘rini null qiladi', () => {
    expect(parseMapCoordinate(null)).toBeNull();
    expect(parseMapCoordinate('')).toBeNull();
    expect(parseMapCoordinate('abc')).toBeNull();
  });
});
